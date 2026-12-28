<?php

namespace App\Services\Notifications;

use App\Enums\Feature;
use App\Models\ChatConversation;
use App\Models\User;
use Illuminate\Support\Facades\Cache;

/**
 * Web Push untuk petugas: notifikasi tampil di sistem operasi walau tab
 * Contact Center ditutup, selama browsernya masih berjalan. Pengiriman
 * diantrikan ({@see SendWebPush}) supaya request warga tidak menunggu.
 */
final class WebPush
{
    /** Jeda minimum notifikasi chat per percakapan per petugas. */
    private const JEDA_CHAT_DETIK = 60;

    public static function enabled(): bool
    {
        return filled(config('services.webpush.public_key')) && filled(config('services.webpush.private_key'));
    }

    public static function publicKey(): ?string
    {
        return self::enabled() ? (string) config('services.webpush.public_key') : null;
    }

    /**
     * @param  iterable<User>|User  $users
     * @param  array{judul: string, isi?: string, url?: string|null, tag?: string}  $pesan
     */
    public static function kirim(iterable|User $users, array $pesan): void
    {
        if (! self::enabled()) {
            return;
        }
        $ids = collect($users instanceof User ? [$users] : $users)
            ->filter(fn ($u) => $u instanceof User && $u->isAdmin())
            ->pluck('id')->unique()->values()->all();
        if ($ids === []) {
            return;
        }

        rescue(fn () => SendWebPush::dispatch($ids, [
            'judul' => mb_substr($pesan['judul'], 0, 120),
            'isi' => mb_substr((string) ($pesan['isi'] ?? ''), 0, 240),
            'url' => $pesan['url'] ?? '/admin',
            'tag' => $pesan['tag'] ?? null,
        ])->afterCommit(), report: true);
    }

    /** Pesan warga baru di percakapan yang menunggu petugas. */
    public static function pesanWarga(ChatConversation $conversation): void
    {
        if (! self::enabled()) {
            return;
        }
        $penerima = $conversation->assigned_to !== null
            ? User::query()->whereKey($conversation->assigned_to)->where('is_active', true)->get()
            : User::query()->where('is_active', true)->where('is_serving', true)->get()
                ->filter(fn (User $u) => $u->isAdmin() && $u->canFeature(Feature::PesanMasuk));

        $penerima = $penerima->filter(
            fn (User $u) => Cache::add("webpush:chat:{$conversation->id}:{$u->id}", 1, self::JEDA_CHAT_DETIK),
        );

        self::kirim($penerima, [
            'judul' => 'Pesan baru dari warga',
            'isi' => $conversation->participantName().' menunggu balasan di Pesan Masuk.',
            'url' => '/admin/chat?tab=semua&conversation='.$conversation->id,
            'tag' => 'chat-'.$conversation->id,
        ]);
    }
}
