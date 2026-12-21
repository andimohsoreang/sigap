import type { KonteksTur, Tur } from '../types';

/**
 * Tur Pengaturan, Daftar Admin, Unit Kerja, Kesehatan AI, dan Log Aktivitas.
 *
 * Catatan untuk penulis berikutnya:
 * - Pengaturan memakai tab di #hash. Isi tab hanya ada di halaman saat tabnya terbuka, jadi tur per
 *   tab dibuka lewat `mulai` ber-hash dan langkah pertamanya meminta pengguna menekan tabnya.
 * - Dialog, panel hak akses, dan menu titik tiga tidak dibuka oleh tur. Isinya dijelaskan di teks
 *   sambil menyorot tombol pembukanya.
 */

const admin = (c: KonteksTur) => c.peran === 'admin' || c.peran === 'super_admin';
const superAdmin = (c: KonteksTur) => c.peran === 'super_admin';
const lihatPengaturan = (c: KonteksTur) => c.boleh('pengaturan');
const kelolaPengaturan = (c: KonteksTur) => c.boleh('pengaturan', 'kelola');
const hanyaLihatPengaturan = (c: KonteksTur) => c.boleh('pengaturan') && !c.boleh('pengaturan', 'kelola');
const lihatKesehatan = (c: KonteksTur) => c.boleh('kesehatan_ai');
const lihatLog = (c: KonteksTur) => c.boleh('log_aktivitas');

const PENGATURAN = '/admin/pengaturan';
const DAFTAR_ADMIN = '/admin/petugas';
const UNIT_KERJA = '/admin/unit-kerja';
const KESEHATAN_AI = '/admin/kesehatan-ai';
const LOG = '/admin/log-aktivitas';
const TOUR = '/admin/tour';

