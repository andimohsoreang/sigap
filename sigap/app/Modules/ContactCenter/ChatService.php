<?php

namespace App\Modules\ContactCenter;

use App\Events\ChatMessageSent;
use App\Events\ChatUnreadChanged;
use App\Models\AccountActivation;
use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\Referral;
use App\Models\Setting;
use App\Models\Ticket;
use App\Modules\Access\Feature;
use App\Services\NotificationService;
use App\Support\ChatSatisfaction;
use App\Support\Provinces;
use Closure;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Logika bisnis live chat (PRD D5 — Reverb). Dipakai bersama oleh jalur Web
 * (Inertia) dan API sehingga pesan tersimpan & tersiar dengan aturan yang sama.
 */
class ChatService
{
    public const NUDGE_TEXT = 'Apakah Anda masih membutuhkan bantuan? Kami menunggu balasan Anda di percakapan ini. Bila mengalami kendala, tulis kendalanya agar kami bantu.';

    private const REFERENCE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

    /**
     * Simpan pesan dan siarkan ke channel privat percakapan.
     *
     * Pengirim: `user`/`guest` (penanya), `admin` (petugas), `ai` (asisten),
     * `system` (pemberitahuan otomatis, mis. diteruskan / tiket terbit).
     */
    public function send(
        ChatConversation $conversation,
        string $body,
        string $senderType,
        ?int $senderId = null,
        ?array $meta = null,
    ): ChatMessage {
        $message = ChatMessage::create([
            'conversation_id' => $conversation->id,
            'sender_id' => $senderId,
            'sender_type' => $senderType,
            'body' => $body,
            'meta' => $meta,
        ]);

        // Siapa yang perlu diberi tanda belum-dibaca:
        // - pesan petugas/sistem → penanya;
        // - pesan penanya → petugas, KECUALI percakapan sedang dijawab AI
        //   (petugas baru diberi tahu saat percakapan diteruskan);
        // - jawaban AI langsung tampil di layar penanya → tidak ada.
        $column = match (true) {
            in_array($senderType, ['admin', 'system'], true) => 'unread_user',
            $senderType === 'ai', $conversation->isWithAssistant() => null,
            default => 'unread_admin',
        };

        // D-09: penambahan penghitung belum-dibaca secara atomik di SQL
        // (UPDATE ... SET unread = unread + 1) agar pesan bersamaan tidak hilang.
        $query = ChatConversation::query()->whereKey($conversation->getKey());
        $column !== null
            ? $query->increment($column, 1, ['last_message_at' => now()])
            : $query->update(['last_message_at' => now()]);

        $conversation->refresh();
        $this->trackAnswer($conversation, $senderType);

        // Best-effort: pesan sudah tersimpan meski Reverb sedang mati (PRD D5).
        $this->broadcast(new ChatMessageSent($message));
        if ($column === 'unread_admin') {
            $this->broadcast(new ChatUnreadChanged($conversation->id));
        }

        return $message;
    }

    /**
     * Siapa menunggu siapa: pesan petugas memulai hitungan "warga belum
     * membalas", pesan warga menghapusnya. Petugas unit yang memegang tiket
     * tidak selalu membuka Pesan Masuk, jadi ia diberi tahu lewat lonceng.
     */
    private function trackAnswer(ChatConversation $conversation, string $senderType): void
    {
        if ($senderType === 'admin') {
            $this->awaitCitizen($conversation);

            return;
        }
        if (! in_array($senderType, ['user', 'guest'], true)) {
            return;
        }

        $answered = $conversation->waiting_citizen_since !== null;
        if ($answered || $conversation->citizen_nudged_at !== null) {
            $conversation->forceFill(['waiting_citizen_since' => null, 'citizen_nudged_at' => null, 'staff_alerted_at' => null])->save();
        }
        if ($answered && $conversation->assigned_to !== null && $conversation->hasOpenTicket() && ($handler = $conversation->assignee()->first())) {
            $ticket = $conversation->ticket;
            app(NotificationService::class)->notify(
                app(NotificationService::class)->ticketPayload($ticket, 'warga_membalas', "{$conversation->participantName()} membalas di chat."),
                $handler,
            );
        }
    }

    /** Menit menunggu balasan warga sebelum petugas diingatkan (Pengaturan). */
    public static function citizenReminderMinutes(): int
    {
        return max(1, (int) Setting::get('citizen_reminder_minutes', 15));
    }

