import type { FeatureKey } from '@/lib/fitur';

import type { KonteksTur, Langkah, Tur } from '../types';

/**
 * Tur sambutan panel admin. Semua langkah menyorot penanda tata letak
 * (`admin.*`, `menu.*`), jadi tur berjalan di halaman panel mana pun.
 *
 * Satu admin selalu mendapat tepat satu sambutan. Persona ditentukan oleh
 * {@link personaAdmin}: syarat diperiksa berurutan dan yang pertama cocok
 * menang, sehingga `untuk` tiap tur otomatis mengecualikan persona sebelumnya.
 *
 * Urutan dan alasannya:
 * 1. `super`        Super Admin. Semua fitur kecuali Laporan WBS.
 * 2. `tanpa_akses`  Admin tanpa fitur apa pun (dialihkan ke Pengaturan).
 * 3. `inspektorat`  Punya `wbs` dan TIDAK menangani aduan publik (tidak ada
 *                   Kelola pada fitur penanganan). WBS adalah pekerjaan utamanya.
 * 4. `unit`         Cakupan tiket `unit` dan punya `tiket`: tiket datang lewat
 *                   disposisi. Varian Lihat/Kelola dibedakan lewat `syarat`.
 * 5. `layanan`      Petugas layanan Contact Center: memilah dan mendisposisi
 *                   (`tiket` + `disposisi` Kelola), atau menangani aduan lewat
 *                   chat, rujukan, input manual, atau tiket internal.
 * 6. `pemantau`     Punya fitur, semuanya pada tingkat Lihat.
 * 7. `spesialis`    Sisanya: pengelola Basis Pengetahuan, kanal, pengaturan.
 *
 * Aturan WBS: pemegang `wbs` yang juga menangani aduan publik (punya Kelola
 * pada fitur penanganan) mendapat persona pekerjaan utamanya (unit atau
 * layanan) ditambah satu langkah WBS lewat `syarat`. Pemegang `wbs`
 * lainnya, termasuk yang sisanya hanya Lihat, masuk `inspektorat` supaya
 * aturan kerahasiaan selalu dijelaskan lebih dulu.
 */
export type PersonaAdmin = 'super' | 'tanpa_akses' | 'inspektorat' | 'unit' | 'pemantau' | 'layanan' | 'spesialis';

/** Fitur penanganan aduan publik: Kelola pada salah satunya berarti admin ikut menangani aduan. */
const FITUR_PENANGANAN: FeatureKey[] = ['tiket', 'disposisi', 'tiket_internal', 'pesan_masuk', 'rujukan', 'input_manual'];

const menangani = (c: KonteksTur) => FITUR_PENANGANAN.some((f) => c.boleh(f, 'kelola'));

/** Untuk pemegang `wbs`, Input Manual saja belum berarti menangani aduan publik: Inspektorat memakainya untuk mencatat laporan WBS. */
const menanganiSelainInputManual = (c: KonteksTur) => FITUR_PENANGANAN.some((f) => f !== 'input_manual' && c.boleh(f, 'kelola'));
const tanpaFitur = (c: KonteksTur) => Object.keys(c.fitur ?? {}).length === 0;
const hanyaLihat = (c: KonteksTur) => Object.values(c.fitur ?? {}).every((tingkat) => tingkat === 'lihat');

/** Persona sambutan admin; null untuk tamu dan warga. */
export function personaAdmin(c: KonteksTur): PersonaAdmin | null {
    if (c.peran === 'super_admin') return 'super';
    if (c.peran !== 'admin') return null;
    if (tanpaFitur(c)) return 'tanpa_akses';
    if (c.boleh('wbs') && !menanganiSelainInputManual(c)) return 'inspektorat';
    if (c.cakupanTiket === 'unit' && c.boleh('tiket')) return 'unit';
    if (c.boleh('tiket') && c.boleh('disposisi', 'kelola')) return 'layanan';
    if (hanyaLihat(c)) return 'pemantau';
    if (menangani(c)) return 'layanan';
    return 'spesialis';
}

