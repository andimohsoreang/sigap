<?php

namespace App\Services;

use App\Enums\TicketImpact;
use App\Enums\TicketStatus;
use App\Enums\TicketVisibility;
use App\Events\TicketChanged;
use App\Models\Category;
use App\Models\Region;
use App\Models\Ticket;
use App\Models\TicketHistory;
use App\Models\TicketReply;
use App\Models\Unit;
use App\Models\User;
use App\Modules\ContactCenter\ChatService;
use App\Modules\WhatsApp\WhatsAppTicket;
use App\Support\Provinces;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

/**
 * Logika bisnis tiket. Dipakai BERSAMA oleh controller Web (Inertia) dan
 * controller Api/V1 (PRD §4.3) — tidak ada logika bisnis di controller.
 */
class TicketService
{
    /** Batas percobaan ulang bila nomor tiket acak bertabrakan. */
    private const NUMBER_ATTEMPTS = 5;

    public function __construct(
        private readonly SlaCalculator $sla,
        private readonly NotificationService $notifications,
        private readonly AttachmentService $attachments,
        private readonly ReporterNotifier $reporters,
    ) {}

    /**
     * Buat tiket baru. Menghitung prioritas & SLA dari dampak (dan kategori),
     * mencatat riwayat awal, dan mengembalikan model.
     *
     * Lampiran dapat dikirim sebagai `attachment` (UploadedFile): file
     * disimpan lalu DIHAPUS kembali bila penyimpanan tiket gagal (A-16).
     *
     * @param  array<string, mixed>  $data
     */
    public function create(array $data): Ticket
    {
        $attachmentPath = $data['attachment_path'] ?? null;
        $storedHere = false;

        if (($data['attachment'] ?? null) instanceof UploadedFile) {
            $attachmentPath = $this->attachments->store($data['attachment']);
            $storedHere = true;
        }

        try {
            $ticket = $this->withUniqueNumber(
                fn (string $number) => DB::transaction(fn () => $this->insert($data, $number, $attachmentPath))
            );
        } catch (\Throwable $e) {
            if ($storedHere) {
                $this->attachments->delete($attachmentPath);
            }

            throw $e;
        }

        // Real-time bersifat best-effort: kegagalan Reverb tidak boleh
        // membatalkan tiket yang sudah tersimpan (PRD D5).
        $this->broadcastTicket($ticket, 'created');
        $this->reporters->ticketCreated($ticket);

        return $ticket;
    }