    /**
     * Ingatkan petugas bahwa warganya belum membalas melewati batas waktu.
     * Sekali per pesan. Tiket tanpa rujukan tidak diingatkan: kabar
     * perkembangan ke warga tidak selalu perlu dibalas.
     *
     * @return int jumlah percakapan yang diingatkan
     */
    public function alertUnanswered(): int
    {
        $minutes = self::citizenReminderMinutes();
        $due = ChatConversation::query()
            ->with(['assignee.workUnit', 'user:id,name', 'ticket'])
            ->whereNull('closed_at')
            ->where('handled_by', ChatConversation::HANDLED_STAFF)
            ->whereNotNull('assigned_to')
            ->whereNull('staff_alerted_at')
            ->where('waiting_citizen_since', '<=', now()->subMinutes($minutes))
            ->limit(200)
            ->get();

        foreach ($due as $conversation) {
            $conversation->forceFill(['staff_alerted_at' => now()])->save();
            $handler = $conversation->assignee;
            if ($handler === null) {
                continue;
            }
            $name = $conversation->participantName();
            $inbox = $handler->canFeature(Feature::PesanMasuk) || $conversation->ticket === null;
            $body = "{$name} belum membalas {$minutes} menit. Ingatkan lewat chat, atau tutup dengan catatan bila tetap tidak ada jawaban.";
            app(NotificationService::class)->notify([
                'event' => 'warga_belum_membalas',
                'nomor' => $conversation->ticket?->ticket_no ?? $conversation->reference ?? "#{$conversation->id}",
                'subject' => "[Contact Center] {$name} belum membalas",
                'title' => 'Warga belum membalas',
                'body' => $body,
                'message' => $body,
                'cta_url' => $inbox ? "/admin/chat?tab=semua&conversation={$conversation->id}" : "/admin/tiket/{$conversation->ticket->ticket_no}",
                'cta_label' => 'Buka percakapan',
                'meta' => [],
            ], $handler);
        }

        return $due->count();
    }

    /** Mulai hitungan menunggu warga (pesan petugas, kartu rujukan). */
    public function awaitCitizen(ChatConversation $conversation): void
    {
        $conversation->forceFill(['waiting_citizen_since' => now(), 'staff_alerted_at' => null])->save();
    }

    /** Ingatkan warga yang belum membalas; hitungan waktu tunggunya mulai lagi. */
    public function nudgeCitizen(ChatConversation $conversation, int $staffId, ?string $text = null): ChatMessage
    {
        $message = $this->send($conversation, filled($text) ? trim((string) $text) : self::NUDGE_TEXT, 'admin', $staffId, ['kind' => 'pengingat']);
        $conversation->forceFill(['citizen_nudged_at' => now()])->save();

        return $message;
    }

    /** Buka lagi percakapan yang tiketnya masih berjalan; tetap di tangan petugas. */
    public function resume(ChatConversation $conversation, ?int $assigneeId = null): void
    {
        $conversation->forceFill([
            'handled_by' => ChatConversation::HANDLED_STAFF,
            'outcome' => null,
            'closed_at' => null,
            'closed_by' => null,
            'close_note' => null,
            'assigned_to' => $assigneeId ?? $conversation->assigned_to,
        ])->save();
    }

    /** Beri tahu petugas (badge + siaran) bahwa percakapan menunggu ditangani. */
    public function notifyStaff(ChatConversation $conversation): void
    {
        ChatConversation::query()->whereKey($conversation->getKey())->increment('unread_admin', 1, ['last_message_at' => now()]);
        $conversation->refresh();

        $this->broadcast(new ChatUnreadChanged($conversation->id));
    }

    /**
     * Petugas menangani percakapan. Bila masih dijawab AI, AI berhenti dan
     * percakapan tercatat "diambil petugas".
     */
    public function takeOver(ChatConversation $conversation, int $userId): void
    {
        $fromAi = $conversation->isWithAssistant();

        $conversation->forceFill([
            'assigned_to' => $userId,
            'handled_by' => ChatConversation::HANDLED_STAFF,
            'handoff_at' => $fromAi ? ($conversation->handoff_at ?? now()) : $conversation->handoff_at,
            'handoff_reason' => $fromAi ? ($conversation->handoff_reason ?? 'diambil_petugas') : $conversation->handoff_reason,
        ])->save();
    }

    /**
     * Jalankan $fn dengan baris percakapan terkunci (SELECT … FOR UPDATE) dan
     * data terbaru. Dua petugas yang menekan tombol bersamaan diproses
     * bergiliran, dan yang kedua melihat hasil yang pertama.
     *
     * @template T
     *
     * @param  Closure(ChatConversation): T  $fn
     * @return T
     */
    public function locked(ChatConversation $conversation, Closure $fn): mixed
    {
        return DB::transaction(function () use ($conversation, $fn) {
            $fresh = ChatConversation::query()->whereKey($conversation->getKey())->lockForUpdate()->firstOrFail();
            $conversation->setRawAttributes($fresh->getAttributes(), true);

            return $fn($conversation);
        });
    }

