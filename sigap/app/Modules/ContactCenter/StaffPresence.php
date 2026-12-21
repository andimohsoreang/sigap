<?php

namespace App\Modules\ContactCenter;

use App\Models\User;
use Illuminate\Support\Facades\Cache;

/**
 * Kehadiran petugas di panel: siapa yang sedang membuka percakapan mana
 * (penanda tabrakan) dan kapan terakhir aktif (dasar pembagian otomatis).
 * Disimpan di cache, bukan database, karena hanya berlaku beberapa detik.
 */
class StaffPresence
{
    /** Petugas dianggap masih membuka percakapan selama detak terakhir belum lewat ini. */
    public const VIEW_TTL = 40;

    /** Petugas dianggap ada di panel bila aktif dalam rentang ini. */
    public const ONLINE_MINUTES = 3;

    /**
     * Catat detak petugas. `$conversationId` = percakapan yang sedang dibuka.
     *
     * @return list<array{id: int, nama: string}> petugas lain yang membuka percakapan yang sama
     */
    public function beat(User $user, ?int $conversationId): array
    {
        // Tulis ke database paling sering tiap 30 detik per petugas.
        if ($user->last_seen_at === null || $user->last_seen_at->lt(now()->subSeconds(30))) {
            $user->forceFill(['last_seen_at' => now()])->saveQuietly();
        }
        if ($conversationId === null) {
            return [];
        }

        $key = $this->key($conversationId);
        $lock = Cache::lock($key.':kunci', 3);
        $viewers = $lock->block(2, function () use ($key, $user) {
            $now = now()->timestamp;
            $viewers = collect(Cache::get($key, []))
                ->filter(fn (array $v) => $now - $v['t'] < self::VIEW_TTL)
                ->put($user->id, ['nama' => $user->name, 't' => $now]);
            Cache::put($key, $viewers->all(), self::VIEW_TTL * 2);

            return $viewers;
        });

        return collect($viewers)->except($user->id)
            ->map(fn (array $v, int $id) => ['id' => $id, 'nama' => $v['nama']])
            ->values()->all();
    }

    /** Lepas penanda saat petugas menutup atau pindah percakapan. */
    public function leave(User $user, int $conversationId): void
    {
        $key = $this->key($conversationId);
        $viewers = Cache::get($key, []);
        unset($viewers[$user->id]);
        Cache::put($key, $viewers, self::VIEW_TTL * 2);
    }

    public function isOnline(User $user): bool
    {
        return $user->last_seen_at !== null && $user->last_seen_at->gte(now()->subMinutes(self::ONLINE_MINUTES));
    }

    private function key(int $conversationId): string
    {
        return "cc:dibuka:{$conversationId}";
    }
}