export const TUR: Tur[] = [
    /* ------------------------------ Pengaturan ------------------------------ */
    {
        kode: 'F-PENGATURAN-01',
        jenis: 'fitur',
        judul: 'Mengenal Pengaturan dan Profil saya',
        ringkas: 'Letak tiap bagian Pengaturan dan cara memperbarui nama, email, dan kata sandi Anda.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Pengaturan',
        untuk: admin,
        halaman: PENGATURAN,
        mulai: `${PENGATURAN}#profil`,
        langkah: [
            {
                sorot: 'pengaturan.tabs',
                judul: 'Bagian pengaturan',
                teks: 'Pengaturan dibagi per tab. Tekan "Profil saya" bila isinya belum tampil, karena langkah berikutnya menjelaskan tab itu.',
                interaktif: true,
            },
            {
                sorot: 'pengaturan.info',
                judul: 'Akses Anda: Lihat',
                teks: 'Tanda "lihat" di samping nama tab berarti Anda hanya dapat membaca isinya. Mengubahnya butuh akses Kelola dari Super Admin.',
                syarat: hanyaLihatPengaturan,
            },
            {
                sorot: 'pengaturan.info',
                judul: 'Hanya profil',
                teks: 'Akun Anda tidak punya fitur Pengaturan, jadi hanya tab "Profil saya" yang tampil. Tab lain muncul bila Super Admin memberi akses.',
                syarat: (c) => !lihatPengaturan(c),
            },
            {
                sorot: 'pengaturan.profil',
                judul: 'Profil Admin',
                teks: 'Di sini Anda memperbarui nama, email notifikasi, dan kata sandi Anda sendiri. Data admin lain diubah Super Admin lewat Daftar Admin.',
            },
            {
                sorot: 'pengaturan.profil-email',
                judul: 'Email Notifikasi',
                teks: 'Email ini menerima kabar tiket baru, perubahan status, EWS, dan rujukan. Kosongkan bila Anda tidak ingin menerima email.',
            },
            {
                sorot: 'pengaturan.profil-sandi',
                judul: 'Mengganti kata sandi',
                teks: 'Isi "Kata Sandi Saat Ini" hanya bila ingin mengganti kata sandi. Kata sandi baru minimal 12 karakter dengan huruf besar, huruf kecil, dan angka.',
            },
            {
                sorot: 'pengaturan.profil-simpan',
                judul: 'Simpan Profil',
                teks: 'Tekan "Simpan Profil" setelah selesai mengubah. Bila kata sandi saat ini salah atau konfirmasi tidak cocok, pesannya muncul di bawah isian.',
            },
            {
                sorot: 'pengaturan.tabs',
                judul: 'Tab lainnya',
                teks: 'Tab "SLA & EWS", "Kategori laporan", dan "Kanal resmi publik" berlaku untuk seluruh sistem. Masing-masing punya tur sendiri di Pusat Panduan.',
                syarat: lihatPengaturan,
            },
        ],
    },
    {
        kode: 'F-PENGATURAN-02',
        jenis: 'fitur',
        judul: 'SLA & EWS',
        ringkas: 'Target waktu layanan, peringatan EWS, peringatan dini, dan eskalasi disposisi.',
        versi: 2,
        durasi: '2 menit',
        kelompok: 'Pengaturan',
        untuk: lihatPengaturan,
        halaman: PENGATURAN,
        mulai: `${PENGATURAN}#sla`,
        tawarkan: false,
        langkah: [
            {
                sorot: 'pengaturan.tabs',
                judul: 'Buka tab "SLA & EWS"',
                teks: 'Tekan tab "SLA & EWS" bila isinya belum tampil. Tab ini memuat target waktu layanan dan sakelar peringatan EWS.',
                interaktif: true,
            },
            {
                sorot: 'pengaturan.sla-target',
                judul: 'Target layanan per tingkat dampak',
                teks: 'Tenggat tiket dihitung otomatis saat tiket dibuat, dari tingkat dampaknya. Hari kerja tidak termasuk Sabtu dan Minggu.',
            },
            {
                sorot: 'pengaturan.sla-target',
                judul: 'Membaca tabelnya',
                teks: 'Kolom tengah adalah batas tanggapan pertama, kolom kanan batas penyelesaian. Nilai ini tetap dan di sini hanya bisa dibaca.',
            },
            {
                sorot: 'pengaturan.ews',
                judul: 'Peringatan EWS',
                teks: 'Bila aktif, sistem memeriksa tiket tiap jam pada hari kerja dan mengirim satu ringkasan kepada petugas yang berwenang. Tiap tiket hanya diperingatkan sekali per pelanggaran.',
            },
            {
                sorot: 'pengaturan.ews-dini',
                judul: 'Peringatan dini',
                teks: 'Berapa jam sebelum tenggat habis petugas diingatkan, bawaannya 24 jam. Isi 0 untuk mematikan peringatan dini; peringatan lewat tenggat tetap jalan.',
                opsional: true,
            },
            {
                sorot: 'pengaturan.eskalasi',
                judul: 'Eskalasi disposisi',
                teks: 'Bila unit belum menerima disposisi dalam batas jam ini, petugas unit dan pengirim disposisi diingatkan, lalu Super Admin bila masih belum diterima. Isi 0 untuk mematikan.',
                opsional: true,
            },
            {
                sorot: 'pengaturan.ews',
                judul: 'Menyimpan EWS',
                teks: 'Centang atau lepas "Aktifkan Peringatan EWS", lalu tekan "Simpan EWS". Bila dimatikan, ringkasan tidak dikirim sama sekali, dan perubahan ini tercatat di Log Aktivitas.',
                syarat: kelolaPengaturan,
            },
            {
                sorot: 'pengaturan.ews',
                judul: 'Hanya dapat dibaca',
                teks: 'Dengan akses Lihat, pilihan EWS dan tombol "Simpan EWS" tidak aktif. Minta akses Kelola kepada Super Admin bila perlu mengubahnya.',
                syarat: hanyaLihatPengaturan,
            },
            {
                sorot: 'pengaturan.tabs',
                judul: 'Batas per kategori',
                teks: 'Kategori bisa diberi batas penyelesaian yang lebih pendek dari tingkat dampaknya. Aturnya di tab "Kategori laporan".',
            },
        ],
    },
    {
        kode: 'F-PENGATURAN-03',
        jenis: 'fitur',
        judul: 'Kategori laporan',
        ringkas: 'Daftar kategori, batas penyelesaian per kategori, serta cara menambah dan menghapusnya.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Pengaturan',
        untuk: lihatPengaturan,
        halaman: PENGATURAN,
        mulai: `${PENGATURAN}#kategori`,
        tawarkan: false,
        langkah: [
            {
                sorot: 'pengaturan.tabs',
                judul: 'Buka tab "Kategori laporan"',
                teks: 'Tekan tab "Kategori laporan" bila isinya belum tampil. Kategori dipilih saat pengaduan dibuat dan dipakai untuk mengelompokkan tiket.',
                interaktif: true,
            },
            {
                sorot: 'pengaturan.kategori-daftar',
                judul: 'Daftar kategori',
                teks: 'Setiap baris memuat nama kategori dan jumlah tiket yang memakainya. Gulir daftar ini bila kategorinya banyak.',
            },
            {
                sorot: 'pengaturan.kategori-batas',
                judul: 'Batas penyelesaian (hari kerja)',
                teks: 'Batas ini opsional. Bila diisi, tiket kategori itu memakai batas yang lebih pendek antara batas kategori dan batas tingkat dampaknya.',
                opsional: true,
            },
            {
                sorot: 'pengaturan.kategori-batas',
                judul: 'Mengubah batas',
                teks: 'Ketik angka 1 sampai 60, lalu tekan "Simpan" yang muncul di sampingnya. Kosongkan isian untuk kembali mengikuti tingkat dampak.',
                syarat: kelolaPengaturan,
                opsional: true,
            },
            {
                sorot: 'pengaturan.kategori-tambah',
                judul: 'Menambah kategori',
                teks: 'Isi "Nama kategori", boleh juga "Batas penyelesaian", lalu tekan tombol tambah atau Enter. Nama harus unik, jadi nama yang sudah dipakai akan ditolak.',
                syarat: kelolaPengaturan,
            },
            {
                sorot: 'pengaturan.kategori-hapus',
                judul: 'Menghapus kategori',
                teks: 'Ikon tempat sampah membuka konfirmasi yang menyebut jumlah tiket pemakai kategori itu. Setelah dihapus, tiket tersebut tidak lagi berkategori dan tindakan ini tidak bisa dibatalkan.',
                syarat: kelolaPengaturan,
                opsional: true,
            },
            {
                sorot: 'pengaturan.info',
                judul: 'Hanya dapat dibaca',
                teks: 'Dengan akses Lihat, Anda melihat daftar kategori dan batasnya tanpa isian tambah, ubah, atau hapus. Perubahan butuh akses Kelola dari Super Admin.',
                syarat: hanyaLihatPengaturan,
            },
        ],
    },
    {
        kode: 'F-PENGATURAN-04',
        jenis: 'fitur',
        judul: 'Kanal resmi publik',
        ringkas: 'Kontak dan tautan resmi yang dilihat warga di Beranda dan Katalog, dan di mana mengubahnya.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Pengaturan',
        untuk: lihatPengaturan,
        halaman: PENGATURAN,
        mulai: `${PENGATURAN}#kanal`,
        tawarkan: false,
        langkah: [
            {
                sorot: 'pengaturan.tabs',
                judul: 'Buka tab "Kanal resmi publik"',
                teks: 'Tekan tab "Kanal resmi publik" bila isinya belum tampil. Isinya adalah kontak resmi yang dilihat warga di halaman publik.',
                interaktif: true,
            },
            {
                sorot: 'pengaturan.kanal',
                judul: 'Kanal Resmi di Beranda & Katalog',
                teks: 'Isian di bawah ini tampil di strip kanal resmi di Beranda dan di bagian Kanal resmi di Katalog. Kanal yang tidak dicentang "Tampilkan" disembunyikan dari keduanya.',
            },
            {
                sorot: 'pengaturan.kanal-sosmed',
                judul: 'Social Media',
                teks: 'Bagian ini memuat daftar akun media sosial, email, dan Hotline WhatsApp. Tombol "Tambah akun" menambah baris akun, paling banyak 10.',
            },
            {
                sorot: 'pengaturan.kanal-kantor',
                judul: 'Kantor',
                teks: 'Bagian ini memuat alamat, telepon, jam layanan, dan titik peta kantor. Kosongkan Latitude dan Longitude untuk menyembunyikan peta.',
            },
            {
                sorot: 'pengaturan.kanal-tautan',
                judul: 'Tautan langsung',
                teks: 'Tiga kartu ini menjadi tombol yang langsung membuka alamat tujuannya. Isian "Deskripsi di Katalog" tampil sebagai keterangan di halaman Katalog.',
            },
            {
                sorot: 'pengaturan.kanal-simpan',
                judul: 'Simpan Kanal',
                teks: 'Satu tombol "Simpan Kanal" menyimpan semua bagian sekaligus. Perubahan langsung terlihat warga, jadi periksa nomor dan alamat sebelum menyimpan.',
                syarat: kelolaPengaturan,
            },
            {
                sorot: 'pengaturan.kanal-simpan',
                judul: 'Hanya dapat dibaca',
                teks: 'Dengan akses Lihat, semua isian dan tombol "Simpan Kanal" tidak aktif. Perubahan butuh akses Kelola dari Super Admin.',
                syarat: hanyaLihatPengaturan,
            },
        ],
    },
    {
        kode: 'K-PENGATURAN-01',
        jenis: 'kasus',
        judul: 'Menambah kategori dengan batas hari sendiri',
        ringkas: 'Contoh: jenis laporan baru yang harus selesai lebih cepat diberi kategori dan batas hari kerja sendiri.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Pengaturan',
        untuk: kelolaPengaturan,
        halaman: PENGATURAN,
        mulai: `${PENGATURAN}#kategori`,
        langkah: [
            {
                sorot: 'pengaturan.tabs',
                judul: 'Buka "Kategori laporan"',
                teks: 'Kasus: ada jenis laporan baru yang harus selesai lebih cepat dari biasanya. Tekan tab "Kategori laporan" bila isinya belum tampil.',
                interaktif: true,
            },
            {
                sorot: 'pengaturan.kategori-daftar',
                judul: 'Periksa dulu daftarnya',
                teks: 'Pastikan kategori serupa belum ada, karena nama kategori harus unik. Nama yang sudah dipakai ditolak dengan pesan "Nama kategori sudah dipakai".',
            },
            {
                sorot: 'pengaturan.kategori-tambah',
                judul: 'Isi nama dan batas',
                teks: 'Ketik nama di "Nama kategori" dan angka hari kerja di "Batas penyelesaian", misalnya 5. Batas boleh 1 sampai 60 hari kerja, atau dikosongkan.',
            },
            {
                sorot: 'pengaturan.kategori-tambah',
                judul: 'Tambahkan',
                teks: 'Tekan tombol tambah di kanan isian atau Enter. Kategori baru langsung muncul di daftar dan bisa dipilih untuk pengaduan berikutnya.',
            },
            {
                sorot: 'pengaturan.kategori-catatan',
                judul: 'Cara batas dihitung',
                teks: 'Tiket kategori ini memakai batas yang lebih pendek antara batas kategori dan batas tingkat dampaknya. Jadi batas kategori tidak pernah memperpanjang tenggat tiket berdampak tinggi.',
            },
            {
                sorot: 'pengaturan.kategori-batas',
                judul: 'Mengubahnya nanti',
                teks: 'Batas tiap kategori bisa diubah langsung di barisnya, lalu tekan "Simpan". Tenggat dihitung saat tiket dibuat, jadi perubahan berlaku untuk tiket berikutnya.',
                opsional: true,
            },
            {
                sorot: 'pengaturan.tabs',
                judul: 'Bandingkan dengan tingkat dampak',
                teks: 'Target per tingkat dampak ada di tab "SLA & EWS". Penambahan dan perubahan kategori tercatat di Log Aktivitas.',
            },
        ],
    },

    /* ------------------------------ Daftar Admin ----------------------------- */
    {
        kode: 'F-ADMINS-01',
        jenis: 'fitur',
        judul: 'Mengenal Daftar Admin',
        ringkas: 'Membaca tabel akun petugas, kolom yang bisa diubah di tempat, dan isi menu tindakan.',
        versi: 1,
        durasi: '3 menit',
        kelompok: 'Daftar Admin',
        untuk: superAdmin,
        halaman: DAFTAR_ADMIN,
        langkah: [
            {
                sorot: 'admins.tabel',
                judul: 'Daftar akun petugas',
                teks: 'Semua akun Admin Kawasan dan Super Admin ada di tabel ini. Cari dengan nama atau NIP, atau saring dengan "Semua Peran" dan "Semua Status".',
            },
            {
                sorot: 'admins.email',
                judul: 'Email Notifikasi',
                teks: 'Tekan ikon pensil untuk mengisi atau mengganti email petugas. Label "Belum ada email" berarti kabar untuk petugas itu hanya muncul di panel.',
            },
            {
                sorot: 'admins.unit',
                judul: 'Unit Kerja',
                teks: 'Unit yang dipilih di kolom ini langsung tersimpan. Petugas yang hak aksesnya "Ikut unit kerja" langsung memakai fitur dan cakupan tiket unit barunya.',
            },
            {
                sorot: 'admins.tabel',
                judul: 'Peran dan Status',
                teks: 'Kolom "Peran" membedakan Super Admin dan Admin Kawasan. Kolom "Status" berisi "Aktif" atau "Nonaktif", dan akun nonaktif tidak bisa masuk.',
            },
            {
                sorot: 'admins.akses',
                judul: 'Hak akses',
                teks: 'Baris atas menunjukkan sumber akses: "Ikut unit kerja", "Diatur khusus", atau "Bawaan peran", sedangkan Super Admin selalu "Semua fitur". Baris bawah meringkas jumlah fitur dan cakupan tiketnya.',
            },
            {
                sorot: 'admins.aksi',
                judul: 'Menu tindakan',
                teks: 'Tombol titik tiga memuat "Ubah data", "Atur hak akses", "Atur ulang kata sandi", "Nonaktifkan akun", dan "Hapus akun". Tiga yang terakhir tidak ada di baris akun Anda sendiri.',
            },
            {
                sorot: 'admins.aksi',
                judul: 'Nonaktifkan, bukan hapus',
                teks: 'Akun yang sudah punya riwayat kerja hanya bisa dinonaktifkan supaya riwayatnya tetap bernama. "Hapus akun" hanya berhasil untuk akun yang belum pernah dipakai bekerja.',
            },
            {
                sorot: 'admins.tambah',
                judul: 'Tambah admin',
                teks: 'Tombol ini membuka formulir akun baru: nama, NIP, email, peran, unit kerja, dan kata sandi awal. Akun langsung aktif setelah disimpan.',
            },
        ],
    },
    {
        kode: 'F-ADMINS-02',
        jenis: 'fitur',
        judul: 'Hak akses per admin',
        ringkas: 'Isi panel hak akses: ikuti unit atau atur khusus, Lihat dan Kelola per fitur, dan cakupan tiket.',
        versi: 1,
        durasi: '3 menit',
        kelompok: 'Daftar Admin',
        untuk: superAdmin,
        halaman: DAFTAR_ADMIN,
        tawarkan: false,
        langkah: [
            {
                sorot: 'admins.akses',
                judul: 'Membuka panel hak akses',
                teks: 'Tekan teks di kolom "Hak akses" atau pilih "Atur hak akses" di menu tindakan. Untuk Super Admin panel ini tidak ada karena perannya selalu punya semua fitur.',
            },
            {
                sorot: 'admins.akses',
                judul: 'Sumber hak akses',
                teks: 'Pilihan "Ikuti unit kerja" memakai fitur bawaan unit petugas dan checklist hanya bisa dibaca. Pilihan "Atur khusus" membuat checklist sendiri yang hanya berlaku untuk admin itu.',
            },
            {
                sorot: 'admins.akses',
                judul: 'Tidak, Lihat, Kelola',
                teks: 'Tiap fitur punya tiga pilihan: "Tidak" menyembunyikan menunya, "Lihat" hanya membaca, "Kelola" boleh mengubah. Kelola sudah mencakup Lihat, dan garis berarti tingkat itu tidak tersedia.',
            },
            {
                sorot: 'admins.akses',
                judul: 'Cakupan tiket',
                teks: 'Pilihan "Semua tiket" cocok untuk petugas layanan karena melihat tiket yang belum didisposisi. Pilihan "Hanya tiket unitnya" untuk bidang teknis: hanya tiket yang didisposisikan ke unit atau sub-unitnya.',
            },
            {
                sorot: 'admins.akses',
                judul: 'Laporan WBS',
                teks: 'Laporan WBS diberi catatan "Rahasia": Super Admin tidak otomatis punya akses ini. Beri hanya kepada unit atau admin yang memang menelaah laporan itu.',
            },
            {
                sorot: 'admins.akses',
                judul: 'Yang selalu khusus Super Admin',
                teks: 'Daftar Admin dan Unit Kerja tidak ada di checklist karena selalu khusus Super Admin. Panduan Layanan terbuka untuk semua petugas.',
            },
            {
                sorot: 'admins.akses',
                judul: 'Kapan perubahan berlaku',
                teks: 'Setelah "Simpan hak akses", perubahan berlaku saat admin itu membuka halaman berikutnya. Menu dan tombol di panelnya ikut menyesuaikan.',
            },
            {
                sorot: 'admins.unit',
                judul: 'Saat unit diganti',
                teks: 'Admin yang "Diatur khusus" tidak ikut berubah saat unitnya diganti. Tabel menandainya dengan catatan kecil di bawah pilihan unit.',
            },
        ],
    },
    {
        kode: 'K-ADMINS-01',
        jenis: 'kasus',
        judul: 'Petugas baru bergabung',
        ringkas: 'Contoh: membuat akun petugas baru dan memberi akses yang mengikuti unit kerjanya.',
        versi: 1,
        durasi: '3 menit',
        kelompok: 'Daftar Admin',
        untuk: superAdmin,
        halaman: DAFTAR_ADMIN,
        langkah: [
            {
                sorot: 'admins.tambah',
                judul: 'Mulai dari "Tambah admin"',
                teks: 'Kasus: seorang petugas baru bergabung di sebuah direktorat. Tekan "Tambah admin" untuk membuka formulir akun.',
            },
            {
                sorot: 'admins.tambah',
                judul: 'Isi identitas',
                teks: 'Isi nama lengkap dan NIP, karena NIP dipakai untuk masuk ke panel. Isi juga email notifikasi supaya kabar tiket tidak hanya muncul di panel.',
            },
            {
                sorot: 'admins.tambah',
                judul: 'Pilih peran dan unit',
                teks: 'Pilih peran Admin Kawasan dan unit kerja tempat ia bertugas. Dengan begitu fitur dan cakupan tiketnya mengikuti unit itu tanpa diatur satu per satu.',
            },
            {
                sorot: 'admins.tambah',
                judul: 'Kata sandi awal',
                teks: 'Buat kata sandi awal minimal 12 karakter dengan huruf besar, huruf kecil, dan angka. Sampaikan langsung kepada petugas, bukan lewat chat.',
            },
            {
                sorot: 'admins.akses',
                judul: 'Periksa hasilnya',
                teks: 'Setelah "Simpan admin", akun langsung aktif dan muncul di tabel. Kolom "Hak akses" bertuliskan "Ikut unit kerja" bila fitur bawaan unitnya sudah diatur.',
            },
            {
                sorot: 'admins.akses',
                judul: 'Bila tertulis "Bawaan peran"',
                teks: 'Artinya unitnya belum punya fitur bawaan atau petugas belum punya unit, jadi ia memakai akses standar Admin Kawasan. Atur fitur bawaan unit di halaman Unit Kerja.',
            },
            {
                sorot: 'menu.unit_kerja',
                judul: 'Fitur bawaan unit',
                teks: 'Di Unit Kerja, tombol berikon kunci pada baris unit mengatur fitur dan cakupan tiket untuk semua petugas yang mengikuti unit itu.',
            },
            {
                judul: 'Setelah petugas masuk',
                teks: 'Minta petugas mengganti kata sandi awal di Pengaturan, tab "Profil saya", setelah pertama kali masuk. Pembuatan akun ini tercatat di Log Aktivitas.',
            },
        ],
    },
    {
        kode: 'K-ADMINS-02',
        jenis: 'kasus',
        judul: 'Petugas lupa kata sandi',
        ringkas: 'Contoh: mengatur ulang kata sandi petugas dan menyampaikan kata sandi sementara dengan aman.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Daftar Admin',
        untuk: superAdmin,
        halaman: DAFTAR_ADMIN,
        langkah: [
            {
                sorot: 'admins.tabel',
                judul: 'Cari petugasnya',
                teks: 'Kasus: seorang petugas tidak bisa masuk karena lupa kata sandi. Ketik nama atau NIP di kolom cari untuk menemukan barisnya.',
            },
            {
                sorot: 'admins.aksi',
                judul: 'Atur ulang kata sandi',
                teks: 'Buka menu titik tiga di barisnya lalu pilih "Atur ulang kata sandi". Sistem meminta konfirmasi sebelum melanjutkan.',
            },
            {
                sorot: 'admins.aksi',
                judul: 'Yang terjadi',
                teks: 'Sistem membuat kata sandi sementara, kata sandi lama langsung tidak berlaku, dan akun itu keluar dari semua perangkat. Tindakan ini tercatat di Log Aktivitas.',
            },
            {
                sorot: 'admins.aksi',
                judul: 'Tampil hanya sekali',
                teks: 'Kata sandi sementara hanya ditampilkan sekali di jendela yang muncul. Tekan "Salin" atau catat dulu sebelum menekan "Sudah saya catat".',
            },
            {
                judul: 'Sampaikan langsung',
                teks: 'Sampaikan kata sandi sementara secara langsung, bukan lewat chat. Minta petugas menggantinya di Pengaturan, tab "Profil saya", setelah masuk.',
            },
            {
                sorot: 'admin.akun',
                judul: 'Kata sandi Anda sendiri',
                teks: 'Pilihan atur ulang tidak ada di baris akun Anda sendiri. Ganti kata sandi Anda lewat Pengaturan, tab "Profil saya".',
            },
        ],
    },
    {
        kode: 'K-ADMINS-03',
        jenis: 'kasus',
        judul: 'Petugas pindah atau berhenti',
        ringkas: 'Contoh: menonaktifkan akun petugas dan menyerahkan chat, rujukan, dan tiketnya ke orang lain.',
        versi: 1,
        durasi: '3 menit',
        kelompok: 'Daftar Admin',
        untuk: superAdmin,
        halaman: DAFTAR_ADMIN,
        langkah: [
            {
                sorot: 'admins.aksi',
                judul: 'Pilih "Nonaktifkan akun"',
                teks: 'Kasus: seorang petugas pindah tugas atau berhenti. Buka menu titik tiga di barisnya lalu pilih "Nonaktifkan akun".',
            },
            {
                sorot: 'admins.aksi',
                judul: 'Yang terjadi pada akunnya',
                teks: 'Akun langsung keluar dari semua perangkat dan tidak bisa masuk lagi. Riwayat yang pernah ditanganinya tetap tercatat atas namanya.',
            },
            {
                sorot: 'admins.aksi',
                judul: 'Pekerjaan yang belum selesai',
                teks: 'Bila ia masih memegang chat, rujukan, atau tiket terbuka, jendela konfirmasi menyebut jumlahnya. Anda wajib memilih siapa yang melanjutkan sebelum akun bisa dinonaktifkan.',
            },
            {
                sorot: 'admins.aksi',
                judul: 'Pilih pengganti',
                teks: 'Pilih petugas aktif lain sebagai pengganti, atau "Kembalikan ke antrean (tanpa penanggung jawab)". Semua pekerjaan terbukanya berpindah sekaligus.',
            },
            {
                sorot: 'admins.tabel',
                judul: 'Setelah dinonaktifkan',
                teks: 'Statusnya menjadi "Nonaktif" dan pesan di atas tabel menyebut berapa chat, rujukan, dan tiket yang dialihkan. Penonaktifan dan pengalihan itu tercatat di Log Aktivitas.',
            },
            {
                sorot: 'admins.aksi',
                judul: 'Bisa diaktifkan kembali',
                teks: 'Pilihan di menu yang sama berubah menjadi "Aktifkan kembali". Akun bisa masuk lagi dengan kata sandi lamanya dan hak akses seperti sebelumnya.',
            },
            {
                sorot: 'admins.aksi',
                judul: 'Mengapa tidak dihapus',
                teks: 'Akun yang punya riwayat kerja tidak bisa dihapus, dan jendela hapus menawarkan "Nonaktifkan saja". Dengan begitu riwayat tiket tidak kehilangan nama petugasnya.',
            },
            {
                sorot: 'admins.unit',
                judul: 'Bila hanya pindah unit',
                teks: 'Untuk petugas yang pindah unit tetapi tetap bertugas, cukup ganti pilihan di kolom "Unit Kerja". Akunnya tidak perlu dinonaktifkan.',
            },
        ],
    },
    {
        kode: 'K-ADMINS-04',
        jenis: 'kasus',
        judul: 'Akses khusus untuk satu admin',
        ringkas: 'Contoh: memberi satu petugas fitur yang berbeda dari rekan seunitnya lewat "Atur khusus".',
        versi: 1,
        durasi: '3 menit',
        kelompok: 'Daftar Admin',
        untuk: superAdmin,
        halaman: DAFTAR_ADMIN,
        langkah: [
            {
                sorot: 'admins.akses',
                judul: 'Buka hak akses admin itu',
                teks: 'Kasus: satu petugas perlu fitur yang berbeda dari rekan seunitnya, misalnya boleh menerbitkan artikel. Tekan teks di kolom "Hak akses" pada barisnya.',
            },
            {
                sorot: 'admins.akses',
                judul: 'Pilih "Atur khusus"',
                teks: 'Di panel yang terbuka, pilih "Atur khusus" pada "Sumber hak akses". Sejak itu hanya checklist di panel ini yang berlaku untuk admin tersebut.',
            },
            {
                sorot: 'admins.akses',
                judul: 'Mulai dari akses unitnya',
                teks: 'Tombol "Samakan dengan “Ikuti unit kerja”" menyalin fitur unit sebagai titik awal. Tombol "Kosongkan" mencabut semua pilihan.',
            },
            {
                sorot: 'admins.akses',
                judul: 'Ubah yang perlu saja',
                teks: 'Geser pilihan fitur yang berbeda ke "Tidak", "Lihat", atau "Kelola". Bila perlu, ubah juga "Cakupan tiket" khusus untuk admin ini.',
            },
            {
                sorot: 'admins.akses',
                judul: 'Simpan',
                teks: 'Tekan "Simpan hak akses". Perubahan berlaku saat admin itu membuka halaman berikutnya dan tercatat di Log Aktivitas.',
            },
            {
                sorot: 'admins.akses',
                judul: 'Tanda di tabel',
                teks: 'Kolom "Hak akses" kini bertuliskan "Diatur khusus". Admin ini tidak lagi ikut berubah saat fitur bawaan unitnya diubah atau unitnya diganti.',
            },
            {
                sorot: 'admins.akses',
                judul: 'Mengembalikan ke unit',
                teks: 'Untuk membatalkan, buka panel yang sama, pilih "Ikuti unit kerja", lalu simpan. Checklist khususnya dilepas dan akses kembali mengikuti unit.',
            },
        ],
    },
    {
        kode: 'T-ADMINS-01',
        jenis: 'tips',
        judul: 'Unit tersimpan saat dipilih',
        ringkas: 'Pilihan unit di tabel Daftar Admin langsung tersimpan tanpa tombol simpan.',
        versi: 1,
        durasi: '10 detik',
        kelompok: 'Daftar Admin',
        untuk: superAdmin,
        halaman: DAFTAR_ADMIN,
        langkah: [
            {
                sorot: 'admins.unit',
                judul: 'Unit tersimpan saat dipilih',
                teks: 'Pilihan unit di kolom ini langsung tersimpan tanpa tombol simpan. Pastikan barisnya benar sebelum memilih.',
            },
        ],
    },

    /* ------------------------------- Unit Kerja ------------------------------ */
    {
        kode: 'F-UNIT-01',
        jenis: 'fitur',
        judul: 'Mengenal Unit Kerja',
        ringkas: 'Membaca struktur unit, jumlah petugas, dan tombol di tiap baris unit.',
        versi: 1,
        durasi: '3 menit',
        kelompok: 'Unit Kerja',
        untuk: superAdmin,
        halaman: UNIT_KERJA,
        langkah: [
            {
                sorot: 'unit.statistik',
                judul: 'Ringkasan unit',
                teks: 'Empat angka ini merangkum unit aktif dan petugas yang terhubung. Angka "Unit tanpa petugas" menunjukkan unit yang belum punya penerima disposisi.',
            },
            {
                sorot: 'unit.cari',
                judul: 'Cari dan tampilkan nonaktif',
                teks: 'Cari unit dengan nama, singkatan, atau kode. Centang "Tampilkan unit nonaktif" untuk ikut melihat unit yang sudah dinonaktifkan.',
                interaktif: true,
            },
            {
                sorot: 'unit.baris',
                judul: 'Struktur unit',
                teks: 'Setiap kartu berisi satu unit teratas dan unit di bawahnya yang menjorok. Di bawah nama tampil kode, singkatan, dan tingkat unit.',
                opsional: true,
            },
            {
                sorot: 'unit.petugas',
                judul: 'Jumlah petugas',
                teks: 'Angka ini menghitung semua akun yang terhubung ke unit, dan angka dalam kurung adalah akun nonaktif. Contohnya "5 petugas (2 nonaktif)".',
                opsional: true,
            },
            {
                sorot: 'unit.akses',
                judul: 'Fitur bawaan',
                teks: 'Tombol berikon kunci membuka fitur bawaan dan cakupan tiket unit ini. Labelnya meringkas isinya, misalnya "Tiket unit" dan jumlah fitur.',
                opsional: true,
            },
            {
                sorot: 'unit.sub-unit',
                judul: 'Sub-unit',
                teks: 'Tombol "Sub-unit" membuat unit baru di bawah unit ini, dengan induk dan awalan kode sudah terisi. Tombol ini hanya ada pada unit aktif.',
                opsional: true,
            },
            {
                sorot: 'unit.ubah',
                judul: 'Ubah atau nonaktifkan',
                teks: 'Ikon pensil atau nama unit membuka formulir ubah. Di sana ada centang "Aktif" untuk menonaktifkan unit tanpa menghapus riwayatnya.',
                opsional: true,
            },
            {
                sorot: 'unit.hapus',
                judul: 'Hapus',
                teks: 'Unit yang sudah punya sub-unit, petugas, atau tiket tidak bisa dihapus dan alasannya ditampilkan. Pindahkan petugasnya dulu di Daftar Admin, atau nonaktifkan saja.',
                opsional: true,
            },
            {
                sorot: 'unit.baru',
                judul: 'Unit baru',
                teks: 'Tombol "Unit baru" membuat unit teratas baru. Isi nama resmi, kode, induk, dan tingkatnya di formulir yang terbuka.',
            },
        ],
    },
    {
        kode: 'F-UNIT-02',
        jenis: 'fitur',
        judul: 'Fitur bawaan dan cakupan tiket unit',
        ringkas: 'Isi panel fitur bawaan unit dan siapa saja yang ikut berubah saat unit diatur.',
        versi: 1,
        durasi: '3 menit',
        kelompok: 'Unit Kerja',
        untuk: superAdmin,
        halaman: UNIT_KERJA,
        tawarkan: false,
        langkah: [
            {
                sorot: 'unit.akses',
                judul: 'Membuka fitur bawaan',
                teks: 'Tekan tombol berikon kunci pada baris unit. Panel "Fitur bawaan" menentukan menu dan tombol yang tampil bagi petugas unit itu.',
            },
            {
                sorot: 'unit.akses',
                judul: 'Bawaan peran atau atur sendiri',
                teks: 'Pilihan "Bawaan peran" memakai akses standar Admin Kawasan. Pilihan "Atur untuk unit ini" menjadikan checklist di panel sebagai fitur bawaan admin di unit itu.',
            },
            {
                sorot: 'unit.akses',
                judul: 'Cakupan tiket',
                teks: 'Pilih "Semua tiket" untuk unit layanan seperti Contact Center. Pilih "Hanya tiket unitnya" untuk bidang teknis, yang hanya melihat tiket disposisi ke unit atau sub-unitnya dan menanggapi setelah menekan "Terima".',
            },
            {
                sorot: 'unit.akses',
                judul: 'Siapa yang ikut berubah',
                teks: 'Perubahan berlaku untuk Admin Kawasan di unit itu yang hak aksesnya "Ikuti unit kerja". Admin yang "Diatur khusus" dan Super Admin tidak terpengaruh.',
            },
            {
                sorot: 'unit.akses',
                judul: 'Sub-unit tidak ikut',
                teks: 'Fitur bawaan tidak turun ke sub-unit, jadi tiap sub-unit diatur sendiri. Tiket sub-unit tetap terlihat oleh unit induknya.',
            },
            {
                sorot: 'unit.akses',
                judul: 'Laporan WBS',
                teks: 'Laporan WBS diberi catatan "Rahasia": Super Admin tidak otomatis punya akses ini. Centang hanya untuk unit yang menelaahnya, misalnya Inspektorat.',
            },
            {
                sorot: 'unit.akses',
                judul: 'Kapan berlaku',
                teks: 'Setelah "Simpan hak akses", perubahan berlaku saat petugas unit itu membuka halaman berikutnya. Perubahan ini tercatat di Log Aktivitas.',
            },
        ],
    },
    {
        kode: 'F-UNIT-03',
        jenis: 'fitur',
        judul: 'Menonaktifkan unit kerja',
        ringkas: 'Akibat menonaktifkan unit, peringatan petugas aktif, dan kapan unit boleh dihapus.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Unit Kerja',
        untuk: superAdmin,
        halaman: UNIT_KERJA,
        tawarkan: false,
        langkah: [
            {
                sorot: 'unit.ubah',
                judul: 'Buka formulir ubah',
                teks: 'Tekan ikon pensil atau nama unit. Centang "Aktif" ada di bagian bawah formulir, dan melepasnya menonaktifkan unit.',
            },
            {
                sorot: 'unit.ubah',
                judul: 'Akibat menonaktifkan',
                teks: 'Unit nonaktif tidak bisa dipilih untuk petugas atau disposisi baru. Riwayat tiket lama tetap merujuk ke unit itu.',
            },
            {
                sorot: 'unit.petugas',
                judul: 'Peringatan petugas aktif',
                teks: 'Bila masih ada petugas aktif, formulir menampilkan peringatan kuning beserta jumlahnya. Mereka tetap memakai fitur bawaan dan cakupan tiket unit itu sampai dipindahkan.',
            },
            {
                sorot: 'unit.petugas',
                judul: 'Pindahkan petugasnya',
                teks: 'Pindahkan petugas ke unit lain lewat kolom "Unit Kerja" di Daftar Admin bila aksesnya perlu berubah. Di sana unit lama tampil dengan tanda nonaktif.',
            },
            {
                sorot: 'unit.cari',
                judul: 'Melihat unit nonaktif',
                teks: 'Unit nonaktif hilang dari daftar sampai Anda mencentang "Tampilkan unit nonaktif". Barisnya tampil pudar berlabel "Nonaktif" dan bisa diaktifkan lagi lewat formulir ubah.',
            },
            {
                sorot: 'unit.hapus',
                judul: 'Hapus hanya untuk unit kosong',
                teks: 'Hapus hanya berhasil untuk unit yang belum punya sub-unit, petugas, atau tiket. Selain itu, menonaktifkan adalah cara yang aman.',
            },
        ],
    },
    {
        kode: 'K-UNIT-01',
        jenis: 'kasus',
        judul: 'Memberi Inspektorat akses Laporan WBS',
        ringkas: 'Contoh: membuka fitur rahasia Laporan WBS hanya untuk unit yang menelaahnya.',
        versi: 1,
        durasi: '3 menit',
        kelompok: 'Unit Kerja',
        untuk: superAdmin,
        halaman: UNIT_KERJA,
        langkah: [
            {
                sorot: 'unit.cari',
                judul: 'Cari unitnya',
                teks: 'Kasus: Inspektorat ditunjuk menelaah laporan WBS. Ketik namanya di kolom cari untuk menemukan unit itu.',
                interaktif: true,
            },
            {
                sorot: 'unit.akses',
                judul: 'Buka fitur bawaan unit',
                teks: 'Tekan tombol berikon kunci pada baris unit Inspektorat. Panel fitur bawaan unit itu terbuka di sisi kanan.',
            },
            {
                sorot: 'unit.akses',
                judul: 'Pilih "Atur untuk unit ini"',
                teks: 'Pilih "Atur untuk unit ini" supaya checklist bisa diubah. Tombol "Samakan dengan “Bawaan peran”" menyalin akses standar sebagai titik awal.',
            },
            {
                sorot: 'unit.akses',
                judul: 'Atur baris Laporan WBS',
                teks: 'Pada baris Laporan WBS pilih "Lihat" atau "Kelola". Lihat menyamarkan identitas pelapor, sedangkan Kelola boleh menelaah, mengubah status, membalas pelapor, dan melihat identitasnya.',
            },
            {
                judul: 'Akses ini rahasia',
                teks: 'Catatan di baris itu mengingatkan bahwa Super Admin tidak otomatis punya akses ini. Menu Laporan WBS hanya tampil bagi unit atau admin yang dicentang.',
            },
            {
                sorot: 'unit.akses',
                judul: 'Simpan',
                teks: 'Tekan "Simpan hak akses". Petugas Inspektorat yang hak aksesnya "Ikuti unit kerja" melihat menu Laporan WBS saat membuka halaman berikutnya.',
            },
            {
                sorot: 'menu.petugas',
                judul: 'Yang tidak ikut',
                teks: 'Admin Inspektorat yang "Diatur khusus" tidak ikut berubah, jadi atur aksesnya sendiri di Daftar Admin. Sub-unit juga diatur terpisah.',
            },
            {
                sorot: 'menu.log_aktivitas',
                judul: 'Jejak pembukaan WBS',
                teks: 'Setiap pembukaan laporan WBS tercatat di Log Aktivitas dengan nomor laporannya, tanpa isi laporan. Perubahan fitur unit ini juga tercatat.',
            },
        ],
    },

    /* ------------------------------ Kesehatan AI ----------------------------- */
    {
        kode: 'F-KESEHATAN-01',
        jenis: 'fitur',
        judul: 'Membaca Kesehatan AI',
        ringkas: 'Arti tiap kartu dan grafik: kinerja, anggaran token, dan galat asisten AI.',
        versi: 1,
        durasi: '3 menit',
        kelompok: 'Kesehatan AI',
        untuk: lihatKesehatan,
        halaman: KESEHATAN_AI,
        langkah: [
            {
                sorot: 'kesehatan.status',
                judul: 'Status penyedia',
                teks: 'Baca kotak ini lebih dulu. Label "Berjalan" berarti asisten AI menjawab seperti biasa, sedangkan "Perlu perhatian" berarti warga sedang diteruskan ke petugas atau banyak panggilan gagal.',
            },
            {
                sorot: 'kesehatan.angka',
                judul: 'Angka hari ini',
                teks: 'Empat kartu ini memuat jumlah panggilan ke AI, persentase yang gagal, lama menjawab, dan token terpakai hari ini. P95 berarti 95 dari 100 jawaban selesai dalam waktu itu atau lebih cepat.',
            },
            {
                sorot: 'kesehatan.anggaran',
                judul: 'Anggaran token harian',
                teks: 'Token adalah satuan pemakaian AI yang menentukan biaya. Di 80% Super Admin diberi tahu, dan di 100% asisten AI meneruskan warga ke petugas sampai tengah malam WIB.',
            },
            {
                sorot: 'kesehatan.ketahanan',
                judul: 'Antrean dan pemutus sirkuit',
                teks: 'Bila penyedia AI gagal berulang kali, sistem berhenti memanggilnya sementara dan warga langsung diteruskan ke petugas. Angka job gagal di atas nol perlu dilaporkan ke tim teknis.',
            },
            {
                sorot: 'kesehatan.per-tugas',
                judul: 'Panggilan per tugas',
                teks: 'Bagian ini memisahkan tiga tugas AI: menjawab warga, saran tiket untuk petugas, dan usulan artikel dari dokumen. "Cadangan" berarti AI tidak dipakai dan warga diteruskan ke petugas.',
            },
            {
                sorot: 'kesehatan.tren',
                judul: 'Tren harian',
                teks: 'Grafik ini menunjukkan jumlah panggilan per hari menurut hasilnya. Bagian merah yang membesar berarti galat bertambah dari hari ke hari.',
            },
            {
                sorot: 'kesehatan.uji',
                judul: 'Uji kualitas',
                teks: 'Uji otomatis berjalan tiap Senin dini hari untuk memeriksa ketepatan pencarian dan klasifikasi. Hasil "Gagal" disertai ukuran yang tidak terpenuhi.',
            },
            {
                sorot: 'kesehatan.galat',
                judul: 'Galat terakhir',
                teks: 'Daftar ini menjelaskan arti setiap kegagalan terbaru dengan kalimat biasa. Sertakan kode dalam kurung saat melapor ke tim teknis.',
            },
            {
                sorot: 'kesehatan.muat-ulang',
                judul: 'Muat ulang',
                teks: 'Angka di halaman ini tidak berubah sendiri, jadi tekan "Muat ulang" untuk melihat keadaan terbaru. Halaman ini hanya memuat angka, tanpa isi percakapan.',
            },
        ],
    },
    {
        kode: 'T-KESEHATAN-01',
        jenis: 'tips',
        judul: 'Angka tidak diperbarui sendiri',
        ringkas: 'Tekan "Muat ulang" di Kesehatan AI untuk melihat angka terbaru.',
        versi: 1,
        durasi: '10 detik',
        kelompok: 'Kesehatan AI',
        untuk: lihatKesehatan,
        halaman: KESEHATAN_AI,
        langkah: [
            {
                sorot: 'kesehatan.muat-ulang',
                judul: 'Angka tidak diperbarui sendiri',
                teks: 'Angka di halaman ini diambil saat halaman dibuka. Tekan "Muat ulang" untuk melihat keadaan terbaru.',
            },
        ],
    },

    /* ------------------------------ Log Aktivitas ---------------------------- */
    {
        kode: 'F-LOG-01',
        jenis: 'fitur',
        judul: 'Membaca Log Aktivitas',
        ringkas: 'Menyaring log, membaca satu entri, serta apa yang dicatat dan tidak dicatat.',
        versi: 1,
        durasi: '3 menit',
        kelompok: 'Log Aktivitas',
        untuk: lihatLog,
        halaman: LOG,
        langkah: [
            {
                sorot: 'log.tabel',
                judul: 'Jejak audit',
                teks: 'Setiap baris mencatat siapa melakukan apa dan kapan. Catatan ini tidak dapat diubah, dan disimpan selama satu tahun.',
            },
            {
                sorot: 'log.tabel',
                judul: 'Saring dan cari',
                teks: 'Saringan "Semua aksi" membatasi daftar ke satu jenis tindakan. Kolom cari mencocokkan pengguna atau keterangan setelah Anda menekan Enter.',
            },
            {
                sorot: 'log.aksi',
                judul: 'Aksi',
                teks: 'Warna label membantu memindai: merah untuk kegagalan, penghapusan, penonaktifan, dan atur ulang, hijau untuk pembuatan dan pengaktifan. Masuk dan keluar berwarna netral.',
                opsional: true,
            },
            {
                sorot: 'log.pengguna',
                judul: 'Pengguna',
                teks: 'Kolom ini memuat NIP atau nama akun yang melakukan tindakan. Tulisan "Sistem" berarti tindakan berjalan tanpa pengguna yang masuk.',
                opsional: true,
            },
            {
                sorot: 'log.keterangan',
                judul: 'Keterangan',
                teks: 'Keterangan menyebut objeknya, misalnya nomor tiket atau nama akun. Di layar lebar, arahkan kursor ke teks yang terpotong untuk membaca seluruhnya.',
                opsional: true,
            },
            {
                sorot: 'log.tabel',
                judul: 'Yang dicatat',
                teks: 'Yang dicatat antara lain masuk dan gagal masuk, perubahan tiket dan disposisi, unduhan lampiran, serta perubahan akun admin, unit, hak akses, pengetahuan, dan pengaturan.',
            },
            {
                sorot: 'log.tabel',
                judul: 'Yang tidak dicatat',
                teks: 'Log tidak memuat isi pesan, isi laporan, atau kata sandi. Pembukaan laporan WBS tercatat dengan nomor laporannya saja, tanpa isinya.',
            },
            {
                sorot: 'log.tabel',
                judul: 'Urutan dan halaman',
                teks: 'Entri terbaru tampil paling atas dan daftar dibagi per halaman di bagian bawah. Di layar lebar, tekan judul kolom "Waktu", "Pengguna", atau "Aksi" untuk mengurutkan.',
            },
        ],
    },
    {
        kode: 'K-LOG-01',
        jenis: 'kasus',
        judul: 'Siapa yang mengubah status tiket',
        ringkas: 'Contoh: menelusuri pelaku dan waktu perubahan status sebuah tiket lewat Log Aktivitas.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Log Aktivitas',
        untuk: lihatLog,
        halaman: LOG,
        langkah: [
            {
                sorot: 'log.tabel',
                judul: 'Saring aksinya',
                teks: 'Kasus: status sebuah tiket berubah dan Anda perlu tahu siapa yang mengubahnya. Di saringan "Semua aksi", pilih "Ubah status tiket".',
            },
            {
                sorot: 'log.tabel',
                judul: 'Cari nomor tiketnya',
                teks: 'Ketik nomor tiket di kolom cari lalu tekan Enter. Pencarian mencocokkan kolom "Pengguna" dan "Keterangan".',
            },
            {
                sorot: 'log.pengguna',
                judul: 'Siapa',
                teks: 'Kolom "Pengguna" menunjukkan NIP atau nama akun yang mengubah status. Cocokkan dengan nama petugas di Daftar Admin bila perlu.',
                opsional: true,
            },
            {
                sorot: 'log.waktu',
                judul: 'Kapan dan dari mana',
                teks: 'Kolom "Waktu" mencatat saat tindakan terjadi. Di layar lebar, kolom "IP" menunjukkan alamat jaringan perangkat yang dipakai.',
                opsional: true,
            },
            {
                sorot: 'log.keterangan',
                judul: 'Apa yang tercatat',
                teks: 'Untuk perubahan status, keterangan menyebut nomor tiketnya. Status asal, status tujuan, dan catatannya ada di "Riwayat status" pada halaman detail tiket.',
                opsional: true,
            },
            {
                sorot: 'log.tabel',
                judul: 'Tindakan lain pada tiket itu',
                teks: 'Kembalikan saringan ke "Semua aksi" dengan kata cari yang sama. Anda akan melihat tanggapan, disposisi, dan unduhan lampiran pada tiket itu.',
            },
        ],
    },
    {
        kode: 'T-LOG-01',
        jenis: 'tips',
        judul: 'Tekan Enter untuk mencari',
        ringkas: 'Kolom cari Log Aktivitas baru bekerja setelah Enter ditekan.',
        versi: 1,
        durasi: '10 detik',
        kelompok: 'Log Aktivitas',
        untuk: lihatLog,
        halaman: LOG,
        langkah: [
            {
                sorot: 'log.tabel',
                judul: 'Tekan Enter untuk mencari',
                teks: 'Kolom cari di sini baru bekerja setelah Anda menekan Enter. Kosongkan lalu tekan Enter lagi untuk menampilkan semua entri.',
            },
        ],
    },
    {
        kode: 'F-TOUR-01',
        jenis: 'fitur',
        judul: 'Mengenal halaman Tour',
        ringkas: 'Roadmap latihan per peran, use case dari berhasil sampai gagal, dan cara menandai hasil uji.',
        versi: 1,
        durasi: '1 menit',
        kelompok: 'Tour',
        untuk: superAdmin,
        halaman: TOUR,
        langkah: [
            {
                sorot: 'tour.statistik',
                judul: 'Ringkasan latihan',
                teks: 'Empat angka ini merangkum jumlah use case, jumlah skenario, bagian yang sudah diuji, dan tur yang selesai ditonton pengguna.',
            },
            {
                sorot: 'tour.tab',
                judul: 'Tiga bagian',
                teks: '"Roadmap latihan" berisi urutan belajar per peran dan "Use case" berisi semua kasus per fitur. "Pemakaian tur" menunjukkan tur yang ditonton pengguna.',
            },
            {
                sorot: 'tour.peran',
                judul: 'Pilih peran',
                teks: 'Pilih peran yang akan dilatih. Persen di samping nama menunjukkan skenario yang sudah ditandai sesuai.',
                opsional: true,
            },
            {
                sorot: 'tour.tahap',
                judul: 'Tahap latihan',
                teks: 'Tiap tahap berisi tur yang ditonton dulu, use case yang dilatih, dan tanda lulusnya. Klik satu use case untuk membuka skenario berhasil dan gagalnya.',
                opsional: true,
            },
            {
                sorot: 'tour.cetak',
                judul: 'Cetak untuk peserta',
                teks: 'Tekan "Cetak" untuk mencetak roadmap peran yang sedang dibuka, atau use case yang sedang tampil, sebagai bahan latihan.',
            },
        ],
    },
];