    /**
     * Ambil percakapan hanya bila penanggung jawabnya masih seperti yang
     * dilihat petugas ($expected, null = belum ada). Mencegah dua petugas
     * mengambil bersamaan tanpa tahu. Mengembalikan alasan penolakan, atau
     * null bila berhasil.
     */
    public function takeOverIf(ChatConversation $conversation, int $userId, ?int $expected): ?string
    {
        return $this->locked($conversation, function (ChatConversation $c) use ($userId, $expected): ?string {
            if ($c->isClosed()) {
                return 'Percakapan sudah ditutup.';
            }
            if ($c->assigned_to === $userId) {
                return null;
            }
            if ($c->assigned_to !== $expected) {
                $name = $c->assignee()->value('name') ?? 'petugas lain';

                return "Percakapan ini baru saja diambil {$name}.";
            }
            $this->takeOver($c, $userId);

            return null;
        });
    }

    /** Tutup percakapan dengan satu hasil (lihat ChatConversation::OUTCOMES). */
    public function close(ChatConversation $conversation, string $outcome, ?int $userId, ?Ticket $ticket = null): void
    {
        $conversation->forceFill([
            'handled_by' => ChatConversation::HANDLED_STAFF,
            'outcome' => $outcome,
            'closed_at' => now(),
            'closed_by' => $userId,
            'ticket_id' => $ticket?->id ?? $conversation->ticket_id,
            'assigned_to' => $conversation->assigned_to ?? $userId,
            'waiting_citizen_since' => null,
            'citizen_nudged_at' => null,
            'staff_alerted_at' => null,
            'suggested_portal' => null,
        ])->save();

        // Sesi tanpa tiket: tanya kepuasan singkat. Sesi bertiket mendapat
        // survei 9 unsur SKM saat tiketnya selesai (inviteSurvey). Rujukan ke
        // portal belum tentu berhasil, jadi kartu kepuasan baru dikirim saat
        // rujukan dinyatakan berhasil (askSatisfaction dari modul Rujukan).
        if (! in_array($outcome, ['tiket', 'rujuk_portal', 'tidak_dibalas'], true) && ! $this->hasSessionTicket($conversation)) {
            $this->askSatisfaction($conversation);
        }
    }

    /**
     * Tiket diterbitkan pada sesi sekarang. Percakapan yang dibuka lagi tetap
     * menyimpan tiket lamanya, tetapi sesi barunya bukan "jadi tiket".
     */
    public function hasSessionTicket(ChatConversation $conversation): bool
    {
        if ($conversation->ticket_id === null) {
            return false;
        }
        if ($conversation->reopened_at === null) {
            return true;
        }
        $created = Ticket::query()->whereKey($conversation->ticket_id)->value('created_at');

        return $created !== null && Carbon::parse($created)->greaterThan($conversation->reopened_at);
    }

    /**
     * Kartu "Seberapa puas Anda…" (ChatSatisfaction). Tidak dikirim lagi bila
     * kartu terakhir masih belum dijawab, agar warga tidak ditanya bertubi-tubi.
     * Dipanggil juga dari luar modul ini, mis. saat rujukan portal berhasil.
     */
    public function askSatisfaction(ChatConversation $conversation): ?ChatMessage
    {
        $last = $conversation->messages()->getQuery()->where('meta->kind', ChatSatisfaction::KIND)->latest('id')->first();
        if ($last !== null && ! isset($last->meta['nilai'])) {
            return null;
        }

        return $this->send($conversation, ChatSatisfaction::QUESTION, 'system', null, ['kind' => ChatSatisfaction::KIND]);
    }

    /** Simpan jawaban kartu kepuasan (1–4); kartu yang sudah dijawab tidak berubah. */
    public function answerSatisfaction(ChatConversation $conversation, ChatMessage $card, int $value): bool
    {
        return DB::transaction(function () use ($conversation, $card, $value): bool {
            $locked = ChatMessage::query()->whereKey($card->getKey())->lockForUpdate()->firstOrFail();
            $meta = $locked->meta ?? [];
            if (isset($meta['nilai'])) {
                return false;
            }
            $locked->forceFill(['meta' => [...$meta, 'nilai' => $value, 'dijawab' => now()->toIso8601String()]])->save();
            $conversation->forceFill(['csat' => $value, 'csat_at' => now()])->save();

            return true;
        });
    }

