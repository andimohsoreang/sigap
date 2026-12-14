import type { KonteksTur, Tur } from '../types';

/**
 * Tur Chat TARA (/chat) dan halaman pengantar rujukan warga (/rujukan/{token}).
 * Penanda: awalan `chat` (pages/public/chat.tsx, components/sigap/live-chat-widget.tsx)
 * dan `rujukanwarga` (pages/public/rujukan.tsx).
 *
 * Catatan untuk isi berikutnya:
 * - Kartu dan pemberitahuan di dalam percakapan hanya ditandai pada pesan terakhir tiap jenis
 *   (chatTourMarks), jadi langkahnya bergantung pada isi percakapan.
 * - Kolom pesan tidak pernah `interaktif`: Enter di kolom itu mengirim pesan.
 * - Tata letak /chat berganti di 1024 px, sedangkan mesin menganggap HP di bawah 640 px. Karena itu
 *   `chat.kepala`, `chat.aksi`, dan `chat.panel-tiket` dipasang di elemen desktop dan HP sekaligus
 *   (mesin memakai yang terlihat). Panel kiri (`chat.status-layanan`, `chat.topik`) hanya ada di 1024 px ke atas.
 */

const tamuAtauWarga = (c: KonteksTur) => c.peran === 'tamu' || c.peran === 'warga';
const tamu = (c: KonteksTur) => c.peran === 'tamu';
const denganAi = (c: KonteksTur) => c.aiAktif;
const tanpaAi = (c: KonteksTur) => !c.aiAktif;

const HALAMAN_RUJUKAN = /^\/rujukan\/[^/]+$/;
const BUKA_RUJUKAN = 'Buka "Buka pengantar & langkahnya" pada kartu rujukan di chat, lalu tekan tombol Panduan.';

const KELOMPOK_CHAT = 'Chat TARA';
const KELOMPOK_RUJUKAN = 'Rujukan ke Portal Lain';

