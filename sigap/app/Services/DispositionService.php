<?php

namespace App\Services;

use App\Enums\TicketStatus;
use App\Models\Ticket;
use App\Models\TicketDisposition;
use App\Models\TicketReply;
use App\Models\Unit;
use App\Models\User;
use App\Modules\Access\Feature;
use App\Modules\Access\FeatureAccess;
use App\Modules\Access\Level;
use App\Support\TicketFilters;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Disposisi tiket ke Unit Kerja oleh petugas layanan, yaitu admin dengan fitur
 * Disposisi tingkat Kelola (PRD-UNIT-KERJA F2).
 *
 * Aturan:
 * - Paling banyak SATU disposisi aktif (menunggu/diterima) per tiket; dijaga
 *   dengan transaksi + kunci baris tiket.
 * - Mendisposisikan tiket yang sudah punya disposisi aktif = MENGALIHKAN:
 *   disposisi lama ditutup "ditarik", lalu dibuat disposisi baru.
 * - Tiket yang sudah selesai/ditolak tidak bisa didisposisikan.
 * - `tickets.unit_id` selalu mengikuti unit disposisi aktif.
 * - Mengalihkan, menarik, dan mengembalikan melepas Petugas tiket; petugas
 *   baru datang dari unit yang menerima disposisi berikutnya.
 */
