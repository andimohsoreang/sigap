<?php

namespace App\Services;

use App\Enums\TicketStatus;
use App\Models\Ticket;
use App\Models\TicketDisposition;
use App\Models\Unit;
use App\Models\User;
use App\Modules\Access\Feature;
use App\Modules\Access\FeatureAccess;
use App\Modules\Access\Level;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Disposisi tiket ke Unit Kerja oleh Super Admin (PRD-UNIT-KERJA F2).
 *
 * Aturan:
 * - Paling banyak SATU disposisi aktif (menunggu/diterima) per tiket; dijaga
 *   dengan transaksi + kunci baris tiket.
 * - Mendisposisikan tiket yang sudah punya disposisi aktif = MENGALIHKAN:
 *   disposisi lama ditutup "ditarik", lalu dibuat disposisi baru.
 * - Tiket yang sudah selesai/ditolak tidak bisa didisposisikan.
 * - `tickets.unit_id` selalu mengikuti unit disposisi aktif.
 */
class DispositionService
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly NotificationService $notifications,
    ) {}

    public function dispose(Ticket $ticket, Unit $unit, User $actor, ?string $note = null, ?CarbonInterface $dueAt = null): TicketDisposition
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
            $previous?->update(['status' => TicketDisposition::STATUS_WITHDRAWN, 'closed_at' => $now, 'closed_by' => $actor->id]);

            $disposition = TicketDisposition::create([
                'ticket_id' => $locked->id,
                'unit_id' => $unit->id,
                'assigned_by' => $actor->id,
                'status' => TicketDisposition::STATUS_WAITING,
                'note' => self::clean($note),
                'due_at' => $dueAt,
            ]);

            $locked->forceFill(['unit_id' => $unit->id, 'disposed_at' => $now])->save();
            $ticket->setRawAttributes($locked->getAttributes(), true);

            return [$disposition, $previous];
        });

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

        $this->audit->safe('ticket.disposition_accepted', $ticket, "Disposisi tiket {$ticket->ticket_no} diterima {$actor->name} ({$accepted->unit?->name}).", [
            'unit' => $accepted->unit?->code,
        ]);

        return $accepted;
    }

    /**
     * Petugas unit mengembalikan disposisi (mis. bukan kewenangan unitnya):
     * tiket kembali ke antrean pemilah dengan alasan, lalu pemilah diberi tahu.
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
            // Penanggung jawab dari unit itu dilepas; tiket kembali ke pemilah.
            if ($active->accepted_by !== null && $locked->assignee_id === $active->accepted_by) {
                $changes['assignee_id'] = null;
            }
            $locked->forceFill($changes)->save();
            $ticket->setRawAttributes($locked->getAttributes(), true);

            return $active;
        });

        $unit = $returned->unit?->displayName() ?? 'unit';
        $this->audit->safe('ticket.disposition_returned', $ticket, "Disposisi tiket {$ticket->ticket_no} dikembalikan oleh {$unit}: {$reason}", [
            'unit' => $returned->unit?->code,
        ]);

        $this->notifyWhere(
            $ticket,
            fn (User $u) => $u->canFeature(Feature::Disposisi, Level::Kelola),
            'disposisi_dikembalikan',
            "Dikembalikan oleh {$unit}: {$reason}. Disposisikan ulang ke unit yang tepat.",
        );
    }

    /** Kirim notifikasi tiket hanya ke penerima berwenang yang memenuhi $filter. */
    private function notifyWhere(Ticket $ticket, \Closure $filter, string $event, string $message): void
    {
        try {
            $this->notifications->notify(
                $this->notifications->ticketPayload($ticket, $event, $message),
                $this->notifications->recipientsFor($ticket)->filter($filter)->values(),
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
            $locked->forceFill(['unit_id' => null, 'disposed_at' => null])->save();
            $ticket->setRawAttributes($locked->getAttributes(), true);

            return $active;
        });

        $this->audit->safe('ticket.withdrawn', $ticket, "Disposisi tiket {$ticket->ticket_no} ke {$withdrawn->unit?->name} ditarik.", [
            'unit' => $withdrawn->unit?->code,
        ]);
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

    private static function clean(?string $text): ?string
    {
        $text = trim((string) $text);

        return $text === '' ? null : $text;
    }
}