    /**
     * Tiket dari chat selesai: ajak warga mengisi survei kepuasan lewat utas
     * chat yang sama (selain surel dan halaman Lacak Tiket).
     */
    public function inviteSurvey(Ticket $ticket): void
    {
        if ($ticket->is_internal || $ticket->survey()->exists()) {
            return;
        }

        // Ditutup karena warga tidak membalas: "sudah selesai ditangani" tidak tepat di sini.
        ChatConversation::query()->where('ticket_id', $ticket->id)->get()->reject(fn (ChatConversation $c) => $c->outcome === 'tidak_dibalas')->each(fn (ChatConversation $c) => $this->send(
            $c,
            "Pengaduan {$ticket->ticket_no} sudah selesai ditangani. Mohon isi survei kepuasan singkat (kurang dari 3 menit) agar layanan kami makin baik.",
            'system',
            null,
            ['kind' => 'survei', 'tiket' => ['nomor' => $ticket->ticket_no, 'url' => $ticket->surveyUrl()]],
        ));
    }

    /**
     * Warga/tamu mengakhiri percakapan sendiri. Riwayat tidak dihapus; pesan
     * baru akan membuka percakapan lagi (Assistant::reopenIfClosed).
     */
    public function endByParticipant(ChatConversation $conversation, ?int $userId): ?ChatMessage
    {
        if ($conversation->isClosed()) {
            return null;
        }

        $outcome = match (true) {
            $this->hasSessionTicket($conversation) => 'tiket',
            $conversation->isWithAssistant() && $conversation->handoff_at === null => 'terjawab_ai',
            default => 'diakhiri_warga',
        };

        $message = $this->send(
            $conversation,
            'Anda mengakhiri percakapan. Riwayatnya tetap tersimpan; tulis pesan baru kapan saja untuk melanjutkan.',
            'system',
            null,
            ['kind' => 'diakhiri'],
        );

        $conversation->forceFill([
            'outcome' => $outcome,
            'closed_at' => now(),
            'closed_by' => $userId,
            'unread_user' => 0,
            'waiting_citizen_since' => null,
            'citizen_nudged_at' => null,
            'staff_alerted_at' => null,
        ])->save();

        return $message;
    }

    /**
     * Panel "Tiket dari percakapan ini" untuk penanya: referensi, linimasa,
     * petugas, dan kontak tersamar. Hanya data milik percakapan ini.
     *
     * @return array<string, mixed>
     */
    public function participantPanel(ChatConversation $conversation): array
    {
        $conversation->loadMissing(['assignee:id,name,unit,region_id', 'assignee.region:id,name', 'ticket.category:id,name', 'ticket.histories']);
        $ticket = $conversation->ticket;
        $staff = $conversation->assignee;

        return [
            'referensi' => $conversation->reference,
            'dimulai_at' => $conversation->created_at?->toIso8601String(),
            'diteruskan_at' => $conversation->handoff_at?->toIso8601String(),
            'data_diverifikasi_at' => $conversation->data_verified_at?->toIso8601String(),
            // Hanya kartu dari sesi sekarang (percakapan yang dibuka lagi mulai bersih).
            'konfirmasi' => $conversation->messages()->getQuery()
                ->where('sender_type', 'admin')
                ->where('meta->kind', 'konfirmasi_data')
                ->when($conversation->reopened_at, fn ($q, $at) => $q->where('created_at', '>=', $at))
                ->reorder('id', 'desc')
                ->first()?->meta['status'] ?? null,
            'ditutup' => $conversation->isClosed(),
            'petugas' => $staff && $conversation->handled_by === ChatConversation::HANDLED_STAFF ? [
                'nama' => $staff->name,
                'unit' => $staff->unit ?: ($staff->region?->name ? 'Kawasan '.$staff->region->name : 'Petugas Contact Center'),
            ] : null,
            'kontak' => self::maskContact($conversation->contact),
            'tiket' => $ticket ? [
                'nomor' => $ticket->ticket_no,
                'status' => $ticket->status?->value,
                'status_label' => $ticket->status?->label(),
                'kategori' => $ticket->category?->name,
                'prioritas' => $ticket->impact?->label(),
                'dibuat_at' => $ticket->created_at?->toIso8601String(),
                'diproses_at' => $ticket->histories->firstWhere('to_status', 'diproses')?->created_at?->toIso8601String(),
                'ditolak_at' => $ticket->histories->where('to_status', 'ditolak')->last()?->created_at?->toIso8601String(),
                'selesai_at' => $ticket->resolved_at?->toIso8601String(),
                'target_at' => $ticket->sla_due_at?->toIso8601String(),
                'url' => '/lacak/'.$ticket->ticket_no,
            ] : null,
            'rujukan' => $this->openReferral($conversation),
        ];
    }