    /**
     * Ubah status tiket dan catat riwayat. Idempoten jika status sama.
     *
     * A-20: hanya transisi yang diizinkan {@see TicketStatus::allowedTransitions()};
     * baris tiket dikunci (SELECT ... FOR UPDATE) selama transaksi sehingga
     * dua admin yang mengubah bersamaan tidak saling menimpa. `resolved_at`
     * dikosongkan saat tiket keluar dari status Selesai.
     *
     * @throws ValidationException bila transisi tidak diizinkan
     */
    public function changeStatus(Ticket $ticket, TicketStatus $status, ?User $actor = null, ?string $note = null, ?array $pause = null): Ticket
    {
        $changed = DB::transaction(function () use ($ticket, $status, $actor, $note, $pause) {
            /** @var Ticket $locked */
            $locked = Ticket::query()->whereKey($ticket->getKey())->lockForUpdate()->firstOrFail();
            $from = $locked->status;

            if ($from === $status) {
                $ticket->setRawAttributes($locked->getAttributes(), true);

                return false;
            }

            if ($from instanceof TicketStatus && ! $from->canTransitionTo($status)) {
                throw ValidationException::withMessages([
                    'status' => "Perubahan status dari \"{$from->label()}\" ke \"{$status->label()}\" tidak diizinkan.",
                ]);
            }

            // Tiket WhatsApp: percakapan terbaru wajib diimpor sebelum ditutup Selesai.
            if ($status === TicketStatus::Selesai && app(WhatsAppTicket::class)->needsImport($locked)) {
                throw ValidationException::withMessages([
                    'status' => 'Impor dulu chat WhatsApp terbaru dengan warga. Tiket WhatsApp baru bisa diselesaikan setelah percakapannya tercatat.',
                ]);
            }

            $now = Carbon::now();
            $locked->status = $status;

            if ($status === TicketStatus::Ditunda) {
                $reason = trim((string) ($pause['reason'] ?? ''));
                $eta = $pause['eta'] ?? null;
                if ($reason === '' || $eta === null) {
                    throw ValidationException::withMessages([
                        'pause_reason' => 'Tulis alasan penundaan dan perkiraan tanggal dilanjutkan.',
                    ]);
                }
                $locked->paused_at = $now;
                $locked->pause_reason = mb_substr($reason, 0, 500);
                $locked->resume_eta = Carbon::parse($eta, 'Asia/Jakarta')->toDateString();
                $locked->resume_reminded_at = null;
            } elseif ($from === TicketStatus::Ditunda) {
                // Lama penundaan tidak dihitung: tenggat SLA digeser sepanjang itu.
                $seconds = $locked->paused_at ? max(0, (int) $locked->paused_at->diffInSeconds($now, true)) : 0;
                $locked->paused_seconds = (int) $locked->paused_seconds + $seconds;
                if ($locked->sla_due_at !== null && $seconds > 0) {
                    $locked->sla_due_at = $locked->sla_due_at->copy()->addSeconds($seconds);
                }
                $locked->paused_at = null;
                $locked->resume_eta = null;
                $locked->resume_reminded_at = null;
            }

            if ($status !== TicketStatus::Baru && $locked->responded_at === null) {
                $locked->responded_at = $now;
            }

            if ($status === TicketStatus::Selesai) {
                $locked->resolved_at = $now;
            } elseif ($from === TicketStatus::Selesai) {
                $locked->resolved_at = null;

                // Membuka kembali tiket yang diminta tinjau ulang = permintaannya sudah ditangani.
                if ($locked->needsReview()) {
                    $locked->reviewed_at = $now;
                    $locked->reviewed_by = $actor?->id;
                }
            }

            $reopened = $from instanceof TicketStatus && ! $from->isOpen() && $status->isOpen();

            // Tiket dibuka kembali: pelanggaran SLA berikutnya diberi EWS lagi.
            if ($reopened) {
                $locked->ews_notified_at = null;
                $locked->sla_warned_at = null;

                // Tiket duplikat yang dibuka kembali diproses sendiri lagi.
                if ($locked->duplicate_of_id !== null) {
                    $locked->duplicate_of_id = null;
                    $locked->duplicate_linked_at = null;
                    $locked->duplicate_linked_by = null;
                }
            }

            // Tiket publik: penanggung jawab hanya dari petugas unit yang menerima
            // disposisi, sehingga petugas layanan yang memverifikasi lebih dulu tidak
            // tercatat sebagai Petugas. Tiket internal tanpa disposisi tetap
            // dipegang petugas yang pertama menanganinya.
            if ($actor !== null && $locked->is_internal && $locked->assignee_id === null && $locked->unit_id === null) {
                $locked->assignee_id = $actor->id;
            }

            $locked->save();

            if (! $status->isOpen()) {
                DispositionService::closeActive($locked, $actor);
            } elseif ($reopened) {
                // Unit yang menangani sebelum ditutup kembali memegang tiketnya.
                DispositionService::reopenLast($locked);
            }

            $pauseNote = $status === TicketStatus::Ditunda
                ? 'Alasan: '.rtrim($locked->pause_reason, '.!? ').'. Perkiraan dilanjutkan '.$locked->resume_eta->locale('id')->translatedFormat('j F Y').'.'
                : null;

            TicketHistory::create([
                'ticket_id' => $locked->id,
                'from_status' => $from instanceof TicketStatus ? $from->value : $from,
                'to_status' => $status->value,
                'actor_id' => $actor?->id,
                'note' => trim(implode(' ', array_filter([$pauseNote, $note]))) ?: null,
            ]);

            // Pelapor perlu tahu kenapa tiketnya berhenti sementara.
            if ($status === TicketStatus::Ditunda) {
                TicketReply::create([
                    'ticket_id' => $locked->id,
                    'author_id' => $actor?->id,
                    'body' => 'Penanganan pengaduan Anda ditunda sementara. '.$pauseNote,
                    'is_public' => true,
                ]);
            }

            // Alasan penolakan ditujukan ke pelapor: disimpan sebagai tanggapan
            // publik agar terlihat di halaman Lacak dan ikut surel status.
            if ($status === TicketStatus::Ditolak && filled($note)) {
                TicketReply::create([
                    'ticket_id' => $locked->id,
                    'author_id' => $actor?->id,
                    'body' => trim($note),
                    'is_public' => true,
                ]);
            }

            $ticket->setRawAttributes($locked->getAttributes(), true);

            return true;
        });

        if ($changed) {
            // Catatan status bersifat internal: notifikasi petugas hanya memuat status barunya.
            $this->broadcastTicket($ticket, 'status', "Status diubah menjadi {$status->label()}.");
            // Pelapor menerima status baru; alasan hanya untuk penolakan.
            $this->reporters->statusChanged($ticket, match (true) {
                $status === TicketStatus::Ditolak && filled($note) => trim($note),
                $status === TicketStatus::Ditunda => $ticket->pause_reason,
                default => null,
            });

            if ($ticket->status === TicketStatus::Selesai) {
                try {
                    app(ChatService::class)->inviteSurvey($ticket);
                } catch (\Throwable $e) {
                    Log::warning('Ajakan survei di chat gagal: '.$e->getMessage());
                }
            }

            // Percakapan dan rujukan mengikuti tiketnya: ditutup atau dibuka lagi bersama.
            try {
                $link = app(TicketConversationService::class);
                $ticket->status->isOpen()
                    ? $link->ticketReopened($ticket)
                    : $link->ticketClosed($ticket, $actor, $status === TicketStatus::Ditolak ? $note : null);
            } catch (\Throwable $e) {
                report($e);
            }
        }

        return $ticket;
    }

