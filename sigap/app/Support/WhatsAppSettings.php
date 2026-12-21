<?php

namespace App\Support;

use App\Models\Setting;
use App\Modules\WhatsApp\WhatsAppNumber;

/**
 * Nomor WhatsApp Contact Center (satu nomor untuk semua alur), diatur di
 * Pengaturan. Kosong = tombol "Chat lewat WhatsApp" tidak ditampilkan.
 */
final class WhatsAppSettings
{
    public const KEY = 'whatsapp_cc_number';

    /** Nama akun WhatsApp Contact Center seperti tertulis di berkas ekspor chat. */
    public const ACCOUNT_KEY = 'whatsapp_cc_account_name';

    /** Id impor tempat nama akun dipelajari otomatis (kosong bila diisi di Pengaturan). */
    public const ACCOUNT_SOURCE_KEY = 'whatsapp_cc_account_source';

    /** Nomor apa adanya seperti diisi admin (mis. "0812-3456-7890"), atau null. */
    public static function number(): ?string
    {
        $value = trim((string) Setting::get(self::KEY, ''));

        return $value !== '' && WhatsAppNumber::normalize($value) !== null ? $value : null;
    }

    /** Nama akun WhatsApp Contact Center di berkas ekspor, atau null bila belum diketahui. */
    public static function accountName(): ?string
    {
        $value = trim((string) Setting::get(self::ACCOUNT_KEY, ''));

        return $value !== '' ? $value : null;
    }

    public static function rememberAccountName(string $name, ?int $learnedFromImport = null): void
    {
        Setting::put(self::ACCOUNT_KEY, mb_substr(trim($name), 0, 80));
        Setting::put(self::ACCOUNT_SOURCE_KEY, $learnedFromImport);
    }

    /** Nama akun dipelajari dari impor ini (bukan diisi admin), jadi boleh dibetulkan bersamanya. */
    public static function accountLearnedFrom(int $importId): bool
    {
        return (int) Setting::get(self::ACCOUNT_SOURCE_KEY, 0) === $importId;
    }

    /** Tautan wa.me ke nomor Contact Center dengan pesan pembuka, atau null. */
    public static function link(?string $text = null): ?string
    {
        $number = self::number();

        return $number !== null ? WhatsAppNumber::link((string) WhatsAppNumber::normalize($number), $text) : null;
    }
}
