<?php

namespace App\Services;

use App\Models\Setting;
use App\Models\TicketDisposition;
use App\Models\User;
use App\Modules\Access\FeatureAccess;
use App\Modules\ContactCenter\ServiceHours;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Eskalasi disposisi yang belum diterima unit (rapat 16 Desember 2026:
 * "alur eskalasi tiket perlu dipastikan berjalan").
 *
 * Tahap 1 — disposisi masih "menunggu" setelah N jam: petugas unit diingatkan
 *           dan petugas layanan yang mendisposisikan diberi tahu.
 * Tahap 2 — masih belum diterima N jam setelah tahap 1: Super Admin (atasan)
 *           diberi tahu agar disposisi dialihkan atau unit dihubungi.
 *
 * Hanya berjalan pada jam layanan, sehingga tiket yang didisposisikan Jumat
 * sore tidak langsung naik dua tahap pada Senin pagi.
 */
class DispositionEscalation
{
    public const SETTING_HOURS = 'disposition_escalation_hours';

    public const DEFAULT_HOURS = 4;

    public function __construct(
        private NotificationService $notifications,
        private AuditService $audit,
        private ServiceHours $hours,
    ) {}

    /** Jam tunggu sebelum eskalasi; 0 = mati. */
    public static function hours(): int
    {
        return max(0, min(72, (int) Setting::get(self::SETTING_HOURS, self::DEFAULT_HOURS)));
    }

    /** @return array{tahap1: int, tahap2: int} */
    public function run(?CarbonInterface $now = null): array
    {
        $now = $now ? Carbon::instance($now) : Carbon::now();
        $done = ['tahap1' => 0, 'tahap2' => 0];
        $hours = self::hours();

        if ($hours === 0 || ! $this->hours->isOpen($now)) {
            return $done;
        }

        $limit = $now->copy()->subHours($hours);

        $due = TicketDisposition::query()
            ->with(['ticket', 'unit', 'assigner'])
            ->where('status', TicketDisposition::STATUS_WAITING)
            ->where(fn ($q) => $q
                ->where(fn ($q) => $q->where('escalation_level', 0)->where('created_at', '<=', $limit))
                ->orWhere(fn ($q) => $q->where('escalation_level', 1)->where('escalated_at', '<=', $limit)))
            ->orderBy('id')
            ->limit(200)
            ->get();

        foreach ($due as $disposition) {
            $level = $disposition->escalation_level + 1;

            // Klaim tahap secara atomik agar dua penjadwal tidak mengirim ganda.
            $claimed = DB::table('ticket_dispositions')
                ->where('id', $disposition->id)
                ->where('status', TicketDisposition::STATUS_WAITING)
                ->where('escalation_level', $disposition->escalation_level)
                ->update(['escalation_level' => $level, 'escalated_at' => $now, 'updated_at' => $now]);

            if ($claimed === 0 || $disposition->ticket === null) {
                continue;
            }

            $level === 1 ? $this->firstStage($disposition, $now) : $this->secondStage($disposition, $now);
            $done[$level === 1 ? 'tahap1' : 'tahap2']++;
        }

        return $done;
    }

    private function firstStage(TicketDisposition $d, CarbonInterface $now): void
    {
        $ticket = $d->ticket;
        $unit = $d->unit?->displayName() ?? 'unit';
        $since = $this->since($d, $now);

        $this->notifications->notify(
            $this->notifications->ticketPayload($ticket, 'disposisi_eskalasi',
                "Disposisi tiket {$ticket->ticket_no} belum diterima sejak {$since}. Terima, atau kembalikan bila bukan kewenangan {$unit}."),
            $this->unitOfficers($d),
        );

        if ($d->assigner?->is_active) {
            $this->notifications->notify(
                $this->notifications->ticketPayload($ticket, 'disposisi_eskalasi',
                    "{$unit} belum menerima disposisi tiket {$ticket->ticket_no} sejak {$since}. Unit sudah diingatkan; hubungi unit atau alihkan disposisi bila perlu."),
                $d->assigner,
            );
        }

        $this->audit->safe('disposisi.eskalasi', $ticket, "Eskalasi tahap 1: {$unit} belum menerima disposisi sejak {$since}.");
    }

    private function secondStage(TicketDisposition $d, CarbonInterface $now): void
    {
        $ticket = $d->ticket;
        $unit = $d->unit?->displayName() ?? 'unit';
        $since = $this->since($d, $now);

        $chiefs = User::query()->where('is_active', true)->get()->filter(fn (User $u) => $u->isSuperAdmin());
        if ($d->assigner?->is_active && ! $d->assigner->isSuperAdmin()) {
            $chiefs->push($d->assigner);
        }

        $this->notifications->notify(
            $this->notifications->ticketPayload($ticket, 'disposisi_eskalasi',
                "Eskalasi: {$unit} belum menerima disposisi tiket {$ticket->ticket_no} sejak {$since}, walau sudah diingatkan. Pertimbangkan mengalihkan disposisi."),
            $chiefs->unique('id')->values(),
        );

        $this->audit->safe('disposisi.eskalasi', $ticket, "Eskalasi tahap 2 ke Super Admin: {$unit} belum menerima disposisi sejak {$since}.");
    }

    /** Petugas unit tujuan disposisi yang berwenang atas tiket itu. */
    private function unitOfficers(TicketDisposition $d): Collection
    {
        return $this->notifications->recipientsFor($d->ticket)
            ->filter(fn (User $u) => ! $u->isSuperAdmin() && (
                $u->unit_id === $d->unit_id
                || FeatureAccess::ticketScope($u) === FeatureAccess::SCOPE_UNIT
            ))
            ->values();
    }

    private function since(TicketDisposition $d, CarbonInterface $now): string
    {
        $at = $d->created_at->copy()->timezone('Asia/Jakarta');

        return $at->isSameDay($now->copy()->timezone('Asia/Jakarta'))
            ? 'pukul '.$at->format('H.i').' WIB'
            : $at->translatedFormat('j M, H.i').' WIB';
    }
}
