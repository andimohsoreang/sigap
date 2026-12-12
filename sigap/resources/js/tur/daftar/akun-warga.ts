import type { KonteksTur, Tur } from '../types';

/**
 * Tur akun warga: masuk, daftar, verifikasi email, lupa dan atur ulang kata sandi,
 * aktivasi akun dari petugas, dan Portal Warga.
 * Penanda: awalan `masuk`, `daftar`, `akun` (verifikasi, lupa sandi, atur ulang, aktivasi), `portal`.
 *
 * Catatan untuk isi berikutnya:
 * - /masuk, /daftar, /lupa-sandi, dan /atur-ulang-sandi hanya bisa dibuka tamu (middleware guest).
 * - Status tiket "baru" tampil ke warga dengan label "Menunggu".
 * - Hanya kolom cari tiket yang `interaktif`: kolom lain berada di dalam formulir yang bisa terkirim dengan Enter.
 */

const tamu = (c: KonteksTur) => c.peran === 'tamu';
const warga = (c: KonteksTur) => c.peran === 'warga';
const tamuAtauWarga = (c: KonteksTur) => c.peran === 'tamu' || c.peran === 'warga';

const KELOMPOK_AKUN = 'Akun Warga';
const KELOMPOK_PORTAL = 'Portal Warga';