    /** Rujukan yang masih berjalan, untuk panel warga. */
    private function openReferral(ChatConversation $conversation): ?array
    {
        $referral = Referral::query()->open()->with('portal:id,name')->where('conversation_id', $conversation->id)->latest('id')->first();

        return $referral ? ['kode' => $referral->code, 'portal' => $referral->portal?->name, 'url' => $referral->publicUrl()] : null;
    }

    /** "0812 •••• 4471" atau "si***@gmail.com". */
    public static function maskContact(?string $contact): ?string
    {
        $contact = trim((string) $contact);
        if ($contact === '') {
            return null;
        }
        if (str_contains($contact, '@')) {
            [$local, $domain] = explode('@', $contact, 2);

            return mb_substr($local, 0, 2).'***@'.$domain;
        }
        $digits = preg_replace('/\D/', '', $contact);

        return strlen($digits) >= 8 ? substr($digits, 0, 4).' •••• '.substr($digits, -4) : '••••';
    }

    /** Transkrip teks polos untuk diunduh penanya (tanpa data internal). */
    public function transcript(ChatConversation $conversation): string
    {
        $lines = [
            'Transkrip percakapan — Contact Center Kementerian Transmigrasi',
            'Dimulai: '.$conversation->created_at?->copy()->setTimezone('Asia/Jakarta')->locale('id')->translatedFormat('j F Y, H.i').' WIB',
        ];
        if ($conversation->reference) {
            $lines[] = 'Nomor referensi: '.$conversation->reference;
        }
        if ($conversation->ticket) {
            $lines[] = 'Tiket: '.$conversation->ticket->ticket_no;
        }
        $lines[] = str_repeat('-', 60);

        foreach ($conversation->messages()->with('sender')->get() as $m) {
            $p = self::present($m);
            $time = $m->created_at?->copy()->setTimezone('Asia/Jakarta')->format('d/m/Y H.i');
            $lines[] = '';
            $lines[] = "[{$time}] {$p['penulis']}";
            $lines[] = $m->body;
        }

        return implode("\n", $lines)."\n";
    }

    /** Petugas membuka percakapan: nolkan penghitung & tandai pesan warga/tamu dibaca. */
    public function markReadByAdmin(ChatConversation $conversation): void
    {
        $changed = ChatConversation::query()
            ->whereKey($conversation->getKey())
            ->where('unread_admin', '>', 0)
            ->update(['unread_admin' => 0]);

        $conversation->messages()->getQuery()
            ->where('sender_type', '!=', 'admin')
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        if ($changed > 0) {
            $this->broadcast(new ChatUnreadChanged($conversation->id));
        }
    }

    /** Warga/tamu membuka widget: tandai balasan petugas sudah dibaca. */
    public function markReadByParticipant(ChatConversation $conversation): void
    {
        if ($conversation->unread_user > 0) {
            ChatConversation::query()->whereKey($conversation->getKey())->update(['unread_user' => 0]);
            $conversation->unread_user = 0;
        }

        $conversation->messages()->getQuery()
            ->where('sender_type', 'admin')
            ->whereNull('read_at')
            ->update(['read_at' => now()]);
    }

    /** Ambil percakapan milik pengguna login (dibuat bila belum ada). */
    public function forUser(int $userId): ChatConversation
    {
        return ChatConversation::query()->firstOrCreate(
            ['user_id' => $userId],
            ['subject' => 'Live Chat', 'last_message_at' => now(), 'handled_by' => self::initialHandler()],
        );
    }

    /** Percakapan tamu berdasarkan token sesi (null bila belum mulai). */
    public function forGuest(?string $guestToken): ?ChatConversation
    {
        if (! $guestToken) {
            return null;
        }

        return ChatConversation::query()->where('guest_token', $guestToken)->whereNull('user_id')->first();
    }

    /** Mulai/ubah identitas percakapan tamu. */
    public function startGuest(string $guestToken, string $name, ?string $province = null, ?string $location = null): ChatConversation
    {
        $conversation = ChatConversation::query()->firstOrNew(['guest_token' => $guestToken]);
        $conversation->fill([
            'guest_name' => $name,
            'subject' => 'Live Chat (Tamu)',
        ]);
        $this->fillOrigin($conversation, $province, $location);
        $conversation->last_message_at ??= now();
        if (! $conversation->exists) {
            $conversation->handled_by = self::initialHandler();
        }
        $conversation->save();

        return $conversation;
    }

