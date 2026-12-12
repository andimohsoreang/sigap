<?php

namespace App\Modules\Wbs;

use App\Models\Unit;
use App\Support\Provinces;

/**
 * Daftar pilihan dan aturan alur Laporan WBS (docs/SPEC-WBS.md §3).
 * Satu sumber untuk validasi, tampilan publik, dan panel admin.
 */
final class Wbs
{
    public const MAKS_BERKAS = 5;

    public const MAKS_BERKAS_PESAN = 3;

    /** Selaras batas server (upload_max_filesize 6M). */
    public const MAKS_MB = 5;

    /** Total ukuran berkas sekali kirim, selaras batas server (post_max_size 12M). */
    public const MAKS_TOTAL_MB = 10;

    /** Batas jumlah seluruh berkas satu laporan (bukti awal + tambahan). */
    public const MAKS_BERKAS_TOTAL = 30;

    public const KODE_PANJANG = 10;

    public const UNIT_LAIN = 'Lainnya / tidak tahu';

    public const JENIS = [
        'korupsi' => 'Korupsi, suap, atau gratifikasi',
        'pungli' => 'Pungutan liar',
        'wewenang' => 'Penyalahgunaan wewenang atau jabatan',
        'benturan' => 'Benturan kepentingan',
        'pengadaan' => 'Pelanggaran pengadaan barang/jasa',
        'keuangan' => 'Penyimpangan keuangan atau aset negara',
        'etik' => 'Pelanggaran kode etik atau disiplin pegawai',
        'lainnya' => 'Lainnya',
    ];

    public const STATUS_DITERIMA = 'diterima';

    public const STATUS_DITELAAH = 'ditelaah';

    public const STATUS_DITINDAKLANJUTI = 'ditindaklanjuti';

    public const STATUS_SELESAI = 'selesai';

    public const STATUS_TIDAK = 'tidak_ditindaklanjuti';

    public const STATUS = [
        self::STATUS_DITERIMA => 'Diterima',
        self::STATUS_DITELAAH => 'Ditelaah',
        self::STATUS_DITINDAKLANJUTI => 'Ditindaklanjuti',
        self::STATUS_SELESAI => 'Selesai',
        self::STATUS_TIDAK => 'Tidak dapat ditindaklanjuti',
    ];

    /** Status boleh pindah ke mana; status akhir tidak punya tujuan. */
    public const TRANSISI = [
        self::STATUS_DITERIMA => [self::STATUS_DITELAAH, self::STATUS_TIDAK],
        self::STATUS_DITELAAH => [self::STATUS_DITINDAKLANJUTI, self::STATUS_TIDAK],
        self::STATUS_DITINDAKLANJUTI => [self::STATUS_SELESAI, self::STATUS_TIDAK],
        self::STATUS_SELESAI => [],
        self::STATUS_TIDAK => [],
    ];

    public const STATUS_AKHIR = [self::STATUS_SELESAI, self::STATUS_TIDAK];

    /** Urutan langkah yang ditampilkan ke pelapor. */
    public const LANGKAH = [self::STATUS_DITERIMA, self::STATUS_DITELAAH, self::STATUS_DITINDAKLANJUTI, self::STATUS_SELESAI];

    public const HASIL = [
        'terbukti' => 'Terbukti',
        'tidak_terbukti' => 'Tidak terbukti',
        'dilimpahkan' => 'Dilimpahkan',
    ];

    public const SUMBER_WEB = 'web';

    public const SUMBER = [
        self::SUMBER_WEB => 'Formulir web',
        'surat' => 'Surat',
        'tatap_muka' => 'Tatap muka',
        'telepon' => 'Telepon',
        'email' => 'Email',
        'limpahan' => 'Limpahan instansi lain',
    ];

    public const STATUS_PELAPOR = [
        'pegawai' => 'Pegawai Kementerian',
        'masyarakat' => 'Masyarakat',
        'rekanan' => 'Rekanan atau penyedia',
        'lainnya' => 'Lainnya',
    ];

    public const BERLANGSUNG = [
        'ya' => 'Ya',
        'tidak' => 'Tidak',
        'tidak_tahu' => 'Tidak tahu',
    ];

    public const EVENT_DIBUAT = 'dibuat';

    public const EVENT_STATUS = 'status';

    public const EVENT_CATATAN = 'catatan_internal';

    public const EVENT_PESAN_PETUGAS = 'pesan_petugas';

    public const EVENT_PESAN_PELAPOR = 'pesan_pelapor';

    public const EVENT_PENELAAH = 'penelaah';

    /** Jenis riwayat yang boleh dilihat pelapor (catatan internal dan penelaah tidak). */
    public const EVENT_PUBLIK = [self::EVENT_DIBUAT, self::EVENT_STATUS, self::EVENT_PESAN_PETUGAS, self::EVENT_PESAN_PELAPOR];

    /**
     * @param  array<string, string>  $map
     * @return list<array{value: string, label: string}>
     */
    public static function opsi(array $map): array
    {
        $opsi = [];
        foreach ($map as $value => $label) {
            $opsi[] = ['value' => (string) $value, 'label' => $label];
        }

        return $opsi;
    }

    /**
     * @param  array<string, string>  $map
     * @return array{value: string, label: string}|null
     */
    public static function pasangan(array $map, ?string $value): ?array
    {
        return $value === null || $value === '' ? null : ['value' => $value, 'label' => $map[$value] ?? $value];
    }

    /** @return list<array{value: string, label: string}> status tujuan yang sah dari status ini */
    public static function transisi(string $status): array
    {
        return array_map(
            fn (string $s) => ['value' => $s, 'label' => self::STATUS[$s]],
            self::TRANSISI[$status] ?? [],
        );
    }

    public static function bolehPindah(string $dari, string $ke): bool
    {
        return in_array($ke, self::TRANSISI[$dari] ?? [], true);
    }

    public static function akhir(string $status): bool
    {
        return in_array($status, self::STATUS_AKHIR, true);
    }

    /** Sumber untuk laporan yang dicatat admin (tanpa formulir web). */
    public static function sumberAdmin(): array
    {
        return array_diff_key(self::SUMBER, [self::SUMBER_WEB => true]);
    }

    /**
     * Pilihan isian formulir laporan (publik dan admin).
     *
     * @return array<string, mixed>
     */
    public static function formProps(): array
    {
        return [
            'jenis' => self::opsi(self::JENIS),
            'units' => [
                ...Unit::query()->active()->orderBy('sort')->orderBy('name')->pluck('name')->unique()->values()->all(),
                self::UNIT_LAIN,
            ],
            'provinsi' => Provinces::ALL,
            'status_pelapor' => self::opsi(self::STATUS_PELAPOR),
            'maks_berkas' => self::MAKS_BERKAS,
            'maks_mb' => self::MAKS_MB,
        ];
    }
}