const untukPersona = (persona: PersonaAdmin) => (c: KonteksTur) => personaAdmin(c) === persona;
const adalahAdmin = (c: KonteksTur) => c.peran === 'admin' || c.peran === 'super_admin';

/** Seluruh panel admin, termasuk `/admin` (beranda panel memakai alamat itu). */
const PANEL = /^\/admin(\/|$)/;

const KELOMPOK = 'Panel Admin';

const LONCENG =
    'Notifikasi untuk akun Anda muncul di lonceng ini, dengan angka merah bila ada yang belum dibaca. Klik satu notifikasi untuk membuka halamannya.';
const AKUN =
    'Lingkaran inisial ini membuka menu akun: nama, peran, dan unit kerja Anda, lalu "Profil & kata sandi" dan "Keluar". Nama dan kata sandi Anda diubah lewat "Profil & kata sandi".';

/** Tiga langkah penutup yang sama di setiap sambutan: lonceng, menu akun, Pusat Panduan. */
function penutup(panduan: string, akun: string = AKUN): Langkah[] {
    return [
        { sorot: 'admin.lonceng', judul: 'Lonceng notifikasi', teks: LONCENG },
        { sorot: 'admin.akun', judul: 'Menu akun', teks: akun },
        { sorot: 'admin.panduan', judul: 'Pusat Panduan', teks: panduan },
    ];
}

const MENU_SESUAI_AKSES: Langkah = {
    sorot: 'admin.menu',
    judul: 'Menu sesuai akses Anda',
    teks: 'Menu panel hanya menampilkan fitur yang diberikan kepada Anda. Di HP, menu dibuka lewat tombol di kiri atas.',
};

const PESAN_MASUK: Langkah = {
    sorot: 'menu.pesan_masuk',
    judul: 'Pesan Masuk',
    teks: 'Angka di menu "Pesan Masuk" adalah pesan warga yang belum dibaca. Daftar "Menunggu petugas" di bawah menu memuat warga yang meminta petugas, paling lama di atas.',
    syarat: (c) => c.boleh('pesan_masuk'),
};

/** Langkah WBS untuk persona yang pekerjaan utamanya bukan WBS. */
const WBS_TAMBAHAN: Langkah = {
    sorot: 'menu.wbs',
    judul: 'Laporan WBS',
    teks: 'Anda juga memegang akses "Laporan WBS". Isinya rahasia dan setiap pembukaan laporan tercatat di Log Aktivitas.',
    syarat: (c) => c.boleh('wbs'),
};

