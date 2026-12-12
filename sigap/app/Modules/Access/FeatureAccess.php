<?php

namespace App\Modules\Access;

use App\Enums\UserRole;
use App\Models\Ticket;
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
 * Super Admin selalu memiliki semua fitur pada tingkat tertinggi; warga tidak
 * memiliki fitur panel apa pun.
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

    /** Cakupan tiket: semua tiket. */
    public const SCOPE_ALL = 'semua';

    /** Cakupan tiket: hanya tiket yang didisposisikan ke unitnya (+ sub-unit). */
    public const SCOPE_UNIT = 'unit';

    /** @var \WeakMap<User, list<int>|null>|null cache id unit per objek pengguna (satu permintaan) */
    private static ?\WeakMap $unitIdsCache = null;

    /**
     * Cakupan tiket admin. Super Admin selalu semua. Admin "Atur khusus"
     * memakai pilihannya sendiri; selain itu mengikuti unit kerjanya.
     */
    public static function ticketScope(User $user): string
    {
        if (! $user->isAdmin() || $user->isSuperAdmin()) {
            return self::SCOPE_ALL;
        }
        $scope = $user->fitur !== null ? $user->cakupan_tiket : $user->workUnit?->cakupan_tiket;

        return $scope === self::SCOPE_UNIT ? self::SCOPE_UNIT : self::SCOPE_ALL;
    }

    /**
     * Unit yang tiketnya boleh dilihat admin: null = semua tiket; daftar id =
     * hanya tiket berdisposisi ke unit itu (unit sendiri + sub-unitnya).
     * Admin bercakupan unit tanpa unit kerja tidak melihat tiket apa pun.
     *
     * @return list<int>|null
     */
    public static function ticketUnitIds(User $user): ?array
    {
        if (self::ticketScope($user) === self::SCOPE_ALL) {
            return null;
        }
        self::$unitIdsCache ??= new \WeakMap;
        if (! isset(self::$unitIdsCache[$user])) {
            self::$unitIdsCache[$user] = $user->workUnit?->selfAndDescendantIds() ?? [];
        }

        return self::$unitIdsCache[$user];
    }

    /** Apakah tiket ini masuk cakupan tiket admin (unit penangannya). */
    public static function coversTicket(User $user, Ticket $ticket): bool
    {
        $ids = self::ticketUnitIds($user);

        return $ids === null || ($ticket->unit_id !== null && in_array($ticket->unit_id, $ids, true));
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
            // Fitur rahasia (WBS) tidak ikut "semua fitur" Super Admin.
            if ($feature->restricted()) {
                continue;
            }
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
