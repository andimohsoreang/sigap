<?php

namespace App\Modules\WhatsApp;

/** Nomor WhatsApp warga: dinormalkan ke 62…, dicari lewat hash, disamarkan di log. */
final class WhatsAppNumber
{
    /** 08… / +62… / 62… → 62…; selain itu null. */
    public static function normalize(?string $raw): ?string
    {
        $digits = preg_replace('/\D+/', '', (string) $raw) ?? '';
        if (str_starts_with($digits, '0')) {
            $digits = '62'.substr($digits, 1);
        }

        return preg_match('/^[1-9]\d{7,14}$/', $digits) === 1 ? $digits : null;
    }

    /** Hash untuk pencarian percakapan tanpa menyimpan nomor mentah di indeks. */
    public static function hash(string $normalized): string
    {
        return hash_hmac('sha256', 'wa:'.$normalized, (string) config('app.key'));
    }

    /** 6281234567890 → 6281****7890 (untuk log). */
    public static function mask(string $number): string
    {
        $len = strlen($number);

        return $len <= 8 ? str_repeat('*', $len) : substr($number, 0, 4).str_repeat('*', $len - 8).substr($number, -4);
    }

    /** 6281234567890 → 0812-••••-7890 (untuk ditampilkan ke warga/petugas). */
    public static function maskDisplay(string $number): string
    {
        $local = str_starts_with($number, '62') ? '0'.substr($number, 2) : $number;

        return substr($local, 0, 4).'-••••-'.substr($local, -4);
    }

    /** 6281234567890 → 0812-3456-7890 (penulisan lokal untuk petugas). */
    public static function display(string $number): string
    {
        $local = str_starts_with($number, '62') ? '0'.substr($number, 2) : $number;

        return trim(implode('-', str_split($local, 4)), '-');
    }

    /** Tautan wa.me dengan pesan terisi (pesan opsional). */
    public static function link(string $number, ?string $text = null): string
    {
        return 'https://wa.me/'.$number.($text !== null && $text !== '' ? '?text='.rawurlencode($text) : '');
    }
}
