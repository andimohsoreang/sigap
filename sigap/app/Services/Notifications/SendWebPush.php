<?php

namespace App\Services\Notifications;

use App\Models\PushSubscription;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\Log;
use Minishlink\WebPush\Subscription;
use Minishlink\WebPush\WebPush as Pengirim;

/** Mengirim satu notifikasi Web Push ke semua perangkat petugas penerima. */
class SendWebPush implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable;

    public int $tries = 2;

    public int $timeout = 30;

    /**
     * @param  list<int>  $userIds
     * @param  array{judul: string, isi: string, url: string|null, tag: string|null}  $pesan
     */
    public function __construct(public array $userIds, public array $pesan) {}

    public function handle(): void
    {
        $langganan = PushSubscription::query()->whereIn('user_id', $this->userIds)->get();
        if ($langganan->isEmpty()) {
            return;
        }

        $pengirim = new Pengirim(['VAPID' => [
            'subject' => (string) config('services.webpush.subject'),
            'publicKey' => (string) config('services.webpush.public_key'),
            'privateKey' => (string) config('services.webpush.private_key'),
        ]], ['TTL' => 3600, 'urgency' => 'high', 'topic' => null], 20);
        $pengirim->setReuseVAPIDHeaders(true);

        $isi = json_encode($this->pesan, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $perEndpoint = [];
        foreach ($langganan as $l) {
            $perEndpoint[$l->endpoint] = $l;
            $pengirim->queueNotification(Subscription::create([
                'endpoint' => $l->endpoint,
                'publicKey' => $l->public_key,
                'authToken' => $l->auth_token,
                'contentEncoding' => $l->content_encoding,
            ]), $isi);
        }

        foreach ($pengirim->flush() as $hasil) {
            $l = $perEndpoint[$hasil->getEndpoint()] ?? null;
            if ($l === null) {
                continue;
            }
            if ($hasil->isSuccess()) {
                $l->forceFill(['last_used_at' => now()])->save();
            } elseif ($hasil->isSubscriptionExpired()) {
                // 404/410: perangkat sudah mencabut izin atau langganan kedaluwarsa.
                $l->delete();
            } else {
                Log::warning('Web Push gagal: '.$hasil->getReason());
            }
        }
    }
}
