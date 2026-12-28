<?php

namespace App\Services;

use App\Enums\TicketStatus;
use App\Models\ChatConversation;
use App\Models\Ticket;
use App\Models\User;
use App\Modules\Access\Feature;
use App\Modules\Access\FeatureAccess;
use App\Modules\Access\Level;
use App\Modules\ContactCenter\ChatService;
use App\Modules\Referral\ReferralService;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

/**
 * Hubungan tiket dengan percakapan chat asalnya dan rujukannya.
 *
 * Percakapan yang sudah jadi tiket tetap terbuka sampai tiketnya selesai atau
 * ditolak. Selama itu penanggung jawab tiket (petugas unit yang menerima
 * disposisi) juga memegang chat dan rujukannya, jadi satu orang mengawal
 * warga sampai tuntas.
 */
class TicketConversationService
{
    public function __construct(
        private readonly ChatService $chat,
        private readonly ReferralService $referrals,
    ) {}

    /** Petugas boleh membaca chat ini: lewat Pesan Masuk, atau lewat tiketnya. */
    public static function mayView(User $user, ChatConversation $conversation): bool
    {
        if (! $user->isAdmin()) {
            return false;
        }

        return ($user->canFeature(Feature::PesanMasuk) && FeatureAccess::ticketUnitIds($user) === null)
            || ($conversation->ticket !== null && $user->can('view', $conversation->ticket) && self::seesIdentity($user, $conversation->ticket));
    }

    /** Petugas boleh membalas dan menutup chat ini: Pesan Masuk Kelola, atau penangan tiketnya. */
    public static function mayHandle(User $user, ChatConversation $conversation): bool
    {
        return $user->isAdmin() && (($user->canFeature(Feature::PesanMasuk, Level::Kelola) && FeatureAccess::ticketUnitIds($user) === null)
            || ($conversation->ticket !== null && $user->can('update', $conversation->ticket)));
    }

    /** Isi chat memuat identitas warga, jadi mengikuti aturan penyamaran tiket. */
    public static function seesIdentity(User $user, Ticket $ticket): bool
    {
        return ! $ticket->hidesReporterFrom($user);
    }

    /** Tiket selesai/ditolak: rujukan terbuka ikut ditutup, lalu percakapannya. */
    public function ticketClosed(Ticket $ticket, ?User $actor, ?string $reason = null): void
    {
        $this->referrals->closeWithTicket($ticket, $actor);

        foreach ($this->conversations($ticket) as $conversation) {
            if ($conversation->isClosed()) {
                continue;
            }
            $this->chat->locked($conversation, function (ChatConversation $c) use ($ticket, $actor, $reason): void {
                if ($c->isClosed()) {
                    return;
                }
                if ($ticket->status === TicketStatus::Ditolak) {
                    $this->chat->send($c, "Tiket {$ticket->ticket_no} tidak dapat kami proses.".(filled($reason) ? ' Alasan dari petugas: '.trim((string) $reason) : ''), 'system', null, [
                        'kind' => 'ditutup',
                        'tiket' => ['nomor' => $ticket->ticket_no, 'url' => '/lacak/'.$ticket->ticket_no],
                    ]);
                }
                $this->chat->close($c, 'tiket', $actor?->id, $ticket);
            });
        }
    }

    /**
     * Tiket dibuka kembali: percakapan yang tertutup bersama tiket ikut
     * terbuka. Percakapan yang sudah dipakai warga untuk hal lain dibiarkan.
     */
    public function ticketReopened(Ticket $ticket): void
    {
        foreach ($this->conversations($ticket) as $conversation) {
            if ($conversation->isClosed() && in_array($conversation->outcome, ['tiket', 'tidak_dibalas'], true)) {
                $this->chat->resume($conversation, $ticket->assignee_id);
            }
        }
    }

    /** Penanggung jawab tiket berganti: chat dan rujukan terbukanya ikut pindah. */
    public function handlerChanged(Ticket $ticket, ?int $userId): void
    {
        foreach ($this->conversations($ticket) as $conversation) {
            if (! $conversation->isClosed()) {
                $conversation->forceFill(['assigned_to' => $userId])->save();
            }
        }
        if ($userId !== null && ($to = User::find($userId))) {
            $this->referrals->followTicket($ticket, $to);
        }
    }

    /**
     * Tutup karena warga tidak membalas, dengan catatan wajib. Tiketnya (bila
     * ada) ikut selesai dengan catatan yang sama.
     *
     * @return bool false bila percakapan sudah ditutup orang lain
     */
    public function closeUnanswered(ChatConversation $conversation, User $actor, string $note): bool
    {
        $ticket = $conversation->hasOpenTicket() ? $conversation->ticket : null;
        if ($ticket !== null && $actor->cannot('update', $ticket)) {
            throw ValidationException::withMessages(['catatan' => "Tiket {$ticket->ticket_no} sedang ditangani unit lain, jadi hanya petugas unit itu yang bisa menutupnya."]);
        }

        $closed = $this->chat->locked($conversation, function (ChatConversation $c) use ($actor, $note, $ticket): bool {
            if ($c->isClosed()) {
                return false;
            }
            $this->chat->send(
                $c,
                ($ticket ? "Percakapan dan tiket {$ticket->ticket_no} kami tutup" : 'Percakapan ini kami tutup')
                    ." karena belum ada balasan dari Anda. Catatan petugas: {$note}\nBila masih perlu bantuan, tulis pesan baru di sini.",
                'system',
                null,
                ['kind' => 'ditutup', 'hasil' => 'tidak_dibalas'],
            );
            $c->forceFill(['close_note' => $note])->save();
            $this->chat->close($c, 'tidak_dibalas', $actor->id);

            return true;
        });

        if ($closed && $ticket !== null) {
            $tickets = app(TicketService::class);
            $text = "Ditutup karena warga tidak membalas. Catatan: {$note}";
            $ticket->refresh();
            if ($ticket->status === TicketStatus::Baru) {
                $tickets->changeStatus($ticket, TicketStatus::Verifikasi, $actor);
            }
            $tickets->changeStatus($ticket, TicketStatus::Selesai, $actor, $text);
            $tickets->reply($ticket, $text, $actor);
        } elseif ($closed) {
            $this->referrals->closeForConversation($conversation, $actor, "Warga tidak membalas. {$note}");
        }

        return $closed;
    }

    /** @return Collection<int, ChatConversation> */
    private function conversations(Ticket $ticket)
    {
        return ChatConversation::query()->where('ticket_id', $ticket->id)->get();
    }
}
