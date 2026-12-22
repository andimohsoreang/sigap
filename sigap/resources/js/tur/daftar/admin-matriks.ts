import type { KonteksTur, Tur } from '../types';

/**
 * Tur Matriks Rekapitulasi (`/admin/matriks`, juga beranda panel `/admin`) dan
 * Sebaran Wilayah (`/admin/kawasan`).
 *
 * Tiga keadaan yang dibedakan lewat `untuk`, `syarat`, dan `opsional`:
 * - admin tanpa `tiket`: halaman hanya memuat kartu "Anda belum punya akses
 *   tiket" dan "Layanan chat TARA" (F-MATRIKS-01 punya langkah khusus);
 * - admin bercakupan unit: angka hanya tiket unitnya, kartu lintas unit
 *   berlabel "Nasional";
 * - admin Lihat saja: semua tur di sini hanya membaca, dan langkah tindak
 *   lanjut di contoh kasus dibedakan menurut `tiket` Lihat atau Kelola.
 * Kartu yang hanya ada bila periode berisi tiket diberi `opsional`.
 */

/** Matriks dirender di `/admin` (beranda) dan `/admin/matriks`. */
const HALAMAN_MATRIKS = /^\/admin(\/matriks)?\/?$/;
const MULAI_MATRIKS = '/admin/matriks';
const HALAMAN_WILAYAH = '/admin/kawasan';

const KELOMPOK_MATRIKS = 'Matriks Rekapan';
const KELOMPOK_WILAYAH = 'Sebaran Wilayah';

const adaMatriks = (c: KonteksTur) => c.boleh('matriks');
const adaTiket = (c: KonteksTur) => c.boleh('tiket');
const kelolaTiket = (c: KonteksTur) => c.boleh('tiket', 'kelola');
const cakupanUnit = (c: KonteksTur) => c.cakupanTiket === 'unit';
/** Rekap tiket hanya tampil bila admin juga punya Manajemen Tiket. */
const rekapTampil = (c: KonteksTur) => adaMatriks(c) && adaTiket(c);

