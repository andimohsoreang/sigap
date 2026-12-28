import type { KonteksTur, Tur } from '../types';

/**
 * Tur halaman publik: Beranda, Formulir Pengaduan, Lacak Tiket, Survei
 * Kepuasan, Katalog Pelayanan, Peta Wilayah, Lapor Pelanggaran (WBS), Pantau
 * Laporan WBS, dan Pengaduan Internal Pegawai.
 *
 * Isi diperiksa ke kode halaman (bukan ke docs/tur-interaktif/02). Tur hanya
 * menyorot dan menjelaskan: tidak ada langkah yang mengirim formulir.
 */

const tamu = (c: KonteksTur) => c.peran === 'tamu';
const warga = (c: KonteksTur) => c.peran === 'warga';
/** Pengunjung halaman publik: tamu dan warga yang masuk. */
const publik = (c: KonteksTur) => c.peran === 'tamu' || c.peran === 'warga';
/** Formulir internal dipakai pegawai tanpa masuk akun; siapa pun dapat membukanya. */
const semua = () => true;

const LACAK = /^\/lacak(\/[^/]+)?$/;
const LACAK_HASIL = /^\/lacak\/[^/]+$/;
const SURVEI = /^\/lacak\/[^/]+\/survei$/;

export const TUR: Tur[] = [
    /* ------------------------------------------------------------ Beranda */
    {
        kode: 'S-PUBLIK',
        jenis: 'sambutan',
        judul: 'Kenalan dengan Contact Center',
        ringkas: 'Cara bertanya, melapor, melacak laporan, dan mengatur tampilan.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Beranda',
        untuk: publik,
        halaman: '/',
        tawarkan: true,
        langkah: [
            {
                sorot: 'beranda.mulai-chat',
                judul: 'Bertanya dan melapor lewat chat',
                teks: 'Contact Center melayani pertanyaan dan pengaduan seputar transmigrasi. Tekan "Mulai chat dengan TARA", lalu petugas ikut membantu di percakapan yang sama bila perlu.',
            },
            {
                sorot: 'beranda.formulir',
                judul: 'Formulir Pengaduan',
                teks: 'Bila lebih suka mengisi formulir, tekan "Isi Formulir Pengaduan". Nomor tiket terbit begitu laporan terkirim.',
            },
            {
                sorot: 'beranda.lacak',
                judul: 'Lacak tiket',
                teks: 'Tekan "Lacak tiket" untuk melihat status laporan dengan nomor tiket. Laporan Rahasia juga memerlukan kode akses.',
            },
            {
                sorot: 'publik.menu',
                hp: { sorot: 'publik.menu-hp' },
                judul: 'Menu utama',
                teks: 'Menu memuat Lacak Tiket, Katalog Pelayanan untuk kanal resmi dan alamat kantor, serta Peta Wilayah untuk sebaran pengaduan. Di HP, menu dibuka lewat tombol "Buka menu".',
            },
            {
                sorot: 'publik.aksesibilitas',
                judul: 'Atur tampilan',
                teks: 'Tombol Aksesibilitas mengatur ukuran teks, tema, kontras, dan animasi. Pengaturan tersimpan di peramban ini saja.',
            },
            {
                sorot: 'publik.masuk',
                judul: 'Masuk ke akun warga',
                teks: 'Tombol "Masuk" membuka akun warga dengan NIK dan kata sandi. Dengan akun, semua laporan Anda terkumpul di Portal Warga.',
                syarat: tamu,
            },
            {
                sorot: 'publik.masuk',
                judul: 'Portal Saya',
                teks: 'Anda sudah masuk. Tombol "Portal Saya" membuka daftar laporan yang Anda buat dengan akun ini.',
                syarat: warga,
            },
            {
                sorot: 'publik.panduan',
                judul: 'Pusat Panduan',
                teks: 'Tombol ini membuka Pusat Panduan. Di sana ada panduan untuk halaman yang sedang dibuka dan contoh kasus yang bisa diulang kapan saja.',
            },
        ],
    },
    {
        kode: 'F-BERANDA-01',
        jenis: 'fitur',
        judul: 'Isi halaman Beranda',
        ringkas: 'Kotak tanya, alur layanan, Program 5T, berita, kanal resmi, dan pertanyaan umum.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Beranda',
        untuk: publik,
        halaman: '/',
        langkah: [
            {
                sorot: 'beranda.tanya',
                judul: 'Ketik seperti bicara',
                teks: 'Tulis pertanyaan atau keluhan di kotak ini, lalu tekan "Tanya TARA". Halaman chat terbuka dengan pertanyaan Anda.',
            },
            {
                sorot: 'beranda.contoh-tanya',
                judul: 'Contoh pertanyaan',
                teks: 'Bila belum tahu harus menulis apa, tekan salah satu contoh ini. Pertanyaan itu langsung dibawa ke chat dengan TARA.',
            },
            {
                sorot: 'beranda.alur',
                judul: 'Dari bertanya sampai tuntas',
                teks: 'Empat langkah ini menjelaskan alurnya: TARA menjawab, petugas masuk bila perlu, tiket atau rujukan terbit di chat, dan akun dapat dibuatkan petugas.',
            },
            {
                sorot: 'beranda.program-5t',
                judul: 'Program 5T',
                teks: 'Tekan kartu program untuk membaca penjelasannya. Di dalamnya ada tombol "Tanya TARA" dan tautan "Situs resmi".',
            },
            {
                sorot: 'beranda.berita',
                judul: 'Berita Transmigrasi',
                teks: 'Bagian ini memuat kabar resmi dari Kementerian Transmigrasi. Setiap kartu membuka berita di situs Kementerian pada tab baru.',
                opsional: true,
            },
            {
                sorot: 'beranda.kanal-resmi',
                judul: 'Kanal resmi selain chat',
                teks: 'Kartu di sini menunjukkan kanal resmi lain yang sedang dibuka, misalnya media sosial dan kantor. Tekan kartu untuk melihat akun, alamat, atau membuka tautannya.',
                opsional: true,
            },
            {
                sorot: 'beranda.faq',
                judul: 'Yang sering ditanyakan',
                teks: 'Tekan pertanyaan untuk membuka jawabannya. Bila belum terjawab, tekan "Tanya TARA".',
            },
        ],
    },
    {
        kode: 'F-BERANDA-02',
        jenis: 'fitur',
        judul: 'Maklumat Pelayanan dan hasil IKM',
        ringkas: 'Janji layanan, cara warga menilai, dan Indeks Kepuasan Masyarakat tahun ini.',
        versi: 1,
        durasi: '1 menit',
        kelompok: 'Beranda',
        untuk: publik,
        halaman: '/',
        tawarkan: false,
        langkah: [
            {
                sorot: 'beranda.maklumat',
                judul: 'Naskah Maklumat Pelayanan',
                teks: 'Maklumat adalah janji layanan Contact Center kepada penggunanya. Tekan gambarnya untuk membaca naskah dalam ukuran penuh.',
                opsional: true,
            },
            {
                sorot: 'beranda.penilaian',
                judul: 'Cara layanan dinilai',
                teks: 'Setelah tiket selesai, pelapor mengisi survei 9 unsur pelayanan dengan skala 1 sampai 4. Survei dibuka dari halaman Lacak Tiket dan selesai kurang dari 2 menit.',
                opsional: true,
            },
            {
                sorot: 'beranda.ikm',
                judul: 'Indeks Kepuasan Masyarakat',
                teks: 'Angka ini hasil survei tahun berjalan dalam skala 25 sampai 100, beserta mutu dan jumlah respondennya. Bila belum ada survei yang masuk, kotak ini menyatakannya.',
                opsional: true,
            },
            {
                sorot: 'beranda.pedoman',
                judul: 'Pedoman Layanan',
                teks: 'Tekan "Baca" untuk membuka Pedoman Layanan. Di sana ada alur penanganan pengaduan dan standar waktu layanan.',
            },
        ],
    },

    /* -------------------------------------------------- Formulir Pengaduan */
    {
        kode: 'F-FORMULIR-01',
        jenis: 'fitur',
        judul: 'Mengisi Formulir Pengaduan',
        ringkas: 'Bagian formulir satu per satu, dari data pelapor sampai tombol kirim.',
        versi: 1,
        durasi: '3 menit',
        kelompok: 'Formulir Pengaduan',
        untuk: publik,
        halaman: '/pengaduan/baru',
        langkah: [
            {
                sorot: 'formulir.pelapor',
                judul: 'Data pelapor',
                teks: 'Isi NIK 16 digit dan nama sesuai KTP. Email dan nomor telepon boleh kosong, tetapi email dipakai untuk mengirim nomor tiket dan kabar perkembangan.',
                syarat: tamu,
            },
            {
                sorot: 'formulir.pelapor',
                judul: 'Data dari akun Anda',
                teks: 'Karena Anda sedang masuk, NIK dan nama diambil dari akun dan tidak perlu diketik. Laporan ini tersimpan di akun Anda dan tampil di Portal Warga.',
                syarat: warga,
            },
            {
                sorot: 'formulir.isi',
                judul: 'Isi laporan',
                teks: 'Tulis judul singkat, lalu uraikan kejadiannya minimal 10 karakter. Kategori boleh dikosongkan bila ragu karena petugas akan menyesuaikan.',
            },
            {
                sorot: 'formulir.dampak',
                judul: 'Tingkat Dampak menentukan tenggat',
                teks: 'Rendah dan Sedang ditanggapi paling lambat 5×24 jam dan selesai paling lama 14 hari kerja. Tinggi 3×24 jam dan 7 hari kerja, Kritis 1×24 jam dan 3 hari kerja.',
            },
            {
                sorot: 'formulir.lokasi',
                judul: 'Lokasi kejadian',
                teks: 'Provinsi wajib dipilih. Kabupaten, kawasan, atau desa serta titik koordinat bersifat opsional, dan "Pakai lokasi saya" mengisi koordinat dari perangkat Anda.',
            },
            {
                sorot: 'formulir.privasi',
                judul: 'Privasi laporan',
                teks: 'Pilih Publik, Anonim, atau Rahasia untuk mengatur apa yang terlihat di Lacak Tiket. Laporan Rahasia hanya terbuka dengan nomor tiket dan kode akses.',
            },
            {
                sorot: 'formulir.lampiran',
                judul: 'Lampiran bukti',
                teks: 'Lampirkan satu foto atau dokumen berformat JPG, PNG, atau PDF dengan ukuran maksimal 5 MB. Lampiran tidak wajib, tetapi membantu petugas memeriksa laporan.',
            },
            {
                sorot: 'formulir.pernyataan',
                judul: 'Pernyataan persetujuan',
                teks: 'Centang untuk menyatakan informasi Anda benar dan menyetujui Syarat & Ketentuan serta Kebijakan Privasi. Tombol kirim baru aktif setelah kotak ini dicentang.',
            },
            {
                sorot: 'formulir.kirim',
                judul: 'Kirim Pengaduan',
                teks: 'Setelah "Kirim Pengaduan" ditekan, halaman Lacak Tiket terbuka dengan nomor tiket baru. Petugas memeriksa laporan, dan perubahan status dikirim ke email bila diisi.',
            },
        ],
    },
    {
        kode: 'F-FORMULIR-02',
        jenis: 'fitur',
        judul: 'Privasi laporan dan kode akses',
        ringkas: 'Arti pilihan Publik, Anonim, dan Rahasia bagi pelacakan laporan Anda.',
        versi: 1,
        durasi: '1 menit',
        kelompok: 'Formulir Pengaduan',
        untuk: publik,
        halaman: '/pengaduan/baru',
        tawarkan: false,
        langkah: [
            {
                sorot: 'formulir.privasi',
                judul: 'Tiga pilihan privasi',
                teks: 'Pilihan ini mengatur apa yang tampil di halaman Lacak Tiket. NIK tidak pernah ditampilkan ke publik pada pilihan mana pun.',
            },
            {
                sorot: 'formulir.privasi',
                judul: 'Publik',
                teks: 'Nama Anda tampil tersamar, bukan nama lengkap. Judul dan uraian dapat dibaca siapa pun yang mengetahui nomor tiketnya.',
            },
            {
                sorot: 'formulir.privasi',
                judul: 'Anonim',
                teks: 'Nama Anda tampil sebagai "Anonim". Judul dan uraian tetap dapat dibaca siapa pun yang mengetahui nomor tiketnya.',
            },
            {
                sorot: 'formulir.privasi',
                judul: 'Rahasia',
                teks: 'Laporan hanya terbuka dengan nomor tiket dan kode akses. Kode tampil setelah laporan terkirim dan juga dikirim ke email Anda bila diisi.',
            },
            {
                sorot: 'formulir.pelapor',
                judul: 'Laporan tercatat di akun',
                teks: 'Karena Anda sedang masuk, laporan ini tersimpan di akun Anda. Anda dapat membukanya tanpa kode akses selama masuk dengan akun yang sama.',
                syarat: warga,
            },
            {
                sorot: 'formulir.setelah-kirim',
                judul: 'Simpan nomor dan kodenya',
                teks: 'Nomor tiket langsung terbit setelah laporan terkirim. Untuk laporan Rahasia, catat juga kode aksesnya karena keduanya diperlukan di Lacak Tiket.',
            },
        ],
    },
    {
        kode: 'K-FORMULIR-01',
        jenis: 'kasus',
        judul: 'Melaporkan jalan rusak dengan foto',
        ringkas: 'Contoh mengisi formulir untuk jalan kawasan yang rusak, lengkap dengan foto bukti.',
        versi: 1,
        durasi: '3 menit',
        kelompok: 'Formulir Pengaduan',
        untuk: publik,
        halaman: '/pengaduan/baru',
        langkah: [
            {
                judul: 'Situasinya',
                teks: 'Jalan poros di kawasan Anda rusak setelah banjir dan Anda sudah memotretnya. Langkah berikut menunjukkan cara melaporkannya lewat formulir ini.',
            },
            {
                sorot: 'formulir.pelapor',
                judul: 'Isi data Anda',
                teks: 'Ketik NIK 16 digit dan nama sesuai KTP. Isi email agar nomor tiket dan kabar perkembangan sampai ke Anda.',
                syarat: tamu,
            },
            {
                sorot: 'formulir.pelapor',
                judul: 'Data Anda sudah terisi',
                teks: 'NIK dan nama diambil dari akun Anda. Periksa email dan nomor telepon, lalu lanjut ke isi laporan.',
                syarat: warga,
            },
            {
                sorot: 'formulir.isi',
                judul: 'Tulis judul dan uraian',
                teks: 'Beri judul singkat seperti "Jalan poros kawasan rusak setelah banjir". Di uraian, jelaskan apa yang terjadi, sejak kapan, dan siapa yang terdampak.',
            },
            {
                sorot: 'formulir.dampak',
                judul: 'Pilih Tingkat Dampak',
                teks: 'Pilih "Tinggi" bila jalan sulit dilewati, sehingga laporan ditanggapi paling lambat 3×24 jam. Pilih "Kritis" hanya bila keadaannya mengancam keselamatan.',
            },
            {
                sorot: 'formulir.provinsi',
                judul: 'Tunjukkan lokasinya',
                teks: 'Pilih provinsi, lalu tulis kabupaten, kawasan, atau desa di kolom sebelahnya. Bila Anda sedang di lokasi, "Pakai lokasi saya" mengisi titik koordinatnya.',
            },
            {
                sorot: 'formulir.lampiran',
                judul: 'Lampirkan fotonya',
                teks: 'Tekan "Pilih foto atau dokumen" dan pilih foto jalan yang paling jelas. Hanya satu berkas JPG, PNG, atau PDF dengan ukuran maksimal 5 MB.',
            },
            {
                sorot: 'formulir.pernyataan',
                judul: 'Centang pernyataan',
                teks: 'Centang kotak ini setelah yakin isinya benar. Tombol "Kirim Pengaduan" baru bisa ditekan sesudahnya.',
            },
            {
                sorot: 'formulir.kirim',
                judul: 'Yang terjadi saat dikirim',
                teks: 'Tiket terbit dengan status "Menunggu" dan masuk ke antrean petugas Contact Center. Anda dibawa ke Lacak Tiket, dan nomor tiket dikirim ke email bila diisi.',
            },
            {
                sorot: 'formulir.setelah-kirim',
                judul: 'Sesudah itu',
                teks: 'Petugas memverifikasi laporan lalu menindaklanjutinya sesuai tenggat. Pantau statusnya di Lacak Tiket dengan nomor tiket Anda.',
            },
        ],
    },
    {
        kode: 'K-FORMULIR-02',
        jenis: 'kasus',
        judul: 'Melapor tanpa ingin nama terlihat',
        ringkas: 'Membandingkan Anonim dan Rahasia, dan cara memakai kode akses sesudahnya.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Formulir Pengaduan',
        untuk: publik,
        halaman: '/pengaduan/baru',
        langkah: [
            {
                judul: 'Situasinya',
                teks: 'Anda ingin melapor tetapi tidak ingin nama Anda terlihat oleh orang lain. Formulir ini menyediakan pilihan Anonim dan Rahasia.',
            },
            {
                sorot: 'formulir.pelapor',
                judul: 'NIK dan nama tetap diperlukan',
                teks: 'NIK dan nama tetap dipakai petugas untuk verifikasi. NIK tidak pernah ditampilkan ke publik.',
            },
            {
                sorot: 'formulir.privasi',
                judul: 'Anonim menyembunyikan nama',
                teks: 'Dengan "Anonim", nama Anda tampil sebagai "Anonim" di Lacak Tiket. Judul dan uraian tetap terbaca oleh siapa pun yang mengetahui nomor tiketnya.',
            },
            {
                sorot: 'formulir.privasi',
                judul: 'Rahasia menutup seluruh laporan',
                teks: 'Dengan "Rahasia", laporan hanya terbuka bila nomor tiket dan kode akses dimasukkan bersama. Pilih ini bila isi laporan juga tidak boleh terbaca orang lain.',
            },
            {
                sorot: 'formulir.pelapor',
                judul: 'Isi email untuk cadangan kode',
                teks: 'Kode akses laporan Rahasia juga dikirim ke email yang tercantum di sini. Tanpa email, kode hanya tampil di layar setelah laporan terkirim.',
            },
            {
                sorot: 'formulir.kirim',
                judul: 'Saat laporan terkirim',
                teks: 'Halaman Lacak Tiket terbuka dengan pesan berisi nomor tiket dan kode akses. Catat keduanya saat itu juga karena kode hanya ditampilkan di pesan tersebut.',
            },
            {
                judul: 'Melacak laporan Rahasia',
                teks: 'Di Lacak Tiket, isi nomor tiket dan kolom "Kode akses", lalu tekan "Cari". Bila kode salah atau kosong, hasilnya "Tiket Tidak Ditemukan".',
                syarat: tamu,
            },
            {
                judul: 'Melacak dari akun Anda',
                teks: 'Karena laporan tersimpan di akun, Anda dapat membukanya di Lacak Tiket tanpa kode selama masih masuk. Orang lain tetap memerlukan nomor tiket dan kode akses.',
                syarat: warga,
            },
            {
                judul: 'Bila menyangkut pelanggaran pegawai',
                teks: 'Dugaan korupsi atau pungutan liar oleh pegawai dilaporkan lewat Lapor Pelanggaran (WBS) di Katalog Pelayanan. Laporan itu hanya ditangani Inspektorat dan boleh tanpa identitas.',
            },
        ],
    },

    /* --------------------------------------------------------- Lacak Tiket */
    {
        kode: 'F-LACAK-01',
        jenis: 'fitur',
        judul: 'Mencari tiket',
        ringkas: 'Mengisi nomor tiket dan kode akses, lalu membuka status laporan.',
        versi: 1,
        durasi: '1 menit',
        kelompok: 'Lacak Tiket',
        untuk: publik,
        halaman: '/lacak',
        langkah: [
            {
                sorot: 'lacak.nomor',
                judul: 'Nomor tiket',
                teks: 'Ketik nomor tiket Anda di sini, contohnya TKT-261012-7KQ4MZ. Huruf kecil juga diterima.',
                interaktif: true,
            },
            {
                sorot: 'lacak.kode',
                judul: 'Kapan kode akses diperlukan',
                teks: 'Kode akses wajib untuk laporan Rahasia, laporan internal pegawai, dan nomor tiket format lama. Untuk laporan Publik dan Anonim, kolom ini boleh kosong.',
            },
            {
                sorot: 'lacak.kode',
                judul: 'Di mana menemukan kode',
                teks: 'Kode 8 karakter ada di surel tanda terima dan di pesan setelah laporan terkirim. Bila laporan dibuat dengan akun, kode juga ada di Portal Warga.',
            },
            {
                sorot: 'lacak.tombol-cari',
                judul: 'Tekan Cari',
                teks: 'Tekan "Cari" untuk membuka status laporan. Bila nomor atau kode tidak cocok, halaman menampilkan "Tiket Tidak Ditemukan".',
            },
            {
                sorot: 'publik.masuk',
                judul: 'Laporan dari akun Anda',
                teks: 'Laporan yang dibuat saat masuk akun tercantum di Portal Saya. Selama masih masuk, Anda dapat membukanya di sini tanpa kode akses.',
                syarat: warga,
            },
            {
                sorot: 'publik.tara',
                judul: 'Belum punya nomor tiket',
                teks: 'Nomor tiket terbit setelah pengaduan dikirim lewat formulir atau diterbitkan petugas di chat. Bila nomornya hilang, tanyakan ke TARA.',
            },
        ],
    },
    {
        kode: 'F-LACAK-02',
        jenis: 'fitur',
        judul: 'Membaca hasil lacak',
        ringkas: 'Status, tahapan, tenggat, riwayat, tanggapan petugas, dan tautan survei.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Lacak Tiket',
        untuk: publik,
        halaman: LACAK_HASIL,
        mulai: null,
        petunjukBuka: 'Cari tiket Anda di halaman Lacak Tiket, lalu buka Pusat Panduan saat hasilnya tampil.',
        langkah: [
            {
                sorot: 'lacak.tidak-ditemukan',
                judul: 'Tiket Tidak Ditemukan',
                teks: 'Nomor tidak cocok, atau laporannya hanya terbuka dengan kode akses. Periksa nomor dan kolom "Kode akses" di atas, lalu tekan "Cari" lagi.',
                opsional: true,
            },
            {
                sorot: 'lacak.status',
                judul: 'Status saat ini',
                teks: 'Label ini menunjukkan posisi laporan: Menunggu, Diverifikasi, Diproses, Selesai, atau Ditolak.',
                opsional: true,
            },
            {
                sorot: 'lacak.tahapan',
                judul: 'Tahapan penanganan',
                teks: 'Lingkaran hijau bercentang sudah dilewati dan lingkaran emas sedang berjalan. Tiket yang ditolak berhenti di tahap "Ditolak" bertanda silang merah.',
                opsional: true,
            },
            {
                sorot: 'lacak.ditolak',
                judul: 'Alasan penolakan',
                teks: 'Kotak ini muncul bila laporan tidak dapat diproses. Alasan dari petugas tertulis di sini bila sudah diberikan.',
                opsional: true,
            },
            {
                sorot: 'lacak.rincian',
                judul: 'Rincian dan tenggat',
                teks: 'Baris "Tenggat SLA" adalah target selesai laporan. Baris "Ditangani oleh" menunjukkan unit kerja yang menangani, bukan nama petugas.',
                opsional: true,
            },
            {
                sorot: 'lacak.riwayat',
                judul: 'Riwayat dan tanggapan',
                teks: 'Perubahan status dan tanggapan petugas tercatat di sini, yang terbaru paling atas. Tanggapan petugas tampil dalam kotak berwarna krem.',
                opsional: true,
            },
            {
                sorot: 'lacak.survei',
                judul: 'Survei kepuasan',
                teks: 'Kotak ini muncul setelah laporan berstatus Selesai. Tekan "Isi Survei Kepuasan" untuk menilai layanan, dan satu tiket hanya dapat dinilai satu kali.',
                opsional: true,
            },
            {
                sorot: 'lacak.tanya',
                judul: 'Masih ada pertanyaan',
                teks: 'Tekan "Tanya TARA" dan sebutkan nomor tiket Anda. Petugas dapat ikut membantu lewat percakapan itu.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'K-LACAK-01',
        jenis: 'kasus',
        judul: 'Mengecek tiket yang ditolak dan alasannya',
        ringkas: 'Membuka tiket yang ditolak, membaca alasan petugas, dan langkah sesudahnya.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Lacak Tiket',
        untuk: publik,
        halaman: LACAK,
        mulai: '/lacak',
        langkah: [
            {
                judul: 'Situasinya',
                teks: 'Anda menerima kabar bahwa laporan Anda ditolak dan ingin tahu alasannya. Halaman Lacak Tiket menampilkan alasan yang ditulis petugas.',
            },
            {
                sorot: 'lacak.nomor',
                judul: 'Buka tiketnya',
                teks: 'Ketik nomor tiket lalu tekan "Cari". Untuk laporan Rahasia atau nomor format lama, isi juga kolom "Kode akses".',
                interaktif: true,
            },
            {
                sorot: 'lacak.tahapan',
                judul: 'Tahapan berhenti di Ditolak',
                teks: 'Tiket yang ditolak hanya punya dua tahap, yaitu "Diterima" lalu "Ditolak" bertanda silang merah. Laporan tidak dilanjutkan ke tahap Diproses.',
            },
            {
                sorot: 'lacak.ditolak',
                judul: 'Baca alasan dari petugas',
                teks: 'Kotak merah di bawah tahapan memuat "Alasan dari petugas" bila petugas sudah menuliskannya. Bila belum ada, kotak itu menyarankan Anda bertanya ke TARA.',
            },
            {
                sorot: 'lacak.riwayat',
                judul: 'Riwayat Penanganan',
                teks: 'Riwayat menunjukkan kapan status berubah menjadi Ditolak beserta tanggapan petugas. Catatan internal petugas tidak ditampilkan di sini.',
            },
            {
                sorot: 'lacak.tanya',
                judul: 'Langkah selanjutnya',
                teks: 'Bila alasannya belum jelas, tekan "Tanya TARA" dan sebutkan nomor tiketnya. Bila laporan perlu dilengkapi, kirim pengaduan baru lewat Formulir Pengaduan.',
            },
        ],
    },
    {
        kode: 'K-SURVEI-01',
        jenis: 'kasus',
        judul: 'Mengisi survei setelah tiket selesai',
        ringkas: 'Dari tombol survei di Lacak Tiket sampai permintaan tinjau ulang.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Survei Kepuasan',
        untuk: publik,
        halaman: LACAK,
        mulai: '/lacak',
        langkah: [
            {
                judul: 'Situasinya',
                teks: 'Laporan Anda sudah dinyatakan Selesai dan Anda ingin menilai layanannya. Survei dibuka dari halaman Lacak Tiket ini.',
            },
            {
                sorot: 'lacak.nomor',
                judul: 'Buka tiket Anda',
                teks: 'Ketik nomor tiket lalu tekan "Cari". Bila Anda mengisi email saat melapor, tautan survei juga dikirim ke sana.',
                interaktif: true,
            },
            {
                sorot: 'lacak.survei',
                judul: 'Tombol survei',
                teks: 'Pada tiket berstatus Selesai muncul tombol "Isi Survei Kepuasan". Bila tertulis "Masuk untuk mengisi survei", laporan itu dibuat dengan akun warga dan dinilai dari akun yang sama.',
            },
            {
                judul: 'Isi penilaiannya',
                teks: 'Jawab sembilan pertanyaan unsur pelayanan dan tiga pertanyaan penilaian keseluruhan. Pengisiannya kurang dari 2 menit.',
            },
            {
                judul: 'Bila masalah belum teratasi',
                teks: 'Pilih "Belum teratasi" atau "Sebagian teratasi", lalu centang "Ajukan tinjau ulang pengaduan". Petugas penanggung jawab menerima pemberitahuan untuk meninjau kembali tiket Anda.',
            },
            {
                judul: 'Setelah Kirim Penilaian',
                teks: 'Anda kembali ke halaman ini dan tombol survei berganti menjadi "Survei sudah Anda kirim". Status tetap Selesai sampai petugas memutuskan membuka kembali laporannya.',
            },
        ],
    },
    {
        kode: 'T-LACAK-01',
        jenis: 'tips',
        judul: 'Alasan penolakan',
        ringkas: 'Tempat membaca alasan saat laporan ditolak.',
        versi: 1,
        durasi: 'Sekilas',
        kelompok: 'Lacak Tiket',
        untuk: publik,
        halaman: LACAK_HASIL,
        mulai: null,
        petunjukBuka: 'Tips ini muncul saat Anda membuka tiket yang ditolak di Lacak Tiket.',
        langkah: [
            {
                sorot: 'lacak.ditolak',
                judul: 'Alasan penolakan',
                teks: 'Alasan dari petugas tertulis di kotak ini. Bila belum jelas, tanyakan ke TARA dengan menyebut nomor tiketnya.',
                opsional: true,
            },
        ],
    },

    /* ----------------------------------------------------- Survei Kepuasan */
    {
        kode: 'F-SURVEI-01',
        jenis: 'fitur',
        judul: 'Mengisi Survei Kepuasan',
        ringkas: 'Pertanyaan wajib, pilihan tinjau ulang, dan bagian yang boleh dikosongkan.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Survei Kepuasan',
        untuk: publik,
        halaman: SURVEI,
        mulai: null,
        petunjukBuka: 'Buka tiket berstatus Selesai di Lacak Tiket, tekan "Isi Survei Kepuasan", lalu buka Pusat Panduan.',
        langkah: [
            {
                sorot: 'survei.tiket',
                judul: 'Pengaduan yang dinilai',
                teks: 'Pastikan nomor tiket dan judul di kartu ini memang laporan Anda. Jawaban survei tidak memengaruhi penanganan pengaduan.',
            },
            {
                sorot: 'survei.pemberitahuan',
                judul: 'Formulir belum bisa diisi',
                teks: 'Survei hanya dibuka untuk tiket berstatus Selesai, satu kali, dan oleh pelapornya sendiri. Bila laporan dibuat dengan akun warga, masuk dulu dengan akun yang sama.',
                opsional: true,
            },
            {
                sorot: 'survei.unsur',
                judul: 'Sembilan unsur pelayanan',
                teks: 'Pilih satu jawaban untuk setiap pertanyaan, dari yang paling kurang sampai yang paling baik. Kesembilan pertanyaan ini wajib dijawab.',
                opsional: true,
            },
            {
                sorot: 'survei.keseluruhan',
                judul: 'Kepuasan keseluruhan',
                teks: 'Nilai hasil penanganan secara keseluruhan. Tiga pertanyaan di bagian ini juga wajib dijawab.',
                opsional: true,
            },
            {
                sorot: 'survei.teratasi',
                judul: 'Apakah masalah teratasi',
                teks: 'Jawab sesuai keadaan sebenarnya. Bila memilih "Belum teratasi" atau "Sebagian teratasi", muncul pilihan untuk mengajukan tinjau ulang.',
                opsional: true,
            },
            {
                sorot: 'survei.tinjau-ulang',
                judul: 'Ajukan tinjau ulang',
                teks: 'Centang bila ingin petugas meninjau kembali laporan Anda. Status tetap Selesai sampai petugas memutuskan membukanya lagi, dan kabarnya dikirim lewat surel.',
                opsional: true,
            },
            {
                sorot: 'survei.masukan',
                judul: 'Masukan terbuka',
                teks: 'Bagian ini opsional. Tulis apa yang sudah baik dan apa yang perlu diperbaiki dengan bahasa Anda sendiri.',
                opsional: true,
            },
            {
                sorot: 'survei.profil',
                judul: 'Tentang Anda',
                teks: 'Bagian ini opsional dan boleh dikosongkan. Datanya hanya dipakai untuk analisis survei kepuasan masyarakat.',
                opsional: true,
            },
            {
                sorot: 'survei.kirim',
                judul: 'Kirim Penilaian',
                teks: 'Periksa lagi jawaban Anda, lalu tekan "Kirim Penilaian". Satu tiket hanya dapat dinilai satu kali.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'T-SURVEI-01',
        jenis: 'tips',
        judul: 'Ajukan tinjau ulang',
        ringkas: 'Arti kotak tinjau ulang saat masalah belum teratasi.',
        versi: 1,
        durasi: 'Sekilas',
        kelompok: 'Survei Kepuasan',
        untuk: publik,
        halaman: SURVEI,
        mulai: null,
        petunjukBuka: 'Tips ini muncul di halaman survei saat Anda memilih "Belum teratasi" atau "Sebagian teratasi".',
        langkah: [
            {
                sorot: 'survei.tinjau-ulang',
                judul: 'Ajukan tinjau ulang',
                teks: 'Centang bila ingin petugas meninjau kembali laporan ini. Status tetap Selesai sampai petugas memutuskan membukanya lagi.',
                opsional: true,
            },
        ],
    },

    /* --------------------------------------------------- Katalog Pelayanan */
    {
        kode: 'F-KATALOG-01',
        jenis: 'fitur',
        judul: 'Katalog Pelayanan',
        ringkas: 'Kanal resmi untuk melapor dan alamat kantor serta balai transmigrasi.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Katalog Pelayanan',
        untuk: publik,
        halaman: '/katalog',
        langkah: [
            {
                sorot: 'katalog.formulir',
                judul: 'Formulir Pengaduan',
                teks: 'Tekan "Isi Formulir Pengaduan" untuk melapor tanpa membuat akun. Nomor tiket terbit setelah laporan terkirim.',
            },
            {
                sorot: 'katalog.wbs',
                judul: 'Lapor Pelanggaran (WBS)',
                teks: 'Kanal ini untuk dugaan korupsi, pungutan liar, atau penyalahgunaan wewenang oleh pegawai. Laporan hanya ditangani Inspektorat dan dapat dikirim tanpa identitas.',
            },
            {
                sorot: 'katalog.sosmed',
                judul: 'Akun dan kontak resmi',
                teks: 'Kotak ini memuat akun resmi dan kontak langsung Kementerian Transmigrasi. Setiap baris membuka akun atau kontak tersebut.',
                opsional: true,
            },
            {
                sorot: 'katalog.nasional',
                judul: 'Kanal Nasional',
                teks: 'Kanal di kotak ini dikelola instansi nasional dan terhubung ke Kementerian Transmigrasi. Tautannya terbuka di tab baru.',
                opsional: true,
            },
            {
                sorot: 'katalog.pegawai',
                judul: 'Khusus pegawai',
                teks: 'Kanal ini hanya untuk pegawai kementerian yang melaporkan gangguan sarana dan TIK kantor. Warga memakai chat atau Formulir Pengaduan.',
                opsional: true,
            },
            {
                sorot: 'katalog.informasi',
                judul: 'Informasi dan pengadaan',
                teks: 'JDIH memuat naskah peraturan, PPID melayani permohonan informasi publik, dan LPSE untuk pengadaan. Ketiganya membuka situs resmi masing-masing.',
            },
            {
                sorot: 'katalog.kantor-daftar',
                judul: 'Daftar kantor dan balai',
                teks: 'Pilih kantor pusat atau balai dari daftar ini. Rinciannya terbuka di sebelahnya, atau di bawahnya pada layar HP.',
            },
            {
                sorot: 'katalog.kantor',
                judul: 'Alamat dan kontak',
                teks: 'Kantor yang terbuka menampilkan alamat, kontak, jam layanan, dan peta. Tekan "Buka di Google Maps" untuk petunjuk arah.',
            },
            {
                sorot: 'katalog.tanya',
                hp: 'lewati',
                judul: 'Tidak perlu datang langsung',
                teks: 'Sebagian besar urusan bisa selesai lewat chat. Tekan "Tanya TARA", lalu TARA meneruskan ke balai yang tepat bila perlu.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'K-KATALOG-01',
        jenis: 'kasus',
        judul: 'Mencari kantor atau balai terdekat',
        ringkas: 'Memilih kantor menurut wilayah, memeriksa jam layanan, dan membuka petunjuk arah.',
        versi: 1,
        durasi: '1 menit',
        kelompok: 'Katalog Pelayanan',
        untuk: publik,
        halaman: '/katalog',
        langkah: [
            {
                judul: 'Situasinya',
                teks: 'Anda ingin datang langsung untuk berkonsultasi dan perlu tahu kantor mana yang paling dekat. Halaman ini memuat kantor pusat dan balai di daerah.',
            },
            {
                sorot: 'katalog.kantor-daftar',
                judul: 'Pilih menurut wilayah',
                teks: 'Daftar ini tidak diurutkan menurut jarak. Pilih kantor yang lokasinya paling dekat dengan tempat Anda.',
            },
            {
                sorot: 'katalog.kantor',
                judul: 'Periksa jam dan kontaknya',
                teks: 'Lihat baris "Jam layanan" sebelum berangkat. Bila tersedia, nomor telepon dan WhatsApp kantor dapat dihubungi lebih dulu.',
            },
            {
                sorot: 'katalog.kantor',
                judul: 'Petunjuk arah',
                teks: 'Tekan "Buka di Google Maps" untuk membuka rute ke kantor itu di tab baru.',
            },
            {
                sorot: 'katalog.tanya',
                hp: 'lewati',
                judul: 'Atau cukup lewat chat',
                teks: 'Bila tidak sempat datang, tekan "Tanya TARA". Banyak urusan dapat diselesaikan lewat chat dan diteruskan ke balai yang tepat.',
                opsional: true,
            },
        ],
    },

    /* -------------------------------------------------------- Peta Wilayah */
    {
        kode: 'F-PETA-01',
        jenis: 'fitur',
        judul: 'Peta Wilayah',
        ringkas: 'Membaca sebaran pengaduan per provinsi di peta dan daftar.',
        versi: 1,
        durasi: '1 menit',
        kelompok: 'Peta Wilayah',
        untuk: publik,
        halaman: '/peta',
        langkah: [
            {
                sorot: 'peta.ringkasan',
                judul: 'Ringkasan nasional',
                teks: 'Dua angka ini adalah jumlah seluruh pengaduan dan jumlah provinsi asalnya. Yang dihitung adalah tiket pengaduan, bukan pertanyaan di chat.',
            },
            {
                sorot: 'peta.peta',
                judul: 'Peta per provinsi',
                teks: 'Klik provinsi untuk melihat rinciannya, lalu klik lagi untuk kembali ke tampilan nasional. Keterangan yang muncul memuat total, yang sedang ditangani, dan yang selesai.',
                interaktif: true,
            },
            {
                sorot: 'peta.pilih-provinsi',
                judul: 'Pilih dari daftar',
                teks: 'Provinsi juga bisa dipilih lewat kolom ini. Pilih "Semua Provinsi" untuk kembali ke tampilan nasional.',
            },
            {
                sorot: 'peta.daftar',
                judul: 'Daftar provinsi',
                teks: 'Provinsi diurutkan dari pengaduan terbanyak, lengkap dengan jumlah yang ditangani dan yang selesai. Identitas pelapor dan lokasi rinci tidak ditampilkan.',
            },
        ],
    },

    /* --------------------------------------------- Lapor Pelanggaran (WBS) */
    {
        kode: 'F-WBSFORM-01',
        jenis: 'fitur',
        judul: 'Mengisi laporan WBS',
        ringkas: 'Bagian formulir Lapor Pelanggaran, batas bukti, dan kode akses sekali tampil.',
        versi: 1,
        durasi: '3 menit',
        kelompok: 'Lapor Pelanggaran (WBS)',
        untuk: publik,
        halaman: '/wbs',
        langkah: [
            {
                sorot: 'wbsform.sebelum',
                judul: 'Siapa yang membaca laporan',
                teks: 'Laporan WBS hanya dibaca petugas Inspektorat yang diberi akses. Untuk keluhan layanan umum seperti lahan atau bantuan, gunakan Formulir Pengaduan.',
            },
            {
                sorot: 'wbsform.apa',
                judul: 'Apa yang dilaporkan',
                teks: 'Pilih jenis pelanggaran dan beri judul ringkas sepanjang 10 sampai 150 karakter.',
            },
            {
                sorot: 'wbsform.siapa',
                judul: 'Siapa yang dilaporkan',
                teks: 'Nama pihak yang dilaporkan wajib diisi. Bila namanya tidak diketahui, tulis jabatan atau ciri yang Anda ketahui.',
            },
            {
                sorot: 'wbsform.uraian',
                judul: 'Uraian kejadian',
                teks: 'Tuliskan apa yang terjadi, siapa yang terlibat, kapan, di mana, dan bagaimana, minimal 50 karakter. Lokasi kejadian di bawahnya juga wajib diisi.',
            },
            {
                sorot: 'wbsform.waktu',
                judul: 'Waktu kejadian',
                teks: 'Isi salah satu saja. Pilih tanggal bila tahu pastinya, atau tulis keterangan waktu bila hanya perkiraan.',
            },
            {
                sorot: 'wbsform.bukti',
                judul: 'Berkas bukti',
                teks: 'Bukti tidak wajib, tetapi sangat membantu penelaahan. Paling banyak 5 berkas JPG, PNG, atau PDF, masing-masing maksimal 5 MB dan total 10 MB sekali kirim.',
            },
            {
                sorot: 'wbsform.identitas',
                judul: 'Dengan atau tanpa identitas',
                teks: 'Dengan identitas, Inspektorat dapat menghubungi Anda untuk keterangan tambahan. Tanpa identitas, nama, NIK, dan nomor telepon tidak diminta dan tidak disimpan.',
            },
            {
                sorot: 'wbsform.kirim',
                judul: 'Pernyataan dan kirim',
                teks: 'Centang pernyataan itikad baik agar tombol "Kirim laporan" aktif. Saat berkas diunggah, jangan tutup halaman sampai selesai.',
            },
            {
                sorot: 'wbsform.setelah-kirim',
                judul: 'Kode akses tampil satu kali',
                teks: 'Setelah terkirim, nomor laporan dan kode akses ditampilkan satu kali dan tidak dapat dipulihkan. Siapkan tempat mencatatnya karena keduanya dipakai di Pantau Laporan.',
            },
        ],
    },
    {
        kode: 'K-WBSPUBLIK-01',
        jenis: 'kasus',
        judul: 'Melaporkan pungutan liar tanpa identitas',
        ringkas: 'Contoh laporan WBS anonim, dari jenis pelanggaran sampai kode akses.',
        versi: 1,
        durasi: '3 menit',
        kelompok: 'Lapor Pelanggaran (WBS)',
        untuk: publik,
        halaman: '/wbs',
        langkah: [
            {
                judul: 'Situasinya',
                teks: 'Anda diminta membayar pungutan tidak resmi saat mengurus layanan dan ingin melaporkannya tanpa diketahui siapa pun. Formulir ini menerima laporan tanpa identitas.',
            },
            {
                sorot: 'wbsform.apa',
                judul: 'Jenis dan judul',
                teks: 'Pilih jenis "Pungutan liar", lalu tulis judul ringkas seperti "Pungutan saat pengurusan sertifikat lahan".',
            },
            {
                sorot: 'wbsform.siapa',
                judul: 'Pihak yang dilaporkan',
                teks: 'Tulis nama orang yang meminta pungutan. Bila tidak tahu namanya, tulis jabatan atau cirinya, misalnya petugas loket.',
            },
            {
                sorot: 'wbsform.uraian',
                judul: 'Ceritakan kejadiannya',
                teks: 'Jelaskan berapa yang diminta, kapan, di mana, dan bagaimana caranya, minimal 50 karakter. Hindari menulis hal yang menunjukkan siapa Anda.',
            },
            {
                sorot: 'wbsform.bukti',
                judul: 'Lampirkan bukti',
                teks: 'Foto, tangkapan layar, atau dokumen memperkuat laporan. Periksa nama berkas dan isinya agar tidak memuat identitas Anda.',
            },
            {
                sorot: 'wbsform.identitas',
                judul: 'Pilih tanpa identitas',
                teks: 'Pilih "Laporkan tanpa identitas (anonim)". Email boleh diisi hanya untuk kabar pembaruan, atau dikosongkan bila tidak ingin dihubungi.',
            },
            {
                sorot: 'publik.masuk',
                judul: 'Tidak terhubung ke akun',
                teks: 'Walau Anda sedang masuk akun warga, laporan WBS tidak dikaitkan dengan akun itu. Laporan tidak muncul di Portal Warga dan hanya dipantau lewat kode akses.',
                syarat: warga,
            },
            {
                sorot: 'wbsform.kirim',
                judul: 'Saat laporan dikirim',
                teks: 'Laporan masuk ke Inspektorat dengan status "Diterima". Petugas Contact Center lain tidak dapat membukanya.',
            },
            {
                sorot: 'wbsform.setelah-kirim',
                judul: 'Catat nomor dan kode akses',
                teks: 'Halaman berikutnya menampilkan nomor laporan dan kode akses satu kali saja. Tanpa kode itu, laporan tanpa identitas tidak dapat dipantau lagi.',
            },
            {
                sorot: 'wbsform.pantau',
                judul: 'Memantau kelanjutannya',
                teks: 'Buka "Pantau laporan Anda" dengan nomor laporan dan kode akses untuk melihat status. Di sana Anda juga dapat membalas pertanyaan Inspektorat.',
            },
        ],
    },
    {
        kode: 'T-WBSFORM-01',
        jenis: 'tips',
        judul: 'Catat kode akses sekarang',
        ringkas: 'Pengingat menyimpan nomor laporan dan kode akses WBS.',
        versi: 1,
        durasi: 'Sekilas',
        kelompok: 'Lapor Pelanggaran (WBS)',
        untuk: publik,
        halaman: '/wbs/terkirim',
        mulai: null,
        petunjukBuka: 'Tips ini muncul sekali setelah laporan WBS Anda terkirim.',
        langkah: [
            {
                sorot: 'wbsform.tanda-terima',
                judul: 'Catat sekarang',
                teks: 'Salin atau catat nomor laporan dan kode akses ini sekarang. Kode hanya tampil satu kali dan tidak dapat dipulihkan, termasuk oleh petugas.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'F-WBSPANTAU-01',
        jenis: 'fitur',
        judul: 'Memantau laporan WBS',
        ringkas: 'Membuka laporan dengan kode akses, membaca status, dan mengirim tambahan informasi.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Lapor Pelanggaran (WBS)',
        untuk: publik,
        halaman: '/wbs/pantau',
        langkah: [
            {
                sorot: 'wbspantau.masuk',
                judul: 'Nomor laporan dan kode akses',
                teks: 'Isi nomor laporan yang diawali WBS dan kode akses 10 karakter, lalu tekan "Buka laporan". Keduanya tampil satu kali setelah laporan terkirim.',
                opsional: true,
            },
            {
                sorot: 'wbspantau.kode-hilang',
                judul: 'Bila kode hilang',
                teks: 'Kode akses tidak dapat dipulihkan. Bila Anda punya informasi baru, buat laporan baru dan sebutkan nomor laporan sebelumnya.',
                opsional: true,
            },
            {
                sorot: 'wbspantau.status',
                judul: 'Status laporan',
                teks: 'Label ini menunjukkan status laporan Anda saat ini. Laporan yang tidak dapat ditindaklanjuti juga ditandai di sini.',
                opsional: true,
            },
            {
                sorot: 'wbspantau.tahapan',
                judul: 'Tahapan penanganan',
                teks: 'Empat tahapnya adalah Diterima, Ditelaah, Ditindaklanjuti, dan Selesai. Lingkaran hijau sudah dilewati dan lingkaran emas sedang berjalan.',
                opsional: true,
            },
            {
                sorot: 'wbspantau.riwayat',
                judul: 'Riwayat dan pesan',
                teks: 'Perubahan status dan pesan dari Inspektorat tercatat di sini, yang terbaru paling atas. Berkas hanya tampil sebagai nama dan tidak dapat diunduh dari halaman ini.',
                opsional: true,
            },
            {
                sorot: 'wbspantau.pesan',
                judul: 'Kirim tambahan informasi',
                teks: 'Gunakan formulir ini untuk menjawab pertanyaan Inspektorat atau melengkapi laporan, minimal 10 karakter. Anda dapat menyertakan paling banyak 3 berkas.',
                opsional: true,
            },
            {
                sorot: 'wbspantau.ditutup',
                judul: 'Laporan sudah ditutup',
                teks: 'Laporan yang sudah ditutup tidak menerima tambahan informasi lagi. Bila ada informasi baru, buat laporan baru dan sebutkan nomor laporan ini.',
                opsional: true,
            },
            {
                sorot: 'wbspantau.keluar',
                judul: 'Keluar setelah selesai',
                teks: 'Tekan "Keluar" setelah selesai, terutama di perangkat bersama. Sesi pantau juga berakhir sendiri setelah 30 menit tanpa kegiatan.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'K-WBSPUBLIK-02',
        jenis: 'kasus',
        judul: 'Membalas permintaan informasi Inspektorat',
        ringkas: 'Membuka laporan WBS, membaca pesan Inspektorat, dan mengirim jawaban.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Lapor Pelanggaran (WBS)',
        untuk: publik,
        halaman: '/wbs/pantau',
        langkah: [
            {
                judul: 'Situasinya',
                teks: 'Anda sudah mengirim laporan WBS dan ingin tahu apakah Inspektorat meminta keterangan tambahan. Semua komunikasi berlangsung di halaman Pantau Laporan ini.',
            },
            {
                sorot: 'wbspantau.masuk',
                judul: 'Buka laporan Anda',
                teks: 'Masukkan nomor laporan dan kode akses, lalu tekan "Buka laporan". Bila salah satunya keliru, halaman hanya menyebut keduanya tidak cocok.',
            },
            {
                sorot: 'wbspantau.riwayat',
                judul: 'Cari pesan dari Inspektorat',
                teks: 'Pesan petugas tampil dalam kotak krem berjudul "Pesan dari Inspektorat". Bila Anda mengisi email, pemberitahuannya hanya menyebut ada pembaruan tanpa isi laporan.',
            },
            {
                sorot: 'wbspantau.pesan',
                judul: 'Tulis jawaban Anda',
                teks: 'Jawab di kolom "Tambahan informasi" dan lampirkan berkas bila perlu, lalu tekan "Kirim". Hanya Inspektorat yang dapat membacanya.',
            },
            {
                sorot: 'wbspantau.riwayat',
                judul: 'Jawaban tercatat',
                teks: 'Setelah terkirim, jawaban Anda muncul di riwayat sebagai "Tambahan informasi dari Anda". Inspektorat menerima pemberitahuan bahwa ada pesan baru.',
            },
            {
                sorot: 'wbspantau.keluar',
                judul: 'Tutup sesi',
                teks: 'Tekan "Keluar" sebelum meninggalkan perangkat. Tanpa nomor laporan dan kode akses, halaman ini tidak dapat dibuka orang lain.',
            },
        ],
    },
    {
        kode: 'T-WBSPANTAU-01',
        jenis: 'tips',
        judul: 'Jangan lupa keluar',
        ringkas: 'Pengingat menutup sesi Pantau Laporan.',
        versi: 1,
        durasi: 'Sekilas',
        kelompok: 'Lapor Pelanggaran (WBS)',
        untuk: publik,
        halaman: '/wbs/pantau',
        langkah: [
            {
                sorot: 'wbspantau.keluar',
                judul: 'Jangan lupa keluar',
                teks: 'Tekan "Keluar" setelah selesai melihat, terutama di perangkat bersama. Sesi juga berakhir sendiri setelah 30 menit tanpa kegiatan.',
                opsional: true,
            },
        ],
    },

    /* ------------------------------------------ Pengaduan Internal Pegawai */
    {
        kode: 'F-INTERNALFORM-01',
        jenis: 'fitur',
        judul: 'Formulir pengaduan internal pegawai',
        ringkas: 'Melaporkan gangguan sarana dan TIK kantor, khusus pegawai kementerian.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Pengaduan Internal Pegawai',
        untuk: semua,
        halaman: '/pengaduan/internal',
        langkah: [
            {
                sorot: 'internalform.tutup',
                judul: 'Formulir sedang ditutup',
                teks: 'Kanal internal sedang tidak menerima laporan lewat halaman ini. Sampaikan gangguan ke bagian umum atau TIK di unit Anda, dan laporan lama tetap bisa dipantau di Lacak Tiket.',
                opsional: true,
            },
            {
                sorot: 'internalform.peringatan',
                judul: 'Untuk gangguan kantor saja',
                teks: 'Formulir ini khusus kendala teknis internal seperti jaringan mati, listrik padam, atau perangkat rusak. Pengaduan masyarakat memakai Formulir Contact Center.',
                opsional: true,
            },
            {
                sorot: 'internalform.pegawai',
                judul: 'Data pegawai',
                teks: 'Isi NIP atau ID pegawai, nama, unit, dan nomor telepon atau ekstensi. Data ini dipakai petugas untuk menghubungi Anda saat menangani gangguan.',
                opsional: true,
            },
            {
                sorot: 'internalform.gangguan',
                judul: 'Detail gangguan',
                teks: 'Pilih kategori dan tingkat urgensi, tulis lokasi atau ruangan, lalu jelaskan masalahnya minimal 10 karakter. Semua kolom bertanda bintang wajib diisi.',
                opsional: true,
            },
            {
                sorot: 'internalform.lampiran',
                judul: 'Lampiran',
                teks: 'Bila ada, lampirkan satu foto atau dokumen JPG, PNG, atau PDF dengan ukuran maksimal 5 MB. Lampiran bersifat opsional.',
                opsional: true,
            },
            {
                sorot: 'internalform.kirim',
                judul: 'Kirim Laporan',
                teks: 'Setelah "Kirim Laporan" ditekan, halaman Lacak Tiket terbuka dengan nomor tiket dan kode akses. Simpan keduanya untuk memantau status.',
                opsional: true,
            },
            {
                sorot: 'internalform.penangan',
                judul: 'Siapa yang menangani',
                teks: 'Laporan internal ditangani petugas Contact Center yang diberi akses tiket internal. Di Lacak Tiket, laporan internal hanya menampilkan status dan riwayat penanganan.',
                opsional: true,
            },
            {
                sorot: 'internalform.wbs',
                judul: 'Dugaan pelanggaran atau etik',
                teks: 'Dugaan pelanggaran atau etik tidak dilaporkan di sini. Gunakan Lapor Pelanggaran (WBS) yang hanya ditangani Inspektorat.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'K-INTERNAL-01',
        jenis: 'kasus',
        judul: 'Pegawai melaporkan gangguan jaringan kantor',
        ringkas: 'Contoh laporan internet kantor mati, dari data pegawai sampai memantau status.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Pengaduan Internal Pegawai',
        untuk: semua,
        halaman: '/pengaduan/internal',
        langkah: [
            {
                judul: 'Situasinya',
                teks: 'Internet di ruang kerja Anda mati sejak pagi dan pekerjaan terhenti. Sebagai pegawai, Anda melaporkannya lewat formulir ini tanpa perlu masuk akun.',
            },
            {
                sorot: 'internalform.tutup',
                judul: 'Bila formulir ditutup',
                teks: 'Saat ini kanal internal sedang ditutup, jadi laporan tidak bisa dikirim dari sini. Sampaikan gangguan ke bagian umum atau TIK di unit Anda.',
                opsional: true,
            },
            {
                sorot: 'internalform.pegawai',
                judul: 'Isi data pegawai',
                teks: 'Tulis NIP, nama, unit, dan nomor telepon atau ekstensi yang bisa dihubungi. Petugas memakainya untuk menghubungi Anda.',
                opsional: true,
            },
            {
                sorot: 'internalform.gangguan',
                judul: 'Jelaskan gangguannya',
                teks: 'Pilih kategori "Internet / Jaringan" dan tingkat urgensi yang sesuai. Tulis lokasi seperti gedung, lantai, dan ruangan, lalu jelaskan sejak kapan jaringan mati.',
                opsional: true,
            },
            {
                sorot: 'internalform.lampiran',
                judul: 'Lampiran bila ada',
                teks: 'Foto pesan galat atau perangkat jaringan boleh dilampirkan. Satu berkas JPG, PNG, atau PDF dengan ukuran maksimal 5 MB.',
                opsional: true,
            },
            {
                sorot: 'internalform.kirim',
                judul: 'Yang terjadi saat dikirim',
                teks: 'Tiket internal terbit dan masuk ke petugas yang diberi akses tiket internal. Anda dibawa ke Lacak Tiket dengan pesan berisi nomor tiket dan kode akses.',
                opsional: true,
            },
            {
                sorot: 'internalform.penangan',
                judul: 'Memantau laporan',
                teks: 'Buka Lacak Tiket, lalu isi nomor tiket dan kode akses. Demi keamanan, yang tampil hanya status dan riwayat penanganan.',
                opsional: true,
            },
        ],
    },
];
