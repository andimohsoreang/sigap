<?php

namespace App\Modules\ContactCenter;

use App\Models\ChatConversation;
use App\Models\Setting;
use App\Models\User;
use App\Modules\Access\Feature;
use App\Modules\Access\FeatureAccess;
use App\Modules\Access\Level;
use App\Services\AuditService;
use App\Services\NotificationService;
use App\Support\TicketFilters;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

/**
 * Serah terima percakapan antarpetugas layanan.
 *
 * Aturannya mengikuti praktik contact center: satu percakapan satu penanggung
 * jawab, pemindahan langsung berlaku dengan catatan internal wajib, tujuan
 * hanya petugas yang "Sedang Melayani", dan petugas yang beristirahat
 * mengalihkan percakapannya supaya tidak ada warga yang menggantung.
 */
class HandoverService
{
    /** Pesan untuk warga saat percakapannya diteruskan. */
    public const CITIZEN_NOTICE = 'Percakapan Anda diteruskan ke petugas lain yang akan melanjutkan. Mohon tunggu sebentar.';

    public function __construct(
        private readonly ChatService $chat,
        private readonly AuditService $audit,
        private readonly NotificationService $notifications,
        private readonly ServiceHours $hours,
    ) {}

    /**
     * Petugas layanan aktif (akses Kelola Pesan Masuk) beserta jumlah percakapan
     * terbuka yang dipegangnya.
     *
     * @return Collection<int, array{id: int, nama: string, melayani: bool, aktif: int}>
     */
    public function staff(): Collection
    {
        $load = ChatConversation::query()
            ->whereNull('closed_at')
            ->whereNotNull('assigned_to')
            ->where('handled_by', ChatConversation::HANDLED_STAFF)
            ->selectRaw('assigned_to, count(*) as n')
            ->groupBy('assigned_to')
            ->pluck('n', 'assigned_to');

        return User::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->get()
            // Akun unit tidak menerima chat baru: petugas layanan yang menangani lebih dulu.
            ->filter(fn (User $u) => $u->isAdmin() && $u->canFeature(Feature::PesanMasuk, Level::Kelola) && FeatureAccess::ticketUnitIds($u) === null)
            ->map(fn (User $u) => [
                'id' => $u->id,
                'nama' => $u->name,
                'melayani' => (bool) $u->is_serving,
                'aktif' => (int) ($load[$u->id] ?? 0),
            ])
            ->values();
    }

    /** Pengaturan: bagi otomatis percakapan baru ke petugas yang Sedang Melayani. */
    public const SETTING_AUTO = 'chat_auto_assign';

    public static function autoAssignEnabled(): bool
    {
        return (bool) Setting::get(self::SETTING_AUTO, true);
    }

    /**
     * Percakapan yang menunggu petugas tanpa penanggung jawab langsung diberikan
     * ke petugas yang Sedang Melayani, ada di panel (aktif 3 menit terakhir),
     * dengan percakapan aktif paling sedikit. Tanpa kandidat, tetap di antrean.
     *
     * @return User|null petugas yang menerima
     */
    public function autoAssign(ChatConversation $conversation, ?int $exclude = null): ?User
    {
        if (! self::autoAssignEnabled() || ! $this->hours->isOpen()) {
            return null;
        }
        if ($conversation->assigned_to !== null || $conversation->isWithAssistant() || $conversation->isClosed()) {
            return null;
        }
        $to = $this->pickCandidate($exclude);
        if ($to === null) {
            return null;
        }

        $assigned = $this->chat->locked($conversation, function (ChatConversation $c) use ($to): bool {
            // Sudah diambil petugas lain, ditutup, atau kembali ke asisten: lewati.
            if ($c->assigned_to !== null || $c->isWithAssistant() || $c->isClosed()) {
                return false;
            }
            $c->forceFill(['assigned_to' => $to->id, 'auto_assigned_at' => now()])->save();

            return true;
        });
        if (! $assigned) {
            return null;
        }
        $conversation->forceFill(['assigned_to' => $to->id, 'auto_assigned_at' => now()]);

        $this->audit->safe('chat.auto_assigned', $conversation, "Percakapan #{$conversation->id} dibagikan otomatis ke {$to->name}.");
        $this->notifyAssigned($conversation, $to, 'Percakapan ini dibagikan otomatis kepada Anda.');

        return $to;
    }

