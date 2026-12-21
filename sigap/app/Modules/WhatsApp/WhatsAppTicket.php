<?php

namespace App\Modules\WhatsApp;

use App\Enums\TicketStatus;
use App\Models\ChatConversation;
use App\Models\Ticket;
use Illuminate\Support\Carbon;

/**
 * Aturan tiket yang percakapannya berjalan di WhatsApp: chat di HP harus
 * diimpor setelah perubahan status terakhir sebelum tiket boleh ditutup,
 * agar riwayat penanganan lengkap di sistem.
 */
final class WhatsAppTicket
{
    public function conversation(Ticket $ticket): ?ChatConversation
    {
        return ChatConversation::query()
            ->where('ticket_id', $ticket->id)
            ->where('channel', ChatConversation::CHANNEL_WHATSAPP)
            ->latest('id')
            ->first();
    }

    /** Tiket WhatsApp yang chat terbarunya belum diimpor sejak status terakhir berubah. */
    public function needsImport(Ticket $ticket): bool
    {
        // Tiket yang sudah ditutup tidak perlu diingatkan lagi.
        if (in_array($ticket->status, [TicketStatus::Selesai, TicketStatus::Ditolak], true)) {
            return false;
        }
        $conversation = $this->conversation($ticket);
        if ($conversation === null) {
            return false;
        }
        if ($conversation->wa_imported_at === null) {
            return true;
        }

        // Hanya perubahan status setelah tiket terbit; verifikasi saat penerbitan tidak dihitung.
        $lastChange = $ticket->histories()->getQuery()->reorder()
            ->whereColumn('from_status', '!=', 'to_status')
            ->where('created_at', '>', $ticket->created_at)
            ->max('created_at');

        return $lastChange !== null && $conversation->wa_imported_at->lt(Carbon::parse($lastChange));
    }
}
