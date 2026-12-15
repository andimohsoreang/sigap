<?php

namespace App\Modules\Referral;

use App\Enums\UserRole;
use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\Portal;
use App\Models\Referral;
use App\Models\ReferralEvent;
use App\Models\Ticket;
use App\Models\User;
use App\Modules\Access\Feature;
use App\Modules\Access\Level;
use App\Modules\ContactCenter\ChatService;
use App\Services\NotificationService;
use App\Services\TicketService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Siklus hidup rujukan ke portal lain beserta penanggung jawabnya.
 *
 * Aturan akuntabilitas:
 * - setiap rujukan langsung punya penanggung jawab: petugas yang menangani
 *   percakapan, atau (bila dirujuk AI) petugas layanan dengan rujukan terbuka
 *   paling sedikit; Super Admin hanya cadangan terakhir;
 * - batas tindak lanjut = 2 hari kerja; lewat dari itu tanpa bukti, rujukan
 *   masuk "Perlu tindakan" dan penanggung jawab diingatkan setiap hari kerja;
 * - rujukan hanya selesai dengan bukti dari portal tujuan, atau ditutup
 *   petugas dengan alasan tertulis;
 * - setiap langkah tercatat di referral_events.
 */
class ReferralService
{
    public const FOLLOW_UP_WORKDAYS = 2;

    /** Ringkasan aduan beserta data isian warga. */
    private const SUMMARY_LIMIT = 4000;

    /**
     * Aturan kode bukti dari portal tujuan, sama untuk formulir warga dan
     * petugas: huruf, angka, dan tanda - / . # serta spasi.
     *
     * @var list<string>
     */
    public const PROOF_RULES = ['required', 'string', 'min:3', 'max:100', 'regex:/^[\pL\pN\-\/\.\s#]+$/u'];

    private const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

    public function __construct(
        private readonly ChatService $chat,
        private readonly NotificationService $notifications,
    ) {}

    /**
     * @param  User|null  $by  petugas yang merujuk; null = dirujuk asisten AI
     */
    public function create(Portal $portal, ?ChatConversation $conversation, ?string $summary, ?User $by = null, ?Ticket $ticket = null, ?string $reportType = null): Referral
    {
        $assignee = $by ?? ($conversation?->assigned_to ? User::find($conversation->assigned_to) : null) ?? $this->leastLoadedAdmin();

        $referral = DB::transaction(function () use ($portal, $conversation, $summary, $by, $assignee, $ticket, $reportType) {
            $referral = Referral::create([
                'token' => Str::random(48),
                'code' => $this->newCode(),
                'portal_id' => $portal->id,
                'conversation_id' => $conversation?->id,
                'ticket_id' => $ticket?->id,
                'report_type' => $reportType,
                'user_id' => $conversation?->user_id,
                'citizen_name' => $conversation?->participantName(),
                'contact' => $conversation?->contact,
                'summary' => $summary !== null ? Str::limit($summary, self::SUMMARY_LIMIT) : null,
                'status' => Referral::STATUS_REFERRED,
                'assigned_to' => $assignee?->id,
                'created_by' => $by?->id,
                'follow_up_due_at' => $this->dueFrom(now()),
            ]);

            $this->log($referral, $by ? 'petugas' : 'ai', 'dibuat', "Dirujuk ke {$portal->name}.", $by);
            if ($assignee) {
                $this->log($referral, 'sistem', 'ditugaskan', "Penanggung jawab: {$assignee->name}.");
            }

            return $referral;
        });

        if ($assignee && $assignee->id !== $by?->id) {
            $this->notify($referral, $assignee, 'Rujukan baru', "{$referral->citizenName()} dirujuk ke {$portal->name}. Pastikan warga berhasil.");
        }

        return $referral;
    }

    /** Warga menekan tombol ke portal tujuan di halaman pengantar. */
    public function markOpened(Referral $referral): void
    {
        if ($referral->status !== Referral::STATUS_REFERRED) {
            return;
        }

        $referral->forceFill(['status' => Referral::STATUS_OPENED, 'opened_at' => now()])->save();
        $this->log($referral, 'warga', 'dibuka');
    }

