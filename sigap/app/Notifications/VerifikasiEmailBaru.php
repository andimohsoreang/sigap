<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Notifications\Messages\MailMessage;

/**
 * Surel verifikasi untuk alamat baru yang diisi di Portal Warga. Dikirim ke
 * `users.pending_email` ({@see User::routeNotificationForMail()});
 * email lama tetap dipakai sampai tautan ini diklik.
 */
class VerifikasiEmailBaru extends VerifikasiEmail
{
    protected function buildMailMessage($url): MailMessage
    {
        return (new MailMessage)
            ->subject('[Contact Center] Konfirmasi email baru akun Anda')
            ->greeting('Halo!')
            ->line('Alamat email ini diminta menjadi email akun Contact Center Kementerian Transmigrasi. Klik tombol di bawah untuk memakainya.')
            ->action('Pakai email ini', $url)
            ->line('Tautan ini berlaku 60 menit. Sebelum tautan diklik, akun tetap memakai email lama. Bila Anda tidak merasa meminta perubahan ini, abaikan surel ini.')
            ->salutation('Salam, Tim Contact Center');
    }
}