    /**
     * Cari tiket untuk pelacakan publik (A-02/A-03).
     *
     * Nomor dinormalisasi (trim + huruf besar). Semua kegagalan hasilnya sama
     * (null = "tidak ditemukan") agar keberadaan tiket tidak bocor.
     *
     * - Tiket internal hanya bila `$allowInternal` DAN kode akses benar
     *   (halaman Lacak, tampilan terbatas). Tanpa kode: tidak pernah.
     * - Tiket `rahasia`: pelapor yang login, admin berwenang (Policy `view`),
     *   atau siapa pun yang memegang kode aksesnya (pelapor tamu).
     * - Nomor format lama `TKT-<n>` untuk tamu wajib disertai kode akses.
     */
    public function findForPublicLookup(?string $ticketNo, ?User $viewer, array $with = [], ?string $accessCode = null, bool $allowInternal = false): ?Ticket
    {
        $ticketNo = Ticket::normalizeNo($ticketNo);

        if (! Ticket::isValidNo($ticketNo)) {
            return null;
        }

        $ticket = Ticket::query()
            ->with($with)
            ->where('ticket_no', $ticketNo)
            ->first();

        if ($ticket === null) {
            return null;
        }

        $codeOk = $ticket->matchesLookupToken($accessCode);

        if ($ticket->is_internal) {
            return $allowInternal && $codeOk ? $ticket : null;
        }

        $canView = $viewer !== null && $viewer->can('view', $ticket);

        if ($ticket->visibility === TicketVisibility::Rahasia && ! $canView && ! $codeOk) {
            return null;
        }

        // Nomor format lama mudah ditebak: tamu/pihak lain wajib menyertakan
        // kode akses. Hasil sama dengan "tidak ditemukan" agar tidak bocor.
        if (Ticket::isLegacyNo($ticketNo) && ! $canView && ! $codeOk) {
            return null;
        }

        return $ticket;
    }

