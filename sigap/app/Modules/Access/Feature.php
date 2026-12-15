<?php

namespace App\Modules\Access;

/**
 * Fitur panel admin yang dapat dicentang per Unit Kerja dan per admin.
 *
 * Daftar Admin, Unit Kerja, dan pengaturan hak akses sengaja TIDAK ada di
 * sini: tetap khusus Super Admin, agar admin tidak dapat memberi dirinya
 * akses penuh.
 */
enum Feature: string
{
    case Matriks = 'matriks';
    case Tiket = 'tiket';
    case Disposisi = 'disposisi';
    case TiketInternal = 'tiket_internal';
    case PesanMasuk = 'pesan_masuk';
    case Rujukan = 'rujukan';
    case InputManual = 'input_manual';
    case Medsos = 'medsos';
    case Wbs = 'wbs';
    case Pengetahuan = 'pengetahuan';
    case TerbitkanPengetahuan = 'terbitkan_pengetahuan';
    case Wilayah = 'wilayah';
    case Kanal = 'kanal';
    case Portal = 'portal';
    case Pengaturan = 'pengaturan';
    case KesehatanAi = 'kesehatan_ai';
    case LogAktivitas = 'log_aktivitas';

    public function label(): string
    {
        return match ($this) {
            self::Matriks => 'Matriks Rekapan',
            self::Tiket => 'Manajemen Tiket',
            self::Disposisi => 'Disposisi Tiket',
            self::TiketInternal => 'Tiket Internal',
            self::PesanMasuk => 'Pesan Masuk',
            self::Rujukan => 'Rujukan',
            self::InputManual => 'Input Manual',
            self::Medsos => 'Pengaduan Media Sosial',
            self::Wbs => 'Laporan WBS',
            self::Pengetahuan => 'Basis Pengetahuan',
            self::TerbitkanPengetahuan => 'Terbitkan Pengetahuan',
            self::Wilayah => 'Sebaran Wilayah',
            self::Kanal => 'Manajemen Kanal',
            self::Portal => 'Katalog Portal',
            self::Pengaturan => 'Pengaturan',
            self::KesehatanAi => 'Kesehatan AI',
            self::LogAktivitas => 'Log Aktivitas',
        };
    }

    /** Kelompok menu samping panel admin. */
    public function group(): string
    {
        return match ($this) {
            self::Matriks, self::Tiket, self::Disposisi, self::TiketInternal, self::PesanMasuk, self::Rujukan, self::InputManual, self::Medsos, self::Wbs => 'kerja',
            self::Pengetahuan, self::TerbitkanPengetahuan, self::Wilayah => 'pengetahuan',
            self::Kanal, self::Portal, self::Pengaturan => 'konfigurasi',
            self::KesehatanAi, self::LogAktivitas => 'admin',
        };
    }

    /** Arti tiap tingkat, untuk checklist (kosong = tingkat itu tidak ada). */
    public function meaning(Level $level): ?string
    {
        return match ($this) {
            self::Matriks => $level === Level::Lihat ? 'Buka dasbor rekapan' : null,
            self::Tiket => $level === Level::Lihat ? 'Daftar, detail, dan lampiran tiket publik' : 'Balas warga, ubah status, tinjau ulang',
            self::Disposisi => $level === Level::Kelola ? 'Disposisi, tarik, atau alihkan tiket ke unit kerja' : null,
            self::TiketInternal => $level === Level::Lihat ? 'Daftar dan detail tiket internal pegawai' : 'Balas dan ubah status tiket internal',
            self::PesanMasuk => $level === Level::Lihat ? 'Baca percakapan chat' : 'Balas, ambil alih, tutup, rujuk, daftarkan akun warga',
            self::Rujukan => $level === Level::Lihat ? 'Daftar rujukan, catatan dan pesan; tandai berhasil, alihkan, atau tutup rujukan milik sendiri' : 'Tandai berhasil, alihkan, atau tutup semua rujukan; papan beban petugas',
            self::InputManual => $level === Level::Kelola ? 'Catat tiket dari kanal lain' : null,
            self::Medsos => $level === Level::Lihat ? 'Rekap aduan media sosial dan unduh rekapnya' : 'Catat aduan media sosial lalu jadikan tiket, rujuk, atau tandai sudah dijawab',
            self::Wbs => $level === Level::Lihat ? 'Daftar dan detail laporan WBS, identitas pelapor disamarkan' : 'Telaah, ubah status, balas pelapor, catat laporan, lihat identitas pelapor',
            self::Pengetahuan => $level === Level::Lihat ? 'Daftar artikel, dokumen, dan sumber resmi' : 'Tulis draf artikel, unggah dokumen, tambah dan sinkron sumber',
            self::TerbitkanPengetahuan => $level === Level::Kelola ? 'Tinjau, terbitkan, kembalikan, dan hapus artikel, dokumen, sumber' : null,
            self::Wilayah => $level === Level::Lihat ? 'Peta dan daftar kawasan' : 'Tambah, ubah, dan hapus semua kawasan',
            self::Kanal => $level === Level::Lihat ? 'Daftar kanal dan riwayat sinkron' : 'Tambah kanal dan sinkron integrasi',
            self::Portal => $level === Level::Lihat ? 'Daftar portal dan cek tautan' : 'Tambah, ubah, dan hapus portal',
            self::Pengaturan => $level === Level::Lihat ? 'Lihat SLA, kategori, notifikasi, kanal publik' : 'Ubah pengaturan, kanal publik, dan kategori',
            self::KesehatanAi => $level === Level::Lihat ? 'Pantau kinerja dan anggaran AI' : null,
            self::LogAktivitas => $level === Level::Lihat ? 'Riwayat tindakan semua admin' : null,
        };
    }

    /** @return list<Level> tingkat yang tersedia untuk fitur ini */
    public function levels(): array
    {
        return array_values(array_filter(Level::cases(), fn (Level $l) => $this->meaning($l) !== null));
    }

    /** Tingkat tertinggi fitur ini (yang dimiliki Super Admin). */
    /**
     * Fitur rahasia: TIDAK otomatis dimiliki Super Admin. Hanya unit atau
     * admin yang dicentang khusus (Inspektorat) yang bisa membukanya.
     */
    public function restricted(): bool
    {
        return $this === self::Wbs;
    }

    public function highest(): Level
    {
        $levels = $this->levels();

        return end($levels);
    }

    /** Alamat halaman fitur, untuk mengarahkan admin ke fitur pertama yang ia punya. */
    public function url(): ?string
    {
        return match ($this) {
            self::Matriks => '/admin/matriks',
            self::Tiket => '/admin/tiket',
            self::TiketInternal => '/admin/tiket-internal',
            self::PesanMasuk => '/admin/chat',
            self::Rujukan => '/admin/rujukan',
            self::InputManual => '/admin/input-manual',
            self::Medsos => '/admin/medsos',
            self::Wbs => '/admin/wbs',
            self::Pengetahuan => '/admin/pengetahuan',
            self::TerbitkanPengetahuan => '/admin/pengetahuan/tinjau',
            self::Wilayah => '/admin/kawasan',
            self::Kanal => '/admin/kanal',
            self::Portal => '/admin/portal',
            self::Pengaturan => '/admin/pengaturan',
            self::KesehatanAi => '/admin/kesehatan-ai',
            self::LogAktivitas => '/admin/log-aktivitas',
            self::Disposisi => null,
        };
    }
}