    /** Pengaturan: menit sebelum percakapan yang belum dibalas dipindahkan (0 = mati). */
    public const SETTING_RECLAIM = 'chat_reclaim_minutes';

    public static function reclaimMinutes(): int
    {
        return max(0, (int) Setting::get(self::SETTING_RECLAIM, 5));
    }

    /**
     * Percakapan hasil pembagian otomatis yang belum dibalas petugasnya
     * melewati batas menit dipindahkan ke petugas lain yang memenuhi syarat,
     * atau dikembalikan ke antrean bila tidak ada. Petugas lama diberi tahu.
     *
     * @return int jumlah percakapan yang dipindahkan atau dikembalikan
     */
    public function reclaimUnanswered(): int
    {
        $minutes = self::reclaimMinutes();
        if ($minutes === 0 || ! self::autoAssignEnabled() || ! $this->hours->isOpen()) {
            return 0;
        }

        $due = ChatConversation::query()
            ->whereNull('closed_at')
            ->where('handled_by', ChatConversation::HANDLED_STAFF)
            ->whereNotNull('assigned_to')
            ->where('auto_assigned_at', '<=', now()->subMinutes($minutes))
            ->orderBy('auto_assigned_at')
            ->limit(100)
            ->get();

        $done = 0;
        foreach ($due as $conversation) {
            $from = $conversation->assigned_to;
            $to = $this->pickCandidate($from);

            $moved = $this->chat->locked($conversation, function (ChatConversation $c) use ($from, $to, $minutes): bool {
                // Sudah dibalas, diambil, diteruskan, atau ditutup sejak daftar dibaca.
                if ($c->isClosed() || $c->assigned_to !== $from || $c->auto_assigned_at === null
                    || $c->auto_assigned_at->gt(now()->subMinutes($minutes))) {
                    return false;
                }
                $c->forceFill(['assigned_to' => $to?->id, 'auto_assigned_at' => $to ? now() : null])->save();

                return true;
            });
            if (! $moved) {
                continue;
            }
            $done++;

            $previous = User::find($from);
            $name = $conversation->participantName();
            $this->audit->safe('chat.reclaimed', $conversation, "Percakapan #{$conversation->id} belum dibalas {$previous?->name} dalam {$minutes} menit, "
                .($to ? "dipindahkan ke {$to->name}." : 'dikembalikan ke antrean.'));

            if ($to !== null) {
                $this->notifyAssigned($conversation, $to, "Dipindahkan dari {$previous?->name} karena belum dibalas {$minutes} menit.");
            }
            if ($previous !== null) {
                $body = "Percakapan {$name} belum Anda balas dalam {$minutes} menit, jadi "
                    .($to ? "dipindahkan ke {$to->name}." : 'dikembalikan ke antrean.')
                    .' Bila Anda sedang tidak di depan layar, klik Istirahat supaya tidak menerima percakapan baru.';
                $this->notify($previous, $conversation, 'chat_diambil_kembali', 'Percakapan dipindahkan', $body);
            }
        }

        return $done;
    }

    /**
     * Petugas yang Sedang Melayani, ada di panel (aktif 3 menit terakhir), dan
     * paling sedikit percakapan aktifnya.
     */
    private function pickCandidate(?int $exclude = null): ?User
    {
        $presence = app(StaffPresence::class);
        $candidates = $this->staff()->filter(fn (array $s) => $s['melayani'] && $s['id'] !== $exclude);
        $online = User::query()->whereIn('id', $candidates->pluck('id'))->get()
            ->filter(fn (User $u) => $presence->isOnline($u))->keyBy('id');
        $pick = $candidates->filter(fn (array $s) => $online->has($s['id']))
            ->sortBy([['aktif', 'asc'], ['id', 'asc']])->first();

        return $pick ? $online[$pick['id']] : null;
    }