export const TUR: Tur[] = [
    {
        kode: 'F-MATRIKS-01',
        jenis: 'fitur',
        judul: 'Mengenal Matriks Rekapitulasi',
        ringkas: 'Periode, provinsi, enam angka utama, tabel rekap, dan cara mencetak.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK_MATRIKS,
        untuk: adaMatriks,
        halaman: HALAMAN_MATRIKS,
        mulai: MULAI_MATRIKS,
        langkah: [
            {
                sorot: 'matriks.periode',
                judul: 'Periode',
                teks: 'Halaman ini dibuka pada bulan berjalan. Pilih bulan lain atau "Semua waktu" untuk melihat rekap periode itu.',
            },
            {
                sorot: 'matriks.provinsi',
                judul: 'Provinsi asal aduan',
                teks: 'Pilih provinsi untuk melihat aduan dari provinsi itu saja. Provinsi diisi pelapor atau petugas saat aduan dibuat, bukan wilayah tugas Anda.',
                syarat: adaTiket,
            },
            {
                sorot: 'matriks.tanpa-akses-tiket',
                judul: 'Anda belum punya akses tiket',
                teks: 'Rekap tiket hanya tampil untuk admin dengan akses "Manajemen Tiket". Minta Super Admin menambahkannya bila Anda perlu melihat rekap pengaduan.',
                syarat: (c) => !adaTiket(c),
            },
            {
                sorot: 'matriks.kpi',
                judul: 'Enam angka utama',
                teks: 'Kartu ini merangkum laporan masuk, jumlah pelapor, tiket berjalan, lewat tenggat, selesai tepat waktu, dan lama penyelesaian pada periode terpilih.',
                syarat: (c) => adaTiket(c) && !cakupanUnit(c),
            },
            {
                sorot: 'matriks.kpi',
                judul: 'Angka unit Anda',
                teks: 'Enam kartu ini hanya menghitung tiket yang didisposisikan ke unit Anda dan sub-unitnya. Tiket yang belum didisposisi atau sudah dikembalikan ke petugas layanan tidak ikut.',
                syarat: (c) => adaTiket(c) && cakupanUnit(c),
            },
            {
                sorot: 'matriks.kpi',
                judul: 'Baca keterangan kecilnya',
                teks: 'Kartu "Lewat tenggat" menyebut tambahan dari periode lain bila ada tiket lama yang masih terlambat. "Lama penyelesaian" memakai hari kalender, sedangkan target SLA memakai hari kerja.',
                syarat: adaTiket,
            },
            {
                sorot: 'matriks.rekap',
                judul: 'Tabel rekap',
                teks: 'Tabel ini memecah tiket per kanal layanan dan per tahap. Tab di kartu ini mengganti barisnya menjadi "Kategori", "Provinsi", atau "Petugas".',
                syarat: adaTiket,
            },
            {
                sorot: 'matriks.layanan',
                judul: 'Layanan chat TARA',
                teks: 'Ringkasan layanan chat tetap bisa Anda lihat: berapa percakapan selesai oleh TARA dan berapa yang ditangani petugas. Kartu ini mengikuti periode yang dipilih.',
                syarat: (c) => !adaTiket(c),
            },
            {
                sorot: 'matriks.cetak',
                judul: 'Cetak atau unduh',
                teks: '"Print" mencetak halaman ini beserta periode dan saringan yang aktif. "Unduh Excel" menyimpan seluruh rekap per sheet, hanya angka tanpa identitas pelapor; CSV tersedia di sebelahnya.',
            },
        ],
    },
    {
        kode: 'F-MATRIKS-02',
        jenis: 'fitur',
        judul: 'Tabel rekap, grafik, dan saringan klik',
        ringkas: 'Mengganti sudut pandang tabel, menyaring halaman dengan klik, dan membuka daftar tiketnya.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK_MATRIKS,
        untuk: rekapTampil,
        halaman: HALAMAN_MATRIKS,
        mulai: MULAI_MATRIKS,
        tawarkan: false,
        langkah: [
            {
                sorot: 'matriks.sumbu',
                judul: 'Empat sudut pandang',
                teks: 'Pilih "Kanal layanan", "Kategori", "Provinsi", atau "Petugas" untuk mengganti isi baris. Angka di tiap baris tetap dipecah per tahap.',
            },
            {
                sorot: 'matriks.baris-pertama',
                judul: 'Klik nama baris',
                teks: 'Klik nama di awal baris untuk menyaring seluruh halaman ke baris itu. Klik sekali lagi untuk melepas saringannya.',
                opsional: true,
            },
            {
                sorot: 'matriks.rekap-tabel',
                judul: 'Klik angka untuk daftar tiket',
                teks: 'Klik angka pada kolom tahap untuk membuka daftar tiketnya di "Manajemen Tiket", dengan periode dan saringan yang sama. Angka 0 tidak bisa diklik.',
            },
            {
                sorot: 'matriks.rekap-tabel',
                judul: 'Kolom "Lewat tenggat" dan "SLA"',
                teks: 'Kolom "Lewat tenggat" menghitung tiket belum selesai yang melewati tenggat. Kolom "SLA" adalah persen tiket selesai sebelum tenggat: hijau mulai 85, kuning mulai 60, merah di bawahnya.',
            },
            {
                sorot: 'matriks.tampilan',
                judul: 'Tampilan "Grafik"',
                teks: 'Tampilan "Grafik" menggambar batang per status untuk tiap baris, dan klik nama di grafik membuka tiketnya di "Manajemen Tiket". Saat dicetak, tabel tetap ikut tercetak.',
            },
            {
                sorot: 'matriks.saringan',
                judul: 'Saringan aktif',
                teks: 'Baris "Disaring:" menampilkan saringan yang terpasang. Klik satu chip untuk melepasnya, atau "Lepas semua" untuk kembali ke angka keseluruhan.',
                opsional: true,
            },
            {
                sorot: 'matriks.peta',
                judul: 'Saring dari peta',
                teks: 'Klik provinsi di peta untuk menyaring halaman ke provinsi itu, dan klik lagi untuk kembali ke nasional. Arahkan kursor ke provinsi untuk melihat rinciannya.',
            },
            {
                sorot: 'matriks.demografi',
                judul: 'Data pelapor',
                teks: 'Kartu ini membagi pelapor menurut jenis kelamin dan kelompok usia, dihitung per orang dan ikut saringan periode serta provinsi. Keduanya dibaca dari NIK yang diisi pelapor, jadi pelapor tanpa NIK masuk Tidak diketahui.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'F-MATRIKS-03',
        jenis: 'fitur',
        judul: 'Alur penanganan, tren, dan komposisi',
        ringkas: 'Pintu masuk tiket, tahap penanganan, yang ditangani tanpa tiket, dan cara membaca grafik tren.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK_MATRIKS,
        untuk: rekapTampil,
        halaman: HALAMAN_MATRIKS,
        mulai: MULAI_MATRIKS,
        tawarkan: false,
        langkah: [
            {
                sorot: 'matriks.pintu-masuk',
                judul: 'Pintu masuk',
                teks: 'Bagian ini menghitung asal tiket pada periode terpilih: formulir web, input manual petugas, atau chat TARA yang diteruskan ke petugas.',
            },
            {
                sorot: 'matriks.tahap',
                judul: 'Tahap penanganan',
                teks: 'Tiap kotak menghitung tiket per tahap, dengan tanda merah bila ada yang lewat tenggat. Klik satu tahap untuk menyaring daftar tiket di bawah; angka rekap tidak berubah.',
            },
            {
                sorot: 'matriks.tanpa-tiket',
                judul: 'Ditangani tanpa tiket',
                teks: 'Baris ini menghitung percakapan yang dijawab TARA, dirujuk ke portal, atau diarahkan ke PPID tanpa menjadi tiket. Angkanya hanya mengikuti periode, bukan saringan klik.',
                syarat: (c) => !cakupanUnit(c),
            },
            {
                sorot: 'matriks.tanpa-tiket',
                judul: 'Label "Nasional"',
                teks: 'Baris "Ditangani tanpa tiket" berlabel "Nasional": angkanya untuk seluruh Contact Center, bukan hanya unit Anda. Jangan memakainya sebagai angka unit.',
                syarat: cakupanUnit,
            },
            {
                sorot: 'matriks.tren',
                judul: 'Tren masuk dan selesai',
                teks: 'Garis "Selesai" dihitung dari tanggal selesai, termasuk tiket yang masuk sebelum periode ini. Karena itu jumlahnya bisa berbeda dari tahap "Selesai" di atas.',
                opsional: true,
            },
            {
                sorot: 'matriks.komposisi',
                judul: 'Komposisi status',
                teks: 'Grafik ini membagi tiket periode terpilih menurut status. Klik nama status di keterangannya untuk menyaring daftar tiket di bawah ke status itu.',
                opsional: true,
            },
            {
                sorot: 'matriks.daftar-tiket',
                judul: 'Daftar tiket',
                teks: 'Hasil saringan tahap muncul di daftar ini. Anda juga bisa mencari nomor atau judul, menyaring dampak dan status, lalu membuka detail lewat ikon mata.',
            },
        ],
    },
    {
        kode: 'F-MATRIKS-04',
        jenis: 'fitur',
        judul: 'Kepuasan warga dan layanan chat',
        ringkas: 'Membaca IKM, nilai per unsur, IKM per tahun, dan kartu layanan chat TARA.',
        versi: 1,
        durasi: '1 menit',
        kelompok: KELOMPOK_MATRIKS,
        untuk: rekapTampil,
        halaman: HALAMAN_MATRIKS,
        mulai: MULAI_MATRIKS,
        tawarkan: false,
        langkah: [
            {
                sorot: 'matriks.ikm',
                judul: 'Indeks Kepuasan Masyarakat',
                teks: 'IKM bernilai 25 sampai 100, dihitung dari survei warga atas tiket pada periode ini. Huruf A sampai D menunjukkan mutu pelayanan, disertai jumlah respondennya.',
            },
            {
                sorot: 'matriks.ikm-unsur',
                judul: 'Nilai per unsur',
                teks: 'Sembilan unsur survei dinilai pada skala 1 sampai 4. Unsur dengan rata-rata di bawah 2,6 ditandai merah.',
            },
            {
                sorot: 'matriks.ikm-tahunan',
                judul: 'IKM per tahun',
                teks: 'Baris ini menampilkan IKM tahun berjalan dan tahun sebelumnya dari seluruh survei. Angkanya tidak ikut periode maupun saringan halaman.',
                syarat: (c) => !cakupanUnit(c),
                opsional: true,
            },
            {
                sorot: 'matriks.ikm-tahunan',
                judul: 'IKM per tahun berlabel "Nasional"',
                teks: 'Baris berlabel "Nasional" ini adalah IKM per tahun seluruh Contact Center. IKM di atasnya tetap dihitung dari survei tiket unit Anda.',
                syarat: cakupanUnit,
                opsional: true,
            },
            {
                sorot: 'matriks.layanan',
                judul: 'Layanan chat TARA',
                teks: 'Kartu ini membagi semua percakapan chat pada periode ini menurut hasil akhirnya, lalu merinci yang ditangani petugas. Kartu ini tidak ikut saringan di atas.',
                syarat: (c) => !cakupanUnit(c),
            },
            {
                sorot: 'matriks.layanan',
                judul: 'Layanan chat berlabel "Nasional"',
                teks: 'Kartu berlabel "Nasional" ini memuat hasil percakapan chat seluruh Contact Center pada periode ini. Angkanya tidak terbatas pada unit Anda dan tidak ikut saringan.',
                syarat: cakupanUnit,
            },
        ],
    },
    {
        kode: 'F-MATRIKS-05',
        jenis: 'fitur',
        judul: 'Kinerja petugas, SLA, dan lewat tenggat',
        ringkas: 'Tiket per petugas, aturan tepat waktu, target SLA per dampak, dan daftar tiket yang terlambat.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK_MATRIKS,
        untuk: rekapTampil,
        halaman: HALAMAN_MATRIKS,
        mulai: MULAI_MATRIKS,
        tawarkan: false,
        langkah: [
            {
                sorot: 'matriks.kosong',
                judul: 'Periode ini masih kosong',
                teks: 'Kartu ini tampil bila belum ada tiket pada periode terpilih. Pilih bulan lain atau "Semua waktu" untuk melihat kinerja petugas dan tenggat.',
                opsional: true,
            },
            {
                sorot: 'matriks.petugas',
                judul: 'Tiket per petugas',
                teks: 'Tiap batang adalah satu petugas, dipecah menurut hasil tiketnya. Klik nama petugas untuk membuka tiketnya di "Manajemen Tiket".',
                opsional: true,
            },
            {
                sorot: 'matriks.petugas-tabel',
                judul: 'Aturan "tepat waktu"',
                teks: 'Tepat waktu berarti selesai sebelum tenggat SLA. Tiket selesai tanpa tenggat dihitung terpisah, jadi "Selesai tepat SLA" hanya menghitung tiket bertenggat.',
                opsional: true,
            },
            {
                sorot: 'matriks.target-sla',
                judul: 'Target SLA per dampak',
                teks: 'Tabel ini memuat target respons dan penyelesaian tiap tingkat dampak. Tenggat dihitung dalam hari kerja, dan kategori dengan SLA khusus memakai yang lebih ketat.',
                opsional: true,
            },
            {
                sorot: 'matriks.sla-dampak',
                judul: 'Ketepatan per dampak',
                teks: 'Grafik ini membandingkan tiket yang selesai tepat waktu, selesai terlambat, masih aman, dan lewat SLA untuk tiap tingkat dampak.',
                opsional: true,
            },
            {
                sorot: 'matriks.perlu-tindakan',
                judul: 'Perlu tindakan',
                teks: 'Kartu merah ini memuat tiket yang melewati tenggat, urut dari keterlambatan terlama, paling banyak delapan. Peringatan EWS juga dikirim ke petugas dan koordinator.',
                opsional: true,
            },
            {
                sorot: 'matriks.buka-tiket',
                judul: 'Daftar lengkapnya',
                teks: 'Tautan "Buka di Manajemen Tiket" menampilkan semua tiket lewat tenggat dengan periode dan saringan yang sama, tidak hanya yang teratas.',
                opsional: true,
            },
            {
                sorot: 'matriks.lewat-luar-periode',
                judul: 'Terlambat dari periode lain',
                teks: 'Pita ini muncul bila periode terpilih bersih, tetapi masih ada tiket terlambat dari periode lain. Tekan "Lihat semua waktu" untuk menampilkannya.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'F-WILAYAH-01',
        jenis: 'fitur',
        judul: 'Mengenal Sebaran Wilayah',
        ringkas: 'Periode, asal data provinsi, daftar provinsi, dan cara membuka tiketnya.',
        versi: 1,
        durasi: '1 menit',
        kelompok: KELOMPOK_WILAYAH,
        untuk: (c) => c.boleh('wilayah'),
        halaman: HALAMAN_WILAYAH,
        mulai: HALAMAN_WILAYAH,
        langkah: [
            {
                sorot: 'wilayah.periode',
                judul: 'Periode',
                teks: 'Halaman ini memakai pilihan periode yang sama dengan Matriks dan dibuka pada bulan berjalan. Pilih bulan lain atau "Semua waktu" di sini.',
            },
            {
                sorot: 'wilayah.tanpa-akses-tiket',
                judul: 'Anda belum punya akses tiket',
                teks: 'Jumlah pengaduan per provinsi hanya tampil untuk admin dengan akses "Manajemen Tiket". Minta Super Admin menambahkannya bila Anda memerlukannya.',
                syarat: (c) => !adaTiket(c),
            },
            {
                sorot: 'wilayah.info',
                judul: 'Asal data',
                teks: 'Provinsi dipilih warga di chat atau formulir, atau oleh petugas di Input Manual. Lokasi adalah teks bebas dari pelapor, jadi penulisannya bisa beragam.',
            },
            {
                sorot: 'wilayah.tabel',
                judul: 'Daftar provinsi',
                teks: 'Provinsi diurutkan dari jumlah pengaduan terbanyak, dengan kolom total, berjalan, selesai, dan lewat SLA. Di layar sempit sebagian kolom disembunyikan.',
                syarat: (c) => adaTiket(c) && !cakupanUnit(c),
                opsional: true,
            },
            {
                sorot: 'wilayah.tabel',
                judul: 'Provinsi dari tiket unit Anda',
                teks: 'Daftar ini hanya menghitung tiket yang didisposisikan ke unit Anda, urut dari provinsi terbanyak. Di layar sempit sebagian kolom disembunyikan.',
                syarat: (c) => adaTiket(c) && cakupanUnit(c),
                opsional: true,
            },
            {
                sorot: 'wilayah.baris-pertama',
                judul: 'Buka tiket provinsi',
                teks: 'Klik nama provinsi untuk membuka tiketnya di "Manajemen Tiket", tersaring provinsi dan periode yang sama. Batang di bawah nama membandingkannya dengan provinsi teratas.',
                syarat: adaTiket,
                opsional: true,
            },
            {
                sorot: 'wilayah.kosong',
                judul: 'Belum ada data',
                teks: 'Belum ada pengaduan berprovinsi pada periode ini. Coba pilih bulan lain atau "Semua waktu".',
                syarat: adaTiket,
                opsional: true,
            },
            {
                sorot: 'wilayah.tanpa-provinsi',
                judul: 'Tanpa provinsi',
                teks: 'Pengaduan yang tidak mencantumkan provinsi dihitung di catatan ini dan tidak masuk daftar di atas.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'K-MATRIKS-01',
        jenis: 'kasus',
        judul: 'Menyiapkan angka untuk rapat mingguan',
        ringkas: 'Dari memilih periode dan memeriksa saringan sampai mencetak rekap untuk rapat.',
        versi: 1,
        durasi: '3 menit',
        kelompok: KELOMPOK_MATRIKS,
        untuk: rekapTampil,
        halaman: HALAMAN_MATRIKS,
        mulai: MULAI_MATRIKS,
        langkah: [
            {
                sorot: 'matriks.periode',
                judul: 'Pilih periode rapat',
                teks: 'Untuk rapat mingguan, biarkan periode pada bulan berjalan. Pilih bulan lain bila rapat membahas bulan yang sudah lewat.',
            },
            {
                sorot: 'matriks.saringan',
                judul: 'Periksa saringan lebih dulu',
                teks: 'Bila baris "Disaring:" tampil, semua angka hanya untuk saringan itu. Tekan "Lepas semua" bila rapat membutuhkan angka keseluruhan.',
                opsional: true,
            },
            {
                sorot: 'matriks.kpi',
                judul: 'Ini angka unit Anda',
                teks: 'Angka yang Anda bawa ke rapat hanya menghitung tiket unit Anda. Sebutkan itu saat melaporkan agar tidak dikira angka seluruh Contact Center.',
                syarat: cakupanUnit,
            },
            {
                sorot: 'matriks.kpi',
                judul: 'Angka yang biasa ditanyakan',
                teks: 'Catat "Laporan masuk", "Tiket berjalan", "Lewat tenggat", dan "Selesai tepat waktu". Sebutkan juga tambahan dari periode lain bila tertulis di kartu lewat tenggat.',
            },
            {
                sorot: 'matriks.rekap',
                judul: 'Rincian per kanal atau kategori',
                teks: 'Pakai tab "Kanal layanan" atau "Kategori" untuk menunjukkan asal dan jenis aduan. Kolom "Lewat tenggat" memperlihatkan baris yang paling perlu dibahas.',
            },
            {
                sorot: 'matriks.perlu-tindakan',
                judul: 'Tiket yang perlu dibahas',
                teks: 'Daftar ini memuat tiket yang paling lama melewati tenggat beserta petugasnya. Bawa nomor tiketnya ke rapat agar tindak lanjutnya jelas.',
                opsional: true,
            },
            {
                sorot: 'matriks.tampilan',
                judul: 'Tabel ikut tercetak',
                teks: 'Anda boleh memakai tampilan "Grafik" saat presentasi di layar. Saat dicetak, tabel rekap tetap ikut tercetak.',
            },
            {
                sorot: 'matriks.cetak',
                judul: 'Cetak atau simpan PDF',
                teks: 'Tekan "Print", lalu pilih printer atau simpan sebagai PDF. Baris atas cetakan memuat periode, provinsi, dan tulisan "Disaring" bila ada saringan aktif.',
            },
            {
                judul: 'Tidak ada data yang berubah',
                teks: 'Memilih periode, menyaring, dan mencetak hanya membaca data. Tidak ada tiket yang berubah dan tidak ada notifikasi yang terkirim.',
            },
        ],
    },
    {
        kode: 'K-MATRIKS-02',
        jenis: 'kasus',
        judul: 'Petugas unit membaca Matriks unitnya',
        ringkas: 'Mana angka unit, mana angka berlabel "Nasional", dan cara turun ke tiket unit.',
        versi: 1,
        durasi: '3 menit',
        kelompok: KELOMPOK_MATRIKS,
        untuk: (c) => rekapTampil(c) && cakupanUnit(c),
        halaman: HALAMAN_MATRIKS,
        mulai: MULAI_MATRIKS,
        langkah: [
            {
                sorot: 'matriks.kpi',
                judul: 'Hanya tiket unit Anda',
                teks: 'Semua kartu ini menghitung tiket yang didisposisikan ke unit Anda dan sub-unitnya. Tiket yang masih di petugas layanan belum ikut terhitung.',
            },
            {
                sorot: 'matriks.tahap',
                judul: 'Tahap tiket unit',
                teks: 'Klik satu tahap untuk melihat tiketnya di daftar bawah. Tiket yang dikembalikan ke petugas layanan keluar dari hitungan unit, jadi angka bisa turun tanpa ada yang selesai.',
            },
            {
                sorot: 'matriks.tanpa-tiket',
                judul: 'Label "Nasional"',
                teks: 'Bagian berlabel "Nasional" memuat angka seluruh Contact Center. Jangan memasukkannya ke laporan unit Anda.',
            },
            {
                sorot: 'matriks.ikm',
                judul: 'Kepuasan atas tiket unit',
                teks: 'IKM periode ini dihitung dari survei warga atas tiket unit Anda. Baris IKM per tahun di bawahnya berlabel "Nasional".',
            },
            {
                sorot: 'matriks.layanan',
                judul: 'Layanan chat bukan angka unit',
                teks: 'Kartu "Layanan chat TARA" juga berlabel "Nasional". Isinya hasil percakapan chat seluruh Contact Center pada periode ini.',
            },
            {
                sorot: 'matriks.perlu-tindakan',
                judul: 'Tenggat unit',
                teks: 'Tiket unit yang melewati tenggat tampil di sini, urut dari yang paling lama terlambat. Peringatan EWS untuk tiket itu juga dikirim ke petugas dan koordinator.',
                opsional: true,
            },
            {
                sorot: 'matriks.rekap-tabel',
                judul: 'Buka tiketnya',
                teks: 'Klik angka di tabel untuk membuka tiketnya di "Manajemen Tiket". Tiket yang baru didisposisikan menunggu di tab "Perlu diterima".',
            },
            {
                sorot: 'menu.tiket',
                judul: 'Terima sebelum menanggapi',
                teks: 'Di detail tiket, tekan "Terima" agar unit Anda tercatat menangani tiket itu. Setelah itu Anda bisa menanggapi pelapor dan mengubah status.',
                syarat: kelolaTiket,
            },
            {
                sorot: 'menu.tiket',
                judul: 'Akun Anda untuk melihat',
                teks: 'Anda dapat membaca tiket unit, tetapi "Terima" dan tanggapan dilakukan rekan seunit dengan akses Kelola. Sampaikan nomor tiket yang perlu segera ditangani.',
                syarat: (c) => !kelolaTiket(c),
            },
        ],
    },
    {
        kode: 'K-MATRIKS-03',
        jenis: 'kasus',
        judul: 'Pemantau menelusuri tiket lewat tenggat',
        ringkas: 'Dari angka merah di Matriks sampai detail tiket yang paling lama terlambat.',
        versi: 1,
        durasi: '3 menit',
        kelompok: KELOMPOK_MATRIKS,
        untuk: rekapTampil,
        halaman: HALAMAN_MATRIKS,
        mulai: MULAI_MATRIKS,
        langkah: [
            {
                sorot: 'matriks.kpi',
                judul: 'Mulai dari angka merah',
                teks: 'Kartu "Lewat tenggat" menghitung tiket belum selesai yang melewati tenggat pada periode ini. Tambahan dari periode lain berarti ada tiket lama yang juga masih terlambat.',
            },
            {
                sorot: 'matriks.rekap-tabel',
                judul: 'Cari penyumbang terbesar',
                teks: 'Lihat kolom "Lewat tenggat" untuk menemukan kanal dengan angka terbesar. Ganti tab ke "Kategori" atau "Petugas" untuk melihatnya dari sisi lain.',
            },
            {
                sorot: 'matriks.baris-pertama',
                judul: 'Saring ke satu baris',
                teks: 'Klik nama baris yang ingin ditelusuri. Seluruh halaman, termasuk kartu "Perlu tindakan", lalu hanya menampilkan tiket dari baris itu.',
                opsional: true,
            },
            {
                sorot: 'matriks.perlu-tindakan',
                judul: 'Yang paling lama terlambat',
                teks: 'Tiket teratas adalah yang paling lama melewati tenggat. Perhatikan kolom "Petugas": tulisan "Belum ditugaskan" berarti belum ada yang memegang tiket itu.',
                opsional: true,
            },
            {
                sorot: 'matriks.perlu-tindakan-pertama',
                judul: 'Buka detail tiket',
                teks: 'Klik nomor tiket untuk membuka detailnya dan membaca riwayat penanganannya. Membuka detail tidak mengubah apa pun pada tiket.',
                opsional: true,
            },
            {
                sorot: 'matriks.buka-tiket',
                judul: 'Lihat semuanya',
                teks: 'Tautan "Buka di Manajemen Tiket" menampilkan seluruh tiket lewat tenggat dengan periode dan saringan yang sama.',
                opsional: true,
            },
            {
                sorot: 'matriks.lewat-luar-periode',
                judul: 'Periode ini bersih',
                teks: 'Bila pita merah ini yang tampil, tiket terlambat berasal dari periode lain. Tekan "Lihat semua waktu" untuk menelusurinya.',
                opsional: true,
            },
            {
                judul: 'Tindak lanjut untuk pemantau',
                teks: 'Akun Anda hanya untuk melihat, jadi tanggapan dan perubahan status dilakukan petugas. Sampaikan nomor tiket yang terlambat kepada koordinator atau petugasnya.',
                syarat: (c) => !kelolaTiket(c),
            },
            {
                judul: 'Tindak lanjut',
                teks: 'Dari detail tiket, Anda dapat menanggapi pelapor atau memperbarui status sesuai cakupan Anda. Tur "Manajemen Tiket" menjelaskan langkahnya.',
                syarat: kelolaTiket,
            },
        ],
    },
    {
        kode: 'K-MATRIKS-04',
        jenis: 'kasus',
        judul: 'Membandingkan kinerja petugas',
        ringkas: 'Membaca batang per petugas, persen tepat SLA, dan menyaring halaman ke satu petugas.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK_MATRIKS,
        untuk: rekapTampil,
        halaman: HALAMAN_MATRIKS,
        mulai: MULAI_MATRIKS,
        langkah: [
            {
                sorot: 'matriks.petugas',
                judul: 'Satu batang, satu petugas',
                teks: 'Bandingkan panjang batang dan warnanya: merah berarti tiket berjalan yang sudah lewat tenggat. Delapan petugas dengan tiket terbanyak tampil lebih dulu.',
                opsional: true,
            },
            {
                sorot: 'matriks.petugas-tabel',
                judul: 'Jangan hanya jumlah tiket',
                teks: 'Lihat juga "Selesai tepat SLA" dan "Rata-rata respons". Persen tepat SLA hanya dihitung dari tiket selesai yang punya tenggat.',
                opsional: true,
            },
            {
                sorot: 'matriks.sumbu',
                judul: 'Tab "Petugas"',
                teks: 'Buka tab "Petugas" untuk melihat tiket tiap petugas per tahap dalam satu tabel, termasuk baris "Belum ditugaskan".',
            },
            {
                sorot: 'matriks.baris-pertama',
                judul: 'Fokus ke satu petugas',
                teks: 'Klik nama petugas untuk menyaring seluruh halaman ke tiketnya. Angka utama, tenggat, dan IKM lalu dihitung dari tiket petugas itu saja.',
                opsional: true,
            },
            {
                sorot: 'matriks.ikm',
                judul: 'Kepuasan atas tiketnya',
                teks: 'Setelah disaring, IKM periode ini hanya berasal dari survei tiket petugas tersebut. Perhatikan jumlah respondennya sebelum menyimpulkan.',
            },
            {
                sorot: 'matriks.saringan',
                judul: 'Lanjut ke petugas berikutnya',
                teks: 'Tekan "Lepas semua" untuk kembali ke angka keseluruhan, lalu ulangi untuk petugas lain.',
                opsional: true,
            },
            {
                judul: 'Hanya membaca',
                teks: 'Semua langkah ini hanya membaca data. Tidak ada penugasan atau status tiket yang berubah.',
            },
        ],
    },
    {
        kode: 'K-WILAYAH-01',
        jenis: 'kasus',
        judul: 'Mencari provinsi dengan aduan terbanyak',
        ringkas: 'Provinsi teratas bulan ini, keadaan tiketnya, lalu membuka isi aduannya.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK_WILAYAH,
        untuk: (c) => c.boleh('wilayah') && adaTiket(c),
        halaman: HALAMAN_WILAYAH,
        mulai: HALAMAN_WILAYAH,
        langkah: [
            {
                sorot: 'wilayah.periode',
                judul: 'Pastikan bulan ini',
                teks: 'Periode dibuka pada bulan berjalan. Bila Anda sempat menggantinya, pilih kembali bulan ini.',
            },
            {
                sorot: 'wilayah.baris-pertama',
                judul: 'Baris pertama jawabannya',
                teks: 'Daftar diurutkan dari jumlah terbanyak, jadi provinsi teratas ada di baris pertama. Batang di bawah nama membandingkan provinsi lain dengannya.',
                opsional: true,
            },
            {
                sorot: 'wilayah.tabel',
                judul: 'Baca kolom lainnya',
                teks: 'Kolom "Berjalan", "Selesai", dan "Lewat SLA" menunjukkan keadaan tiket dari provinsi itu. Di layar lebar, "Lokasi teratas" memuat lokasi yang paling sering ditulis pelapor.',
                opsional: true,
            },
            {
                sorot: 'wilayah.kosong',
                judul: 'Bulan ini masih kosong',
                teks: 'Belum ada pengaduan berprovinsi bulan ini. Pilih "Semua waktu" untuk melihat provinsi terbanyak sejak awal.',
                opsional: true,
            },
            {
                sorot: 'wilayah.tanpa-provinsi',
                judul: 'Yang tidak terhitung',
                teks: 'Pengaduan tanpa provinsi tidak masuk peringkat ini. Jumlahnya tertulis di catatan bawah tabel.',
                opsional: true,
            },
            {
                sorot: 'wilayah.baris-pertama',
                judul: 'Buka isi aduannya',
                teks: 'Klik nama provinsi untuk membuka tiketnya di "Manajemen Tiket", tersaring provinsi dan bulan yang sama. Membuka daftar itu tidak mengubah data.',
                opsional: true,
            },
            {
                sorot: 'matriks.peta',
                judul: 'Lihat di peta Matriks',
                teks: 'Peta di Matriks menampilkan sebaran yang sama untuk bulan berjalan. Klik provinsi di peta untuk menyaring seluruh rekap ke provinsi itu.',
                syarat: adaMatriks,
                halaman: MULAI_MATRIKS,
            },
        ],
    },
    {
        kode: 'T-MATRIKS-01',
        jenis: 'tips',
        judul: 'Halaman sedang tersaring',
        ringkas: 'Muncul saat saringan klik pertama kali terpasang di Matriks.',
        versi: 1,
        durasi: '10 detik',
        kelompok: KELOMPOK_MATRIKS,
        untuk: adaMatriks,
        halaman: HALAMAN_MATRIKS,
        mulai: MULAI_MATRIKS,
        langkah: [
            {
                sorot: 'matriks.saringan',
                judul: 'Halaman sedang tersaring',
                teks: 'Seluruh halaman sekarang tersaring, termasuk angka utama dan daftar tiket. Klik chip untuk melepas satu saringan, atau tekan "Lepas semua".',
                opsional: true,
            },
        ],
    },
    {
        kode: 'T-MATRIKS-02',
        jenis: 'tips',
        judul: 'Arti label "Nasional"',
        ringkas: 'Untuk petugas unit: bagian mana di Matriks yang bukan angka unit.',
        versi: 1,
        durasi: '10 detik',
        kelompok: KELOMPOK_MATRIKS,
        untuk: (c) => rekapTampil(c) && cakupanUnit(c),
        halaman: HALAMAN_MATRIKS,
        mulai: MULAI_MATRIKS,
        langkah: [
            {
                sorot: 'matriks.tanpa-tiket',
                judul: 'Arti label "Nasional"',
                teks: 'Label "Nasional" menandai angka seluruh Contact Center. Angka lain di halaman ini hanya menghitung tiket unit Anda.',
                opsional: true,
            },
        ],
    },
];
