<?php

namespace App\Console\Commands;

use App\Models\Ticket;
use App\Services\NotificationService;
use Illuminate\Console\Command;

/**
 * Tiket Ditunda yang perkiraan tanggal dilanjutkannya sudah lewat: petugas
 * yang berwenang atas tiket diingatkan sekali per tanggal perkiraan.
 */
class PausedTicketReminderCommand extends Command
{
    protected $signature = 'cc:tunda-jatuh-tempo';

    protected $description = 'Ingatkan petugas tentang tiket Ditunda yang sudah lewat perkiraan tanggal dilanjutkan';

    public function handle(NotificationService $notifications): int
    {
        $count = 0;

        Ticket::query()
            ->pausedOverdue()
            ->whereNull('resume_reminded_at')
            ->orderBy('resume_eta')
            ->limit(500)
            ->get()
            ->each(function (Ticket $ticket) use ($notifications, &$count) {
                $eta = $ticket->resume_eta->locale('id')->translatedFormat('j F Y');
                $notifications->notifyTicket(
                    $ticket,
                    'tiket_tunda_jatuh_tempo',
                    "Perkiraan tanggal dilanjutkan tiket ditunda ({$eta}) sudah lewat. Lanjutkan, perbarui perkiraannya, atau tutup tiket.",
                );
                $ticket->forceFill(['resume_reminded_at' => now()])->saveQuietly();
                $count++;
            });

        $this->info("{$count} tiket ditunda diingatkan.");

        return self::SUCCESS;
    }
}
