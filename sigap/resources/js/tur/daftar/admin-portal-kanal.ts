import type { KonteksTur, Tur } from '../types';

/**
 * Katalog Portal dan Manajemen Kanal.
 * Katalog Portal: `portal` Lihat boleh mengecek tautan tanpa menyimpan hasilnya, Kelola mengubah katalog.
 * Manajemen Kanal: `kanal` Lihat membaca, Kelola menambah kanal dan menjalankan uji sinkron.
 */
const lihatPortal = (c: KonteksTur) => c.peran === 'super_admin' || c.boleh('portal');
const kelolaPortal = (c: KonteksTur) => c.peran === 'super_admin' || c.boleh('portal', 'kelola');
const lihatKanal = (c: KonteksTur) => c.peran === 'super_admin' || c.boleh('kanal');
const kelolaKanal = (c: KonteksTur) => c.peran === 'super_admin' || c.boleh('kanal', 'kelola');

export const TUR: Tur[] = [
    {
        kode: 'F-PORTALADMIN-01',
        jenis: 'fitur',
        judul: 'Mengenal Katalog Portal',
        ringkas: 'Daftar portal tujuan rujukan, arti status tautan, tombol "Cek", dan isi formulir portal.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Katalog Portal',
        untuk: lihatPortal,
        halaman: '/admin/portal',
        langkah: [
            {
                sorot: 'portaladmin.statistik',
                judul: 'Ringkasan katalog',
                teks: '"Dilacak sampai berhasil" adalah portal yang rujukannya didampingi petugas sampai warga memasukkan bukti. "Tidak dapat diakses" menghitung portal aktif yang gagal dicek.',
            },
            {
                sorot: 'portaladmin.info-lihat',
                judul: 'Akses Anda: melihat',
                teks: 'Anda dapat melihat katalog dan mengecek tautan. Menambah, mengubah, dan menghapus portal butuh akses Kelola Katalog Portal.',
                syarat: (c) => !kelolaPortal(c),
            },
            {
                sorot: 'portaladmin.tabel',
                judul: 'Daftar portal',
                teks: 'Setiap baris memuat nama, kode, kegunaan, dan alamat portal. Portal "Khusus pegawai" tidak pernah ditawarkan ke warga.',
            },
            {
                sorot: 'portaladmin.kesehatan',
                judul: 'Status tautan hanya informasi',
                teks: 'Sistem mengecek portal aktif setiap jam. Rujukan tidak pernah diblokir, jadi alamat portal tetap ditampilkan ke warga walau statusnya "Tidak dapat diakses".',
                opsional: true,
            },
            {
                sorot: 'portaladmin.cek',
                judul: 'Cek sekarang',
                teks: '"Cek" memeriksa tautan portal saat ini juga. Karena Anda punya akses Kelola, hasilnya disimpan dan tampil di kolom "Tautan".',
                syarat: kelolaPortal,
                opsional: true,
            },
            {
                sorot: 'portaladmin.cek',
                judul: 'Cek tanpa menyimpan',
                teks: '"Cek" memeriksa tautan portal saat ini juga. Dengan akses Lihat, hasilnya hanya tampil sebagai pesan dan tidak disimpan ke katalog.',
                syarat: (c) => !kelolaPortal(c),
                opsional: true,
            },
            {
                sorot: 'portaladmin.baru',
                judul: 'Portal baru',
                teks: 'Tombol ini membuka formulir di panel samping, yang tidak dibuka selama tur. Yang wajib diisi adalah "Nama", "Kode", "Untuk", "Alamat beranda", dan "Kegunaan".',
                syarat: kelolaPortal,
            },
            {
                sorot: 'portaladmin.baru',
                judul: 'Tujuan dan teks tombol',
                teks: '"Halaman layanan" adalah tujuan tombol utama yang dilihat warga, dan "Teks tombol" adalah tulisannya. Bila "Halaman layanan" kosong, tombol menuju alamat beranda.',
                syarat: kelolaPortal,
            },
            {
                sorot: 'portaladmin.ubah',
                judul: 'Ubah, nonaktifkan, hapus',
                teks: 'Ikon pensil membuka formulir ubah. Portal yang sudah dipakai merujuk warga tidak bisa dihapus dan hanya dapat dinonaktifkan agar riwayatnya utuh.',
                syarat: kelolaPortal,
                opsional: true,
            },
        ],
    },
    {
        kode: 'K-PORTALADMIN-01',
        jenis: 'kasus',
        judul: 'Portal tujuan berganti alamat',
        ringkas: 'Mengenali portal yang alamatnya berubah, memperbarui Katalog Portal, lalu mengecek ulang.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Katalog Portal',
        untuk: lihatPortal,
        halaman: '/admin/portal',
        langkah: [
            {
                sorot: 'portaladmin.statistik',
                judul: 'Tandanya',
                teks: 'Warga mengeluh tautan portal tidak terbuka, atau angka "Tidak dapat diakses" bertambah. Bisa jadi alamat portalnya sudah berganti.',
            },
            {
                sorot: 'portaladmin.kesehatan',
                judul: 'Baca hasil cek terakhir',
                teks: 'Kolom "Tautan" memuat hasil cek terakhir dan kode HTTP. Kode 404 berarti halaman layanan sudah tidak ada di alamat itu.',
                opsional: true,
            },
            {
                sorot: 'portaladmin.cek',
                judul: 'Pastikan dengan "Cek"',
                teks: 'Tekan "Cek" untuk melihat keadaannya saat ini. Hasil cek hanya tersimpan bila Anda punya akses Kelola.',
                opsional: true,
            },
            {
                sorot: 'portaladmin.alamat',
                judul: 'Warga masih melihat alamat lama',
                teks: 'Rujukan tidak diblokir, jadi alamat lama tetap ditampilkan ke warga sampai katalog diperbarui. Karena itu perbarui secepatnya.',
                opsional: true,
            },
            {
                sorot: 'portaladmin.ubah',
                judul: 'Ganti alamatnya',
                teks: 'Klik ikon pensil, lalu di bagian "Tautan" ganti "Alamat beranda" dengan alamat baru. Ganti juga "Halaman layanan" bila terisi.',
                syarat: kelolaPortal,
                opsional: true,
            },
            {
                sorot: 'portaladmin.ubah',
                judul: 'Jangan buat portal baru',
                teks: 'Biarkan "Kode" tetap sama dan jangan menghapus portal lama. Dengan begitu riwayat rujukan warga tetap menunjuk ke portal yang benar.',
                syarat: kelolaPortal,
                opsional: true,
            },
            {
                sorot: 'portaladmin.cek',
                judul: 'Simpan, lalu cek ulang',
                teks: 'Setelah "Simpan perubahan", tekan "Cek" sekali lagi. Kolom "Tautan" seharusnya berubah menjadi "Dapat diakses".',
                syarat: kelolaPortal,
                opsional: true,
            },
            {
                judul: 'Rujukan yang sudah terkirim',
                teks: 'Halaman rujukan yang sudah dikirim ke warga ikut memakai alamat baru. Anda tidak perlu mengirim ulang tautannya.',
                syarat: kelolaPortal,
            },
            {
                sorot: 'portaladmin.info-lihat',
                judul: 'Bila Anda hanya bisa melihat',
                teks: 'Anda tidak dapat mengubah katalog. Sampaikan alamat barunya kepada petugas yang punya akses Kelola Katalog Portal.',
                syarat: (c) => !kelolaPortal(c),
            },
        ],
    },
    {
        kode: 'T-PORTALADMIN-01',
        jenis: 'tips',
        judul: 'Status tautan hanya informasi',
        ringkas: 'Portal tetap ditawarkan ke warga walau hasil ceknya tidak dapat diakses.',
        versi: 1,
        durasi: '10 detik',
        kelompok: 'Katalog Portal',
        untuk: lihatPortal,
        halaman: '/admin/portal',
        langkah: [
            {
                sorot: 'portaladmin.kesehatan',
                judul: 'Status tautan hanya informasi',
                teks: 'Status di kolom ini hanya informasi. Portal tetap ditawarkan ke warga walau statusnya "Tidak dapat diakses".',
                opsional: true,
            },
        ],
    },
    {
        kode: 'F-KANAL-01',
        jenis: 'fitur',
        judul: 'Mengenal Manajemen Kanal',
        ringkas: 'Daftar kanal resmi, isian wajib saat menambah kanal, dan integrasi nasional yang masih uji coba.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Manajemen Kanal',
        untuk: lihatKanal,
        halaman: '/admin/kanal',
        langkah: [
            {
                sorot: 'kanal.tabel',
                judul: 'Kanal terdaftar',
                teks: 'Daftar akun media sosial dan kantor resmi yang menerima pengaduan. Kolom "Jenis" berisi "Media Sosial", "Kantor Pemerintahan", "Kanal Nasional", atau "Internal".',
            },
            {
                sorot: 'kanal.info-lihat',
                judul: 'Akses Anda: melihat',
                teks: 'Anda dapat melihat kanal dan riwayat sinkronisasi. Menambah kanal dan menjalankan uji sinkron butuh akses Kelola Manajemen Kanal.',
                syarat: (c) => !kelolaKanal(c),
            },
            {
                sorot: 'kanal.tambah',
                judul: 'Tambah kanal',
                teks: 'Tombol ini membuka dialog dengan dua jenis kanal, yaitu "Media sosial" dan "Kantor pengaduan". Kanal nasional dan internal tidak ditambahkan dari sini.',
                syarat: kelolaKanal,
            },
            {
                sorot: 'kanal.tambah',
                judul: 'Isian wajib',
                teks: 'Media sosial butuh "Platform", "Nama akun / username", dan "Tautan akun". Kantor butuh "Nama instansi / kantor" dan "Penanggung jawab (PIC)", sedangkan tautannya opsional.',
                syarat: kelolaKanal,
            },
            {
                sorot: 'kanal.integrasi',
                judul: 'Integrasi kanal nasional',
                teks: 'Kartu di bagian ini bertanda "Uji coba" karena belum tersambung ke sistem sungguhan. Tidak ada tiket yang ditarik dari sini.',
            },
            {
                sorot: 'kanal.uji-sinkron',
                judul: 'Uji sinkron',
                teks: 'Tombol ini hanya mencatat satu uji coba dengan data contoh di riwayat. Uji coba otomatis juga berjalan setiap hari pukul 6 pagi WIB.',
                syarat: kelolaKanal,
                opsional: true,
            },
            {
                sorot: 'kanal.riwayat',
                judul: 'Riwayat sinkronisasi',
                teks: 'Baris uji coba bertanda "Uji coba" dan kolom "Tiket ditarik" berisi "Data contoh". Arahkan kursor ke label hasil untuk membaca pesannya.',
            },
            {
                sorot: 'menu.pengaturan',
                judul: 'Kanal untuk warga diatur terpisah',
                teks: 'Daftar ini tidak mengubah kanal yang tampil di Beranda. Kanal untuk warga diatur di Pengaturan, tab "Kanal resmi publik".',
            },
        ],
    },
    {
        kode: 'K-KANAL-01',
        jenis: 'kasus',
        judul: 'Menambah akun media sosial resmi',
        ringkas: 'Mencatat akun media sosial baru di Manajemen Kanal, dari memeriksa daftar sampai tersimpan.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Manajemen Kanal',
        untuk: kelolaKanal,
        halaman: '/admin/kanal',
        langkah: [
            {
                sorot: 'kanal.tabel',
                judul: 'Periksa dulu daftarnya',
                teks: 'Cari nama akunnya di kotak cari agar tidak tercatat dua kali. Kanal yang sudah disimpan belum dapat diubah atau dihapus dari layar ini.',
                interaktif: true,
            },
            {
                sorot: 'kanal.tambah',
                judul: 'Buka dialog',
                teks: 'Tekan "Tambah kanal", lalu pilih jenis "Media sosial". Selama tur, dialognya tidak dibuka dan isinya dijelaskan di sini.',
            },
            {
                sorot: 'kanal.tambah',
                judul: 'Platform dan nama akun',
                teks: 'Pilih "Platform", yaitu Instagram, Facebook, X / Twitter, atau TikTok. Lalu isi "Nama akun / username" persis seperti di profilnya.',
            },
            {
                sorot: 'kanal.tambah',
                judul: 'Tautan akun',
                teks: '"Tautan akun" wajib untuk media sosial dan harus diawali https atau http. Salin dari halaman profil akunnya.',
            },
            {
                sorot: 'kanal.tambah',
                judul: 'Simpan kanal',
                teks: 'Tekan "Simpan kanal" dan tunggu pesan berhasil. Penambahannya tercatat di Log Aktivitas.',
            },
            {
                sorot: 'kanal.tabel',
                judul: 'Tampil di daftar',
                teks: 'Akun baru tampil dengan jenis "Media Sosial" dan status "Aktif". Buka tautannya di tab baru untuk memastikan alamatnya benar.',
            },
            {
                sorot: 'menu.pengaturan',
                judul: 'Agar warga juga melihatnya',
                teks: 'Daftar ini tidak tampil di Beranda. Agar akun itu dilihat warga, tambahkan juga di Pengaturan, tab "Kanal resmi publik".',
            },
        ],
    },
    {
        kode: 'T-KANAL-01',
        jenis: 'tips',
        judul: 'Uji sinkron hanya uji coba',
        ringkas: 'Tombol "Uji sinkron" tidak menarik tiket dari sistem nasional.',
        versi: 1,
        durasi: '10 detik',
        kelompok: 'Manajemen Kanal',
        untuk: kelolaKanal,
        halaman: '/admin/kanal',
        langkah: [
            {
                sorot: 'kanal.uji-sinkron',
                judul: 'Uji sinkron hanya uji coba',
                teks: '"Uji sinkron" tidak menarik tiket. Tombol ini hanya mencatat uji coba dengan data contoh di riwayat.',
                opsional: true,
            },
        ],
    },
];