    /**
     * Bukti dari portal tujuan (mis. kode tracking) — oleh warga atau petugas.
     *
     * @return ChatMessage|null pesan konfirmasi di chat warga (bila ada chat)
     */
    public function confirm(Referral $referral, string $externalRef, ?User $by = null): ?ChatMessage
    {
        if (! $referral->isOpen()) {
            return null;
        }

        $externalRef = Str::upper(trim($externalRef));
        $referral->forceFill([
            'status' => Referral::STATUS_DONE,
            'external_ref' => $externalRef,
            'confirmed_at' => now(),
            'closed_at' => now(),
            'closed_by' => $by?->id,
        ])->save();

        $this->log($referral, $by ? 'petugas' : 'warga', 'berhasil', "Bukti {$this->proofLabel($referral)}: {$externalRef}", $by);

        $reply = $this->tellCitizen($referral, "Terima kasih. {$this->proofLabel($referral)} Anda di {$referral->portal->name} tercatat: {$externalRef}. Simpan kode ini untuk memantau perkembangannya di {$referral->portal->name}.");

        // Rujukan bertiket: kode dicatat di tiket. Tiketnya tetap berjalan sampai
        // petugas unit menyelesaikannya, dan penilaian layanan menyusul lewat survei tiket.
        if ($referral->ticket !== null) {
            app(TicketService::class)->reply(
                $referral->ticket,
                "{$this->proofLabel($referral)} dari {$referral->portal->name}: {$externalRef} (rujukan {$referral->code}, ".($by ? "dicatat {$by->name}" : 'dikirim warga').').',
                $by ?? $referral->assignee,
                false,
            );
            if ($by === null && $referral->assignee) {
                $this->notify($referral, $referral->assignee, 'Kode dari portal diterima', "{$referral->citizenName()} sudah melapor di {$referral->portal->name} ({$externalRef}). Lanjutkan sampai tiket {$referral->ticket->ticket_no} selesai.");
            }

            return $reply;
        }

        // Urusan tuntas: baru sekarang warga ditanya kepuasannya atas layanan
        // chat (rujukan yang baru dibuat belum tentu berhasil). Tidak ditanya
        // lagi bila sudah menilai setelah rujukan dibuat.
        $conversation = $referral->conversation;
        if ($conversation !== null && ($conversation->csat_at === null || Carbon::parse($conversation->csat_at)->lt($referral->created_at))) {
            $this->chat->askSatisfaction($conversation);
        }

        if ($by === null && $referral->assignee) {
            $this->notify($referral, $referral->assignee, 'Rujukan berhasil', "{$referral->citizenName()} berhasil di {$referral->portal->name} ({$externalRef}).");
        }

        return $reply;
    }

    /**
     * Warga cukup membalas kode bukti di chat: bila percakapan punya rujukan
     * terbuka dan pesannya berupa kode (bukan kalimat biasa), rujukan
     * langsung berhasil.
     *
     * @return ChatMessage|null balasan konfirmasi; null = bukan kode, lanjut ke asisten
     */
    public function captureFromChat(ChatConversation $conversation, string $text): ?ChatMessage
    {
        $referral = Referral::query()->open()->with('portal')->where('conversation_id', $conversation->id)->latest('id')->first();
        if ($referral === null || ($code = $this->extractCode($text)) === null) {
            return null;
        }

        return $this->confirm($referral, $code);
    }

    /**
     * Ambil kode bukti dari pesan pendek ("TT-2026-00123", "kodenya ABC123").
     * Nomor HP, NIK, dan nomor tiket Contact Center tidak dianggap kode.
     */
    public function extractCode(string $text): ?string
    {
        $text = trim($text);
        if ($text === '' || mb_strlen($text) > 80 || str_word_count($text) > 6) {
            return null;
        }

        preg_match_all('/[A-Za-z0-9][A-Za-z0-9\-\/\.#]{3,38}[A-Za-z0-9]/u', $text, $m);
        foreach ($m[0] as $token) {
            $isDigits = ctype_digit($token);
            if (! preg_match('/\d/', $token)
                || preg_match('/^TKT-/i', $token)
                || ($isDigits && strlen($token) >= 10)) {
                continue;
            }
            // Selain kode itu sendiri, pesan hanya boleh berisi kata pengantar.
            $rest = trim(str_ireplace($token, '', $text), " \t\n\r.,:;!-");
            if ($rest === '' || preg_match('/^(ini\s+)?(kode(nya)?|nomor(nya)?|no|tracking|kode tracking|nomor tracking|ini|sudah|sudah\s+(dikirim|berhasil|kirim)|berhasil)(\s+\S+){0,3}$/iu', $rest)) {
                return Str::upper($token);
            }
        }

        return null;
    }

