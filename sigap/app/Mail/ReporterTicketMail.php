<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Mail\Factory;
use Illuminate\Contracts\Mail\Mailer;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Surel perkembangan tiket untuk pelapor. Dikirim oleh ReporterNotifier.
 *
 * Seperti TicketNotificationMail: lewat queue dan baru diantrikan setelah
 * transaksi database commit. Hasil pengiriman dicatat di tiket
 * (`reporter_mail_failed_at`) agar petugas tahu bila pelapor tidak menerima
 * surel: diisi saat job gagal, dikosongkan saat surel berhasil terkirim.
 */
class ReporterTicketMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    /** @param array<string, mixed> $payload */
    public function __construct(public array $payload, public ?int $ticketId = null)
    {
        $this->afterCommit();
    }

    public function build(): self
    {
        return $this
            ->subject($this->payload['subject'] ?? '[Contact Center] Perkembangan Tiket')
            ->markdown('mail.reporter-ticket');
    }

    /** @param  Factory|Mailer  $mailer */
    public function send($mailer)
    {
        $sent = parent::send($mailer);

        self::recordDelivery($this->ticketId, failed: false);

        return $sent;
    }

    /** Dipanggil queue setelah semua percobaan gagal. */
    public function failed(\Throwable $e): void
    {
        self::recordDelivery($this->ticketId, failed: true);
    }

    public static function recordDelivery(?int $ticketId, bool $failed): void
    {
        if ($ticketId === null) {
            return;
        }

        try {
            $query = DB::table('tickets')->where('id', $ticketId);

            $failed
                ? $query->update(['reporter_mail_failed_at' => now()])
                : $query->whereNotNull('reporter_mail_failed_at')->update(['reporter_mail_failed_at' => null]);
        } catch (\Throwable $e) {
            Log::warning('Status surel pelapor gagal dicatat', ['ticket' => $ticketId, 'error' => $e->getMessage()]);
        }
    }
}
