<?php

namespace App\Events;

use App\Support\Live;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Tanda "data berubah, muat ulang" untuk halaman yang sedang terbuka.
 *
 * Sengaja tanpa isi: hanya topik (tiket, rujukan, chat, medsos). Datanya
 * tetap diambil halaman lewat rute biasa, sehingga hak akses tetap diperiksa
 * server. Karena itu kanal publik (tamu) aman dipakai; namanya berupa HMAC
 * yang hanya dikirim ke pemilik halamannya.
 */
class LiveChanged implements ShouldBroadcast
{
    use Dispatchable;

    /**
     * @param  list<string>  $topics
     * @param  list<string>  $public  nama kanal publik ({@see Live::channel()})
     */
    public function __construct(public array $topics, public array $public = []) {}

    /** @return array<int, Channel> */
    public function broadcastOn(): array
    {
        return [new PrivateChannel('admin.panel'), ...array_map(fn (string $name) => new Channel($name), $this->public)];
    }

    public function broadcastAs(): string
    {
        return 'live.update';
    }

    /** @return array{topik: list<string>} */
    public function broadcastWith(): array
    {
        return ['topik' => $this->topics];
    }
}