    /**
     * Ingatkan warga lewat chat ±1 hari setelah dirujuk bila belum ada kode
     * bukti (sekali saja per rujukan).
     *
     * @return int jumlah warga yang diingatkan
     */
    public function remindCitizens(): int
    {
        $due = Referral::query()
            ->whereIn('status', [Referral::STATUS_REFERRED, Referral::STATUS_OPENED])
            ->whereNotNull('conversation_id')
            ->whereNull('citizen_reminded_at')
            ->where('created_at', '<=', now()->subHours(20))
            ->with(['portal', 'conversation', 'assignee'])
            ->get();

        foreach ($due as $referral) {
            $conversation = $referral->conversation;
            if ($conversation === null) {
                continue;
            }
            $label = $this->proofLabel($referral);
            $this->chat->send(
                $conversation,
                "Apakah aduan Anda di {$referral->portal->name} sudah terkirim? Balas pesan ini dengan {$this->lcfirst($label)} yang Anda terima. Bila mengalami kendala, tulis kendalanya di sini.",
                'system',
                null,
                [
                    'kind' => 'minta_bukti',
                    'portal' => $referral->portal->card(),
                    'rujukan' => [
                        'kode' => $referral->code,
                        'url' => $referral->publicUrl(),
                        'pendamping' => $referral->assignee ? Str::before($referral->assignee->name, ' ') : null,
                    ],
                ],
            );
            $referral->forceFill(['citizen_reminded_at' => now()])->save();
            $this->log($referral, 'sistem', 'pengingat_warga');
        }

        return $due->count();
    }

    /**
     * Warga mengalami kendala. Percakapannya dialihkan ke petugas penanggung
     * jawab agar bisa langsung dibantu lewat chat.
     */
    /** @return list<ChatMessage> pesan sistem yang dikirim ke chat warga */
    public function requestHelp(Referral $referral, string $message, ?string $contact = null): array
    {
        if (! $referral->isOpen()) {
            return [];
        }

        $sent = [];

        $referral->forceFill([
            'status' => Referral::STATUS_HELP,
            'contact' => filled($contact) ? $contact : $referral->contact,
        ])->save();
        $this->log($referral, 'warga', 'butuh_bantuan', Str::limit($message, 1000));

        if ($conversation = $referral->conversation) {
            if ($conversation->isClosed()) {
                $conversation->forceFill(['closed_at' => null, 'outcome' => null])->save();
            }
            $conversation->forceFill([
                'handled_by' => ChatConversation::HANDLED_STAFF,
                'assigned_to' => $referral->assigned_to,
                'handoff_at' => now(),
                'handoff_reason' => 'rujukan',
                'ai_summary' => "Kendala rujukan {$referral->code} ke {$referral->portal->name}: ".Str::limit($message, 300),
            ])->save();
            $sent[] = $this->chat->send($conversation, 'Kendala Anda sudah kami terima. Petugas penanggung jawab akan membantu di percakapan ini.', 'system', null, [
                'kind' => 'diteruskan',
                'referensi' => $referral->code,
            ]);
            $this->chat->notifyStaff($conversation);
        }

        if ($referral->assignee) {
            $this->notify($referral, $referral->assignee, 'Warga butuh bantuan', "{$referral->citizenName()} mengalami kendala di {$referral->portal->name}: ".Str::limit($message, 120));
        }

        return $sent;
    }

