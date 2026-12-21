<?php

namespace App\Modules\ContactCenter;

use App\Models\ChatConversation;

/**
 * Kode rujukan pendek per percakapan, mis. `CC-24A7`. Mudah disebut warga
 * lewat WhatsApp/telepon dan dipakai untuk mencocokkan chat WhatsApp yang
 * diimpor dengan percakapan & tiketnya.
 */
final class ReferenceCode
{
    /** Tanpa 0/O/1/I/L agar tidak salah baca. */
    public const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

    public const PATTERN = '/\bCC-([23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4,5})\b/';

    public static function generate(): string
    {
        for ($attempt = 0; $attempt < 20; $attempt++) {
            // Setelah beberapa tabrakan, pakai 5 karakter.
            $code = 'CC-'.self::random($attempt < 10 ? 4 : 5);
            if (! ChatConversation::query()->where('kode', $code)->exists()) {
                return $code;
            }
        }

        return 'CC-'.self::random(6);
    }

    /** Kode percakapan; percakapan lama tanpa kode diberi kode saat pertama dibutuhkan. */
    public static function for(ChatConversation $conversation): string
    {
        if ($conversation->kode) {
            return $conversation->kode;
        }
        $conversation->forceFill(['kode' => self::generate()])->saveQuietly();

        return $conversation->kode;
    }

    /** Semua kode rujukan yang disebut dalam teks (huruf besar, unik). */
    public static function find(string $text): array
    {
        preg_match_all(self::PATTERN, strtoupper($text), $m);

        return array_values(array_unique(array_map(fn (string $c) => 'CC-'.$c, $m[1] ?? [])));
    }

    private static function random(int $length): string
    {
        $out = '';
        $max = strlen(self::ALPHABET) - 1;
        for ($i = 0; $i < $length; $i++) {
            $out .= self::ALPHABET[random_int(0, $max)];
        }

        return $out;
    }
}
