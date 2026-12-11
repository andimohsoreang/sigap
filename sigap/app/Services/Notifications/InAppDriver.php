<?php

namespace App\Services\Notifications;

use App\Contracts\NotificationChannel;
use App\Events\NotificationBroadcast;
use App\Models\User;
use Illuminate\Support\Facades\Log;

/**
 * Driver IN-APP (TECH-SPEC §7b — D10).
 *
 * Menyimpan notifikasi ke riwayat lonceng ({@see AdminNotifications}) lalu
 * menyiarkannya lewat Reverb ke kanal privat per pengguna (`user.{id}`)
 * — hanya penerima yang berwenang (A-06). Broadcast diantrikan setelah
 * commit; bila Reverb mati, kegagalan tidak membatalkan request.
 */
class InAppDriver implements NotificationChannel
{
    public function name(): string
    {
        return 'in_app';
    }

    public function send(User $recipient, array $payload): void
    {
        // Simpan dulu (riwayat lonceng), lalu siarkan dengan id yang sama.
        // Gagal simpan tidak menghentikan siaran langsung.
        try {
            $payload['id'] = AdminNotifications::store($recipient, $payload);
        } catch (\Throwable $e) {
            Log::warning('Riwayat notifikasi gagal disimpan: '.$e->getMessage());
        }

        NotificationBroadcast::dispatch($recipient->id, $payload);
    }
}