    /**
     * Kirim kartu rujukan ke chat: penjelasan formulir portal, data yang
     * perlu diisi warga dulu sesuai jenis laporan, lalu tautan portalnya.
     */
    public function sendCard(Referral $referral, ChatConversation $conversation, ?string $note = null): ChatMessage
    {
        $portal = $referral->portal;
        $type = $portal->reportType($referral->report_type);
        $companion = $referral->assignee ? Str::before($referral->assignee->name, ' ') : null;
        $ticket = $referral->ticket;

        $message = $this->chat->send(
            $conversation,
            ($ticket ? "Laporan Anda (tiket {$ticket->ticket_no}) perlu diisi juga" : 'Laporan Anda perlu diisi').' di '.$portal->name
                .($type ? " sebagai \"{$type['nama']}\"" : '').'. '
                .($type && $type['kolom'] !== [] ? 'Lengkapi data di bawah dulu, lalu lanjut ke portalnya. ' : 'Ikuti langkah di bawah, lalu lanjut ke portalnya. ')
                .($companion ? "{$companion} mendampingi Anda sampai selesai." : 'Petugas mendampingi Anda sampai selesai.')
                .(filled($note) ? "\n\nCatatan petugas: ".trim((string) $note) : ''),
            'system',
            null,
            [
                'kind' => 'rujukan',
                'portal' => $portal->card(),
                'rujukan' => ['kode' => $referral->code, 'url' => $referral->publicUrl(), 'pendamping' => $companion],
                'isian' => [
                    'jenis' => $type['nama'] ?? null,
                    'langkah' => $portal->stepList(),
                    'siapkan' => $portal->prepareList(),
                    'kolom' => array_map(fn (array $k) => $k + ['awal' => $this->prefill($k['label'], $ticket)], $type['kolom'] ?? []),
                    'status' => ($type['kolom'] ?? []) === [] ? 'tanpa_isian' : 'menunggu',
                    'jawaban' => [],
                ],
            ],
        );
        $this->chat->awaitCitizen($conversation);

        return $message;
    }

    /** Data yang sudah kita ketahui tidak perlu diketik ulang warga. */
    private function prefill(string $label, ?Ticket $ticket): ?string
    {
        if ($ticket === null) {
            return null;
        }
        $label = mb_strtolower($label);

        return match (true) {
            str_contains($label, 'nama') => $ticket->reporter_name,
            str_contains($label, 'hp') => $ticket->reporter_phone,
            str_contains($label, 'surel') => $ticket->reporter_email,
            str_contains($label, 'provinsi') => $ticket->wilayahLabel(),
            default => null,
        } ?: null;
    }

    /**
     * Warga melengkapi data di kartu rujukan. Jawabannya masuk ke ringkasan
     * rujukan (untuk disalin ke formulir portal) dan ke chat petugas.
     *
     * @param  array<int|string, mixed>  $answers  indeks kolom => isian
     */
    public function answerCard(Referral $referral, ChatConversation $conversation, ChatMessage $card, array $answers, string $senderType, ?int $senderId): ChatMessage
    {
        $meta = $card->meta ?? [];
        $rows = [];
        foreach (array_values($meta['isian']['kolom'] ?? []) as $i => $field) {
            $value = trim((string) ($answers[$i] ?? ''));
            if ($value !== '') {
                // NIK tidak diminta di chat; bila tetap ditulis, simpan tersamar.
                $rows[] = ['label' => $field['label'], 'nilai' => (string) preg_replace_callback('/(?<!\d)\d{16}(?!\d)/', fn (array $m) => ChatService::maskNik($m[0]), $value)];
            }
        }
        $meta['isian']['jawaban'] = $rows;
        $meta['isian']['status'] = 'terisi';
        $card->forceFill(['meta' => $meta])->save();

        $text = implode("\n", array_map(fn (array $r) => "{$r['label']}: {$r['nilai']}", $rows));
        $base = Str::before((string) $referral->summary, "\n\nData dari warga:");
        $referral->forceFill(['summary' => Str::limit(trim($base."\n\nData dari warga:\n".$text), self::SUMMARY_LIMIT)])->save();
        $this->log($referral, 'warga', 'isian', count($rows).' data dilengkapi lewat chat.');

        $reply = $this->chat->send($conversation, "Data untuk {$referral->portal->name}:\n{$text}", $senderType, $senderId, ['kind' => 'jawaban_isian']);
        // Setelah ini giliran warga lagi: melapor di portal lalu mengirim kodenya.
        $this->chat->awaitCitizen($conversation);

        return $reply;
    }

    /** Tiket selesai/ditolak: rujukannya yang masih terbuka ikut ditutup. */
    public function closeWithTicket(Ticket $ticket, ?User $by): void
    {
        Referral::query()->open()->where('ticket_id', $ticket->id)->get()
            ->each(fn (Referral $r) => $this->closeQuietly($r, $by, "Tiket {$ticket->ticket_no} ditutup: {$ticket->status?->label()}."));
    }

    /** Tutup semua rujukan terbuka percakapan ini (diganti tiket baru, atau warga tidak membalas). */
    public function closeForConversation(ChatConversation $conversation, ?User $by, string $reason): void
    {
        Referral::query()->open()->where('conversation_id', $conversation->id)->get()
            ->each(fn (Referral $r) => $this->closeQuietly($r, $by, $reason));
    }

