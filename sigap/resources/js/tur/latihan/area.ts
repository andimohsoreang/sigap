import type { InfoArea, InfoPeran, KunciArea, PeranLatihan } from './types';

/** Area latihan, urut seperti tampil di halaman Tour. */
export const AREA: InfoArea[] = [
    { kunci: 'beranda', awalan: 'BERANDA', label: 'Beranda dan aksesibilitas', kelompok: 'publik' },
    { kunci: 'chat', awalan: 'CHAT', label: 'Chat TARA', kelompok: 'publik' },
    { kunci: 'rujukan_warga', awalan: 'RUJUKANWARGA', label: 'Halaman rujukan untuk warga', kelompok: 'publik' },
    { kunci: 'formulir', awalan: 'FORMULIR', label: 'Formulir Pengaduan', kelompok: 'publik' },
    { kunci: 'lacak', awalan: 'LACAK', label: 'Lacak Tiket', kelompok: 'publik' },
    { kunci: 'survei', awalan: 'SURVEI', label: 'Survei kepuasan', kelompok: 'publik' },
    { kunci: 'katalog', awalan: 'KATALOG', label: 'Katalog Pengaduan', kelompok: 'publik' },
    { kunci: 'peta', awalan: 'PETA', label: 'Peta Wilayah', kelompok: 'publik' },
    { kunci: 'wbs_publik', awalan: 'WBSPUBLIK', label: 'Laporan WBS (pelapor)', kelompok: 'publik' },
    { kunci: 'internal_pegawai', awalan: 'INTERNALPEGAWAI', label: 'Pengaduan Internal Pegawai', kelompok: 'publik' },
    { kunci: 'akun', awalan: 'AKUN', label: 'Akun warga: daftar, masuk, kata sandi', kelompok: 'akun' },
    { kunci: 'portal_warga', awalan: 'PORTALWARGA', label: 'Portal Warga', kelompok: 'akun' },
    { kunci: 'matriks', awalan: 'MATRIKS', label: 'Matriks Rekapan', kelompok: 'kerja' },
    { kunci: 'tiket', awalan: 'TIKET', label: 'Manajemen Tiket', kelompok: 'kerja' },
    { kunci: 'tiket_detail', awalan: 'TIKETDETAIL', label: 'Detail tiket: tanggapan dan status', kelompok: 'kerja' },
    { kunci: 'disposisi', awalan: 'DISPOSISI', label: 'Disposisi Tiket', kelompok: 'kerja' },
    { kunci: 'pesan_masuk', awalan: 'PESANMASUK', label: 'Pesan Masuk', kelompok: 'kerja' },
    { kunci: 'rujukan', awalan: 'RUJUKAN', label: 'Rujukan', kelompok: 'kerja' },
    { kunci: 'input_manual', awalan: 'INPUTMANUAL', label: 'Input Manual', kelompok: 'kerja' },
    { kunci: 'tiket_internal', awalan: 'TIKETINTERNAL', label: 'Tiket Internal', kelompok: 'kerja' },
    { kunci: 'wbs', awalan: 'WBS', label: 'Laporan WBS', kelompok: 'kerja' },
    { kunci: 'pengetahuan', awalan: 'PENGETAHUAN', label: 'Basis Pengetahuan', kelompok: 'pengetahuan' },
    { kunci: 'terbitkan_pengetahuan', awalan: 'TERBITKAN', label: 'Tinjau artikel', kelompok: 'pengetahuan' },
    { kunci: 'wilayah', awalan: 'WILAYAH', label: 'Sebaran Wilayah', kelompok: 'pengetahuan' },
    { kunci: 'kanal', awalan: 'KANAL', label: 'Manajemen Kanal', kelompok: 'konfigurasi' },
    { kunci: 'portal', awalan: 'PORTAL', label: 'Katalog Portal', kelompok: 'konfigurasi' },
    { kunci: 'pengaturan', awalan: 'PENGATURAN', label: 'Pengaturan', kelompok: 'konfigurasi' },
    { kunci: 'daftar_admin', awalan: 'DAFTARADMIN', label: 'Daftar Admin', kelompok: 'administrasi' },
    { kunci: 'unit_kerja', awalan: 'UNITKERJA', label: 'Unit Kerja dan hak akses', kelompok: 'administrasi' },
    { kunci: 'kesehatan_ai', awalan: 'KESEHATANAI', label: 'Kesehatan AI', kelompok: 'administrasi' },
    { kunci: 'log_aktivitas', awalan: 'LOGAKTIVITAS', label: 'Log Aktivitas', kelompok: 'administrasi' },
    { kunci: 'akun_admin', awalan: 'AKUNADMIN', label: 'Akun admin: masuk, profil, notifikasi', kelompok: 'administrasi' },
];