    /** Asal pengaduan (provinsi + lokasi) dari kartu Kenalan; nilai kosong tidak menimpa. */
    public function fillOrigin(ChatConversation $conversation, ?string $province, ?string $location): void
    {
        if ($province = Provinces::normalize($province)) {
            $conversation->province = $province;
        }
        $location = trim((string) $location);
        if ($location !== '') {
            $conversation->location = mb_substr($location, 0, 150);
        }
    }

    /**
     * Tamu yang kemudian login: riwayat chat tamu digabung ke percakapan akunnya
     * sehingga tidak hilang dan petugas melihat satu utas atas nama warga.
     */
    public function adoptGuestConversation(?string $guestToken, int $userId): void
    {
        $guest = $this->forGuest($guestToken);
        if (! $guest) {
            return;
        }

        DB::transaction(function () use ($guest, $userId): void {
            $own = ChatConversation::query()->where('user_id', $userId)->lockForUpdate()->first();

            if (! $own) {
                $guest->forceFill(['user_id' => $userId, 'guest_token' => null, 'subject' => 'Live Chat'])->save();

                return;
            }

            $guest->messages()->getQuery()->update(['conversation_id' => $own->id]);
            ChatConversation::query()->whereKey($own->id)->update([
                'unread_admin' => DB::raw('unread_admin + '.(int) $guest->unread_admin),
                'unread_user' => DB::raw('unread_user + '.(int) $guest->unread_user),
                'last_message_at' => max($own->last_message_at, $guest->last_message_at) ?? now(),
            ]);
            Referral::query()->where('conversation_id', $guest->id)->update(['conversation_id' => $own->id, 'user_id' => $userId]);
            // Tiket tamu yang masih berjalan dan petugas yang memegangnya ikut pindah.
            // Begitu juga percakapan tamu yang sedang menunggu petugas.
            $withStaff = ! $guest->isClosed() && ! $guest->isWithAssistant();
            if (! $own->hasOpenTicket() && ($guest->hasOpenTicket() || ($withStaff && ($own->isClosed() || $own->isWithAssistant())))) {
                $own->refresh()->forceFill($guest->only([
                    'handled_by', 'handoff_at', 'handoff_reason', 'ai_summary', 'assigned_to', 'suggested_portal', 'contact',
                    'waiting_citizen_since', 'citizen_nudged_at', 'staff_alerted_at',
                ]) + ['ticket_id' => $guest->ticket_id ?? $own->ticket_id, 'closed_at' => null, 'closed_by' => null, 'outcome' => null])->save();
            }
            $guest->delete();
        });
    }

    /**
     * Pesan untuk widget warga/tamu. `mine` = pesan milik penanya (tampil di kanan).
     *
     * @return array<int, array<string, mixed>>
     */
    public function messages(ChatConversation $conversation): array
    {
        return $conversation->messages()->with('sender')->get()
            ->map(fn (ChatMessage $m) => self::present($m))
            ->all();
    }

    /** Percakapan baru: dijawab asisten AI bila aktif, selain itu langsung petugas. */
    public static function initialHandler(): string
    {
        return config('services.ai.enabled') ? ChatConversation::HANDLED_AI : ChatConversation::HANDLED_STAFF;
    }

    /** Bentuk pesan yang sama untuk respons HTTP & payload broadcast. */
    public static function present(ChatMessage $m): array
    {
        $mine = in_array($m->sender_type, ['user', 'guest'], true);
        $meta = $m->meta ?? [];

        return [
            'id' => $m->id,
            'conversation_id' => $m->conversation_id,
            'body' => $m->body,
            'sender_type' => $m->sender_type,
            'mine' => $mine,
            'penulis' => match ($m->sender_type) {
                'admin' => $m->sender?->name ?? 'Petugas Contact Center',
                'ai' => 'TARA',
                'system' => 'Contact Center',
                default => 'Anda',
            },
            'pada' => $m->created_at?->toIso8601String(),
            // Hanya kunci yang aman untuk penanya (bukan `pertanyaan` internal).
            'jenis' => $meta['kind'] ?? null,
            'sumber' => $meta['sumber'] ?? [],
            'beda_sumber' => (bool) ($meta['beda_sumber'] ?? false),
            'kebijakan' => (bool) ($meta['kebijakan'] ?? false),
            'tiket' => $meta['tiket'] ?? null,
            'portal' => $meta['portal'] ?? null,
            'rujukan' => $meta['rujukan'] ?? null,
            'referensi' => $meta['referensi'] ?? null,
            'aktivasi' => self::activationLink($meta['aktivasi'] ?? null),
            'lampiran' => self::attachment($m, '/chat/lampiran/'),
            'konfirmasi' => self::confirmation($m),
            'isian' => self::referralForm($m),
            'kepuasan' => ChatSatisfaction::card($m),
            'nilai' => $m->feedback,
        ];
    }

