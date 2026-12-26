<?php

namespace App\Support;

/**
 * Teks bebas (nama, kutipan aduan, ringkasan) di surel Markdown.
 *
 * `{{ }}` hanya meng-escape HTML, bukan Markdown: nama warga berisi
 * `[Klik di sini](https://…)` akan menjadi tautan aktif di surel resmi.
 * Escape `[` membuat CommonMark menampilkannya sebagai teks biasa, jadi
 * tautan maupun gambar (`![…](…)`) tidak terbentuk.
 *
 * Sengaja di templat, bukan lewat Markdown::withSecuredEncoding(): opsi itu
 * hanya berlaku saat templat dikompilasi, sedangkan produksi memakai templat
 * yang sudah dikompilasi lebih dulu oleh `php artisan optimize`.
 */
final class MailText
{
    public static function md(mixed $value): string
    {
        return str_replace('[', '\\[', (string) $value);
    }
}
