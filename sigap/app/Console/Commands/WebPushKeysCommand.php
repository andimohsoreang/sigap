<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Minishlink\WebPush\VAPID;

/** Membuat pasangan kunci VAPID untuk Web Push (cukup sekali per server). */
class WebPushKeysCommand extends Command
{
    protected $signature = 'cc:webpush-keys';

    protected $description = 'Buat kunci VAPID untuk Web Push (salin ke .env: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)';

    public function handle(): int
    {
        $kunci = VAPID::createVapidKeys();
        $this->line('VAPID_PUBLIC_KEY='.$kunci['publicKey']);
        $this->line('VAPID_PRIVATE_KEY='.$kunci['privateKey']);
        $this->comment('Jangan ganti kunci yang sudah dipakai: langganan perangkat lama akan berhenti.');

        return self::SUCCESS;
    }
}
