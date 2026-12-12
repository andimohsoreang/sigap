<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

/**
 * Surel kabar pembaruan laporan WBS untuk pelapor.
 *
 * Isinya tetap dan umum: tidak memuat isi laporan, status, pesan petugas,
 * maupun kode akses. Diantrikan setelah transaksi commit, dan muatan antrean
 * dienkripsi karena memuat alamat surel pelapor.
 */
class WbsReporterMail extends Mailable implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable, SerializesModels;

    public function __construct(public string $nomor)
    {
        $this->afterCommit();
    }

    public function build(): self
    {
        return $this
            ->subject('[Contact Center] Pembaruan laporan WBS Anda')
            ->markdown('mail.wbs-reporter', ['nomor' => $this->nomor, 'url' => url('/wbs/pantau')]);
    }
}