    /** Tambah tanggapan admin/petugas. Tanggapan publik dikirim ke surel pelapor. */
    /**
     * Tautkan tiket sebagai aduan duplikat dari tiket induk, lalu tutup.
     *
     * Duplikat dari duplikat diarahkan ke induk paling atas, dan duplikat milik
     * tiket ini ikut pindah ke induk yang sama. Pelapor diberi tahu lewat
     * alasan penutupan; nomor tiket induk hanya disebut bila pelapornya sama,
     * supaya aduan orang lain tidak terbuka.
     */
    public function linkDuplicate(Ticket $ticket, Ticket $parent, User $actor, ?string $note = null): Ticket
    {
        $root = $parent;
        for ($i = 0; $i < 5 && $root->duplicate_of_id !== null; $i++) {
            $root = Ticket::query()->findOrFail($root->duplicate_of_id);
        }

        if ($root->is($ticket)) {
            throw ValidationException::withMessages(['induk' => 'Tiket tidak bisa ditautkan ke dirinya sendiri.']);
        }
        if ($ticket->duplicate_of_id !== null) {
            throw ValidationException::withMessages(['induk' => 'Tiket ini sudah ditautkan sebagai aduan duplikat.']);
        }
        if (! ($ticket->status instanceof TicketStatus && $ticket->status->isOpen())) {
            throw ValidationException::withMessages(['induk' => 'Hanya tiket yang masih berjalan yang bisa ditautkan.']);
        }
        if ((bool) $ticket->is_internal !== (bool) $root->is_internal) {
            throw ValidationException::withMessages(['induk' => 'Tiket internal dan tiket publik tidak bisa saling ditautkan.']);
        }

        $sameReporter = DuplicateTicketFinder::sameReporter($ticket, $root);
        $public = $sameReporter
            ? "Aduan ini sama dengan aduan Anda sebelumnya, nomor tiket {$root->ticket_no}. Tindak lanjutnya digabung ke tiket tersebut, jadi silakan pantau perkembangannya di nomor itu."
            : 'Aduan ini sama dengan aduan lain yang sudah kami terima dan sedang ditindaklanjuti. Penanganannya digabung agar tidak diproses dua kali. Terima kasih atas laporan Anda.';

        DB::transaction(function () use ($ticket, $root, $actor) {
            $ticket->forceFill([
                'duplicate_of_id' => $root->id,
                'duplicate_linked_at' => now(),
                'duplicate_linked_by' => $actor->id,
            ])->save();

            Ticket::query()->where('duplicate_of_id', $ticket->id)->update(['duplicate_of_id' => $root->id]);
        });

        $this->changeStatus($ticket, TicketStatus::Ditolak, $actor, $public);
        $this->reply($root, "Tiket {$ticket->ticket_no} ditautkan ke tiket ini sebagai aduan duplikat.".(filled($note) ? ' Catatan: '.trim((string) $note) : ''), $actor, false);

        return $ticket;
    }

    /** Lepas tautan duplikat dan buka kembali tiket untuk diverifikasi ulang. */
    public function unlinkDuplicate(Ticket $ticket, User $actor): Ticket
    {
        if ($ticket->duplicate_of_id === null) {
            throw ValidationException::withMessages(['induk' => 'Tiket ini tidak ditautkan sebagai aduan duplikat.']);
        }

        $parent = $ticket->duplicateOf;
        $ticket->forceFill(['duplicate_of_id' => null, 'duplicate_linked_at' => null, 'duplicate_linked_by' => null])->save();

        if ($ticket->status === TicketStatus::Ditolak) {
            $this->changeStatus($ticket, TicketStatus::Verifikasi, $actor, 'Tautan aduan duplikat dilepas.');
        }
        if ($parent) {
            $this->reply($parent, "Tautan duplikat tiket {$ticket->ticket_no} dilepas.", $actor, false);
        }

        return $ticket;
    }

    public function reply(Ticket $ticket, string $body, ?User $author = null, bool $isPublic = true): TicketReply
    {
        $reply = DB::transaction(function () use ($ticket, $body, $author, $isPublic) {
            $reply = TicketReply::create([
                'ticket_id' => $ticket->id,
                'author_id' => $author?->id,
                'body' => $body,
                'is_public' => $isPublic,
            ]);

            $ticket->touch();

            return $reply;
        });

        $this->reporters->replied($ticket, $reply);

        return $reply;
    }