export const TUR: Tur[] = [
    {
        kode: 'S-ADMIN-SUPER',
        jenis: 'sambutan',
        judul: 'Sambutan Super Admin',
        ringkas: 'Susunan panel, tempat mengatur hak akses, dan catatan tentang Laporan WBS.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK,
        untuk: untukPersona('super'),
        halaman: PANEL,
        mulai: '/admin',
        otomatis: true,
        langkah: [
            {
                sorot: 'admin.menu',
                judul: 'Seluruh panel terbuka untuk Anda',
                teks: 'Sebagai Super Admin, Anda melihat semua menu: Kerja harian, Pengetahuan & wilayah, Konfigurasi, dan Administrasi. Di HP, menu dibuka lewat tombol di kiri atas.',
            },
            {
                sorot: 'menu.petugas',
                judul: 'Daftar Admin',
                teks: 'Menu "Daftar Admin" hanya ada untuk Super Admin. Lewat kolom "Hak akses", Anda memilih "Ikuti unit kerja" atau "Atur khusus" untuk tiap admin.',
            },
            {
                sorot: 'menu.unit_kerja',
                judul: 'Unit Kerja',
                teks: 'Tiap unit punya fitur bawaan dan cakupan tiket: "Semua tiket" untuk petugas layanan, "Hanya tiket unitnya" untuk bidang teknis. Admin yang mengikuti unit mewarisi keduanya.',
            },
            {
                judul: 'Laporan WBS tidak termasuk',
                teks: 'Laporan WBS bersifat rahasia, jadi tidak ikut dalam akses Super Admin. Aksesnya Anda berikan lewat checklist hak akses kepada unit atau admin yang berwenang.',
            },
            {
                sorot: 'menu.log_aktivitas',
                judul: 'Log Aktivitas',
                teks: 'Riwayat tindakan semua admin tercatat di "Log Aktivitas". Buka menu ini bila Anda perlu menelusuri siapa melakukan apa dan kapan.',
            },
            ...penutup(
                'Tur tiap halaman dan contoh kasus ada di Pusat Panduan, pada bagian "Halaman ini". Periksa "Daftar Admin" dan "Unit Kerja" lebih dulu agar akses tiap petugas tepat.',
            ),
        ],
    },
    {
        kode: 'S-ADMIN-TANPA-AKSES',
        jenis: 'sambutan',
        judul: 'Sambutan akun tanpa akses',
        ringkas: 'Akun sudah aktif tetapi belum diberi fitur: apa yang bisa dilakukan sambil menunggu.',
        versi: 1,
        durasi: '1 menit',
        kelompok: KELOMPOK,
        untuk: untukPersona('tanpa_akses'),
        halaman: PANEL,
        mulai: '/admin/pengaturan',
        otomatis: true,
        langkah: [
            {
                judul: 'Akun belum punya akses fitur',
                teks: 'Akun Anda sudah aktif, tetapi belum diberi akses fitur apa pun. Hubungi Super Admin agar akses diberikan sesuai tugas Anda.',
            },
            {
                judul: 'Sambil menunggu',
                teks: 'Halaman "Pengaturan" tetap bisa Anda buka untuk memeriksa "Profil saya" dan mengganti kata sandi. Setelah akses diberikan, muat ulang halaman agar menu baru tampil.',
            },
            ...penutup('Setelah akses diberikan, tur untuk tiap halaman tersedia di Pusat Panduan. Tur ini juga bisa Anda ulang dari sana.'),
        ],
    },
    {
        kode: 'S-ADMIN-INSPEKTORAT',
        jenis: 'sambutan',
        judul: 'Sambutan pengelola Laporan WBS',
        ringkas: 'Tempat laporan WBS masuk, aturan kerahasiaan, dan beda akses Lihat dengan Kelola.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK,
        untuk: untukPersona('inspektorat'),
        halaman: PANEL,
        mulai: '/admin',
        otomatis: true,
        langkah: [
            MENU_SESUAI_AKSES,
            {
                sorot: 'menu.wbs',
                judul: 'Laporan WBS',
                teks: 'Laporan dugaan pelanggaran masuk ke menu "Laporan WBS". Angka di menu itu menunjukkan laporan yang perlu perhatian.',
            },
            {
                sorot: 'menu.wbs',
                judul: 'Rahasia dan tercatat',
                teks: 'Isi laporan WBS bersifat rahasia. Setiap pembukaan laporan dan unduhan lampiran tercatat di Log Aktivitas.',
            },
            {
                sorot: 'menu.wbs',
                judul: 'Akses Kelola',
                teks: 'Dengan akses Kelola, Anda menelaah laporan, mengubah status, membalas pelapor, dan mencatat laporan baru. Identitas pelapor terlihat oleh Anda, jadi jaga kerahasiaannya.',
                syarat: (c) => c.boleh('wbs', 'kelola'),
            },
            {
                sorot: 'menu.wbs',
                judul: 'Akses Lihat',
                teks: 'Dengan akses Lihat, Anda membaca daftar dan detail laporan, tetapi identitas pelapor disamarkan. Telaah dan balasan dilakukan petugas dengan akses Kelola.',
                syarat: (c) => !c.boleh('wbs', 'kelola'),
            },
            ...penutup(
                'Tur halaman "Laporan WBS" ada di Pusat Panduan, pada bagian "Halaman ini". Tur untuk menu lain yang Anda miliki juga ada di sana.',
            ),
        ],
    },
    {
        kode: 'S-ADMIN-UNIT',
        jenis: 'sambutan',
        judul: 'Sambutan petugas unit',
        ringkas: 'Tiket datang lewat disposisi: terima atau kembalikan, lalu tanggapi. Juga arti label "Nasional".',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK,
        untuk: untukPersona('unit'),
        halaman: PANEL,
        mulai: '/admin',
        otomatis: true,
        langkah: [
            {
                sorot: 'menu.tiket',
                judul: 'Tiket datang lewat disposisi',
                teks: 'Anda hanya melihat tiket yang didisposisikan ke unit Anda dan sub-unitnya. Tiket baru menunggu di tab "Perlu diterima" pada "Manajemen Tiket".',
            },
            {
                sorot: 'menu.tiket',
                judul: 'Terima atau Kembalikan',
                teks: 'Tekan "Terima" lebih dulu, baru Anda bisa menanggapi pelapor dan mengubah status. Bila tiket bukan urusan unit Anda, tekan "Kembalikan" agar petugas layanan mengalihkannya.',
                syarat: (c) => c.boleh('tiket', 'kelola'),
            },
            {
                sorot: 'menu.tiket',
                judul: 'Akun untuk melihat',
                teks: 'Akun Anda dapat membaca tiket unit, tetapi tidak menanggapinya. "Terima", balasan, dan perubahan status dilakukan rekan seunit dengan akses Kelola.',
                syarat: (c) => !c.boleh('tiket', 'kelola'),
            },
            {
                sorot: 'menu.matriks',
                judul: 'Angka unit dan label "Nasional"',
                teks: 'Matriks hanya menghitung tiket unit Anda. Kartu berlabel "Nasional" memuat angka seluruh Contact Center, bukan angka unit.',
                syarat: (c) => c.boleh('matriks'),
            },
            WBS_TAMBAHAN,
            ...penutup(
                'Tur "Manajemen Tiket" dan contoh kasus petugas unit ada di Pusat Panduan. Buka bagian "Halaman ini" saat Anda berada di halaman yang ingin dipelajari.',
                'Lingkaran inisial ini membuka menu akun. Di bagian atasnya tertulis nama Anda, label "Petugas Unit", dan unit kerja Anda, lalu "Profil & kata sandi" dan "Keluar".',
            ),
        ],
    },
    {
        kode: 'S-ADMIN-PEMANTAU',
        jenis: 'sambutan',
        judul: 'Sambutan akun pemantau',
        ringkas: 'Akun Lihat saja: apa yang bisa dibaca di Matriks, tiket, chat, dan Sebaran Wilayah.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK,
        untuk: untukPersona('pemantau'),
        halaman: PANEL,
        mulai: '/admin',
        otomatis: true,
        langkah: [
            {
                sorot: 'admin.menu',
                judul: 'Akun untuk memantau',
                teks: 'Akun Anda untuk melihat dan memantau, jadi tombol yang mengubah data tidak ditampilkan. Menu hanya memuat fitur yang diberikan kepada Anda.',
            },
            {
                sorot: 'menu.matriks',
                judul: 'Matriks Rekapan',
                teks: 'Rekap pengaduan per periode ada di "Matriks Rekapan": angka utama, rekap per kanal, dan tiket lewat tenggat. Halaman itu bisa dicetak untuk rapat.',
                syarat: (c) => c.boleh('matriks'),
            },
            {
                sorot: 'menu.tiket',
                judul: 'Manajemen Tiket',
                teks: 'Daftar dan detail tiket bisa Anda baca di "Manajemen Tiket". Tanggapan dan perubahan status dilakukan petugas dengan akses Kelola.',
                syarat: (c) => c.boleh('tiket'),
            },
            {
                sorot: 'menu.pesan_masuk',
                judul: 'Pesan Masuk',
                teks: 'Percakapan chat warga bisa Anda baca di "Pesan Masuk". Membalas dan mengambil alih percakapan memerlukan akses Kelola.',
                syarat: (c) => c.boleh('pesan_masuk'),
            },
            {
                sorot: 'menu.wilayah',
                judul: 'Sebaran Wilayah',
                teks: 'Jumlah pengaduan per provinsi asal ada di "Sebaran Wilayah", dengan pilihan periode yang sama seperti Matriks.',
                syarat: (c) => c.boleh('wilayah'),
            },
            ...penutup(
                'Tur tiap halaman ada di Pusat Panduan, pada bagian "Halaman ini". Contoh kasus untuk pemantau, misalnya menelusuri tiket lewat tenggat, juga ada di sana.',
            ),
        ],
    },
    {
        kode: 'S-ADMIN-LAYANAN',
        jenis: 'sambutan',
        judul: 'Sambutan petugas layanan',
        ringkas: 'Memeriksa tiket baru, mendisposisikannya ke unit, lalu Pesan Masuk, Rujukan, dan Input Manual.',
        versi: 2,
        durasi: '2 menit',
        kelompok: KELOMPOK,
        untuk: untukPersona('layanan'),
        halaman: PANEL,
        mulai: '/admin',
        otomatis: true,
        langkah: [
            {
                sorot: 'menu.tiket',
                judul: 'Semua tiket masuk ke Anda',
                teks: 'Pengaduan dari seluruh kanal ada di "Manajemen Tiket", termasuk yang belum didisposisi. Mulai dari tab "Lewat SLA", lalu "Belum didisposisi" bila Anda memegang Disposisi.',
                syarat: (c) => c.boleh('tiket'),
            },
            {
                sorot: 'menu.tiket',
                judul: 'Disposisi ke unit kerja',
                teks: 'Di detail tiket, panel "Disposisi unit" mengirim tiket ke unit yang berwenang. Bila unit mengembalikannya, tiket muncul di tab "Dikembalikan unit" untuk Anda alihkan.',
                syarat: (c) => c.boleh('disposisi', 'kelola'),
            },
            PESAN_MASUK,
            {
                sorot: 'menu.input_manual',
                judul: 'Input Manual',
                teks: 'Aduan lewat telepon, surat, tatap muka, atau media sosial dicatat di "Input Manual". Setelah dicatat, aduan menjadi tiket dan ikut terhitung di rekap.',
                syarat: (c) => c.boleh('input_manual'),
            },
            WBS_TAMBAHAN,
            ...penutup(
                'Tur tiap halaman dan contoh kasus, termasuk memilah dan mendisposisikan tiket, ada di Pusat Panduan. Buka bagian "Halaman ini" saat Anda berada di halamannya.',
            ),
        ],
    },
    {
        kode: 'S-ADMIN-SPESIALIS',
        jenis: 'sambutan',
        judul: 'Sambutan admin spesialis',
        ringkas: 'Untuk pengelola Basis Pengetahuan, kanal, atau pengaturan: menu kerja Anda satu per satu.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK,
        untuk: untukPersona('spesialis'),
        halaman: PANEL,
        mulai: '/admin',
        otomatis: true,
        langkah: [
            MENU_SESUAI_AKSES,
            {
                sorot: 'menu.pengetahuan',
                judul: 'Basis Pengetahuan',
                teks: 'Artikel, dokumen, dan sumber resmi di "Basis Pengetahuan" menjadi sumber jawaban asisten. Hanya artikel berstatus Terbit yang dipakai untuk menjawab warga.',
                syarat: (c) => c.boleh('pengetahuan'),
            },
            {
                sorot: 'menu.terbitkan_pengetahuan',
                judul: 'Tinjau artikel',
                teks: 'Draf yang diajukan penulis menunggu di "Tinjau artikel". Anda mencocokkannya dengan sumber, lalu memilih "Terbitkan" atau "Kembalikan ke draf".',
                syarat: (c) => c.boleh('terbitkan_pengetahuan', 'kelola'),
            },
            {
                sorot: 'menu.kanal',
                judul: 'Manajemen Kanal',
                teks: 'Daftar kanal layanan dan riwayat sinkronnya ada di "Manajemen Kanal". Menambah kanal dan menjalankan sinkron memerlukan akses Kelola.',
                syarat: (c) => c.boleh('kanal'),
            },
            {
                sorot: 'menu.pengaturan',
                judul: 'Pengaturan',
                teks: 'SLA, kategori laporan, dan kanal resmi publik ada di "Pengaturan". Dengan akses Lihat Anda hanya membacanya, dan perubahan memerlukan akses Kelola.',
                syarat: (c) => c.boleh('pengaturan'),
            },
            ...penutup(
                'Tur untuk halaman kerja Anda ada di Pusat Panduan, pada bagian "Halaman ini". Buka halamannya lebih dulu, lalu tekan tombol ini.',
            ),
        ],
    },
    {
        kode: 'T-PANEL-01',
        jenis: 'tips',
        judul: 'Antrean menunggu petugas',
        ringkas: 'Arti daftar "Menunggu petugas" di menu samping.',
        versi: 1,
        durasi: '10 detik',
        kelompok: KELOMPOK,
        untuk: (c) => adalahAdmin(c) && c.boleh('pesan_masuk'),
        halaman: PANEL,
        mulai: '/admin',
        langkah: [
            {
                sorot: 'admin.antrean',
                judul: 'Menunggu petugas',
                teks: 'Warga yang meminta petugas di chat muncul di daftar ini, paling lama menunggu di atas. Klik nama untuk membuka percakapannya di "Pesan Masuk".',
                opsional: true,
                hp: 'lewati',
            },
        ],
    },
    {
        kode: 'T-PANEL-02',
        jenis: 'tips',
        judul: 'Menciutkan menu',
        ringkas: 'Tombol untuk menciutkan menu samping menjadi ikon.',
        versi: 1,
        durasi: '10 detik',
        kelompok: KELOMPOK,
        untuk: adalahAdmin,
        halaman: PANEL,
        mulai: '/admin',
        langkah: [
            {
                sorot: 'admin.ciutkan',
                judul: 'Ciutkan menu',
                teks: 'Tombol ini menciutkan menu menjadi deretan ikon agar halaman lebih lebar. Pilihan Anda diingat di peramban ini.',
                opsional: true,
                hp: 'lewati',
            },
        ],
    },
    {
        kode: 'F-PANEL-PERINGATAN',
        jenis: 'fitur',
        judul: 'Suara dan pemberitahuan browser',
        ringkas: 'Bunyi saat ada pesan warga atau notifikasi baru, dan pemberitahuan saat tab panel tidak dibuka.',
        versi: 1,
        durasi: '1 menit',
        kelompok: KELOMPOK,
        untuk: adalahAdmin,
        halaman: PANEL,
        mulai: '/admin',
        tawarkan: false,
        langkah: [
            {
                sorot: 'admin.lonceng',
                judul: 'Buka lonceng',
                teks: 'Tekan ikon lonceng. Di bagian bawahnya ada "Peringatan di perangkat ini" untuk mengatur suara dan pemberitahuan browser.',
                interaktif: true,
            },
            {
                sorot: 'admin.lonceng',
                judul: 'Suara',
                teks: 'Sakelar "Suara" di bawah lonceng membuat panel berbunyi saat ada pesan warga atau notifikasi baru. Peringatan penting seperti tenggat SLA memakai tiga nada.',
            },
            {
                sorot: 'admin.lonceng',
                judul: 'Pemberitahuan browser',
                teks: 'Nyalakan sakelar "Pemberitahuan browser", lalu pilih "Izinkan" di browser. Pemberitahuan muncul saat tab Contact Center tidak dibuka, dan bila diklik langsung membuka halamannya.',
            },
            {
                judul: 'Perlu diketahui',
                teks: 'Pilihan ini berlaku per perangkat. Suara baru aktif setelah Anda sekali klik di halaman, dan tab panel harus tetap terbuka walau di latar belakang.',
            },
        ],
    },
];