export const LABEL_KELOMPOK: Record<InfoArea['kelompok'], string> = {
    publik: 'Halaman publik',
    akun: 'Akun warga',
    kerja: 'Kerja harian',
    pengetahuan: 'Pengetahuan dan wilayah',
    konfigurasi: 'Konfigurasi',
    administrasi: 'Administrasi',
};

/** Peran latihan, urut seperti tampil di halaman Tour. */
export const PERAN: InfoPeran[] = [
    {
        kunci: 'pengunjung',
        label: 'Pengunjung',
        ringkas: 'Warga yang belum punya akun: bertanya, melapor, dan melacak laporan tanpa masuk.',
        sisi: 'publik',
    },
    { kunci: 'warga', label: 'Warga berakun', ringkas: 'Warga yang sudah mendaftar: memantau semua laporannya di Portal Warga.', sisi: 'publik' },
    {
        kunci: 'pegawai',
        label: 'Pegawai',
        ringkas: 'Pegawai kementerian yang melaporkan gangguan sarana dan TIK kantor lewat formulir internal.',
        sisi: 'publik',
    },
    { kunci: 'pelapor_wbs', label: 'Pelapor WBS', ringkas: 'Orang yang melaporkan dugaan pelanggaran, dengan atau tanpa identitas.', sisi: 'publik' },
    {
        kunci: 'super_admin',
        label: 'Super Admin',
        ringkas: 'Pengelola panel: mengatur admin, unit kerja, hak akses, dan konfigurasi.',
        sisi: 'admin',
    },
    { kunci: 'pemilah', label: 'Petugas pemilah', ringkas: 'Memeriksa tiket baru dan meneruskannya ke unit yang berwenang.', sisi: 'admin' },
    {
        kunci: 'petugas_unit',
        label: 'Petugas unit',
        ringkas: 'Menerima tiket lewat disposisi, menanggapi pelapor, dan menyelesaikannya.',
        sisi: 'admin',
    },
    {
        kunci: 'layanan',
        label: 'Petugas layanan',
        ringkas: 'Melayani warga di Pesan Masuk, membuat rujukan, dan mencatat laporan dari kanal lain.',
        sisi: 'admin',
    },
    { kunci: 'inspektorat', label: 'Inspektorat', ringkas: 'Menelaah dan menindaklanjuti Laporan WBS yang bersifat rahasia.', sisi: 'admin' },
    {
        kunci: 'spesialis',
        label: 'Admin spesialis',
        ringkas: 'Mengelola satu bidang: Basis Pengetahuan, kanal, portal, atau pengaturan.',
        sisi: 'admin',
    },
    {
        kunci: 'pemantau',
        label: 'Pemantau',
        ringkas: 'Pimpinan atau pengawas dengan akses Lihat: membaca rekap dan tiket tanpa mengubahnya.',
        sisi: 'admin',
    },
];

export const areaDari = (kunci: KunciArea): InfoArea => AREA.find((a) => a.kunci === kunci)!;
export const peranDari = (kunci: PeranLatihan): InfoPeran => PERAN.find((p) => p.kunci === kunci)!;