    /**
     * Hapus tiket oleh pelapor (A-03): soft delete sehingga nomor tiket
     * tidak pernah dipakai ulang; file lampiran dihapus dari disk.
     */
    public function deleteByReporter(Ticket $ticket, User $actor): void
    {
        $path = $ticket->attachment_path;

        DB::transaction(function () use ($ticket, $actor) {
            TicketHistory::create([
                'ticket_id' => $ticket->id,
                'from_status' => $ticket->status?->value,
                'to_status' => $ticket->status?->value ?? TicketStatus::Baru->value,
                'actor_id' => $actor->id,
                'note' => 'Tiket dihapus oleh pelapor.',
            ]);

            $ticket->attachment_path = null;
            $ticket->save();
            $ticket->delete();
        });

        $this->attachments->delete($path);
    }

    /**
     * Siarkan perubahan tiket & kirim notifikasi (best-effort) ke admin yang
     * berwenang atas tiket (A-06).
     *
     * Reverb (in-app, PRD D5) dan email (D10) tidak boleh membatalkan transaksi
     * yang sudah tersimpan, jadi kegagalan keduanya hanya dicatat.
     */
    private function broadcastTicket(Ticket $ticket, string $event, ?string $message = null): void
    {
        try {
            // Tiket baru masuk ke petugas layanan dulu; merekalah yang mendisposisikan.
            $recipients = $event === 'created'
                ? $this->notifications->intakeRecipientsFor($ticket)
                : $this->notifications->recipientsFor($ticket);
        } catch (\Throwable $e) {
            Log::warning('Penerima notifikasi tiket gagal ditentukan: '.$e->getMessage());

            return;
        }

        try {
            TicketChanged::dispatch($ticket, $event, $recipients->pluck('id')->all());
        } catch (\Throwable $e) {
            Log::warning('Broadcast tiket gagal: '.$e->getMessage());
        }

        try {
            $this->notifications->notify(
                $this->notifications->ticketPayload($ticket, $event, (string) $message),
                $recipients,
            );
        } catch (\Throwable $e) {
            Log::warning('Notifikasi tiket gagal: '.$e->getMessage());
        }
    }

    /**
     * Unit Kerja master yang namanya sama persis dengan isian pelapor internal.
     * Nama yang tidak ada di master (mis. "Lainnya", nama lama) tetap disimpan
     * sebagai teks saja; tidak ditebak.
     */
    private function unitIdByName(?string $name): ?int
    {
        $name = trim((string) $name);

        return $name === '' ? null : Unit::query()->active()->where('name', $name)->value('id');
    }

