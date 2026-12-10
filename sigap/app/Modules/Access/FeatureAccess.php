<?php

namespace App\Modules\Access;

use App\Enums\UserRole;
use App\Models\User;

/**
 * Hak akses fitur panel admin.
 *
 * Urutan penentu untuk Admin Kawasan:
 * 1. checklist khusus admin (`users.fitur`), bila Super Admin memilih "Atur khusus";
 * 2. selain itu fitur bawaan Unit Kerjanya (`units.fitur`), bila sudah diatur;
 * 3. selain itu akses bawaan peran ({@see ADMIN_KAWASAN_DEFAULT}), yaitu akses
 *    Admin Kawasan sebelum checklist ini ada, sehingga tidak ada akses yang
 *    berubah sampai Super Admin mencentang ulang.
 *
 * Super Admin selalu memiliki semua fitur pada tingkat tertinggi; warga dan
 * pegawai tidak memiliki fitur panel apa pun.
 */
final class FeatureAccess
{
    /** @var array<string, string> */
    public const ADMIN_KAWASAN_DEFAULT = [
        'matriks' => 'lihat',
        'tiket' => 'kelola',
        'pesan_masuk' => 'kelola',
        'rujukan' => 'lihat',
        'input_manual' => 'kelola',
        'pengetahuan' => 'kelola',
        'wilayah' => 'lihat',
        'kanal' => 'lihat',
        'portal' => 'lihat',
        'pengaturan' => 'lihat',
    ];

    public const SOURCE_ALL = 'semua';

    public const SOURCE_CUSTOM = 'khusus';

    public const SOURCE_UNIT = 'unit';

    public const SOURCE_ROLE = 'bawaan';

    /** @return array<string, string> fitur => tingkat, urut seperti menu */
    public static function grants(User $user): array
    {
        return match (self::source($user)) {
            self::SOURCE_ALL => self::everything(),
            self::SOURCE_CUSTOM => self::normalize($user->fitur),
            self::SOURCE_UNIT => self::normalize($user->workUnit?->fitur),
            self::SOURCE_ROLE => self::normalize(self::ADMIN_KAWASAN_DEFAULT),
            default => [],
        };
    }

    /** Asal hak akses admin; null untuk pengguna non-admin. */
    public static function source(User $user): ?string
    {
        if ($user->isSuperAdmin()) {
            return self::SOURCE_ALL;
        }
        if ($user->role !== UserRole::AdminKawasan) {
            return null;
        }
        if ($user->fitur !== null) {
            return self::SOURCE_CUSTOM;
        }
        if ($user->unit_id !== null && $user->workUnit?->fitur !== null) {
            return self::SOURCE_UNIT;
        }

        return self::SOURCE_ROLE;
    }

    public static function allows(?User $user, Feature $feature, Level $level = Level::Lihat): bool
    {
        if ($user === null || ! $user->is_active) {
            return false;
        }
        $granted = Level::tryFrom(self::grants($user)[$feature->value] ?? '');

        return $granted !== null && $granted->rank() >= $level->rank();
    }

    /** Halaman pertama yang boleh dibuka admin (dipakai beranda panel). */
    public static function home(User $user): ?string
    {
        foreach (Feature::cases() as $feature) {
            if ($feature->url() !== null && self::allows($user, $feature)) {
                return $feature->url();
            }
        }

        return null;
    }

    /**
     * Rapikan checklist: buang fitur/tingkat yang tidak dikenal dan urutkan
     * seperti menu. Tingkat yang tidak tersedia untuk sebuah fitur (mis.
     * "kelola" untuk Matriks) dibuang, bukan dinaikkan/diturunkan diam-diam.
     *
     * @return array<string, string>
     */
    public static function normalize(mixed $checklist): array
    {
        if (! is_array($checklist)) {
            return [];
        }
        $clean = [];
        foreach (Feature::cases() as $feature) {
            $level = Level::tryFrom((string) ($checklist[$feature->value] ?? ''));
            if ($level !== null && in_array($level, $feature->levels(), true)) {
                $clean[$feature->value] = $level->value;
            }
        }

        return $clean;
    }

    /**
     * Aturan validasi checklist `fitur` ({fitur: tingkat}); fitur atau tingkat
     * yang tidak dikenal ditolak, bukan diabaikan diam-diam.
     *
     * @return list<mixed>
     */
    public static function checklistRules(): array
    {
        return ['nullable', 'array', function (string $attribute, mixed $value, \Closure $fail): void {
            foreach ((array) $value as $key => $level) {
                $feature = Feature::tryFrom((string) $key);
                $parsed = Level::tryFrom((string) $level);
                if ($feature === null || $parsed === null || ! in_array($parsed, $feature->levels(), true)) {
                    $fail('Pilihan akses tidak dikenal: '.$key.'.');

                    return;
                }
            }
        }];
    }

    /** @return array<string, string> */
    public static function everything(): array
    {
        $all = [];
        foreach (Feature::cases() as $feature) {
            $all[$feature->value] = $feature->highest()->value;
        }

        return $all;
    }

    /**
     * Daftar fitur untuk checklist di layar.
     *
     * @return list<array{key: string, label: string, group: string, tingkat: list<array{value: string, arti: string}>}>
     */
    public static function catalog(): array
    {
        return array_map(fn (Feature $f) => [
            'key' => $f->value,
            'label' => $f->label(),
            'group' => $f->group(),
            'tingkat' => array_map(fn (Level $l) => ['value' => $l->value, 'arti' => (string) $f->meaning($l)], $f->levels()),
        ], Feature::cases());
    }
}