    private function notifyAssigned(ChatConversation $conversation, User $to, string $why): void
    {
        $name = $conversation->participantName();
        $this->notify($to, $conversation, 'chat_dibagikan', 'Percakapan baru untuk Anda', "{$name} menunggu dibalas. {$why}");
    }

    private function notify(User $to, ChatConversation $conversation, string $event, string $title, string $body): void
    {
        try {
            $this->notifications->notify([
                'event' => $event,
                'nomor' => $conversation->reference ?? "#{$conversation->id}",
                'subject' => "[Contact Center] {$title}: {$conversation->participantName()}",
                'title' => $title,
                'body' => $body,
                'message' => $body,
                'cta_url' => "/admin/chat?tab=semua&conversation={$conversation->id}",
                'cta_label' => 'Buka percakapan',
                'meta' => [],
            ], $to);
        } catch (\Throwable $e) {
            report($e);
        }
    }

    /**
     * Teruskan percakapan ke petugas lain. `$expected` = penanggung jawab yang
     * terlihat di layar; bila sudah berubah, pemindahan ditolak supaya tidak
     * menimpa keputusan rekan.
     */
    public function transfer(ChatConversation $conversation, User $actor, User $to, string $note, ?int $expected): void
    {
        $this->assertTarget($to, $conversation->assigned_to);

        $this->chat->locked($conversation, function (ChatConversation $c) use ($actor, $to, $note, $expected): void {
            if ($c->isClosed()) {
                throw ValidationException::withMessages(['ke' => 'Percakapan sudah ditutup.']);
            }
            if ($c->hasOpenTicket()) {
                throw ValidationException::withMessages(['ke' => 'Percakapan ini sudah jadi tiket. Pindahkan lewat halaman tiketnya.']);
            }
            if ($c->assigned_to !== $expected) {
                $name = $c->assignee()->value('name') ?? 'petugas lain';

                throw ValidationException::withMessages(['ke' => "Percakapan ini baru saja diambil {$name}. Muat ulang lalu coba lagi."]);
            }
            if ($c->assigned_to === $to->id) {
                throw ValidationException::withMessages(['ke' => "{$to->name} sudah menangani percakapan ini."]);
            }
            $this->handOver($c, $actor, $to, $note);
        });

        $this->audit->safe('chat.transferred', $conversation, "Percakapan #{$conversation->id} diteruskan {$actor->name} ke {$to->name}.", ['catatan' => $note]);
    }