    /** @param array<string, mixed> $data */
    private function insert(array $data, string $number, ?string $attachmentPath): Ticket
    {
        $impact = $data['impact'] instanceof TicketImpact
            ? $data['impact']
            : TicketImpact::from((string) $data['impact']);

        $now = Carbon::now();
        $isInternal = (bool) ($data['is_internal'] ?? false);
        $categoryId = $data['category_id'] ?? null;
        $categoryDays = $categoryId !== null
            ? Category::query()->whereKey($categoryId)->value('sla_days')
            : null;

        // Wilayah pengaduan = provinsi yang dipilih pelapor; data lama yang masih
        // memakai kawasan memakai provinsi kawasan itu.
        $regionId = $isInternal ? null : ($data['region_id'] ?? null);
        $province = $isInternal ? null : (Provinces::normalize($data['province'] ?? null)
            ?? ($regionId !== null ? Provinces::normalize(Region::query()->whereKey($regionId)->value('province')) : null));

        // Tiket dari Pesan Masuk sudah diperiksa petugas, jadi langsung Diverifikasi/Diproses.
        $status = $data['status'] ?? TicketStatus::Baru;

        $ticket = new Ticket;

        $ticket->fill([
            'ticket_no' => $number,
            'title' => $data['title'],
            'description' => $data['description'],
            'status' => $status,
            'priority' => $this->sla->priorityFor($impact),
            'impact' => $impact,
            'visibility' => $data['visibility'] ?? 'publik',
            'latitude' => $data['latitude'] ?? null,
            'longitude' => $data['longitude'] ?? null,
            'attachment_path' => $attachmentPath,
            'is_internal' => $isInternal,
            'category_id' => $categoryId,
            'region_id' => $regionId,
            'province' => $province,
            'channel_id' => $data['channel_id'] ?? null,
            'assignee_id' => $data['assignee_id'] ?? null,
            'reporter_id' => $data['reporter_id'] ?? null,
            'reporter_name' => $data['reporter_name'] ?? null,
            'reporter_nik' => $data['reporter_nik'] ?? null,
            'reporter_email' => $data['reporter_email'] ?? null,
            'reporter_phone' => $data['reporter_phone'] ?? null,
            'reporter_nip' => $data['reporter_nip'] ?? null,
            'reporter_unit' => $data['reporter_unit'] ?? null,
            'reporter_unit_id' => $data['reporter_unit_id'] ?? $this->unitIdByName($data['reporter_unit'] ?? null),
            'location' => $data['location'] ?? null,
            'source' => $data['source'] ?? null,
            'source_url' => $data['source_url'] ?? null,
            'external_ref' => $data['external_ref'] ?? null,
            'received_by' => $data['received_by'] ?? null,
            // D-06: SLA berlaku untuk tiket publik MAUPUN internal; tenggat
            // memakai nilai yang lebih ketat antara dampak & kategori.
            'sla_due_at' => $this->sla->dueAt($impact, $now, $categoryDays !== null ? (int) $categoryDays : null),
        ]);

        if ($status !== TicketStatus::Baru) {
            $ticket->responded_at = $now;
        }
        $ticket->created_at = $now;
        $ticket->updated_at = $now;
        $ticket->save();

        TicketHistory::create([
            'ticket_id' => $ticket->id,
            'from_status' => null,
            'to_status' => TicketStatus::Baru->value,
            'actor_id' => $data['actor_id'] ?? null,
            // Input Manual mengirim catatannya sendiri ("Dicatat oleh ... dari ...").
            'note' => $data['history_note'] ?? ($isInternal ? 'Laporan internal dibuat.' : 'Tiket dibuat oleh pelapor.'),
        ]);
        if ($status !== TicketStatus::Baru) {
            TicketHistory::create([
                'ticket_id' => $ticket->id,
                'from_status' => TicketStatus::Baru->value,
                'to_status' => $status->value,
                'actor_id' => $data['actor_id'] ?? null,
                'note' => $data['status_note'] ?? null,
            ]);
        }

        return $ticket;
    }

    /**
     * Jalankan $callback dengan nomor tiket baru; ulangi dengan nomor lain
     * bila terjadi tabrakan constraint unik.
     *
     * @template T
     *
     * @param  callable(string): T  $callback
     * @return T
     */
    private function withUniqueNumber(callable $callback): mixed
    {
        for ($attempt = 1; ; $attempt++) {
            $number = $this->nextTicketNo();

            if ($attempt < self::NUMBER_ATTEMPTS
                && Ticket::withTrashed()->where('ticket_no', $number)->exists()) {
                continue;
            }

            try {
                return $callback($number);
            } catch (UniqueConstraintViolationException $e) {
                if ($attempt >= self::NUMBER_ATTEMPTS) {
                    throw $e;
                }
            }
        }
    }

    /**
     * Nomor tiket A-03: `TKT-YYMMDD-XXXXXX` — tanggal pembuatan (WIB) + 6
     * karakter acak kriptografis dari alfabet tanpa karakter ambigu. Tidak
     * berurutan sehingga tidak dapat ditebak/di-enumerasi, dan tidak lagi
     * memakai MAX(id)+1 (rawan balapan & gagal di PostgreSQL).
     */
    public function nextTicketNo(): string
    {
        $alphabet = Ticket::NUMBER_ALPHABET;
        $max = strlen($alphabet) - 1;
        $suffix = '';

        for ($i = 0; $i < 6; $i++) {
            $suffix .= $alphabet[random_int(0, $max)];
        }

        return 'TKT-'.Carbon::now('Asia/Jakarta')->format('ymd').'-'.$suffix;
    }
}
