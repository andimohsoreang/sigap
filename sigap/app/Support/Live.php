<?php

namespace App\Support;

use App\Events\LiveChanged;
use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\Referral;
use App\Models\ReferralEvent;
use App\Models\SocialReport;
use App\Models\Ticket;
use App\Models\TicketDisposition;
use App\Models\TicketHistory;
use App\Models\TicketReply;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Pembaruan langsung: setiap perubahan tiket, rujukan, chat, dan pengaduan
 * medsos memberi tanda ke halaman yang sedang terbuka ({@see LiveChanged}).
 *
 * Perubahan dalam satu transaksi dikumpulkan menjadi satu tanda dan baru
 * dikirim setelah transaksi tersimpan. Laporan WBS sengaja tidak disiarkan.
 */
final class Live
{
    /** @var array<string, true> */
    private static array $topics = [];

    /** @var array<string, true> */
    private static array $channels = [];

    /** Nama kanal publik yang tidak bisa ditebak untuk satu objek. */
    public static function channel(string $type, int|string $id): string
    {
        return 'live.'.substr(hash_hmac('sha256', "{$type}:{$id}", (string) config('app.key')), 0, 40);
    }

    /** Pasang pengamat model (dipanggil AppServiceProvider). */
    public static function watch(): void
    {
        $models = [
            Ticket::class, TicketReply::class, TicketHistory::class, TicketDisposition::class,
            Referral::class, ReferralEvent::class,
            ChatConversation::class, ChatMessage::class,
            SocialReport::class,
        ];
        foreach ($models as $model) {
            // Bukan `saved`: itu juga menyala saat tidak ada yang berubah, dan
            // halaman yang menandai pesan terbaca akan memuat ulang terus.
            $model::created(static fn (Model $m) => self::touched($m));
            $model::updated(static fn (Model $m) => self::touched($m));
            $model::deleted(static fn (Model $m) => self::touched($m));
        }
    }

    private static function touched(Model $m): void
    {
        [$topic, $keys] = match (true) {
            $m instanceof Ticket => ['tiket', [['tiket', $m->id], ['warga', $m->reporter_id]]],
            $m instanceof TicketReply, $m instanceof TicketHistory, $m instanceof TicketDisposition => ['tiket', [['tiket', $m->ticket_id]]],
            $m instanceof Referral => ['rujukan', [['rujukan', $m->id]]],
            $m instanceof ReferralEvent => ['rujukan', [['rujukan', $m->referral_id]]],
            $m instanceof ChatConversation => ['chat', [['chat', $m->id]]],
            $m instanceof ChatMessage => ['chat', [['chat', $m->conversation_id]]],
            default => ['medsos', []],
        };

        self::$topics[$topic] = true;
        foreach ($keys as [$type, $id]) {
            if ($id !== null) {
                self::$channels[self::channel($type, $id)] = true;
            }
        }

        // Dipasang tiap perubahan; yang sudah terkirim menjadi tidak berbuat
        // apa-apa. Saat transaksi batal, tanda yang tertinggal ikut siaran
        // berikutnya: halaman hanya memuat ulang sekali lebih banyak.
        DB::afterCommit(static fn () => self::flush());
    }

    private static function flush(): void
    {
        $topics = array_keys(self::$topics);
        $channels = array_keys(self::$channels);
        self::$topics = self::$channels = [];

        if ($topics === []) {
            return;
        }

        try {
            // Kanal Pusher paling banyak 100 per siaran.
            LiveChanged::dispatch($topics, array_slice($channels, 0, 90));
        } catch (\Throwable $e) {
            Log::warning('Siaran pembaruan langsung gagal: '.$e->getMessage());
        }
    }
}