    private function closeQuietly(Referral $referral, ?User $by, string $reason): void
    {
        $referral->forceFill([
            'status' => Referral::STATUS_CLOSED,
            'closed_at' => now(),
            'closed_by' => $by?->id,
            'close_reason' => Str::limit($reason, 1000),
        ])->save();
        $this->log($referral, $by ? 'petugas' : 'sistem', 'ditutup', $reason, $by);
    }

    /** Penanggung jawab tiket menjadi pendamping rujukannya. */
    public function followTicket(Ticket $ticket, User $to): void
    {
        Referral::query()->open()->where('ticket_id', $ticket->id)->where(fn ($q) => $q->whereNull('assigned_to')->orWhere('assigned_to', '!=', $to->id))->get()
            ->each(function (Referral $r) use ($to, $ticket): void {
                $r->forceFill(['assigned_to' => $to->id])->save();
                $this->log($r, 'sistem', 'ditugaskan', "Penanggung jawab: {$to->name} (penangan tiket {$ticket->ticket_no}).");
            });
    }

    /** Rujukan terbuka untuk percakapan & portal ini (mencegah rujukan ganda). */
    public function openFor(ChatConversation $conversation, Portal $portal): ?Referral
    {
        return Referral::query()->open()->where('conversation_id', $conversation->id)->where('portal_id', $portal->id)->latest('id')->first();
    }

    /** Catatan tindak lanjut petugas (mis. "sudah dihubungi via WA"). Memperpanjang batas. */
    public function note(Referral $referral, User $by, string $note): void
    {
        $referral->forceFill(['follow_up_due_at' => $this->dueFrom(now())])->save();
        $this->log($referral, 'petugas', 'catatan', Str::limit($note, 1000), $by);
    }

    /** Pesan ke warga lewat percakapan asal (bila ada). */
    public function message(Referral $referral, User $by, string $body): bool
    {
        $conversation = $referral->conversation;
        if ($conversation === null) {
            return false;
        }

        if ($conversation->isClosed()) {
            $conversation->forceFill(['closed_at' => null, 'outcome' => null])->save();
        }
        $this->chat->takeOver($conversation, $by->id);
        $this->chat->send($conversation, $body, 'admin', $by->id);

        // Kendala warga sudah dibalas: kembali menunggu warga (keluar dari
        // "Perlu tindakan") sampai batas tindak lanjut berikutnya.
        $status = $referral->status === Referral::STATUS_HELP
            ? ($referral->opened_at ? Referral::STATUS_OPENED : Referral::STATUS_REFERRED)
            : $referral->status;
        $referral->forceFill(['status' => $status, 'follow_up_due_at' => $this->dueFrom(now())])->save();
        $this->log($referral, 'petugas', 'pesan', Str::limit($body, 1000), $by);

        return true;
    }

    /**
     * Alihkan penanggung jawab. Percakapan chat warga yang masih dipegang
     * penanggung jawab lama (atau belum dipegang siapa pun) ikut dialihkan,
     * agar balasan warga sampai ke penanggung jawab baru.
     */
    public function reassign(Referral $referral, User $by, User $to): void
    {
        $from = $referral->assigned_to;
        $referral->forceFill(['assigned_to' => $to->id])->save();
        $this->log($referral, 'petugas', 'dialihkan', "Dari {$by->name} ke {$to->name}.", $by);

        $conversation = $referral->conversation;
        if ($conversation !== null && ! $conversation->isClosed() && ! $conversation->isWithAssistant()
            && ($conversation->assigned_to === null || $conversation->assigned_to === $from)) {
            $conversation->forceFill(['assigned_to' => $to->id])->save();
        }

        if ($to->id !== $by->id) {
            $this->notify($referral, $to, 'Rujukan dialihkan ke Anda', "{$by->name} mengalihkan rujukan {$referral->code} ({$referral->portal->name}).");
        }
    }

    public function fail(Referral $referral, User $by, string $reason): void
    {
        $referral->forceFill([
            'status' => Referral::STATUS_FAILED,
            'closed_at' => now(),
            'closed_by' => $by->id,
            'close_reason' => Str::limit($reason, 1000),
        ])->save();
        $this->log($referral, 'petugas', 'gagal', $reason, $by);
    }

