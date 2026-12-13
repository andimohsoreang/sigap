/**
 * Kontrak data latihan: use case per fitur dan per peran, dari skenario
 * berhasil sampai gagal, serta roadmap latihan per peran. Ditampilkan di
 * halaman Tour (/admin/tour, khusus Super Admin).
 *
 * Isi (latihan/daftar/*.ts, latihan/roadmap.ts) hanya data: tanpa komponen,
 * tanpa efek samping. Use case dijalankan orang, bukan mesin: tidak ada langkah
 * yang dikerjakan otomatis, jadi halaman Tour sendiri tidak mengubah data.
 */

/** Peran latihan. Empat pertama tanpa akun admin; sisanya persona admin (lihat personaAdmin di tur/daftar/admin-sambutan.ts). */
export type PeranLatihan =
    | 'pengunjung'
    | 'warga'
    | 'pegawai'
    | 'pelapor_wbs'
    | 'super_admin'
    | 'pemilah'
    | 'petugas_unit'
    | 'pemantau'
    | 'inspektorat'
    | 'layanan'
    | 'spesialis';

/** Kunci area (fitur atau halaman). Daftar dan labelnya ada di area.ts. */
export type KunciArea =
    | 'beranda'
    | 'chat'
    | 'rujukan_warga'
    | 'formulir'
    | 'lacak'
    | 'survei'
    | 'katalog'
    | 'peta'
    | 'wbs_publik'
    | 'internal_pegawai'
    | 'akun'
    | 'portal_warga'
    | 'matriks'
    | 'tiket'
    | 'tiket_detail'
    | 'disposisi'
    | 'tiket_internal'
    | 'pesan_masuk'
    | 'rujukan'
    | 'input_manual'
    | 'wbs'
    | 'pengetahuan'
    | 'terbitkan_pengetahuan'
    | 'wilayah'
    | 'kanal'
    | 'portal'
    | 'pengaturan'
    | 'daftar_admin'
    | 'unit_kerja'
    | 'kesehatan_ai'
    | 'log_aktivitas'
    | 'akun_admin';

export type JenisSkenario = 'berhasil' | 'gagal';

/**
 * Mengapa skenario gagal terjadi.
 * - isian: data yang diketik atau dipilih tidak sah (validasi).
 * - akses: peran atau hak akses tidak cukup.
 * - keadaan: data sedang dalam keadaan yang tidak mengizinkan aksi (mis. tiket sudah selesai).
 * - batas: ukuran berkas, jumlah percobaan, kuota, atau batas waktu terlampaui.
 * - sesi: belum masuk, sesi habis, tautan kedaluwarsa atau sudah dipakai.
 * - sistem: layanan pendukung tidak tersedia (AI mati, email belum terkirim, portal tidak bisa dijangkau).
 */
export type SebabGagal = 'isian' | 'akses' | 'keadaan' | 'batas' | 'sesi' | 'sistem';

export type Skenario = {
    /** `<kode use case>-B<n>` untuk berhasil, `<kode use case>-G<n>` untuk gagal. */
    kode: string;
    jenis: JenisSkenario;
    /** Maksimal 90 karakter. Untuk gagal, sebut kesalahannya: "Tenggat diisi tanggal lampau". */
    judul: string;
    /** Wajib untuk gagal, dilarang untuk berhasil. */
    sebab?: SebabGagal;
    /** Yang dilakukan peserta, satu aksi per butir, urut. Nama tombol persis seperti di layar, dalam tanda kutip. */
    langkah: string[];
    /** Yang terlihat di layar dan yang terjadi di sistem setelah langkah terakhir. */
    hasil: string[];
    /**
     * Potongan teks persis yang tampil di layar pada skenario ini (pesan galat, pesan sukses,
     * label status). Disalin dari kode tanpa bagian yang berubah-ubah (nama, nomor). Tes memeriksa
     * tiap potongan benar-benar ada di kode sumber, jadi jangan menulis dari ingatan.
     */
    pesan?: string[];
    /** Wajib untuk gagal: cara memperbaiki sampai aksi berhasil, atau siapa yang perlu dihubungi. */
    pemulihan?: string[];
    /** true = skenario ini membuat atau mengubah data bila dijalankan sampai habis. */
    ubahData: boolean;
};

export type UseCase = {
    /** `UC-<AWALAN AREA>-<NN>`, mis. UC-TIKET-01. Awalan ada di area.ts. */
    kode: string;
    area: KunciArea;
    /** Maksimal 90 karakter, berupa tugas: "Memverifikasi tiket baru lalu mendisposisikannya". */
    judul: string;
    /** Cerita singkat: siapa, melapor atau mengerjakan apa, lewat mana. 1 sampai 3 kalimat. */
    situasi: string;
    /** Peran yang menjalankan use case ini. */
    peran: PeranLatihan[];
    /** Hak akses yang diperlukan, ditulis biasa: "Manajemen Tiket (Kelola), Disposisi Tiket (Kelola), cakupan semua tiket". Kosong untuk publik. */
    akses?: string;
    tingkat: 'dasar' | 'lanjut';
    /** Perkiraan waktu seluruh skenario, mis. '10 menit'. */
    durasi: string;
    /** Alamat tempat latihan dimulai, diawali "/". Untuk halaman berparameter pakai alamat daftar terdekat. */
    halaman: string;
    /** Yang harus sudah ada sebelum mulai (akun, hak akses, data). */
    prasyarat: string[];
    /** Isian contoh yang dipakai peserta. Jangan data pribadi sungguhan. */
    dataContoh?: string[];
    /** Yang terjadi di belakang layar pada skenario berhasil: email, notifikasi, log aktivitas, perubahan status. */
    dibelakang?: string[];
    /** Kode tur terkait (F-, K-, T-) yang sebaiknya ditonton lebih dulu. Harus ada di tur/daftar. */
    tur?: string[];
    /** Skenario berhasil dulu (minimal 1), lalu gagal (minimal 2). */
    skenario: Skenario[];
};

export type InfoArea = {
    kunci: KunciArea;
    /** Awalan kode use case: UC-<awalan>-NN. */
    awalan: string;
    label: string;
    kelompok: 'publik' | 'akun' | 'kerja' | 'pengetahuan' | 'konfigurasi' | 'administrasi';
};

export type InfoPeran = {
    kunci: PeranLatihan;
    label: string;
    /** Satu kalimat: siapa orang ini dan apa pekerjaannya di Contact Center. */
    ringkas: string;
    sisi: 'publik' | 'admin';
};

export type TahapRoadmap = {
    /** `RM-<PERAN>-<n>`, mis. RM-PEMILAH-1. */
    kode: string;
    judul: string;
    /** Satu kalimat: kemampuan yang didapat setelah tahap ini. */
    tujuan: string;
    /** Mis. 'Hari 1 · 45 menit'. */
    waktu: string;
    /** Tur yang ditonton lebih dulu (kode dari tur/daftar). */
    tur: string[];
    /** Use case yang dilatih, urut dari yang paling mudah. */
    useCase: string[];
    /** Tanda tahap ini lulus, bisa diperiksa pelatih. */
    lulus: string[];
};

export type Roadmap = {
    peran: PeranLatihan;
    /** Hak akses yang perlu disiapkan Super Admin sebelum latihan. Kosong untuk peran publik. */
    persiapan: string[];
    tahap: TahapRoadmap[];
};