    /**
     * Ubah status petugas. Saat beristirahat, percakapan terbuka yang
     * dipegangnya dialihkan: ke rekan tertentu, otomatis ke rekan dengan beban
     * paling sedikit, atau dikembalikan ke antrean bila tidak ada rekan.
     *
     * @param  'otomatis'|'pilih'|'antrean'  $mode
     * @return array{dialihkan: int, antrean: int}
     */
    public function setServing(User $user, bool $serving, string $mode = 'otomatis', ?User $to = null): array
    {
        $user->forceFill(['is_serving' => $serving, 'serving_changed_at' => now()])->save();
        $this->audit->safe($serving ? 'petugas.melayani' : 'petugas.istirahat', $user, $serving ? "{$user->name} kembali melayani." : "{$user->name} beristirahat.");

        if ($serving) {
            return ['dialihkan' => 0, 'antrean' => 0];
        }
        if ($mode === 'pilih') {
            if ($to === null) {
                throw ValidationException::withMessages(['ke' => 'Pilih rekan yang menerima percakapan Anda.']);
            }
            $this->assertTarget($to, $user->id);
        }

        $held = ChatConversation::query()
            ->whereNull('closed_at')
            ->where('assigned_to', $user->id)
            ->where('handled_by', ChatConversation::HANDLED_STAFF)
            // Percakapan bertiket ikut tiketnya, tidak dialihkan di sini.
            ->whereDoesntHave('ticket', fn ($t) => $t->whereIn('status', TicketFilters::openStatuses()))
            ->orderBy('last_message_at')
            ->get();

        // Beban rekan yang sedang melayani, diperbarui setiap kali menerima percakapan.
        $pool = $this->staff()->filter(fn (array $s) => $s['melayani'] && $s['id'] !== $user->id)->keyBy('id');
        $moved = 0;
        $queued = 0;
        $note = "Dialihkan otomatis karena {$user->name} beristirahat.";

        foreach ($held as $conversation) {
            $target = match (true) {
                $mode === 'pilih' => $to,
                $mode === 'otomatis' && $pool->isNotEmpty() => User::find($pool->sortBy('aktif')->first()['id']),
                default => null,
            };

            $done = $this->chat->locked($conversation, function (ChatConversation $c) use ($user, $target, $note): ?bool {
                // Sudah diambil rekan atau ditutup sejak daftar dibaca: lewati.
                if ($c->isClosed() || $c->assigned_to !== $user->id) {
                    return null;
                }
                if ($target === null) {
                    $c->forceFill(['assigned_to' => null, 'auto_assigned_at' => null])->save();

                    return false;
                }
                $this->handOver($c, $user, $target, $note);

                return true;
            });

            if ($done === true) {
                $moved++;
                if ($pool->has($target->id)) {
                    $pool->put($target->id, ['aktif' => $pool[$target->id]['aktif'] + 1] + $pool[$target->id]);
                }
            } elseif ($done === false) {
                $queued++;
            }
        }

        if ($moved + $queued > 0) {
            $this->audit->safe('chat.released_on_break', $user, "{$moved} percakapan {$user->name} dialihkan, {$queued} kembali ke antrean.");
        }

        return ['dialihkan' => $moved, 'antrean' => $queued];
    }

    private function handOver(ChatConversation $c, User $actor, User $to, string $note): void
    {
        $from = $c->assigned_to;
        $c->forceFill([
            'assigned_to' => $to->id,
            'handled_by' => ChatConversation::HANDLED_STAFF,
            'handover_note' => $note,
            'handover_by' => $actor->id,
            'handover_at' => now(),
            'auto_assigned_at' => null,
        ])->save();
        // Pemberitahuan sistem tidak boleh mengatur ulang waktu tunggu warga:
        // pemindahan tidak membuat warga kehilangan urutan antrean.
        $waitingSince = $c->last_message_at;
        $this->chat->send($c, self::CITIZEN_NOTICE, 'system', null, ['kind' => 'diteruskan']);
        $c->forceFill(['last_message_at' => $waitingSince])->save();

        if ($to->id !== $actor->id && $to->id !== $from) {
            $name = $c->participantName();
            $body = "{$actor->name} meneruskan percakapan {$name} kepada Anda. Catatan: {$note}";
            try {
                $this->notifications->notify([
                    'event' => 'chat_diteruskan',
                    'nomor' => $c->reference ?? "#{$c->id}",
                    'subject' => "[Contact Center] Percakapan {$name} diteruskan kepada Anda",
                    'title' => 'Percakapan diteruskan kepada Anda',
                    'body' => $body,
                    'message' => $body,
                    'cta_url' => "/admin/chat?tab=semua&conversation={$c->id}",
                    'cta_label' => 'Buka percakapan',
                    'meta' => [],
                ], $to);
            } catch (\Throwable $e) {
                report($e);
            }
        }
    }

    /** Tujuan harus petugas layanan aktif yang sedang melayani. */
    private function assertTarget(User $to, ?int $currentHolder): void
    {
        if (! $to->is_active || ! $to->isAdmin() || ! $to->canFeature(Feature::PesanMasuk, Level::Kelola)) {
            throw ValidationException::withMessages(['ke' => "{$to->name} tidak punya akses untuk menangani Pesan Masuk."]);
        }
        if (! $to->is_serving) {
            throw ValidationException::withMessages(['ke' => "{$to->name} sedang istirahat. Pilih rekan yang Sedang Melayani."]);
        }
        if ($to->id === $currentHolder && $currentHolder !== null) {
            throw ValidationException::withMessages(['ke' => 'Pilih rekan lain.']);
        }
    }
}