    /**
     * Ingatkan penanggung jawab atas rujukan yang lewat batas (sekali per hari).
     *
     * @return int jumlah rujukan yang diingatkan
     */
    public function remindOverdue(): int
    {
        $overdue = Referral::query()->needsAction()
            ->with(['assignee', 'portal'])
            ->where(fn ($q) => $q->whereNull('reminded_at')->orWhere('reminded_at', '<', now()->startOfDay()))
            ->get();

        foreach ($overdue->groupBy('assigned_to') as $items) {
            $assignee = $items->first()->assignee;
            foreach ($items as $referral) {
                $referral->forceFill(['reminded_at' => now()])->save();
                $this->log($referral, 'sistem', 'pengingat', 'Belum ada bukti dari portal tujuan.');
            }
            if ($assignee) {
                $this->notify($items->first(), $assignee, 'Rujukan perlu tindak lanjut', $items->count().' rujukan Anda belum ada kabar berhasil. Hubungi warga atau catat tindak lanjutnya.', '/admin/rujukan');
            }
        }

        return $overdue->count();
    }

    /**
     * Pendamping untuk rujukan dari asisten: petugas layanan dulu, lalu admin
     * lain yang punya fitur Rujukan, dan Super Admin hanya bila tidak ada yang
     * lain. Di tiap kelompok dipilih yang rujukan terbukanya paling sedikit.
     */
    public function leastLoadedAdmin(): ?User
    {
        return User::query()
            ->where('is_active', true)
            ->whereIn('role', UserRole::adminValues())
            ->with('workUnit')
            ->withCount(['assignedReferrals as open_count' => fn ($q) => $q->open()])
            ->orderBy('open_count')
            ->orderBy('id')
            ->get()
            ->filter(fn (User $u) => $u->canFeature(Feature::Rujukan))
            ->sortBy(fn (User $u) => $this->companionRank($u)) // stabil: urutan beban tetap terjaga
            ->first();
    }

    /** 0 = petugas layanan (Pesan Masuk + Rujukan: Kelola), 1 = admin lain, 2 = Super Admin. */
    private function companionRank(User $user): int
    {
        return match (true) {
            $user->isSuperAdmin() => 2,
            $user->canFeature(Feature::PesanMasuk, Level::Kelola) && $user->canFeature(Feature::Rujukan, Level::Kelola) => 0,
            default => 1,
        };
    }

    public function proofLabel(Referral $referral): string
    {
        return $referral->portal->proof_label ?: 'Nomor bukti';
    }

    /** Batas tindak lanjut: N hari kerja (Senin–Jumat) dari waktu tertentu. */
    public function dueFrom(Carbon $from): Carbon
    {
        return $from->copy()->addWeekdays(self::FOLLOW_UP_WORKDAYS);
    }

    private function tellCitizen(Referral $referral, string $body): ?ChatMessage
    {
        $conversation = $referral->conversation;

        return $conversation ? $this->chat->send($conversation, $body, 'system', null, ['kind' => 'info', 'referensi' => $referral->code]) : null;
    }

    private function lcfirst(string $text): string
    {
        return mb_strtolower(mb_substr($text, 0, 1)).mb_substr($text, 1);
    }

    private function log(Referral $referral, string $actor, string $type, ?string $note = null, ?User $by = null): void
    {
        ReferralEvent::create([
            'referral_id' => $referral->id,
            'user_id' => $by?->id,
            'actor' => $actor,
            'type' => $type,
            'note' => $note,
        ]);
    }

    private function notify(Referral $referral, User $to, string $title, string $body, ?string $url = null): void
    {
        $this->notifications->notify([
            'event' => 'rujukan',
            'nomor' => $referral->code,
            'subject' => "[Contact Center] {$title} — {$referral->code}",
            'title' => $title,
            'body' => $body,
            'message' => $body,
            'cta_url' => $url ?? '/admin/rujukan?rujukan='.$referral->code,
            'cta_label' => 'Buka rujukan',
            'meta' => [
                'Portal' => $referral->portal?->name ?? '-',
                'Status' => $referral->label(),
            ],
        ], $to);
    }

    private function newCode(): string
    {
        do {
            $suffix = '';
            for ($i = 0; $i < 4; $i++) {
                $suffix .= self::CODE_ALPHABET[random_int(0, strlen(self::CODE_ALPHABET) - 1)];
            }
            $code = 'RJK-'.Carbon::now('Asia/Jakarta')->format('ymd').'-'.$suffix;
        } while (Referral::query()->where('code', $code)->exists());

        return $code;
    }
}