class DispositionService
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly NotificationService $notifications,
    ) {}

    /**
     * Disposisikan tiket ke unit. `$actor` null berarti disposisi otomatis dari
     * sistem, mis. unit tujuan yang dipilih pegawai di formulir pengaduan internal.
     */
    public function dispose(Ticket $ticket, Unit $unit, ?User $actor, ?string $note = null, ?CarbonInterface $dueAt = null): TicketDisposition
    {
        if (! $unit->is_active) {
            throw ValidationException::withMessages(['unit_id' => 'Unit kerja sudah nonaktif.']);
        }

        [$disposition, $previous] = DB::transaction(function () use ($ticket, $unit, $actor, $note, $dueAt) {
            /** @var Ticket $locked */
            $locked = Ticket::query()->whereKey($ticket->getKey())->lockForUpdate()->firstOrFail();

            if ($locked->status instanceof TicketStatus && ! $locked->status->isOpen()) {
                throw ValidationException::withMessages(['unit_id' => 'Tiket yang sudah selesai atau ditolak tidak dapat didisposisikan.']);
            }

            $previous = TicketDisposition::query()->where('ticket_id', $locked->id)->active()->lockForUpdate()->first();
            if ($previous?->unit_id === $unit->id) {
                throw ValidationException::withMessages(['unit_id' => 'Tiket sudah didisposisikan ke unit ini.']);
            }

            $now = Carbon::now();
            $previous?->update(['status' => TicketDisposition::STATUS_WITHDRAWN, 'closed_at' => $now, 'closed_by' => $actor?->id]);

            $disposition = TicketDisposition::create([
                'ticket_id' => $locked->id,
                'unit_id' => $unit->id,
                'assigned_by' => $actor?->id,
                'status' => TicketDisposition::STATUS_WAITING,
                'note' => self::clean($note),
                'due_at' => $dueAt,
            ]);

            $changes = ['unit_id' => $unit->id, 'disposed_at' => $now];
            // Dialihkan: petugas unit lama tidak lagi menangani tiket ini.
            if ($previous !== null) {
                $changes['assignee_id'] = null;
            }
            $locked->forceFill($changes)->save();
            $ticket->setRawAttributes($locked->getAttributes(), true);

            return [$disposition, $previous];
        });
        if ($previous !== null) {
            $this->handlerChanged($ticket, $actor?->id);
        }

        $this->audit->safe(
            $previous ? 'ticket.redirected' : 'ticket.disposed',
            $ticket,
            $previous
                ? "Disposisi tiket {$ticket->ticket_no} dialihkan ke {$unit->name}."
                : "Tiket {$ticket->ticket_no} didisposisikan ke {$unit->name}.",
            ['unit' => $unit->code, 'dari_unit' => $previous?->unit?->code],
        );

        // Lonceng/surel ke petugas unit tujuan (cakupan unit) agar segera diterima.
        $this->notifyWhere(
            $ticket,
            fn (User $u) => FeatureAccess::ticketScope($u) === FeatureAccess::SCOPE_UNIT,
            'disposisi',
            "Tiket didisposisikan ke {$unit->displayName()}. Terima atau kembalikan bila bukan kewenangan unit Anda.",
        );

        if ($previous !== null) {
            $this->notifyFormerUnit(
                $ticket,
                $previous,
                'disposisi_dialihkan',
                "Disposisi dialihkan dari {$this->unitName($previous)} ke {$unit->displayName()}. Unit Anda tidak lagi menangani tiket ini.",
            );
        }

        return $disposition;
    }

    /** Petugas unit menerima disposisi: ia menjadi penanggung jawab tiket. */
    public function accept(Ticket $ticket, User $actor): TicketDisposition
    {
        $accepted = DB::transaction(function () use ($ticket, $actor) {
            /** @var Ticket $locked */
            $locked = Ticket::query()->whereKey($ticket->getKey())->lockForUpdate()->firstOrFail();
            $active = TicketDisposition::query()->where('ticket_id', $locked->id)->active()->lockForUpdate()->first();

            if ($active === null) {
                throw ValidationException::withMessages(['disposisi' => 'Tiket ini tidak sedang didisposisikan ke unit mana pun.']);
            }
            if ($active->status !== TicketDisposition::STATUS_WAITING) {
                $by = $active->acceptor?->name;

                throw ValidationException::withMessages(['disposisi' => 'Disposisi ini sudah diterima'.($by ? " oleh {$by}" : '').'.']);
            }

            $active->update(['status' => TicketDisposition::STATUS_ACCEPTED, 'accepted_by' => $actor->id, 'accepted_at' => Carbon::now()]);
            $locked->forceFill(['assignee_id' => $actor->id])->save();
            $ticket->setRawAttributes($locked->getAttributes(), true);

            return $active;
        });
        $this->handlerChanged($ticket, $actor->id);

        $this->audit->safe('ticket.disposition_accepted', $ticket, "Disposisi tiket {$ticket->ticket_no} diterima {$actor->name} ({$accepted->unit?->name}).", [
            'unit' => $accepted->unit?->code,
        ]);

        // Petugas layanan yang mendisposisikan tahu tiketnya sudah dipegang unit.
        $assigner = $accepted->assigner;
        if ($assigner !== null && $assigner->id !== $actor->id && $assigner->is_active && $assigner->isAdmin()) {
            try {
                $this->notifications->notify(
                    $this->notifications->ticketPayload($ticket, 'disposisi_diterima', "Disposisi diterima {$actor->name} ({$this->unitName($accepted)})."),
                    $assigner,
                );
            } catch (\Throwable $e) {
                report($e);
            }
        }

        return $accepted;
    }

    /**
     * Rekan satu unit yang dapat menerima tiket ini: admin aktif berakses Kelola
     * Tiket yang cakupannya meliputi tiket (selain penanggung jawab sekarang).
     *
     * @return Collection<int, array{id: int, nama: string, aktif: int}>
     */
    public function colleagues(Ticket $ticket): Collection
    {
        if ($ticket->unit_id === null) {
            return collect();
        }
        $feature = $ticket->is_internal ? Feature::TiketInternal : Feature::Tiket;
        $candidates = User::query()->where('is_active', true)->orderBy('name')->get()
            ->filter(fn (User $u) => $u->id !== $ticket->assignee_id
                && $u->isAdmin()
                && $u->canFeature($feature, Level::Kelola)
                && FeatureAccess::ticketScope($u) === FeatureAccess::SCOPE_UNIT
                && FeatureAccess::coversTicket($u, $ticket));
        $load = Ticket::query()->whereIn('assignee_id', $candidates->modelKeys())
            ->whereIn('status', TicketFilters::openStatuses())
            ->selectRaw('assignee_id, count(*) as n')->groupBy('assignee_id')->pluck('n', 'assignee_id');

        return $candidates->map(fn (User $u) => ['id' => $u->id, 'nama' => $u->name, 'aktif' => (int) ($load[$u->id] ?? 0)])->values();
    }

    /**
     * Pindahkan tiket yang sudah diterima unit ke rekan satu unit. Langsung
     * berlaku; catatan disimpan sebagai catatan internal tiket.
     */
    public function transferToColleague(Ticket $ticket, User $actor, User $to, string $note): void
    {
        if (! $this->colleagues($ticket)->contains('id', $to->id)) {
            throw ValidationException::withMessages(['ke' => "{$to->name} bukan rekan unit yang dapat menangani tiket ini."]);
        }

        $from = DB::transaction(function () use ($ticket, $actor, $to, $note) {
            /** @var Ticket $locked */
            $locked = Ticket::query()->whereKey($ticket->getKey())->lockForUpdate()->firstOrFail();
            $active = TicketDisposition::query()->where('ticket_id', $locked->id)->active()->lockForUpdate()->first();

            if ($active === null || $active->status !== TicketDisposition::STATUS_ACCEPTED) {
                throw ValidationException::withMessages(['ke' => 'Tiket baru bisa dipindahkan setelah disposisinya diterima unit.']);
            }
            if ($locked->assignee_id === $to->id) {
                throw ValidationException::withMessages(['ke' => "{$to->name} sudah menangani tiket ini."]);
            }
            $from = $locked->assignee?->name;
            // accepted_by ikut pindah supaya "Kembalikan" melepas penanggung jawab yang baru.
            $active->update(['accepted_by' => $to->id]);
            $locked->forceFill(['assignee_id' => $to->id])->save();
            TicketReply::create([
                'ticket_id' => $locked->id,
                'author_id' => $actor->id,
                'body' => 'Dipindahkan '.($from ? "dari {$from} " : '')."ke {$to->name}. Catatan: {$note}",
                'is_public' => false,
            ]);
            $ticket->setRawAttributes($locked->getAttributes(), true);

            return $from;
        });
        $this->handlerChanged($ticket, $to->id);

        $this->audit->safe('ticket.transferred', $ticket, "Tiket {$ticket->ticket_no} dipindahkan {$actor->name} ke {$to->name}.", [
            'dari' => $from,
            'catatan' => $note,
        ]);
        if ($to->id !== $actor->id) {
            try {
                $this->notifications->notify(
                    $this->notifications->ticketPayload($ticket, 'tiket_dipindahkan', "{$actor->name} memindahkan tiket ini kepada Anda. Catatan: {$note}"),
                    $to,
                );
            } catch (\Throwable $e) {
                report($e);
            }
        }
    }

    /**
     * Petugas unit mengembalikan disposisi (mis. bukan kewenangan unitnya):
     * tiket kembali ke antrean petugas layanan dengan alasan, lalu petugas layanan diberi tahu.
     */
    public function giveBack(Ticket $ticket, User $actor, string $reason): void
    {
        $returned = DB::transaction(function () use ($ticket, $actor, $reason) {
            /** @var Ticket $locked */
            $locked = Ticket::query()->whereKey($ticket->getKey())->lockForUpdate()->firstOrFail();
            $active = TicketDisposition::query()->where('ticket_id', $locked->id)->active()->lockForUpdate()->first();

            if ($active === null) {
                throw ValidationException::withMessages(['alasan' => 'Tiket ini tidak sedang didisposisikan ke unit mana pun.']);
            }

            $active->update([
                'status' => TicketDisposition::STATUS_RETURNED,
                'closed_at' => Carbon::now(),
                'closed_by' => $actor->id,
                'return_reason' => self::clean($reason),
            ]);
            $changes = ['unit_id' => null, 'disposed_at' => null];
            // Penanggung jawab dari unit itu dilepas; tiket kembali ke petugas layanan.
            if ($active->accepted_by !== null && $locked->assignee_id === $active->accepted_by) {
                $changes['assignee_id'] = null;
            }
            $locked->forceFill($changes)->save();
            $ticket->setRawAttributes($locked->getAttributes(), true);

            return $active;
        });
        $this->handlerChanged($ticket, $returned->assigned_by);

        $unit = $returned->unit?->displayName() ?? 'unit';
        $this->audit->safe('ticket.disposition_returned', $ticket, "Disposisi tiket {$ticket->ticket_no} dikembalikan oleh {$unit}: {$reason}", [
            'unit' => $returned->unit?->code,
        ]);

        $this->notifyWhere(
            $ticket,
            fn (User $u) => $u->canFeature(Feature::Disposisi, Level::Kelola),
            'disposisi_dikembalikan',
            "Dikembalikan oleh {$unit}: {$reason}. Disposisikan ulang ke unit yang tepat.",
            $this->notifications->intakeRecipientsFor($ticket),
        );
    }

    /** Chat dan rujukan tiket mengikuti penanggung jawabnya. */
    private function handlerChanged(Ticket $ticket, ?int $userId): void
    {
        try {
            app(TicketConversationService::class)->handlerChanged($ticket, $userId);
        } catch (\Throwable $e) {
            report($e);
        }
    }

    /**
     * Beri tahu petugas unit yang disposisinya ditarik atau dialihkan. Mereka
     * tidak lagi bisa membuka tiketnya, jadi tautan menuju daftar tiket.
     * Petugas yang masih mencakup tiket (mis. induk unit tujuan) dilewati.
     */
    private function notifyFormerUnit(Ticket $ticket, TicketDisposition $former, string $event, string $message): void
    {
        try {
            $probe = clone $ticket;
            $probe->unit_id = $former->unit_id;

            $recipients = $this->notifications->recipientsFor($probe)
                ->filter(fn (User $u) => FeatureAccess::ticketScope($u) === FeatureAccess::SCOPE_UNIT
                    && ! FeatureAccess::coversTicket($u, $ticket))
                ->values();

            $this->notifications->notify(
                ['cta_url' => '/admin/tiket', 'cta_label' => 'Buka daftar tiket'] + $this->notifications->ticketPayload($ticket, $event, $message),
                $recipients,
            );
        } catch (\Throwable $e) {
            report($e);
        }
    }

    private function unitName(TicketDisposition $disposition): string
    {
        return $disposition->unit?->displayName() ?? 'unit';
    }

    /**
     * Kirim notifikasi tiket hanya ke penerima berwenang yang memenuhi $filter.
     *
     * @param  Collection<int, User>|null  $from  bawaan: semua penerima tiket
     */
    private function notifyWhere(Ticket $ticket, \Closure $filter, string $event, string $message, ?Collection $from = null): void
    {
        try {
            $this->notifications->notify(
                $this->notifications->ticketPayload($ticket, $event, $message),
                ($from ?? $this->notifications->recipientsFor($ticket))->filter($filter)->values(),
            );
        } catch (\Throwable $e) {
            report($e);
        }
    }

    /** Tarik disposisi aktif: tiket kembali ke antrean "Belum didisposisi". */
    public function withdraw(Ticket $ticket, User $actor, ?string $reason = null): void
    {
        $withdrawn = DB::transaction(function () use ($ticket, $actor, $reason) {
            /** @var Ticket $locked */
            $locked = Ticket::query()->whereKey($ticket->getKey())->lockForUpdate()->firstOrFail();
            $active = TicketDisposition::query()->where('ticket_id', $locked->id)->active()->lockForUpdate()->first();

            if ($active === null) {
                throw ValidationException::withMessages(['disposisi' => 'Tiket ini tidak sedang didisposisikan.']);
            }

            $active->update([
                'status' => TicketDisposition::STATUS_WITHDRAWN,
                'closed_at' => Carbon::now(),
                'closed_by' => $actor->id,
                'return_reason' => self::clean($reason),
            ]);
            // Tiket kembali ke antrean petugas layanan: petugas unit dilepas.
            $locked->forceFill(['unit_id' => null, 'disposed_at' => null, 'assignee_id' => null])->save();
            $ticket->setRawAttributes($locked->getAttributes(), true);

            return $active;
        });

        $this->handlerChanged($ticket, $actor->id);

        $this->audit->safe('ticket.withdrawn', $ticket, "Disposisi tiket {$ticket->ticket_no} ke {$withdrawn->unit?->name} ditarik.", [
            'unit' => $withdrawn->unit?->code,
        ]);

        $this->notifyFormerUnit(
            $ticket,
            $withdrawn,
            'disposisi_ditarik',
            "Disposisi ke {$this->unitName($withdrawn)} ditarik petugas layanan. Unit Anda tidak lagi menangani tiket ini.",
        );
    }

    /**
     * Dipanggil {@see TicketService::changeStatus} di dalam transaksinya saat
     * tiket ditutup (selesai/ditolak): disposisi aktif ikut selesai. Unit
     * penangan tetap tercatat di tiket.
     */
    public static function closeActive(Ticket $ticket, ?User $actor): void
    {
        TicketDisposition::query()->where('ticket_id', $ticket->id)->active()->update([
            'status' => TicketDisposition::STATUS_DONE,
            'closed_at' => Carbon::now(),
            'closed_by' => $actor?->id,
        ]);
    }

    /**
     * Dipanggil {@see TicketService::changeStatus} saat tiket yang sudah ditutup
     * dibuka kembali: disposisi terakhir yang ikut selesai bersama tiket aktif
     * lagi, sehingga unit yang sama melanjutkan penanganan.
     */
    public static function reopenLast(Ticket $ticket): void
    {
        if ($ticket->unit_id === null) {
            return;
        }

        $last = TicketDisposition::query()->where('ticket_id', $ticket->id)->latest('id')->first();

        if ($last === null || $last->status !== TicketDisposition::STATUS_DONE || $last->unit_id !== $ticket->unit_id) {
            return;
        }

        $last->update([
            'status' => $last->accepted_at !== null ? TicketDisposition::STATUS_ACCEPTED : TicketDisposition::STATUS_WAITING,
            'closed_at' => null,
            'closed_by' => null,
        ]);
    }

    /**
     * Tiket berjalan yang disposisi aktifnya melewati tenggat unit (tab
     * "Disposisi lewat tenggat" untuk petugas layanan).
     */
    public static function scopeOverdue($query)
    {
        return $query->whereExists(fn ($q) => $q->from('ticket_dispositions as d')
            ->whereColumn('d.ticket_id', 'tickets.id')
            ->whereIn('d.status', TicketDisposition::ACTIVE)
            ->whereNotNull('d.due_at')
            ->where('d.due_at', '<', now()));
    }

    private static function clean(?string $text): ?string
    {
        $text = trim((string) $text);

        return $text === '' ? null : $text;
    }
}
