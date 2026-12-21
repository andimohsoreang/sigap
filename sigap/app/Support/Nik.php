<?php

namespace App\Support;

use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use RuntimeException;

/**
 * Utilitas NIK (D-01).
 *
 * NIK disimpan terenkripsi (cast `encrypted`) sehingga tidak dapat dicari
 * langsung. Untuk login/pencarian dipakai *blind index*: HMAC-SHA256 dari NIK
 * dengan kunci khusus `NIK_HASH_KEY` (config `app.nik_hash_key`) — TERPISAH
 * dari APP_KEY sehingga rotasi APP_KEY tidak merusak login NIK. Nilai hash
 * deterministik namun tidak dapat dibalik tanpa kunci.
 *
 * Bila kunci kosong: lokal/testing memakai APP_KEY; lingkungan lain melempar
 * {@see RuntimeException} yang jelas. Mengganti kunci WAJIB diikuti
 * `php artisan sigap:rehash-nik`.
 */
final class Nik
{
    /** Blind index NIK; null bila NIK kosong. */
    public static function hash(?string $nik): ?string
    {
        $nik = self::normalize($nik);

        if ($nik === null) {
            return null;
        }

        return hash_hmac('sha256', $nik, self::key());
    }

    /** NIK tersamar untuk tampilan: 4 digit awal + 8 bintang + 4 digit akhir. */
    public static function mask(?string $nik): ?string
    {
        $nik = self::normalize($nik);

        if ($nik === null) {
            return null;
        }

        if (strlen($nik) < 8) {
            return str_repeat('*', strlen($nik));
        }

        return substr($nik, 0, 4).str_repeat('*', 8).substr($nik, -4);
    }

    /** Apakah identifier berbentuk NIK (16 digit angka). */
    public static function looksLikeNik(string $value): bool
    {
        return (bool) preg_match('/^\d{16}$/', trim($value));
    }

    /**
     * Jenis kelamin dan usia dari NIK. Digit 7-12 NIK = tanggal lahir DDMMYY;
     * untuk perempuan tanggalnya ditambah 40. Hanya untuk rekap statistik:
     * NIK diisi warga dan tidak dicek ke Dukcapil. Null bila NIK tidak memuat
     * tanggal lahir yang sah.
     *
     * @return array{jenis_kelamin: 'L'|'P', usia: int}|null
     */
    public static function demographics(?string $nik, ?CarbonInterface $at = null): ?array
    {
        $nik = self::normalize($nik);

        if ($nik === null || ! self::looksLikeNik($nik)) {
            return null;
        }

        $day = (int) substr($nik, 6, 2);
        $month = (int) substr($nik, 8, 2);
        $yy = (int) substr($nik, 10, 2);
        $female = $day > 40;
        $day = $female ? $day - 40 : $day;
        $at = $at ?? now();
        // Dua digit tahun: lebih dari tahun berjalan berarti abad lalu.
        $year = $yy > (int) $at->format('y') ? 1900 + $yy : 2000 + $yy;

        if (! checkdate($month, $day, $year)) {
            return null;
        }

        $age = Carbon::create($year, $month, $day)->diffInYears($at);

        if ($age < 0 || $age > 120) {
            return null;
        }

        return ['jenis_kelamin' => $female ? 'P' : 'L', 'usia' => (int) floor($age)];
    }

    private static function normalize(?string $nik): ?string
    {
        if ($nik === null) {
            return null;
        }

        $nik = trim($nik);

        return $nik === '' ? null : $nik;
    }

    /** Apakah kunci blind index khusus sudah dikonfigurasi. */
    public static function hasDedicatedKey(): bool
    {
        return trim((string) config('app.nik_hash_key')) !== '';
    }

    /**
     * Pastikan kunci tersedia; lempar exception yang jelas bila tidak.
     *
     * @throws RuntimeException
     */
    public static function assertKeyConfigured(): void
    {
        if (! self::hasDedicatedKey() && ! app()->environment('local', 'testing')) {
            throw new RuntimeException(
                'NIK_HASH_KEY belum diatur. Isi NIK_HASH_KEY di .env (mis. hasil `php -r "echo \'base64:\'.base64_encode(random_bytes(32));"`) '
                .'dan JANGAN mengubahnya tanpa menjalankan `php artisan sigap:rehash-nik`.'
            );
        }
    }

    private static function key(): string
    {
        self::assertKeyConfigured();

        $key = self::hasDedicatedKey()
            ? trim((string) config('app.nik_hash_key'))
            : (string) config('app.key');

        if (str_starts_with($key, 'base64:')) {
            $decoded = base64_decode(substr($key, 7), true);

            if ($decoded !== false) {
                return $decoded;
            }
        }

        return $key;
    }
}