    /**
     * Lampiran pesan untuk tampilan (tanpa path penyimpanan).
     *
     * @return array{nama: string, mime: string, ukuran: int, gambar: bool, url: string}|null
     */
    public static function attachment(ChatMessage $m, string $urlPrefix): ?array
    {
        $a = $m->meta['lampiran'] ?? null;
        if (! is_array($a) || empty($a['path'])) {
            return null;
        }

        return [
            'nama' => (string) ($a['nama'] ?? 'lampiran'),
            'mime' => (string) ($a['mime'] ?? ''),
            'ukuran' => (int) ($a['ukuran'] ?? 0),
            'gambar' => str_starts_with((string) ($a['mime'] ?? ''), 'image/'),
            'url' => $urlPrefix.$m->id,
        ];
    }

    /**
     * Kartu konfirmasi data dari petugas.
     *
     * @return array{id: int, pengantar: string, data: list<array{label: string, nilai: string}>, status: string, koreksi: string|null, perbaikan: list<array{label: string, lama: string|null, baru: string}>}|null
     */
    public static function confirmation(ChatMessage $m): ?array
    {
        if ($m->kind() !== 'konfirmasi_data') {
            return null;
        }

        return [
            'id' => $m->id,
            'pengantar' => (string) ($m->meta['pengantar'] ?? ''),
            'data' => array_values($m->meta['data'] ?? []),
            'status' => (string) ($m->meta['status'] ?? 'menunggu'),
            'koreksi' => $m->meta['koreksi'] ?? null,
            'perbaikan' => array_values($m->meta['perbaikan'] ?? []),
        ];
    }

    /**
     * Kartu rujukan: penjelasan formulir portal dan data yang diisi warga dulu.
     *
     * @return array{id: int, jenis: string|null, langkah: list<string>, siapkan: list<string>, kolom: list<array{label: string, wajib: bool, awal: string|null}>, status: string, jawaban: list<array{label: string, nilai: string}>}|null
     */
    public static function referralForm(ChatMessage $m): ?array
    {
        $form = $m->meta['isian'] ?? null;
        if ($m->kind() !== 'rujukan' || ! is_array($form)) {
            return null;
        }

        return [
            'id' => $m->id,
            'jenis' => $form['jenis'] ?? null,
            'langkah' => array_values($form['langkah'] ?? []),
            'siapkan' => array_values($form['siapkan'] ?? []),
            'kolom' => array_values($form['kolom'] ?? []),
            'status' => (string) ($form['status'] ?? 'menunggu'),
            'jawaban' => array_values($form['jawaban'] ?? []),
        ];
    }

    /**
     * Warga/tamu mengirim foto atau dokumen. Asisten AI tidak membaca isi
     * lampiran, jadi penanya diberi tahu cara meminta petugas memeriksanya.
     *
     * @param  array{path: string, nama: string, mime: string, ukuran: int}  $file
     * @return list<ChatMessage>
     */
    public function sendAttachment(ChatConversation $conversation, array $file, ?string $caption, string $senderType, ?int $senderId): array
    {
        $caption = trim((string) $caption);
        $message = $this->send($conversation, $caption !== '' ? $caption : '📎 '.$file['nama'], $senderType, $senderId, [
            'kind' => 'lampiran',
            'lampiran' => $file,
        ]);

        $out = [$message];
        if ($conversation->isWithAssistant() && in_array($senderType, ['user', 'guest'], true)) {
            $out[] = $this->send(
                $conversation,
                'Lampiran tersimpan. TARA tidak membaca isi foto atau dokumen; tekan "Bicara dengan petugas" agar petugas memeriksanya.',
                'system',
                null,
                ['kind' => 'lampiran_ai'],
            );
        }

        return $out;
    }

    /**
     * Petugas meminta warga mengonfirmasi data laporan. NIK hanya disimpan
     * tersamar di kartu.
     *
     * @param  list<array{label: string, nilai: string}>  $data
     */
    public function requestConfirmation(ChatConversation $conversation, array $data, string $intro, int $staffId): ChatMessage
    {
        $lines = array_map(fn (array $d) => "{$d['label']}: {$d['nilai']}", $data);

        return $this->send($conversation, $intro."\n".implode("\n", $lines), 'admin', $staffId, [
            'kind' => 'konfirmasi_data',
            'pengantar' => $intro,
            'data' => $data,
            'status' => 'menunggu',
        ]);
    }

