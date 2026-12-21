<?php

namespace App\Events;

use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Warga sedang mengetik di chat.
 *
 * Disiarkan langsung (tanpa antrean) karena hanya berguna beberapa detik.
 * Isinya cuma nomor percakapan, tanpa teks yang sedang diketik. Tidak
 * disimpan di database.
 */
class ChatTyping implements ShouldBroadcastNow
{
    use Dispatchable;

    public function __construct(public int $conversationId) {}

    /** @return array<int, PrivateChannel> */
    public function broadcastOn(): array
    {
        return [
            // Pesan Masuk (daftar dan utas yang sedang dibuka).
            new PrivateChannel('admin.chat'),
            // Panel chat di detail tiket untuk petugas unit.
            new PrivateChannel('chat.'.$this->conversationId),
        ];
    }

    public function broadcastAs(): string
    {
        return 'chat.typing';
    }

    /** @return array{conversation_id: int} */
    public function broadcastWith(): array
    {
        return ['conversation_id' => $this->conversationId];
    }
}
