<?php

namespace App\Console\Commands;

use App\Models\Setting;
use App\Models\Ticket;
use App\Services\NotificationService;
use App\Support\TicketFilters;
use Illuminate\Console\Command;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;

/**
 * Pemeriksaan EWS (Early Warning System) — tiket publik yang melewati SLA
 * dan belum selesai, plus tiket yang mendekati tenggat. Dijadwalkan tiap jam
 * pada hari kerja; diaktifkan lewat pengaturan
 * `ews_enabled` (PRD FR-06 / TECH-SPEC §11.2).
 *
 * D-07:
 * - setiap tiket hanya diperingatkan SEKALI per pelanggaran (kolom
 *   `ews_notified_at`; direset bila tiket dibuka kembali);
 * - setiap admin menerima SATU ringkasan (digest) berisi tiket yang menjadi
 *   wewenangnya, bukan satu notifikasi per tiket;
 * - default `ews_enabled` = aktif, sama dengan tampilan halaman Pengaturan.
 */
class EwsCheckCommand extends Command
{
    protected $signature = 'sigap:ews-check';

    protected $description = 'Periksa tiket yang melewati SLA dan kirim peringatan EWS';

    /** Batas jumlah tiket yang dirinci dalam satu ringkasan. */
    private const DIGEST_LIMIT = 20;

    public function __construct(private readonly NotificationService $notifications)
    {
        parent::__construct();
    }

    /** Pengaturan: berapa jam sebelum tenggat peringatan dini dikirim (0 = mati). */
    public const SETTING_WARNING_HOURS = 'ews_warning_hours';

    public const DEFAULT_WARNING_HOURS = 24;

    public static function warningHours(): int
    {
        return max(0, min(168, (int) Setting::get(self::SETTING_WARNING_HOURS, self::DEFAULT_WARNING_HOURS)));
    }

    public function handle(): int
    {
        if (! Setting::get('ews_enabled', true)) {
            $this->line('EWS dinonaktifkan pada pengaturan — dilewati.');

            return self::SUCCESS;
        }

        // Tiket internal ikut dipantau; penerimanya hanya super admin
        // (NotificationService::recipientsFor).
        $running = fn () => Ticket::query()
            ->whereIn('status', TicketFilters::slaRunningStatuses())
            ->whereNotNull('sla_due_at')
            ->whereNull('ews_notified_at');

        $overdue = $running()->where('sla_due_at', '<', now())->orderBy('sla_due_at')->get();

        // Rapat 16 Des 2026: peringatan SEBELUM tenggat habis, sekali per tiket.
        $hours = self::warningHours();
        $soon = $hours > 0
            ? $running()->whereNull('sla_warned_at')
                ->whereBetween('sla_due_at', [now(), now()->addHours($hours)])
                ->orderBy('sla_due_at')->get()
            : collect();

        if ($overdue->isEmpty() && $soon->isEmpty()) {
            $this->info('Tidak ada tiket melewati SLA atau mendekati tenggat.');

            return self::SUCCESS;
        }

        // Kelompokkan tiket per admin penerima (super admin + admin kawasan).
        $digests = [];
        foreach (['lewat' => $overdue, 'segera' => $soon] as $kind => $tickets) {
            foreach ($tickets as $ticket) {
                foreach ($this->notifications->recipientsFor($ticket) as $admin) {
                    $digests[$admin->id] ??= ['user' => $admin, 'lewat' => collect(), 'segera' => collect()];
                    $digests[$admin->id][$kind]->push($ticket);
                }
            }
        }

        foreach ($digests as $digest) {
            try {
                $this->notifications->notify($this->digestPayload($digest['lewat'], $digest['segera'], $hours), $digest['user']);
            } catch (\Throwable $e) {
                Log::warning('EWS gagal dikirim', ['user' => $digest['user']->id, 'error' => $e->getMessage()]);
            }
        }

        if ($overdue->isNotEmpty()) {
            Ticket::query()->whereKey($overdue->modelKeys())->update(['ews_notified_at' => now()]);
        }
        if ($soon->isNotEmpty()) {
            Ticket::query()->whereKey($soon->modelKeys())->update(['sla_warned_at' => now()]);
        }

        $this->warn("{$overdue->count()} tiket melewati SLA, {$soon->count()} tiket mendekati tenggat — ringkasan dikirim ke ".count($digests).' admin.');

        return self::SUCCESS;
    }

    /**
     * @param  Collection<int, Ticket>  $overdue
     * @param  Collection<int, Ticket>  $soon
     * @return array<string, mixed>
     */
    private function digestPayload(Collection $overdue, Collection $soon, int $hours): array
    {
        $rows = [];
        $lines = collect();

        foreach ($overdue->take(self::DIGEST_LIMIT) as $t) {
            $late = now()->locale('id')->diffForHumans($t->sla_due_at, true);
            $lines->push("• {$t->ticket_no} — {$t->title} (terlambat {$late})");
            $rows[] = ['nomor' => $t->ticket_no, 'judul' => (string) $t->title, 'ket' => "Terlambat {$late}", 'lewat' => true];
        }
        foreach ($soon->take(self::DIGEST_LIMIT) as $t) {
            $left = now()->locale('id')->diffForHumans($t->sla_due_at, true);
            $lines->push("• {$t->ticket_no} — {$t->title} (sisa {$left})");
            $rows[] = ['nomor' => $t->ticket_no, 'judul' => (string) $t->title, 'ket' => "Sisa {$left}", 'lewat' => false];
        }

        $extra = max(0, $overdue->count() - self::DIGEST_LIMIT) + max(0, $soon->count() - self::DIGEST_LIMIT);
        if ($extra > 0) {
            $lines->push("… dan {$extra} tiket lainnya.");
        }

        $parts = array_filter([
            $overdue->isNotEmpty() ? "{$overdue->count()} tiket melewati tenggat SLA" : null,
            $soon->isNotEmpty() ? "{$soon->count()} tiket akan lewat tenggat dalam {$hours} jam" : null,
        ]);
        $summary = ucfirst(implode(' dan ', $parts)).'. Segera tindak lanjuti atau perbarui statusnya.';
        $one = $overdue->count() + $soon->count() === 1 ? ($overdue->first() ?? $soon->first()) : null;

        return [
            'event' => $overdue->isNotEmpty() ? 'ews' : 'ews_segera',
            'nomor' => $one?->ticket_no,
            'tickets' => $overdue->concat($soon)->pluck('ticket_no')->all(),
            'message' => $summary,
            'subject' => $overdue->isNotEmpty()
                ? "[Contact Center] Peringatan SLA — {$overdue->count()} tiket lewat tenggat"
                : "[Contact Center] Pengingat SLA — {$soon->count()} tiket mendekati tenggat",
            'title' => $overdue->isNotEmpty() ? 'Peringatan tenggat SLA' : 'Tenggat SLA mendekat',
            'body' => $summary."\n".$lines->implode("\n"),
            'ringkasan' => $summary,
            'daftar' => $rows,
            'sisa' => $extra,
            'cta_url' => $one ? '/admin/tiket/'.$one->ticket_no : '/admin/tiket',
            'cta_label' => $one ? 'Buka tiket' : 'Buka daftar tiket',
        ];
    }
}