    /**
     * Warga menjawab kartu konfirmasi: "benar" atau "ubah". Perbaikan diisi
     * per kolom seperti formulir petugas (Nama, NIK, Lokasi, Kategori), plus
     * catatan bebas. NIK baru hanya disimpan tersamar.
     *
     * @param  array{nama?: ?string, nik?: ?string, lokasi?: ?string, kategori?: ?string}  $fields
     */
    public function answerConfirmation(ChatConversation $conversation, ChatMessage $card, string $answer, ?string $correction, string $senderType, ?int $senderId, array $fields = []): ChatMessage
    {
        $correction = trim((string) $correction);
        $meta = $card->meta ?? [];
        $meta['status'] = $answer === 'benar' ? 'benar' : 'ubah';
        $meta['dijawab_at'] = now()->toIso8601String();

        $changes = [];
        if ($answer !== 'benar') {
            $old = collect($meta['data'] ?? [])->pluck('nilai', 'label');
            foreach (['nama' => 'Nama', 'nik' => 'NIK', 'lokasi' => 'Lokasi', 'kategori' => 'Kategori'] as $key => $label) {
                $new = trim((string) ($fields[$key] ?? ''));
                if ($new === '') {
                    continue;
                }
                if ($key === 'nik') {
                    $new = self::maskNik($new);
                }
                if ($new !== (string) ($old[$label] ?? '')) {
                    $changes[] = ['label' => $label, 'lama' => $old[$label] ?? null, 'baru' => $new];
                }
            }
            if ($changes !== []) {
                $meta['perbaikan'] = $changes;
            }
            if ($correction !== '') {
                $meta['koreksi'] = $correction;
            }
        }
        $card->forceFill(['meta' => $meta])->save();

        if ($answer === 'benar') {
            $conversation->forceFill(['data_verified_at' => now()])->save();
        }

        if ($answer === 'benar') {
            $body = 'Data sudah benar.';
        } elseif ($changes === []) {
            $body = $correction !== '' ? "Data perlu diubah: {$correction}" : 'Data perlu diubah. Saya jelaskan di pesan berikutnya.';
        } else {
            $lines = array_map(fn (array $c) => "{$c['label']}: {$c['baru']}", $changes);
            $body = "Data perlu diubah:\n".implode("\n", $lines).($correction !== '' ? "\nCatatan: {$correction}" : '');
        }

        return $this->send($conversation, $body, $senderType, $senderId, ['kind' => 'jawaban_konfirmasi']);
    }

    /** NIK tersamar, sama dengan kartu dari petugas: 7324 •••• •••• 0012. */
    public static function maskNik(string $nik): string
    {
        return substr($nik, 0, 4).' •••• •••• '.substr($nik, -4);
    }

    /**
     * Tombol "buat kata sandi" untuk akun yang didaftarkan petugas. Token
     * tersimpan terenkripsi di pesan; tautan yang kedaluwarsa, sudah dipakai,
     * atau sudah diganti tautan kirim ulang tidak ditampilkan.
     *
     * @param  array{token?: string, berlaku_sampai?: string}|null  $data
     * @return array{url: string, berlaku_sampai: string, jenis: string}|null
     */
    private static function activationLink(?array $data): ?array
    {
        if (! isset($data['token'], $data['berlaku_sampai']) || now()->greaterThanOrEqualTo($data['berlaku_sampai'])) {
            return null;
        }

        try {
            $token = Crypt::decryptString($data['token']);
        } catch (\Throwable) {
            return null;
        }

        if (AccountActivation::findUsable($token) === null) {
            return null;
        }

        return ['url' => '/aktivasi/'.$token, 'berlaku_sampai' => $data['berlaku_sampai'], 'jenis' => $data['jenis'] ?? 'aktivasi'];
    }

    /** Nomor referensi percakapan baru, mis. REF-261025-NMAJ (unik). */
    public function newReference(): string
    {
        do {
            $suffix = '';
            for ($i = 0; $i < 4; $i++) {
                $suffix .= self::REFERENCE_ALPHABET[random_int(0, strlen(self::REFERENCE_ALPHABET) - 1)];
            }
            $reference = 'REF-'.Carbon::now('Asia/Jakarta')->format('ymd').'-'.$suffix;
        } while (ChatConversation::query()->where('reference', $reference)->exists());

        return $reference;
    }

    private function broadcast(object $event): void
    {
        try {
            event($event);
        } catch (\Throwable $e) {
            Log::warning('Broadcast chat gagal: '.$e->getMessage());
        }
    }
}