export const TUR: Tur[] = [
    /* ------------------------------------------------------------ sambutan */
    {
        kode: 'S-WARGA',
        jenis: 'sambutan',
        judul: 'Kenalan dengan Portal Warga',
        ringkas: 'Tiket Anda, laporan lama, pengaturan akun, dan cara keluar.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK_PORTAL,
        untuk: warga,
        halaman: '/portal-warga',
        otomatis: true,
        langkah: [
            {
                sorot: 'portal.aksi',
                judul: 'Portal Warga Anda',
                teks: 'Halaman ini khusus untuk akun Anda. Pengaduan yang dibuat selama Anda masuk tercatat atas nama akun ini dan tersimpan di sini.',
            },
            {
                sorot: 'portal.riwayat',
                judul: 'Tiket saya',
                teks: 'Tabel ini memuat semua tiket Anda, yang terbaru di atas. Tekan nomor tiket untuk melihat status dan tanggapan petugas di halaman lacak.',
            },
            {
                sorot: 'portal.sambungkan',
                judul: 'Laporan lama',
                teks: 'Ada laporan yang dikirim sebelum Anda punya akun, dengan NIK yang sama. Tekan "Sambungkan laporan" lalu konfirmasi agar tampil di riwayat tiket.',
                opsional: true,
            },
            {
                sorot: 'portal.akun',
                judul: 'Pengaturan Akun',
                teks: 'Perbarui email dan nomor WhatsApp di sini agar kabar pengaduan sampai ke Anda. NIK tidak dapat diubah.',
            },
            {
                sorot: 'portal.email',
                judul: 'Mengganti email',
                teks: 'Email baru perlu diverifikasi lewat tautan yang dikirim ke alamat itu. Selama belum diverifikasi, email lama tetap dipakai.',
            },
            {
                sorot: 'portal.sandi',
                judul: 'Kata sandi',
                teks: 'Untuk mengganti kata sandi, isi kata sandi saat ini lalu kata sandi baru minimal 8 karakter berisi huruf dan angka. Perangkat lain yang masuk dengan akun ini akan dikeluarkan.',
            },
            {
                sorot: 'portal.keluar',
                judul: 'Keluar',
                teks: 'Tekan "Keluar" setelah selesai, terutama di perangkat bersama. Masuk lagi kapan saja dengan NIK dan kata sandi Anda.',
            },
        ],
    },

    /* --------------------------------------------------------------- fitur */
    {
        kode: 'F-MASUK-01',
        jenis: 'fitur',
        judul: 'Masuk ke akun',
        ringkas: 'Masuk dengan NIK atau username, dan pilihan bila belum punya akun.',
        versi: 1,
        durasi: '1 menit',
        kelompok: KELOMPOK_AKUN,
        untuk: tamu,
        halaman: '/masuk',
        tawarkan: false,
        langkah: [
            {
                sorot: 'masuk.identitas',
                judul: 'NIK atau username',
                teks: 'Warga masuk dengan 16 digit NIK. Petugas dan admin memakai username.',
            },
            {
                sorot: 'masuk.sandi',
                judul: 'Kata sandi',
                teks: 'Isi kata sandi akun, lalu pakai ikon mata bila ingin melihat ketikan, atau tautan "Lupa kata sandi?" untuk memulihkan akun warga.',
            },
            {
                sorot: 'masuk.ingat',
                judul: 'Ingat saya',
                teks: 'Centang "Ingat saya" hanya di perangkat pribadi supaya tidak perlu masuk berulang. Jangan dicentang di komputer bersama.',
            },
            {
                sorot: 'masuk.tombol',
                judul: 'Masuk',
                teks: 'Setelah "Masuk", warga dibawa ke Portal Warga dan petugas ke panel admin. Bila NIK atau kata sandi salah, pesan galat muncul di bawah kolomnya.',
            },
            {
                sorot: 'masuk.lainnya',
                judul: 'Belum punya akun',
                teks: 'Tautan "Daftar di sini" membuka pendaftaran akun warga. Bertanya ke TARA atau mengajukan pengaduan tetap bisa tanpa akun.',
            },
        ],
    },
    {
        kode: 'F-DAFTAR-01',
        jenis: 'fitur',
        judul: 'Mendaftar akun warga',
        ringkas: 'Aturan NIK, email, dan kata sandi, lalu verifikasi email setelah mendaftar.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK_AKUN,
        untuk: tamu,
        halaman: '/daftar',
        langkah: [
            {
                sorot: 'daftar.nik',
                judul: 'NIK (KTP)',
                teks: 'Isi 16 digit angka sesuai KTP. Satu NIK hanya untuk satu akun, dan NIK inilah yang dipakai untuk masuk.',
            },
            {
                sorot: 'daftar.nama',
                judul: 'Nama lengkap',
                teks: 'Tulis nama lengkap Anda, minimal 2 huruf. Nama ini tampil di Portal Warga.',
            },
            {
                sorot: 'daftar.kontak',
                judul: 'Email dan nomor WhatsApp',
                teks: 'Email wajib diisi dan belum dipakai akun lain, karena tautan verifikasi dikirim ke sana. Nomor WhatsApp boleh kosong, dan bila diisi harus diawali 08 atau 62.',
            },
            {
                sorot: 'daftar.sandi',
                judul: 'Kata sandi',
                teks: 'Buat kata sandi minimal 8 karakter yang berisi huruf dan angka. Ketik ulang di kolom berikutnya untuk memastikan tidak salah.',
            },
            {
                sorot: 'daftar.setuju',
                judul: 'Persetujuan',
                teks: 'Baca Syarat & Ketentuan serta Kebijakan Privasi, lalu centang kotaknya. Tombol "Daftar" baru aktif setelah dicentang.',
            },
            {
                sorot: 'daftar.tombol',
                judul: 'Daftar lalu verifikasi',
                teks: 'Setelah "Daftar", Anda langsung masuk dan dibawa ke halaman verifikasi email. Portal Warga terbuka setelah tautan di email diklik.',
            },
        ],
    },
    {
        kode: 'F-AKUN-01',
        jenis: 'fitur',
        judul: 'Verifikasi email',
        ringkas: 'Membuka tautan verifikasi, mengirim ulang, atau memperbaiki email yang salah.',
        versi: 1,
        durasi: '1 menit',
        kelompok: KELOMPOK_AKUN,
        untuk: warga,
        halaman: '/verifikasi-email',
        langkah: [
            {
                sorot: 'akun.verifikasi',
                judul: 'Periksa email Anda',
                teks: 'Tautan verifikasi dikirim ke email yang tertulis di sini dan berlaku 60 menit. Klik tautan itu untuk membuka Portal Warga.',
            },
            {
                sorot: 'akun.kirim-ulang',
                judul: 'Kirim ulang tautan',
                teks: 'Bila email belum masuk setelah beberapa menit, tekan "Kirim ulang tautan". Tautan yang baru juga berlaku 60 menit.',
                opsional: true,
            },
            {
                sorot: 'akun.ganti-email',
                judul: 'Email salah tulis',
                teks: 'Tekan "Ganti email", isi alamat yang benar, lalu tekan "Simpan & kirim tautan". Tautan verifikasi dikirim ke alamat yang baru.',
            },
            {
                sorot: 'akun.bantuan-verifikasi',
                judul: 'Email tidak ditemukan',
                teks: 'Periksa juga folder Spam atau Promosi. Anda boleh keluar dulu, dan saat masuk lagi sebelum verifikasi Anda kembali ke halaman ini.',
            },
        ],
    },
    {
        kode: 'F-AKUN-02',
        jenis: 'fitur',
        judul: 'Lupa kata sandi',
        ringkas: 'Meminta tautan atur ulang lewat email, atau minta bantuan petugas bila tanpa email.',
        versi: 1,
        durasi: '1 menit',
        kelompok: KELOMPOK_AKUN,
        untuk: tamu,
        halaman: '/lupa-sandi',
        langkah: [
            {
                sorot: 'akun.lupa-isian',
                judul: 'NIK atau email',
                teks: 'Isi NIK atau email akun warga Anda, salah satu saja. Tautan untuk membuat kata sandi baru dikirim ke email akun.',
            },
            {
                sorot: 'akun.lupa-kirim',
                judul: 'Kirim tautan',
                teks: 'Setelah "Kirim tautan", pesan yang tampil selalu sama, terdaftar atau tidak. Bila akunnya ada, tautan di email berlaku 60 menit.',
            },
            {
                sorot: 'akun.lupa-bantuan',
                judul: 'Tidak punya email',
                teks: 'Bila akun tanpa email atau emailnya sudah tidak aktif, tekan "Minta bantuan petugas lewat chat". Petugas mencocokkan data Anda lalu mengirim tautan kata sandi baru di chat.',
            },
            {
                sorot: 'akun.lupa-petugas',
                judul: 'Khusus akun warga',
                teks: 'Halaman ini hanya untuk akun warga. Petugas yang lupa kata sandi menghubungi Super Admin.',
            },
        ],
    },
    {
        kode: 'F-AKUN-03',
        jenis: 'fitur',
        judul: 'Membuat kata sandi baru',
        ringkas: 'Halaman dari tautan atur ulang di email: isi kata sandi baru lalu masuk lagi.',
        versi: 1,
        durasi: '1 menit',
        kelompok: KELOMPOK_AKUN,
        untuk: tamu,
        halaman: /^\/atur-ulang-sandi\/[^/]+$/,
        mulai: null,
        petunjukBuka: 'Buka tautan atur ulang kata sandi di email Anda, lalu tekan tombol Panduan.',
        tawarkan: false,
        langkah: [
            {
                sorot: 'akun.atur-email',
                judul: 'Email akun',
                teks: 'Email ini terisi dari tautan yang Anda buka dan tidak bisa diubah di sini.',
            },
            {
                sorot: 'akun.atur-sandi',
                judul: 'Kata sandi baru',
                teks: 'Buat kata sandi minimal 8 karakter yang berisi huruf dan angka. Ketik ulang di kolom berikutnya.',
            },
            {
                sorot: 'akun.atur-simpan',
                judul: 'Simpan kata sandi',
                teks: 'Setelah "Simpan kata sandi", Anda dibawa ke halaman Masuk. Semua perangkat lain yang masuk dengan akun ini dikeluarkan.',
            },
            {
                sorot: 'akun.atur-kedaluwarsa',
                judul: 'Tautan kedaluwarsa',
                teks: 'Tautan atur ulang berlaku 60 menit. Bila ditolak, tekan "Minta tautan baru" dan ulangi dari halaman Lupa Kata Sandi.',
            },
        ],
    },
    {
        kode: 'F-AKUN-04',
        jenis: 'fitur',
        judul: 'Mengaktifkan akun dari petugas',
        ringkas: 'Akun yang dibuatkan petugas lewat chat: buat kata sandi sendiri lalu masuk.',
        versi: 1,
        durasi: '1 menit',
        kelompok: KELOMPOK_AKUN,
        untuk: tamuAtauWarga,
        halaman: /^\/aktivasi\/[^/]+$/,
        mulai: null,
        petunjukBuka: 'Buka tombol "Buat kata sandi" yang dikirim petugas di chat, lalu tekan tombol Panduan.',
        langkah: [
            {
                sorot: 'akun.aktivasi-akun',
                judul: 'Akun atas nama Anda',
                teks: 'Petugas sudah menyiapkan akun atas nama dan NIK yang tertulis di sini. Periksa dulu, lalu buat kata sandi Anda sendiri.',
                opsional: true,
            },
            {
                sorot: 'akun.aktivasi-berlaku',
                judul: 'Batas waktu tautan',
                teks: 'Tautan berlaku 72 jam sejak dikirim dan hanya bisa dipakai sekali. Batas waktunya tertulis di sini.',
                opsional: true,
            },
            {
                sorot: 'akun.aktivasi-sandi',
                judul: 'Buat kata sandi',
                teks: 'Buat kata sandi minimal 8 karakter yang berisi huruf dan angka. Ikon mata menampilkan ketikan Anda supaya tidak salah.',
                opsional: true,
            },
            {
                sorot: 'akun.aktivasi-simpan',
                judul: 'Simpan dan masuk',
                teks: 'Setelah "Simpan dan masuk", Anda langsung masuk ke Portal Warga. Riwayat chat dan tiket Anda ikut tersambung ke akun ini.',
                opsional: true,
            },
            {
                sorot: 'akun.aktivasi-catatan',
                judul: 'Catat kata sandinya',
                teks: 'Lain kali, masuk dengan NIK dan kata sandi ini. Petugas tidak akan pernah menanyakan kata sandi Anda.',
                opsional: true,
            },
            {
                sorot: 'akun.aktivasi-gagal',
                judul: 'Tautan tidak berlaku',
                teks: 'Tautan ini sudah dipakai atau lewat batas waktunya. Tulis pesan di chat Contact Center dan minta petugas mengirim tautan baru.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'F-PORTAL-01',
        jenis: 'fitur',
        judul: 'Riwayat tiket di Portal Warga',
        ringkas: 'Mencari tiket, membaca statusnya, mengunduh lampiran, dan menghapus tiket salah kirim.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK_PORTAL,
        untuk: warga,
        halaman: '/portal-warga',
        langkah: [
            {
                sorot: 'portal.aksi',
                judul: 'Tombol utama',
                teks: 'Tombol "Buat pengaduan" membuka formulir dan "Chat dengan TARA" membuka chat. Laporan yang dibuat selama Anda masuk tercatat atas nama akun ini.',
            },
            {
                sorot: 'portal.cari',
                judul: 'Cari tiket',
                teks: 'Ketik nomor tiket, judul, status, atau kategori untuk menyaring tabel. Silakan coba sekarang, karena penyaringan ini tidak mengubah data.',
                interaktif: true,
            },
            {
                sorot: 'portal.baris-pertama',
                judul: 'Satu baris, satu tiket',
                teks: 'Tiap baris memuat nomor tiket, tanggal, judul, kategori, dan status. Tekan nomor tiket untuk membuka halaman lacak.',
                opsional: true,
            },
            {
                sorot: 'portal.aksi-tiket',
                judul: 'Aksi tiket',
                teks: 'Ikon dokumen membuka halaman lacak, dan ikon unduh mengambil lampiran yang Anda kirim. Ikon tempat sampah hanya ada pada tiket berstatus "Menunggu".',
                opsional: true,
            },
            {
                sorot: 'portal.aksi-tiket',
                judul: 'Hapus tiket salah kirim',
                teks: 'Tiket yang belum ditindak bisa dihapus setelah Anda menekan "Hapus" pada konfirmasi. Tiket yang sudah diverifikasi atau diproses tidak bisa dihapus.',
                opsional: true,
            },
            {
                sorot: 'portal.jumlah',
                judul: 'Jumlah tiket',
                teks: 'Baris ini menunjukkan berapa tiket yang tampil dari seluruh tiket Anda. Semua riwayat dimuat dalam satu halaman.',
            },
            {
                sorot: 'portal.sambungkan',
                judul: 'Laporan yang belum tersambung',
                teks: 'Kartu ini muncul bila ada laporan tanpa akun dengan NIK Anda. Tekan "Sambungkan laporan" lalu konfirmasi agar tampil di tabel.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'F-PORTAL-02',
        jenis: 'fitur',
        judul: 'Pengaturan Akun',
        ringkas: 'NIK, email, nomor WhatsApp, dan kata sandi akun warga.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK_PORTAL,
        untuk: warga,
        halaman: '/portal-warga',
        langkah: [
            {
                sorot: 'portal.nik',
                judul: 'NIK',
                teks: 'NIK ditampilkan tersamar dan tidak dapat diubah. NIK ini yang Anda pakai untuk masuk.',
            },
            {
                sorot: 'portal.email',
                judul: 'Alamat email',
                teks: 'Kabar pengaduan dan tautan atur ulang kata sandi dikirim ke email ini. Bila diganti, alamat baru dipakai setelah tautan verifikasinya diklik.',
            },
            {
                sorot: 'portal.email-menunggu',
                judul: 'Email menunggu verifikasi',
                teks: 'Kotak ini muncul selama email baru belum diverifikasi. "Kirim ulang tautan" mengirim email lagi, dan "Batalkan penggantian" kembali ke email lama.',
                opsional: true,
            },
            {
                sorot: 'portal.telp',
                judul: 'Nomor WhatsApp',
                teks: 'Isi nomor yang aktif agar petugas dapat menghubungi Anda. Nomor ini juga dipakai untuk mencocokkan laporan lama dengan akun.',
            },
            {
                sorot: 'portal.sandi',
                judul: 'Ganti kata sandi',
                teks: 'Isi kata sandi saat ini, lalu kata sandi baru minimal 8 karakter berisi huruf dan angka, dua kali. Kosongkan ketiganya bila tidak ingin mengganti.',
            },
            {
                sorot: 'portal.simpan',
                judul: 'Simpan Perubahan',
                teks: 'Perubahan baru berlaku setelah Anda menekan "Simpan Perubahan". Pesan di atas halaman menyebut apa saja yang berubah.',
            },
        ],
    },

    /* -------------------------------------------------------- contoh kasus */
    {
        kode: 'K-AKUN-01',
        jenis: 'kasus',
        judul: 'Membuat akun lalu menyambungkan tiket lama',
        ringkas: 'Dari mendaftar dan verifikasi email sampai laporan lama tampil di Portal Warga.',
        versi: 1,
        durasi: '3 menit',
        kelompok: KELOMPOK_AKUN,
        untuk: tamu,
        halaman: '/daftar',
        langkah: [
            {
                judul: 'Kasusnya',
                teks: 'Anda pernah melapor tanpa akun dan kini ingin memantau semuanya di satu tempat. Buat akun warga dengan NIK yang sama seperti di laporan lama.',
            },
            {
                sorot: 'daftar.nik',
                judul: 'Isi NIK yang sama',
                teks: 'Isi 16 digit NIK yang dulu Anda tulis di laporan. NIK itu dipakai untuk mencocokkan laporan lama dan untuk masuk.',
            },
            {
                sorot: 'daftar.kontak',
                judul: 'Pakai kontak yang sama',
                teks: 'Pakai email atau nomor WhatsApp yang sama dengan di laporan lama. Laporan hanya ditawarkan untuk disambungkan bila NIK dan salah satu kontak itu cocok.',
            },
            {
                sorot: 'daftar.sandi',
                judul: 'Buat kata sandi',
                teks: 'Buat kata sandi minimal 8 karakter yang berisi huruf dan angka, lalu ketik ulang.',
            },
            {
                sorot: 'daftar.tombol',
                judul: 'Daftar dan verifikasi',
                teks: 'Centang persetujuan lalu tekan "Daftar". Anda dibawa ke halaman verifikasi, dan tautan yang berlaku 60 menit dikirim ke email Anda.',
            },
            {
                judul: 'Buka Portal Warga',
                teks: 'Klik tautan di email untuk membuka Portal Warga. Bila ada laporan lama yang cocok, kartu berisi jumlah laporan yang belum tersambung muncul di bagian atas.',
            },
            {
                judul: 'Sambungkan',
                teks: 'Tekan "Sambungkan laporan", lalu "Ya, sambungkan" pada konfirmasi. Laporan lama langsung tampil di riwayat tiket Anda.',
            },
        ],
    },
    {
        kode: 'K-AKUN-02',
        jenis: 'kasus',
        judul: 'Lupa kata sandi',
        ringkas: 'Meminta tautan, membuat kata sandi baru, dan jalan lain bila tidak punya email.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK_AKUN,
        untuk: tamu,
        halaman: '/lupa-sandi',
        langkah: [
            {
                sorot: 'akun.lupa-isian',
                judul: 'Isi NIK atau email',
                teks: 'Isi NIK atau email akun warga Anda. Cukup salah satu yang Anda ingat.',
            },
            {
                sorot: 'akun.lupa-kirim',
                judul: 'Minta tautan',
                teks: 'Tekan "Kirim tautan". Pesan yang tampil selalu sama, terdaftar atau tidak, supaya data akun tidak bisa ditebak orang lain.',
            },
            {
                judul: 'Buka email Anda',
                teks: 'Bila akunnya ada, tautan atur ulang dikirim ke email akun dan berlaku 60 menit. Periksa juga folder Spam atau Promosi.',
            },
            {
                judul: 'Buat kata sandi baru',
                teks: 'Di halaman dari tautan itu, isi kata sandi baru minimal 8 karakter berisi huruf dan angka. Setelah disimpan, semua perangkat lain yang masuk dengan akun ini dikeluarkan.',
            },
            {
                judul: 'Masuk lagi',
                teks: 'Anda dibawa ke halaman Masuk dengan pesan bahwa kata sandi berhasil diubah. Masuk dengan NIK dan kata sandi baru.',
            },
            {
                sorot: 'akun.lupa-bantuan',
                judul: 'Bila tidak punya email',
                teks: 'Tekan "Minta bantuan petugas lewat chat" bila akun tanpa email atau emailnya tidak aktif. Petugas mencocokkan NIK dan nomor HP Anda, lalu mengirim tautan kata sandi baru di chat.',
            },
        ],
    },
    {
        kode: 'K-PORTAL-01',
        jenis: 'kasus',
        judul: 'Menyambungkan laporan lama ke akun',
        ringkas: 'Laporan yang dikirim sebelum punya akun disambungkan agar tampil di riwayat tiket.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK_PORTAL,
        untuk: warga,
        halaman: '/portal-warga',
        langkah: [
            {
                sorot: 'portal.sambungkan',
                judul: 'Kartu laporan lama',
                teks: 'Kartu di atas tabel muncul bila ada laporan tanpa akun yang NIK-nya sama dengan akun Anda. Bila kartunya tidak ada, tidak ada laporan yang perlu disambungkan.',
            },
            {
                judul: 'Kapan dianggap cocok',
                teks: 'Laporan ditawarkan bila NIK-nya sama, serta email terverifikasi atau nomor telepon akun Anda juga tertulis di laporan itu. Akun yang dibuatkan petugas cukup cocok NIK.',
            },
            {
                sorot: 'portal.sambungkan',
                judul: 'Sambungkan',
                teks: 'Tekan "Sambungkan laporan", lalu "Ya, sambungkan" pada konfirmasi. Semua laporan yang cocok disambungkan sekaligus.',
                opsional: true,
            },
            {
                sorot: 'portal.riwayat',
                judul: 'Lihat hasilnya',
                teks: 'Laporan yang tersambung langsung tampil di tabel riwayat beserta statusnya. Pesan di atas halaman menyebut berapa laporan yang tersambung.',
            },
            {
                sorot: 'portal.telp',
                judul: 'Bila kartunya tidak muncul',
                teks: 'Pastikan nomor WhatsApp di akun sama dengan yang Anda tulis di laporan lama, lalu simpan. Setelah itu muat ulang halaman ini.',
            },
        ],
    },
    {
        kode: 'K-PORTAL-02',
        jenis: 'kasus',
        judul: 'Mengganti email akun',
        ringkas: 'Email baru dipakai setelah diverifikasi, dan email lama tetap berlaku sampai saat itu.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK_PORTAL,
        untuk: warga,
        halaman: '/portal-warga',
        langkah: [
            {
                sorot: 'portal.email',
                judul: 'Tulis email baru',
                teks: 'Ganti isi kolom "Alamat Email" dengan alamat baru. Keterangan di bawah kolom mengingatkan bahwa email lama tetap berlaku sampai verifikasi.',
            },
            {
                sorot: 'portal.simpan',
                judul: 'Simpan',
                teks: 'Tekan "Simpan Perubahan". Tautan verifikasi dikirim ke alamat baru, sedangkan kabar pengaduan masih dikirim ke email lama.',
            },
            {
                sorot: 'portal.email-menunggu',
                judul: 'Menunggu verifikasi',
                teks: 'Kotak biru muncul di bawah kolom email selama alamat baru belum diverifikasi. Dari sana Anda bisa "Kirim ulang tautan" atau "Batalkan penggantian".',
            },
            {
                judul: 'Klik tautannya',
                teks: 'Buka kotak masuk alamat baru, lalu klik tautan verifikasinya. Saat itu juga email baru menggantikan email lama di akun Anda.',
            },
            {
                judul: 'Bila alamat sudah dipakai',
                teks: 'Email yang sudah dipakai akun lain ditolak saat disimpan. Bila alamat itu baru terpakai sebelum Anda memverifikasi, penggantian dibatalkan dan email lama tetap berlaku.',
            },
        ],
    },
    {
        kode: 'K-PORTAL-03',
        jenis: 'kasus',
        judul: 'Menghapus tiket yang salah kirim',
        ringkas: 'Tiket yang belum ditindak petugas masih bisa dihapus dari Portal Warga.',
        versi: 1,
        durasi: '1 menit',
        kelompok: KELOMPOK_PORTAL,
        untuk: warga,
        halaman: '/portal-warga',
        langkah: [
            {
                sorot: 'portal.cari',
                judul: 'Cari tiketnya',
                teks: 'Ketik nomor atau judul tiket di kolom cari untuk menemukannya. Penyaringan ini hanya di layar dan tidak mengubah data.',
                interaktif: true,
            },
            {
                sorot: 'portal.baris-pertama',
                judul: 'Periksa statusnya',
                teks: 'Hanya tiket berstatus "Menunggu", yaitu yang belum ditindak petugas, yang bisa dihapus. Tiket yang sudah diverifikasi atau diproses tidak bisa.',
                opsional: true,
            },
            {
                sorot: 'portal.aksi-tiket',
                judul: 'Ikon tempat sampah',
                teks: 'Tekan ikon tempat sampah pada baris tiket itu. Konfirmasi "Hapus" dan "Batal" muncul di baris yang sama.',
                opsional: true,
            },
            {
                judul: 'Yang terjadi',
                teks: 'Tiket hilang dari riwayat Anda dan lampirannya dihapus. Nomor tiketnya tidak dipakai lagi untuk laporan lain.',
            },
            {
                sorot: 'portal.aksi',
                judul: 'Kirim ulang yang benar',
                teks: 'Bila perlu melapor ulang, tekan "Buat pengaduan" dan isi dengan data yang benar.',
            },
        ],
    },

    /* ---------------------------------------------------------------- tips */
    {
        kode: 'T-PORTAL-01',
        jenis: 'tips',
        judul: 'Laporan lama belum tersambung',
        ringkas: 'Sambungkan laporan lama dengan NIK yang sama ke akun Anda.',
        versi: 1,
        durasi: 'Sekilas',
        kelompok: KELOMPOK_PORTAL,
        untuk: warga,
        halaman: '/portal-warga',
        langkah: [
            {
                sorot: 'portal.sambungkan',
                judul: 'Ada laporan lama',
                teks: 'Ada laporan dengan NIK Anda yang dikirim sebelum punya akun. Tekan "Sambungkan laporan" agar tampil di riwayat tiket.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'T-PORTAL-02',
        jenis: 'tips',
        judul: 'Email baru menunggu verifikasi',
        ringkas: 'Email baru dipakai setelah tautan verifikasinya diklik.',
        versi: 1,
        durasi: 'Sekilas',
        kelompok: KELOMPOK_PORTAL,
        untuk: warga,
        halaman: '/portal-warga',
        langkah: [
            {
                sorot: 'portal.email-menunggu',
                judul: 'Periksa email baru Anda',
                teks: 'Email baru belum dipakai sampai tautan verifikasinya diklik. Periksa kotak masuk alamat baru Anda, termasuk folder Spam.',
                opsional: true,
            },
        ],
    },
];