export const TUR: Tur[] = [
    /* ------------------------------------------------------------ sambutan */
    {
        kode: 'S-CHAT',
        jenis: 'sambutan',
        judul: 'Kenalan dengan Chat TARA',
        ringkas: 'Apa yang bisa dibantu TARA, kapan petugas membalas, dan di mana nomor tiket muncul.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK_CHAT,
        untuk: tamuAtauWarga,
        halaman: '/chat',
        tawarkan: true,
        langkah: [
            {
                judul: 'TARA dan batasnya',
                teks: 'TARA menjawab dari sumber resmi Kementerian Transmigrasi dan meneruskan ke petugas bila perlu tindakan. TARA bisa keliru, jadi keputusan resmi selalu disampaikan petugas lewat tiket.',
                syarat: denganAi,
            },
            {
                judul: 'Chat dengan petugas',
                teks: 'Pesan Anda di sini dibaca dan dibalas petugas Contact Center pada jam layanan. Riwayat percakapan tersimpan dan bisa dilanjutkan kapan saja.',
                syarat: tanpaAi,
            },
            {
                sorot: 'chat.kenalan',
                judul: 'Data singkat sebelum chat',
                teks: 'Tamu mengisi nama dan provinsi asal, warga yang sudah masuk cukup provinsi. Jangan tulis NIK, nomor rekening, atau alamat lengkap di sini.',
                opsional: true,
            },
            {
                sorot: 'chat.status-layanan',
                judul: 'Jam layanan petugas',
                teks: 'Petugas membalas pada jam layanan. Di luar jam itu pesan tetap dicatat, dan Anda diminta meninggalkan nomor WhatsApp atau surel agar dihubungi pada hari kerja berikutnya.',
                hp: { sorot: 'chat.kepala' },
            },
            {
                sorot: 'chat.penulis',
                judul: 'Tulis pesan dan lampirkan foto',
                teks: 'Tulis pertanyaan atau keluhan di kolom ini setelah data singkat terisi. Ikon klip mengirim foto atau PDF sampai 5 MB, tetapi isinya hanya dibaca petugas, bukan TARA.',
            },
            {
                sorot: 'chat.balasan-cepat',
                judul: 'Minta dilayani petugas',
                teks: 'Setelah chat dimulai, tombol "Bicara dengan petugas" muncul di atas kolom pesan. Tekan kapan saja, lalu percakapan diteruskan dan Anda mendapat nomor referensi.',
                syarat: denganAi,
            },
            {
                sorot: 'chat.panel-tiket',
                judul: 'Nomor tiket dan penilaian',
                teks: 'Begitu laporan ditindaklanjuti, nomor tiket dan tahap penanganannya tampil di panel tiket (di HP: baris di bawah judul chat). Pertanyaan kepuasan muncul di percakapan setelah sesi berakhir.',
            },
            {
                sorot: 'chat.aksi',
                judul: 'Transkrip dan pindah HP',
                teks: 'Dari sini Anda bisa mengunduh transkrip percakapan. Tamu juga bisa melanjutkan chat di HP lain lewat menu titik tiga, dengan nomor referensi dan kontak yang disimpan.',
            },
        ],
    },

    /* --------------------------------------------------------------- fitur */
    {
        kode: 'F-CHAT-01',
        jenis: 'fitur',
        judul: 'Menulis pesan dan pilihan cepat',
        ringkas: 'Topik siap pakai, kolom pesan, lampiran, pilihan cepat, dan kanal pengaduan lain.',
        versi: 1,
        durasi: '1 menit',
        kelompok: KELOMPOK_CHAT,
        untuk: tamuAtauWarga,
        halaman: '/chat',
        tawarkan: false,
        langkah: [
            {
                sorot: 'chat.topik',
                judul: 'Mulai dari topik',
                teks: 'Tombol topik mengirim pertanyaan siap pakai, misalnya "Lapor masalah" atau "Cek status tiket". Bila data singkat belum terisi, pertanyaan ditahan dulu lalu terkirim setelahnya.',
                hp: 'lewati',
                opsional: true,
            },
            {
                sorot: 'chat.kolom-pesan',
                judul: 'Kolom pesan',
                teks: 'Tulis pertanyaan atau keluhan Anda, paling panjang 2000 karakter, lalu tekan tombol "Kirim". Selama jawaban disiapkan, tanda mengetik tampil di percakapan.',
            },
            {
                sorot: 'chat.lampiran',
                judul: 'Lampirkan foto atau PDF',
                teks: 'Ikon klip memilih foto JPG, PNG, WEBP, atau berkas PDF, paling besar 5 MB. Tambahkan keterangan bila perlu, lalu kirim.',
                opsional: true,
            },
            {
                sorot: 'chat.kamera',
                judul: 'Ambil foto langsung',
                teks: 'Di HP, ikon kamera membuka kamera belakang untuk memotret bukti di lokasi. Fotonya dikirim sebagai lampiran seperti biasa.',
                opsional: true,
            },
            {
                sorot: 'chat.balasan-cepat',
                judul: 'Pilihan cepat',
                teks: 'Pilihan di atas kolom pesan berubah mengikuti keadaan. Saat bersama TARA ada "Bicara dengan petugas", saat petugas menangani ada "Kirim dokumen".',
                opsional: true,
            },
            {
                sorot: 'chat.kanal-lain',
                judul: 'Kanal pengaduan lain',
                teks: 'Baris ini memuat kanal resmi lain yang sedang dibuka. "Formulir Pengaduan & WBS" selalu ada dan membuka Katalog Pelayanan, tempat Anda memilih formulir pengaduan atau Lapor Pelanggaran (WBS).',
            },
        ],
    },
    {
        kode: 'F-CHAT-02',
        jenis: 'fitur',
        judul: 'Membaca jawaban TARA',
        ringkas: 'Sumber resmi di bawah jawaban, penilaian jawaban, dan saat TARA belum tahu.',
        versi: 1,
        durasi: '1 menit',
        kelompok: KELOMPOK_CHAT,
        untuk: (c) => tamuAtauWarga(c) && c.aiAktif,
        halaman: '/chat',
        tawarkan: false,
        langkah: [
            {
                judul: 'Jawaban terakhir yang disorot',
                teks: 'Tur ini menyorot jawaban TARA yang terakhir di percakapan Anda. Bila belum ada jawaban, ajukan satu pertanyaan dulu lalu ulangi tur ini.',
            },
            {
                sorot: 'chat.jawaban',
                judul: 'Jawaban dari sumber resmi',
                teks: 'TARA hanya menjawab dari sumber resmi Kementerian Transmigrasi. Bila sumbernya belum ditemukan, TARA mengatakan belum tahu dan tidak menebak.',
                opsional: true,
            },
            {
                sorot: 'chat.sumber',
                judul: 'Sumber resmi',
                teks: 'Angka seperti [1] di jawaban menunjuk ke daftar ini. Tekan judul sumber untuk membukanya, atau "Lihat kutipan" bila tersedia untuk membaca potongan teks aslinya.',
                opsional: true,
            },
            {
                sorot: 'chat.membantu',
                judul: 'Nilai jawabannya',
                teks: 'Tekan "Ya" atau "Tidak" di bawah jawaban. Penilaian Anda tersimpan bersama jawaban itu sebagai masukan untuk perbaikan.',
                opsional: true,
            },
            {
                sorot: 'chat.tanya-petugas',
                judul: 'Bila TARA belum tahu',
                teks: 'Tombol "Tanyakan ke petugas" muncul di bawah jawaban saat TARA belum menemukan informasinya. Pertanyaan Anda diteruskan ke petugas beserta ringkasannya.',
                opsional: true,
            },
            {
                sorot: 'chat.penulis',
                judul: 'TARA bisa keliru',
                teks: 'Catatan di bawah kolom pesan mengingatkan bahwa TARA bisa keliru. Keputusan resmi selalu disampaikan petugas melalui tiket Anda.',
            },
        ],
    },
    {
        kode: 'F-CHAT-03',
        jenis: 'fitur',
        judul: 'Minta petugas dan menunggu balasan',
        ringkas: 'Cara meminta petugas, arti nomor referensi, dan apa yang tampil selama menunggu.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK_CHAT,
        untuk: tamuAtauWarga,
        halaman: '/chat',
        tawarkan: false,
        langkah: [
            {
                sorot: 'chat.balasan-cepat',
                judul: 'Bicara dengan petugas',
                teks: 'Tombol "Bicara dengan petugas" ada di atas kolom pesan selama Anda dilayani TARA. Percakapan diteruskan beserta ringkasannya, jadi Anda tidak perlu mengulang cerita.',
                syarat: denganAi,
            },
            {
                sorot: 'chat.diteruskan',
                judul: 'Nomor referensi',
                teks: 'Setelah diteruskan, pemberitahuan ini memuat nomor referensi percakapan. Simpan nomornya untuk disebut ke petugas atau untuk melanjutkan chat di HP lain.',
                opsional: true,
            },
            {
                sorot: 'chat.form-kontak',
                judul: 'Di luar jam layanan',
                teks: 'Bila petugas sedang di luar jam layanan, isi nomor WhatsApp atau surel di sini lalu tekan "Simpan". Petugas menghubungi Anda pada hari kerja berikutnya.',
                opsional: true,
            },
            {
                sorot: 'chat.kepala',
                judul: 'Siapa yang melayani',
                teks: 'Baris status menunjukkan siapa yang melayani Anda. Setelah petugas mengambil percakapan, judulnya memuat nama petugas dan statusnya "Terhubung ke petugas".',
            },
            {
                sorot: 'chat.utas',
                judul: 'Sambil menunggu',
                teks: 'Sambil menunggu, TARA tetap menjawab pertanyaan umum seputar transmigrasi. Balasan petugas muncul di percakapan yang sama dengan nama petugas dan label "Petugas".',
                syarat: denganAi,
            },
            {
                sorot: 'chat.panel-tiket',
                judul: 'Pantau perkembangan',
                teks: 'Bagian ini memuat nomor referensi atau tiket, petugas yang menangani, dan tahap penanganan sampai selesai. Selama belum diteruskan, isinya "Belum ada tiket".',
                opsional: true,
            },
        ],
    },
    {
        kode: 'F-CHAT-04',
        jenis: 'fitur',
        judul: 'Tiket dan kartu di dalam percakapan',
        ringkas: 'Pemberitahuan tiket terbit, kartu status tiket, kartu rujukan portal, dan kartu dari petugas.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK_CHAT,
        untuk: tamuAtauWarga,
        halaman: '/chat',
        tawarkan: false,
        langkah: [
            {
                judul: 'Kartu di percakapan Anda',
                teks: 'Tur ini menyorot kartu yang sudah ada di percakapan Anda. Kartu yang belum pernah muncul dilewati.',
            },
            {
                sorot: 'chat.tiket-terbit',
                judul: 'Tiket diterbitkan',
                teks: 'Saat petugas menerbitkan tiket, pemberitahuan berisi nomor tiket muncul di percakapan. Tombol "Lacak tiket" membuka halaman perkembangan laporan Anda.',
                opsional: true,
            },
            {
                sorot: 'chat.kartu-tiket',
                judul: 'Kartu status tiket',
                teks: 'Minta TARA mengecek status tiket dengan menyebut nomornya, lalu kartu ini menampilkan status, kategori, kawasan, dan batas waktu. "Lihat riwayat lengkap" membuka halaman lacak.',
                syarat: denganAi,
                opsional: true,
            },
            {
                sorot: 'chat.panel-tiket',
                judul: 'Nomor tiket dan tahapannya',
                teks: 'Nomor tiket atau referensi tampil di sini bersama tahap penanganannya. Di HP, tekan "Detail" untuk membuka rinciannya.',
                opsional: true,
            },
            {
                sorot: 'chat.kartu-portal',
                judul: 'Kartu rujukan portal',
                teks: 'Kartu ini muncul bila urusan Anda ditangani portal lain. Tekan "Buka pengantar & langkahnya" untuk melihat langkah, ringkasan aduan, dan tempat memasukkan kode bukti.',
                opsional: true,
            },
            {
                sorot: 'chat.konfirmasi',
                judul: 'Kartu konfirmasi data',
                teks: 'Petugas bisa meminta Anda memeriksa data laporan lewat kartu ini. Tekan "Data sudah benar", atau "Ubah data" lalu tulis yang perlu diperbaiki.',
                opsional: true,
            },
            {
                sorot: 'chat.aktivasi',
                judul: 'Tautan buat kata sandi',
                teks: 'Bila petugas membuatkan akun untuk Anda, tombol untuk membuat kata sandi muncul di chat. Tautannya berlaku 72 jam, hanya bisa dipakai sekali, dan tidak boleh dibagikan.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'F-CHAT-05',
        jenis: 'fitur',
        judul: 'Transkrip, akhiri chat, dan penilaian',
        ringkas: 'Mengunduh transkrip, mengakhiri percakapan, menilai layanan, dan memulai lagi.',
        versi: 1,
        durasi: '1 menit',
        kelompok: KELOMPOK_CHAT,
        untuk: tamuAtauWarga,
        halaman: '/chat',
        tawarkan: false,
        langkah: [
            {
                sorot: 'chat.transkrip',
                judul: 'Unduh transkrip',
                teks: 'Tombol "Transkrip" mengunduh isi percakapan sebagai berkas teks setelah ada pesan. Di HP, pilihan ini ada di menu titik tiga dengan nama "Unduh transkrip".',
                hp: { sorot: 'chat.aksi' },
            },
            {
                sorot: 'chat.akhiri',
                judul: 'Akhiri percakapan',
                teks: 'Tombol "Akhiri" menutup sesi setelah Anda mengonfirmasi. Riwayatnya tetap tersimpan dan bisa dilanjutkan kapan saja.',
                hp: { sorot: 'chat.aksi' },
            },
            {
                sorot: 'chat.kepuasan',
                judul: 'Nilai layanan chat',
                teks: 'Setelah sesi tanpa tiket berakhir, satu pertanyaan kepuasan muncul di percakapan. Pilih dari "Tidak puas" sampai "Sangat puas", dan jawaban yang sudah dipilih tidak bisa diubah.',
            },
            {
                judul: 'Bila chat menjadi tiket',
                teks: 'Sesi yang menjadi tiket tidak mendapat pertanyaan itu. Ajakan "Isi survei kepuasan" dikirim ke percakapan ini saat tiketnya selesai.',
            },
            {
                sorot: 'chat.kepala',
                judul: 'Percakapan diakhiri',
                teks: 'Setelah diakhiri, baris status menampilkan "Percakapan diakhiri · tulis pesan untuk melanjutkan". Riwayat lama tetap bisa dibaca.',
            },
            {
                sorot: 'chat.kolom-pesan',
                judul: 'Mulai lagi',
                teks: 'Tulis pesan baru untuk membuka percakapan lagi di utas yang sama. Tidak perlu mengisi data singkat dari awal.',
            },
        ],
    },
    {
        kode: 'F-CHAT-06',
        jenis: 'fitur',
        judul: 'Melanjutkan chat di HP lain',
        ringkas: 'Untuk tamu: menyimpan kontak, lalu membuka percakapan yang sama di perangkat lain.',
        versi: 1,
        durasi: '1 menit',
        kelompok: KELOMPOK_CHAT,
        untuk: tamu,
        halaman: '/chat',
        tawarkan: false,
        langkah: [
            {
                sorot: 'chat.menu-lainnya',
                judul: 'Menu titik tiga',
                teks: 'Menu ini memuat "Simpan kontak untuk lanjut di HP lain" dan "Lanjutkan chat dari HP lain". Keduanya hanya untuk tamu, karena chat warga yang masuk mengikuti akunnya.',
                hp: { sorot: 'chat.aksi' },
            },
            {
                judul: 'Di HP lama: simpan kontak',
                teks: 'Pilih "Simpan kontak untuk lanjut di HP lain", lalu isi nomor WhatsApp atau surel. Setelah disimpan, Anda mendapat nomor referensi percakapan.',
            },
            {
                sorot: 'chat.kenalan-pilihan',
                judul: 'Di HP baru: buka formulirnya',
                teks: 'Sebelum mengisi data singkat, tekan "Pernah chat dari HP lain?" di bawah sapaan TARA, lalu isi nomor referensi dan kontak yang sama.',
            },
            {
                judul: 'Bila cocok',
                teks: 'Bila nomor referensi dan kontak cocok, riwayat lama langsung tampil. Percakapan yang sedang ada di HP itu diganti, jadi simpan dulu nomor referensi dan kontaknya bila masih perlu.',
            },
        ],
    },
    {
        kode: 'F-RUJUKANWARGA-01',
        jenis: 'fitur',
        judul: 'Halaman pengantar rujukan',
        ringkas: 'Tiga tahap rujukan: siapkan, isi di portal tujuan, lalu masukkan kode bukti.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK_RUJUKAN,
        untuk: tamuAtauWarga,
        halaman: HALAMAN_RUJUKAN,
        mulai: null,
        petunjukBuka: BUKA_RUJUKAN,
        langkah: [
            {
                sorot: 'rujukanwarga.keamanan',
                judul: 'Periksa alamat portal',
                teks: 'Alamat resmi portal tujuan tertulis di sini. Cocokkan dengan alamat di peramban sebelum Anda mengisi data pribadi.',
            },
            {
                sorot: 'rujukanwarga.tahapan',
                judul: 'Tiga tahap',
                teks: 'Urutannya: siapkan, isi di portal, lalu kembali ke halaman ini untuk memasukkan bukti. Tahap yang sedang berjalan diberi warna.',
                opsional: true,
            },
            {
                sorot: 'rujukanwarga.persiapan',
                judul: 'Siapkan dan baca langkahnya',
                teks: 'Kartu "Siapkan dulu" memuat hal yang perlu ada di tangan, kartu langkah memuat urutan pengisian di portal tujuan. Baca keduanya sebelum membuka portal.',
                opsional: true,
            },
            {
                sorot: 'rujukanwarga.ringkasan',
                judul: 'Ringkasan aduan',
                teks: 'Tekan "Salin", lalu tempel ke kolom isi pengaduan di portal tujuan dan lengkapi bila perlu. Anda tidak perlu mengetik ulang ceritanya.',
                opsional: true,
            },
            {
                sorot: 'rujukanwarga.buka-portal',
                judul: 'Buka portal tujuan',
                teks: 'Tombol emas membuka portal di tab baru, sedangkan halaman ini tetap terbuka. Petugas Contact Center mendampingi sampai aduan Anda tercatat.',
                opsional: true,
            },
            {
                sorot: 'rujukanwarga.bukti',
                judul: 'Masukkan kode bukti',
                teks: 'Setelah aduan terkirim di portal, ketik nomor atau kode yang Anda terima lalu tekan "Simpan bukti". Petugas pendamping langsung diberi tahu bahwa aduan sudah tercatat.',
                opsional: true,
            },
            {
                sorot: 'rujukanwarga.bantuan',
                judul: 'Minta bantuan petugas',
                teks: 'Bila formulir portal bermasalah atau kode tidak diterima, tekan "Minta bantuan petugas" dan ceritakan kendalanya. Petugas pendamping akan menghubungi Anda.',
                opsional: true,
            },
            {
                sorot: 'rujukanwarga.selesai',
                judul: 'Aduan sudah tercatat',
                teks: 'Kode bukti Anda tampil di sini. Simpan kodenya untuk memantau perkembangan aduan langsung di portal tujuan.',
                opsional: true,
            },
            {
                sorot: 'rujukanwarga.ditutup',
                judul: 'Rujukan ditutup',
                teks: 'Rujukan ini sudah ditutup petugas dan tidak bisa diisi lagi. Bila masih perlu bantuan, tekan "Mulai chat".',
                opsional: true,
            },
        ],
    },

    /* -------------------------------------------------------- contoh kasus */
    {
        kode: 'K-CHAT-01',
        jenis: 'kasus',
        judul: 'Bertanya syarat ikut transmigrasi ke TARA',
        ringkas: 'Dari mengisi data singkat sampai membaca jawaban TARA dan memeriksa sumbernya.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK_CHAT,
        untuk: (c) => tamuAtauWarga(c) && c.aiAktif,
        halaman: '/chat',
        langkah: [
            {
                judul: 'Kasusnya',
                teks: 'Anda ingin tahu syarat ikut transmigrasi. Di chat ini TARA menjawabnya dari sumber resmi, tanpa perlu membuat akun.',
            },
            {
                sorot: 'chat.kenalan',
                judul: 'Isi data singkat',
                teks: 'Isi nama dan provinsi asal, lalu tekan tombol di bawah kartu. Provinsi dipakai untuk mencatat asal pertanyaan dan pengaduan.',
                opsional: true,
            },
            {
                sorot: 'chat.topik',
                judul: 'Ajukan pertanyaan',
                teks: 'Tekan topik "Syarat pendaftaran", atau tulis sendiri di kolom pesan dengan kalimat Anda. Pertanyaan langsung dikirim ke TARA.',
                hp: { sorot: 'chat.kolom-pesan' },
            },
            {
                sorot: 'chat.utas',
                judul: 'Tunggu jawabannya',
                teks: 'Tanda mengetik tampil selama TARA mencari di sumber resmi. Jawaban muncul di percakapan dalam butir singkat dengan angka rujukan seperti [1].',
            },
            {
                sorot: 'chat.sumber',
                judul: 'Periksa sumbernya',
                teks: 'Di bawah jawaban ada daftar "Sumber resmi". Tekan judulnya untuk membuka dokumen asli dan mencocokkan isinya.',
            },
            {
                sorot: 'chat.balasan-cepat',
                judul: 'Bila menyangkut keadaan Anda',
                teks: 'TARA tidak memastikan apakah sebuah ketentuan berlaku untuk keadaan pribadi Anda. Tekan "Bicara dengan petugas" agar pertanyaan diteruskan beserta ringkasannya.',
            },
            {
                sorot: 'chat.membantu',
                judul: 'Beri penilaian',
                teks: 'Tekan "Ya" atau "Tidak" pada penilaian di bawah jawaban. Masukan ini tersimpan bersama jawabannya.',
            },
        ],
    },
    {
        kode: 'K-CHAT-02',
        jenis: 'kasus',
        judul: 'Meminta petugas di luar jam layanan',
        ringkas: 'Yang terjadi saat Anda meminta petugas ketika petugas sedang tidak bertugas.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK_CHAT,
        untuk: tamuAtauWarga,
        halaman: '/chat',
        langkah: [
            {
                sorot: 'chat.status-layanan',
                judul: 'Cek status petugas',
                teks: 'Status layanan menunjukkan apakah petugas sedang aktif beserta jam layanannya. Di luar jam itu pesan Anda tetap dicatat.',
                hp: { sorot: 'chat.kepala' },
            },
            {
                sorot: 'chat.balasan-cepat',
                judul: 'Minta petugas',
                teks: 'Tekan "Bicara dengan petugas" di atas kolom pesan. Di luar jam layanan percakapan tetap diteruskan, dan petugas menerima ringkasannya.',
                syarat: denganAi,
            },
            {
                sorot: 'chat.kolom-pesan',
                judul: 'Tulis pesan Anda',
                teks: 'Tulis pesan seperti biasa. Di luar jam layanan pesan tetap masuk ke petugas, lalu Anda diminta meninggalkan kontak.',
                syarat: tanpaAi,
            },
            {
                sorot: 'chat.diteruskan',
                judul: 'Catat nomor referensi',
                teks: 'Pemberitahuan kuning memuat jam layanan petugas dan nomor referensi berawalan REF. Simpan nomor itu sebagai tanda percakapan Anda.',
            },
            {
                sorot: 'chat.form-kontak',
                judul: 'Tinggalkan kontak',
                teks: 'Isi nomor WhatsApp atau surel di formulir yang muncul, lalu tekan "Simpan". Kontak hanya dipakai petugas untuk menindaklanjuti percakapan ini.',
            },
            {
                sorot: 'chat.utas',
                judul: 'Yang terjadi setelahnya',
                teks: 'Percakapan Anda masuk antrean petugas bersama ringkasan dan kontaknya. Petugas menghubungi Anda pada hari kerja berikutnya, dan balasannya juga masuk ke percakapan ini.',
            },
            {
                sorot: 'chat.kolom-pesan',
                judul: 'Sambil menunggu',
                teks: 'Anda tetap bisa bertanya hal umum kepada TARA sambil menunggu. Bagi tamu, nomor referensi dan kontak tadi juga bisa dipakai untuk membuka chat ini di HP lain.',
                syarat: denganAi,
            },
        ],
    },
    {
        kode: 'K-CHAT-03',
        jenis: 'kasus',
        judul: 'Melapor masalah sampai tiket terbit',
        ringkas: 'Alur laporan lewat chat: cerita, bukti, diteruskan ke petugas, tiket, lalu survei.',
        versi: 1,
        durasi: '3 menit',
        kelompok: KELOMPOK_CHAT,
        untuk: tamuAtauWarga,
        halaman: '/chat',
        langkah: [
            {
                sorot: 'chat.topik',
                judul: 'Mulai laporan',
                teks: 'Tekan "Lapor masalah" atau tulis keluhan Anda di kolom pesan. Ceritakan apa yang terjadi, di kawasan atau SP mana, dan sejak kapan.',
                hp: { sorot: 'chat.kolom-pesan' },
            },
            {
                sorot: 'chat.kolom-pesan',
                judul: 'Sertakan bukti',
                teks: 'Lampirkan foto atau PDF lewat ikon klip, paling besar 5 MB. TARA tidak membaca isi lampiran, tetapi petugas bisa memeriksanya.',
            },
            {
                sorot: 'chat.diteruskan',
                judul: 'Diteruskan ke petugas',
                teks: 'Laporan Anda diringkas lalu diteruskan ke petugas, dan Anda mendapat nomor referensi. Petugas membalas di percakapan ini pada jam layanan.',
                syarat: denganAi,
            },
            {
                sorot: 'chat.konfirmasi',
                judul: 'Periksa data laporan',
                teks: 'Petugas bisa mengirim kartu konfirmasi berisi data laporan Anda. Tekan "Data sudah benar", atau "Ubah data" lalu tulis perbaikannya.',
            },
            {
                sorot: 'chat.tiket-terbit',
                judul: 'Tiket terbit',
                teks: 'Saat petugas menerbitkan tiket, nomornya muncul di percakapan bersama tombol "Lacak tiket". Baris status di atas ikut menampilkan nomor tiket itu.',
            },
            {
                sorot: 'chat.panel-tiket',
                judul: 'Pantau tahapannya',
                teks: 'Panel tiket menampilkan tahap dari laporan diterima sampai selesai, termasuk target selesainya. "Buka halaman lacak tiket" memuat riwayat lengkap.',
            },
            {
                judul: 'Setelah selesai',
                teks: 'Saat tiket selesai, ajakan "Isi survei kepuasan" dikirim ke percakapan ini. Surveinya singkat, kurang dari 3 menit.',
            },
        ],
    },
    {
        kode: 'K-CHAT-04',
        jenis: 'kasus',
        judul: 'Dibuatkan akun oleh petugas lewat chat',
        ringkas: 'Untuk tamu tanpa email: petugas membuatkan akun, Anda tinggal membuat kata sandi.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK_CHAT,
        untuk: tamu,
        halaman: '/chat',
        langkah: [
            {
                sorot: 'chat.topik',
                judul: 'Minta dibuatkan akun',
                teks: 'Tekan topik "Buatkan akun", atau tulis permintaan itu di kolom pesan. Cara ini cocok bila Anda tidak punya email untuk mendaftar sendiri.',
                hp: { sorot: 'chat.kolom-pesan' },
            },
            {
                sorot: 'chat.utas',
                judul: 'Petugas mencatat data Anda',
                teks: 'Petugas meminta NIK, nama, dan nomor HP Anda di percakapan ini, lalu membuat akunnya. Anda tidak perlu mengisi formulir pendaftaran.',
            },
            {
                sorot: 'chat.aktivasi',
                judul: 'Tombol buat kata sandi',
                teks: 'Setelah akun dibuat, tombol "Buat kata sandi" muncul di chat. Tautannya berlaku 72 jam, hanya bisa dipakai sekali, dan tidak boleh dibagikan.',
            },
            {
                judul: 'Buat kata sandi Anda',
                teks: 'Di halaman yang terbuka, buat kata sandi minimal 8 karakter berisi huruf dan angka. Setelah disimpan, Anda langsung masuk ke Portal Warga.',
            },
            {
                judul: 'Lain kali',
                teks: 'Masuk dengan NIK dan kata sandi yang Anda buat. Bila tautan sudah tidak berlaku, tulis pesan di chat ini dan minta petugas mengirim tautan baru.',
            },
        ],
    },
    {
        kode: 'K-RUJUKANWARGA-01',
        jenis: 'kasus',
        judul: 'Diarahkan ke portal lain dan memasukkan bukti',
        ringkas: 'Dari kartu rujukan di chat sampai kode bukti tercatat dan petugas diberi tahu.',
        versi: 1,
        durasi: '3 menit',
        kelompok: KELOMPOK_RUJUKAN,
        untuk: tamuAtauWarga,
        halaman: HALAMAN_RUJUKAN,
        mulai: null,
        petunjukBuka: BUKA_RUJUKAN,
        langkah: [
            {
                judul: 'Kasusnya',
                teks: 'Urusan Anda ditangani portal lain, jadi Anda menerima kartu rujukan di chat. Tombol "Buka pengantar & langkahnya" pada kartu itu membawa Anda ke halaman ini.',
            },
            {
                sorot: 'rujukanwarga.keamanan',
                judul: 'Pastikan portalnya resmi',
                teks: 'Catat alamat portal yang tertulis di sini. Nanti cocokkan dengan alamat di peramban sebelum mengisi data pribadi.',
            },
            {
                sorot: 'rujukanwarga.persiapan',
                judul: 'Siapkan dulu',
                teks: 'Siapkan hal yang tertulis di kartu "Siapkan dulu", lalu baca urutan langkah di portal tujuan. Dengan begitu pengisian tidak terhenti di tengah jalan.',
                opsional: true,
            },
            {
                sorot: 'rujukanwarga.ringkasan',
                judul: 'Salin ringkasan aduan',
                teks: 'Tekan "Salin" untuk menyalin ringkasan yang sudah disiapkan dari percakapan Anda. Tempel nanti di kolom isi pengaduan portal tujuan.',
                opsional: true,
            },
            {
                sorot: 'rujukanwarga.buka-portal',
                judul: 'Isi aduan di portal',
                teks: 'Tekan tombol emas untuk membuka portal di tab baru. Saat itu rujukan tercatat sudah dibuka, dan petugas pendamping bisa melihatnya.',
                opsional: true,
            },
            {
                sorot: 'rujukanwarga.bukti',
                judul: 'Kembali dan masukkan kode',
                teks: 'Setelah aduan terkirim, kembali ke tab ini dan ketik kode yang Anda terima, minimal 3 karakter. Tekan "Simpan bukti" untuk menyelesaikan rujukan.',
                opsional: true,
            },
            {
                judul: 'Lewat chat juga bisa',
                teks: 'Kode bukti juga bisa dibalas langsung di chat Contact Center. Sekitar sehari setelah dirujuk, chat mengingatkan Anda bila bukti belum masuk.',
            },
            {
                sorot: 'rujukanwarga.bantuan',
                judul: 'Bila terkendala',
                teks: 'Tekan "Minta bantuan petugas" dan ceritakan kendalanya, minimal 5 karakter. Petugas pendamping menerima pemberitahuan lalu menghubungi Anda.',
                opsional: true,
            },
            {
                sorot: 'rujukanwarga.selesai',
                judul: 'Hasilnya',
                teks: 'Begitu bukti tersimpan, halaman ini menampilkan kode Anda dan petugas pendamping diberi tahu. Simpan kodenya untuk memantau aduan di portal tujuan.',
                opsional: true,
            },
        ],
    },

    /* ---------------------------------------------------------------- tips */
    {
        kode: 'T-CHAT-01',
        jenis: 'tips',
        judul: 'Petugas di luar jam layanan',
        ringkas: 'Tinggalkan kontak saat petugas sedang di luar jam layanan.',
        versi: 1,
        durasi: 'Sekilas',
        kelompok: KELOMPOK_CHAT,
        untuk: tamuAtauWarga,
        halaman: '/chat',
        langkah: [
            {
                sorot: 'chat.form-kontak',
                judul: 'Tinggalkan kontak',
                teks: 'Petugas sedang di luar jam layanan. Isi nomor WhatsApp atau surel agar Anda dihubungi pada hari kerja berikutnya.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'T-CHAT-02',
        jenis: 'tips',
        judul: 'Saat TARA belum tahu',
        ringkas: 'Teruskan pertanyaan ke petugas bila TARA belum menemukan jawabannya.',
        versi: 1,
        durasi: 'Sekilas',
        kelompok: KELOMPOK_CHAT,
        untuk: (c) => tamuAtauWarga(c) && c.aiAktif,
        halaman: '/chat',
        langkah: [
            {
                sorot: 'chat.tanya-petugas',
                judul: 'Tanyakan ke petugas',
                teks: 'TARA tidak menebak bila sumber resminya belum ada. Tekan "Tanyakan ke petugas" agar petugas yang menjawab.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'T-CHAT-03',
        jenis: 'tips',
        judul: 'Kartu rujukan portal',
        ringkas: 'Buka halaman pengantar sebelum pindah ke portal lain.',
        versi: 1,
        durasi: 'Sekilas',
        kelompok: KELOMPOK_CHAT,
        untuk: tamuAtauWarga,
        halaman: '/chat',
        langkah: [
            {
                sorot: 'chat.kartu-portal',
                judul: 'Urusan ini di portal lain',
                teks: 'Tekan "Buka pengantar & langkahnya" untuk melihat langkahnya. Di halaman itu juga ada tempat memasukkan kode bukti setelah aduan terkirim.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'T-CHAT-04',
        jenis: 'tips',
        judul: 'Penilaian layanan chat',
        ringkas: 'Satu pertanyaan kepuasan setelah sesi chat berakhir.',
        versi: 1,
        durasi: 'Sekilas',
        kelompok: KELOMPOK_CHAT,
        untuk: tamuAtauWarga,
        halaman: '/chat',
        langkah: [
            {
                sorot: 'chat.kepuasan',
                judul: 'Nilai layanan ini',
                teks: 'Satu pertanyaan singkat tentang layanan chat ini. Pilih jawaban yang paling sesuai.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'T-CHAT-05',
        jenis: 'tips',
        judul: 'Tautan buat kata sandi',
        ringkas: 'Aktifkan akun yang dibuatkan petugas lewat tombol di chat.',
        versi: 1,
        durasi: 'Sekilas',
        kelompok: KELOMPOK_CHAT,
        untuk: tamu,
        halaman: '/chat',
        langkah: [
            {
                sorot: 'chat.aktivasi',
                judul: 'Akun Anda sudah dibuat',
                teks: 'Tekan tombol ini untuk membuat kata sandi dan mengaktifkan akun. Jangan bagikan tautannya kepada siapa pun.',
                opsional: true,
            },
        ],
    },
];
