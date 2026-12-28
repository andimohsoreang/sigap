<?php

namespace App\Services\Notifications;

use App\Models\User;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Support\Str;

/**
 * Riwayat lonceng notifikasi panel admin, disimpan di tabel `notifications`
 * (Laravel database notifications). {@see InAppDriver} menyimpan dulu, lalu
 * menyiarkan lewat Reverb dengan id yang sama, sehingga lonceng tidak
 * menampilkan dua kali dan "Tandai dibaca" berlaku untuk semua halaman.
 */
final class AdminNotifications
{
    public const TYPE = 'in_app';

    /** Jumlah notifikasi terakhir yang tampil di lonceng. */
    public const SHOWN = 15;

    /**
     * @param  array<string, mixed>  $payload  payload NotificationService (title, body, cta_url, event)
     * @return string id notifikasi
     */
    public static function store(User $user, array $payload): string
    {
        $id = (string) Str::uuid();

        $user->notifications()->create([
            'id' => $id,
            'type' => self::TYPE,
            'data' => [
                'event' => (string) ($payload['event'] ?? 'notifikasi'),
                'judul' => (string) ($payload['title'] ?? 'Notifikasi'),
                'isi' => (string) ($payload['body'] ?? ''),
                'url' => self::internalUrl($payload['cta_url'] ?? null),
            ],
        ]);

        return $id;
    }

    /**
     * @return array{items: list<array{id: string, judul: string, isi: string, url: string|null, dibaca: bool, waktu: string|null}>, belum_dibaca: int}
     */
    public static function summary(User $user): array
    {
        $items = $user->notifications()
            ->where('type', self::TYPE)
            ->latest()
            ->limit(self::SHOWN)
            ->get()
            ->map(fn (DatabaseNotification $n) => [
                'id' => $n->id,
                'judul' => (string) ($n->data['judul'] ?? 'Notifikasi'),
                'isi' => (string) ($n->data['isi'] ?? ''),
                'url' => self::internalUrl($n->data['url'] ?? null),
                'dibaca' => $n->read_at !== null,
                'waktu' => $n->created_at?->toIso8601String(),
            ])
            ->all();

        return [
            'items' => $items,
            'belum_dibaca' => $user->unreadNotifications()->where('type', self::TYPE)->count(),
        ];
    }

    public static function markAllRead(User $user): int
    {
        return $user->unreadNotifications()->where('type', self::TYPE)->update(['read_at' => now()]);
    }

    /** Hapus satu notifikasi lonceng milik admin ini; notifikasi akun lain tidak tersentuh. */
    public static function delete(User $user, string $id): int
    {
        return $user->notifications()->where('type', self::TYPE)->whereKey($id)->delete();
    }

    /** Kosongkan lonceng admin ini. */
    public static function deleteAll(User $user): int
    {
        return $user->notifications()->where('type', self::TYPE)->delete();
    }

    /** Hanya tautan relatif di dalam aplikasi ("/admin/..."), bukan situs luar. */
    private static function internalUrl(mixed $url): ?string
    {
        return is_string($url) && str_starts_with($url, '/') && ! str_starts_with($url, '//') ? $url : null;
    }
}
