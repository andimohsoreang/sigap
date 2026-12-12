import type { KonteksTur, Langkah, Tur } from '../types';

const KELOMPOK = 'Rujukan';
const HALAMAN = '/admin/rujukan';

/** Lihat = hanya rujukan milik sendiri (dengan semua aksinya); Kelola = rujukan semua petugas. */
const lihat = (c: KonteksTur) => c.boleh('rujukan');
const kelola = (c: KonteksTur) => c.boleh('rujukan', 'kelola');
const hanyaLihat = (c: KonteksTur) => lihat(c) && !kelola(c);

/** Langkah pembuka tur detail: hanya tampil bila belum ada rujukan yang terbuka di panel detail. */
const BELUM_DIPILIH: Langkah = {
    sorot: 'rujukan.pilih',
    opsional: true,
    hp: { sorot: 'rujukan.daftar' },
    judul: 'Pilih rujukan dulu',
    teks: 'Belum ada rujukan yang dibuka. Tutup tur ini, pilih satu rujukan di daftar, lalu mulai lagi dari Pusat Panduan.',
};

export const TUR: Tur[] = [
    /* ------------------------------ Tur fitur ------------------------------ */
    {
        kode: 'F-RUJUKAN-01',
        jenis: 'fitur',
        judul: 'Kenali halaman Rujukan',
        ringkas: 'Angka ringkasan, tiga tab, pencarian, dan daftar rujukan.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK,
        untuk: lihat,
        halaman: HALAMAN,
        langkah: [
            {
                sorot: 'menu.rujukan',
                judul: 'Rujukan',
                teks: 'Halaman ini memuat warga yang dirujuk ke portal lain dan didampingi sampai berhasil. Angka di menu adalah jumlah rujukan Anda yang perlu tindakan.',
            },
            {
                sorot: 'rujukan.kpi',
                judul: 'Ringkasan rujukan',
                teks: '"Perlu tindakan" berwarna merah bila ada warga yang menunggu petugas. "Sedang didampingi" menghitung rujukan yang belum selesai, dan "Berhasil 30 hari" yang sudah berbukti.',
            },
            {
                sorot: 'rujukan.kpi-tingkat',
                judul: 'Tingkat berhasil',
                teks: 'Persentase rujukan berhasil dari semua rujukan yang ditutup dalam 30 hari terakhir. Tanda strip berarti belum ada rujukan yang ditutup pada rentang itu.',
            },
            {
                sorot: 'rujukan.kpi-median',
                judul: 'Median sampai berhasil',
                teks: 'Nilai tengah lama waktu, dalam jam, sejak warga dirujuk sampai kode buktinya masuk. Separuh rujukan yang berhasil selesai lebih cepat dari angka ini.',
            },
            {
                sorot: 'rujukan.tabs',
                judul: 'Tiga tab',
                teks: '"Perlu tindakan" berisi warga yang minta bantuan atau sudah lewat 2 hari kerja tanpa kabar, jadi kerjakan lebih dulu. "Menunggu warga" belum perlu dihubungi, dan "Selesai" sudah ditutup.',
            },
            {
                sorot: 'rujukan.cari',
                judul: 'Cari rujukan',
                teks: 'Ketik nama warga, nama portal, atau kode RJK. Pencarian berjalan di server pada seluruh rujukan di tab ini, bukan hanya baris yang sedang tampil.',
            },
            {
                sorot: 'rujukan.daftar',
                syarat: hanyaLihat,
                judul: 'Hanya rujukan Anda',
                teks: 'Dengan akses Lihat, daftar dan semua angka di atas hanya menghitung rujukan yang Anda tanggung. Rujukan petugas lain tidak tampil.',
            },
            {
                sorot: 'rujukan.semua-petugas',
                syarat: kelola,
                judul: 'Milik Anda atau semua petugas',
                teks: 'Dengan akses Kelola, kotak ini menentukan isi daftar dan angka di atas: tercentang berarti rujukan semua petugas. Hapus centangnya untuk melihat rujukan Anda sendiri.',
            },
            {
                sorot: 'rujukan.baris-pertama',
                opsional: true,
                judul: 'Satu baris, satu keadaan',
                teks: 'Tiap baris menyebut portal tujuan dan keadaannya dalam satu kalimat. Rujukan yang warganya minta bantuan selalu berada di urutan teratas.',
            },
        ],
    },
    {
        kode: 'F-RUJUKAN-02',
        jenis: 'fitur',
        judul: 'Detail satu rujukan',
        ringkas: 'Langkah berikutnya, pesan dan catatan, kode bukti, menu "Lainnya", dan riwayat.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK,
        untuk: lihat,
        halaman: HALAMAN,
        langkah: [
            BELUM_DIPILIH,
            {
                sorot: 'rujukan.kepala',
                opsional: true,
                judul: 'Siapa dan ke mana',
                teks: 'Nama warga dan portal tujuan selalu tampil di sini, bersama kode RJK dan nama pendampingnya. Tautan untuk membuka portal tujuan ada di menu "Lainnya".',
            },
            {
                sorot: 'rujukan.langkah',
                opsional: true,
                judul: 'Langkah berikutnya',
                teks: 'Kotak ini menyebut keadaan rujukan dan satu hal yang perlu dilakukan. Kuning berarti warga minta bantuan, merah belum ada kabar, abu-abu masih menunggu warga, dan hijau sudah berhasil.',
            },
            {
                sorot: 'rujukan.tulis',
                opsional: true,
                judul: 'Pesan atau catatan',
                teks: 'Untuk rujukan yang berasal dari chat, tulisan Anda terkirim ke chat warga lewat "Kirim ke warga". Bila tidak ada chat, kotak ini menjadi catatan hasil menghubungi warga dan tidak dikirim ke warga.',
            },
            {
                sorot: 'rujukan.tulis',
                opsional: true,
                judul: 'Siapa yang boleh menulis',
                teks: 'Hanya penanggung jawab rujukan atau pemegang akses Kelola Rujukan yang dapat mengirim pesan dan mencatat. Setiap pesan atau catatan memperpanjang batas tindak lanjut 2 hari kerja.',
            },
            {
                sorot: 'rujukan.masukkan-bukti',
                opsional: true,
                judul: 'Tandai berhasil',
                teks: 'Bila warga menyebut kode buktinya lewat telepon, buka tautan yang berakhir "Masukkan di sini" lalu tekan "Tandai berhasil". Rujukan selesai dan warga menerima konfirmasi kodenya di chat.',
            },
            {
                sorot: 'rujukan.lainnya',
                opsional: true,
                judul: 'Menu "Lainnya"',
                teks: 'Berisi "Catat tanpa mengirim pesan", "Alihkan ke petugas lain", dan "Tutup tidak berhasil" yang wajib beralasan. Ada juga salin tautan pengantar, buka portal tujuan, dan buka percakapan chat.',
            },
            {
                sorot: 'rujukan.lainnya',
                opsional: true,
                judul: 'Pada rujukan yang sudah ditutup',
                teks: 'Rujukan yang berhasil atau ditutup tidak menerima pesan, catatan, pengalihan, atau penutupan lagi. Menu ini hanya menyisakan salin tautan pengantar, buka portal, dan buka percakapan.',
            },
            {
                sorot: 'rujukan.riwayat',
                opsional: true,
                judul: 'Riwayat',
                teks: 'Klik untuk melihat setiap langkah: saat warga membuka portal, pengingat sistem, pesan, catatan, dan pengalihan. Ringkasan aduan dan kontak warga ada tepat di atasnya.',
            },
        ],
    },
    {
        kode: 'F-RUJUKAN-03',
        jenis: 'fitur',
        judul: 'Memantau rujukan semua petugas',
        ringkas: 'Pilihan semua petugas, papan penanggung jawab, dan wewenang akses Kelola.',
        versi: 1,
        durasi: '1 menit',
        kelompok: KELOMPOK,
        untuk: kelola,
        halaman: HALAMAN,
        tawarkan: false,
        langkah: [
            {
                sorot: 'rujukan.semua-petugas',
                judul: 'Lihat semua petugas',
                teks: 'Centang "Tampilkan rujukan semua petugas" untuk memantau seluruh rujukan. Nama pendamping lalu tampil di tiap baris daftar.',
            },
            {
                sorot: 'rujukan.kpi',
                judul: 'Angka ikut berubah',
                teks: 'Kelima angka mengikuti pilihan itu: seluruh petugas saat tercentang, atau hanya milik Anda saat tidak. Bandingkan keduanya untuk melihat porsi Anda.',
            },
            {
                sorot: 'rujukan.papan',
                opsional: true,
                judul: 'Papan penanggung jawab',
                teks: 'Klik untuk membuka tabel per petugas: jumlah yang didampingi, yang perlu tindakan, dan yang berhasil dalam 30 hari. Petugas dengan angka "Perlu tindakan" terbanyak ada di atas.',
            },
            {
                sorot: 'rujukan.lainnya',
                opsional: true,
                judul: 'Bertindak atas rujukan siapa pun',
                teks: 'Dengan akses Kelola Anda dapat mengirim pesan, menandai berhasil, mengalihkan, atau menutup rujukan milik petugas lain. Setiap tindakan tercatat di "Riwayat" atas nama Anda.',
            },
            {
                sorot: 'menu.rujukan',
                judul: 'Angka di menu tetap milik Anda',
                teks: 'Angka di menu Rujukan hanya menghitung rujukan Anda sendiri yang perlu tindakan. Untuk beban seluruh tim, lihat angka ringkasan dan papan di halaman ini.',
            },
        ],
    },

    /* ----------------------------- Contoh kasus ---------------------------- */
    {
        kode: 'K-RUJUKAN-01',
        jenis: 'kasus',
        judul: 'Warga terkendala di portal: balas bantuannya',
        ringkas: 'Dari notifikasi permintaan bantuan sampai kode bukti warga masuk.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK,
        untuk: lihat,
        halaman: HALAMAN,
        langkah: [
            {
                sorot: 'admin.lonceng',
                judul: 'Warga minta bantuan',
                teks: 'Saat warga menulis kendala di halaman pengantar, penanggung jawab menerima notifikasi "Warga butuh bantuan". Rujukannya langsung masuk tab "Perlu tindakan".',
            },
            {
                sorot: 'rujukan.daftar',
                judul: 'Cari barisnya',
                teks: 'Rujukan berketerangan "Warga minta bantuan" selalu berada di urutan teratas daftar. Klik barisnya untuk membuka detail.',
            },
            {
                sorot: 'rujukan.langkah',
                judul: 'Baca kendalanya',
                teks: 'Kotak kuning mengutip kendala persis seperti yang ditulis warga. Kolom pesan di bawahnya sudah terisi salam pembuka, tinggal Anda lanjutkan.',
            },
            {
                sorot: 'rujukan.tulis',
                judul: 'Balas lewat chat warga',
                teks: 'Lengkapi pesannya, lalu tekan "Kirim ke warga". Pesan masuk ke chat warga atas nama Anda, dan rujukan kembali ke "Menunggu warga" dengan batas baru 2 hari kerja.',
            },
            {
                sorot: 'menu.pesan_masuk',
                syarat: (c) => c.boleh('pesan_masuk'),
                judul: 'Percakapannya ikut terbuka',
                teks: 'Sejak warga minta bantuan, percakapannya muncul lagi di Pesan Masuk dengan alasan "Kendala rujukan" dan penanggung jawab rujukan sebagai petugasnya. Lanjutkan obrolan dari sana bila perlu.',
            },
            {
                sorot: 'rujukan.masukkan-bukti',
                judul: 'Sampai kode bukti masuk',
                teks: 'Bila warga kemudian membalas kode buktinya di chat, rujukan selesai dengan sendirinya. Bila ia menyebutkannya lewat telepon, masukkan lewat tautan ini lalu tekan "Tandai berhasil".',
            },
        ],
    },
    {
        kode: 'K-RUJUKAN-02',
        jenis: 'kasus',
        judul: 'Belum ada kabar: ingatkan, tutup bila buntu',
        ringkas: 'Menangani rujukan yang lewat 2 hari kerja tanpa kode bukti.',
        versi: 1,
        durasi: '3 menit',
        kelompok: KELOMPOK,
        untuk: lihat,
        halaman: HALAMAN,
        langkah: [
            {
                sorot: 'rujukan.tabs',
                judul: 'Batas 2 hari kerja',
                teks: 'Setiap rujukan diberi waktu 2 hari kerja. Tanpa kode bukti sampai batas itu, rujukan pindah ke "Perlu tindakan" dan penanggung jawabnya diingatkan setiap hari kerja.',
            },
            {
                sorot: 'rujukan.daftar',
                judul: 'Kenali barisnya',
                teks: 'Baris berketerangan merah "Belum ada kabar, hubungi warga" adalah rujukan yang lewat batas. Sistem sudah sekali mengingatkan warga lewat chat sekitar sehari setelah dirujuk.',
            },
            {
                sorot: 'rujukan.tulis',
                judul: 'Tanyakan ke warga',
                teks: 'Pesan pengingat sudah disiapkan, tinggal Anda periksa lalu tekan "Kirim ke warga". Batas tindak lanjut mundur 2 hari kerja dan rujukan kembali ke "Menunggu warga".',
            },
            {
                sorot: 'rujukan.lainnya',
                judul: 'Sudah menghubungi di luar chat',
                teks: 'Bila Anda menelepon warga, pilih "Catat tanpa mengirim pesan" di menu "Lainnya". Catatan tidak dikirim ke warga, tetapi tetap memperpanjang batas 2 hari kerja.',
            },
            {
                sorot: 'rujukan.masukkan-bukti',
                judul: 'Warga menyebut kodenya',
                teks: 'Masukkan kode yang disebut warga lewat tautan ini, minimal 3 karakter, lalu tekan "Tandai berhasil". Warga menerima konfirmasi di chat dan pertanyaan kepuasan.',
            },
            {
                sorot: 'rujukan.lainnya',
                judul: 'Tutup bila buntu',
                teks: 'Bila warga tidak bisa dihubungi, pilih "Tutup tidak berhasil" dan tulis alasannya, minimal 10 karakter. Warga tidak diberi tahu, dan rujukan yang sudah ditutup tidak bisa diubah lagi.',
            },
            {
                sorot: 'rujukan.riwayat',
                judul: 'Semua tercatat',
                teks: 'Pengingat sistem, pesan, catatan, dan alasan penutupan tersimpan di "Riwayat" beserta nama dan waktunya. Rujukan yang ditutup pindah ke tab "Selesai".',
            },
        ],
    },
    {
        kode: 'K-RUJUKAN-03',
        jenis: 'kasus',
        judul: 'Petugas cuti: alihkan rujukannya ke rekan',
        ringkas: 'Menemukan rujukan petugas yang berhalangan dan mengalihkannya.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK,
        untuk: kelola,
        halaman: HALAMAN,
        langkah: [
            {
                sorot: 'rujukan.semua-petugas',
                judul: 'Tampilkan semua petugas',
                teks: 'Pastikan kotak ini tercentang agar rujukan petugas yang cuti ikut tampil. Nama pendamping tertulis di tiap baris.',
            },
            {
                sorot: 'rujukan.papan',
                judul: 'Lihat bebannya',
                teks: 'Buka "Papan penanggung jawab" untuk melihat berapa rujukan yang masih didampingi petugas itu. Angka merah berarti sudah ada warga yang menunggu.',
            },
            {
                sorot: 'rujukan.daftar',
                judul: 'Buka rujukannya',
                teks: 'Pencarian tidak mencari nama petugas, jadi telusuri tab "Perlu tindakan" dan "Menunggu warga" lalu lihat nama pendamping di tiap baris. Klik rujukan yang ingin dialihkan.',
            },
            {
                sorot: 'rujukan.lainnya',
                judul: 'Alihkan ke petugas lain',
                teks: 'Di menu "Lainnya", pilih "Alihkan ke petugas lain", pilih nama rekan, lalu tekan "Alihkan". Pilih rekan yang punya akses menu Rujukan supaya ia bisa membukanya.',
            },
            {
                sorot: 'admin.lonceng',
                judul: 'Yang terjadi setelahnya',
                teks: 'Rekan itu menerima notifikasi "Rujukan dialihkan ke Anda". Percakapan chat warga yang masih dipegang petugas lama ikut berpindah, sehingga balasan warga sampai ke pendamping baru.',
            },
            {
                sorot: 'rujukan.riwayat',
                judul: 'Tercatat di riwayat',
                teks: 'Pengalihan tercatat di "Riwayat" beserta nama Anda dan nama pendamping baru. Warga tidak menerima pesan apa pun, jadi minta pendamping baru menyapa warga.',
            },
            {
                sorot: 'menu.petugas',
                syarat: (c) => c.peran === 'super_admin',
                judul: 'Bila petugas tidak kembali',
                teks: 'Sebagai Super Admin, nonaktifkan akunnya di Daftar Admin. Semua pekerjaan terbukanya dialihkan ke petugas pengganti atau dikembalikan ke antrean saat itu juga.',
            },
        ],
    },
    {
        kode: 'K-RUJUKAN-04',
        jenis: 'kasus',
        judul: 'Akses Lihat: yang bisa dan tidak bisa',
        ringkas: 'Mendampingi rujukan sendiri tanpa melihat rujukan petugas lain.',
        versi: 1,
        durasi: '1 menit',
        kelompok: KELOMPOK,
        untuk: hanyaLihat,
        halaman: HALAMAN,
        langkah: [
            {
                sorot: 'rujukan.daftar',
                judul: 'Hanya rujukan Anda',
                teks: 'Akses Lihat menampilkan rujukan yang Anda tanggung saja, termasuk angka ringkasannya. Pilihan menampilkan rujukan semua petugas dan papan penanggung jawab tidak tersedia.',
            },
            {
                sorot: 'rujukan.langkah',
                judul: 'Tetap bisa mendampingi',
                teks: 'Untuk rujukan milik Anda, semua langkah tersedia: mengirim pesan ke warga, mencatat hasil menghubungi, dan menandai berhasil dengan kode bukti.',
            },
            {
                sorot: 'rujukan.lainnya',
                judul: 'Alihkan atau tutup milik sendiri',
                teks: 'Anda juga boleh mengalihkan atau menutup rujukan Anda sendiri dari menu "Lainnya". Setelah dialihkan, rujukan itu hilang dari daftar Anda.',
            },
            {
                sorot: 'rujukan.daftar',
                judul: 'Yang tidak bisa',
                teks: 'Anda tidak dapat melihat atau menangani rujukan petugas lain, termasuk lewat tautan dari notifikasi lama. Untuk memantau seluruh tim, minta akses Kelola Rujukan ke Super Admin.',
            },
            {
                sorot: 'menu.rujukan',
                judul: 'Dari mana rujukan datang',
                teks: 'Rujukan menjadi milik Anda saat Anda merujuk warga dari Pesan Masuk, saat asisten AI merujuk warga dan sistem menunjuk Anda, atau saat rekan mengalihkannya kepada Anda.',
            },
        ],
    },

    /* --------------------------------- Tips -------------------------------- */
    {
        kode: 'T-RUJUKAN-01',
        jenis: 'tips',
        judul: 'Kode bukti lewat chat',
        ringkas: 'Warga bisa mengirim kode bukti sendiri tanpa petugas mengisinya.',
        versi: 1,
        durasi: '10 detik',
        kelompok: KELOMPOK,
        untuk: lihat,
        halaman: HALAMAN,
        langkah: [
            {
                sorot: 'rujukan.masukkan-bukti',
                judul: 'Kode bukti bisa masuk sendiri',
                teks: 'Warga juga bisa membalas kode buktinya langsung di chat. Sistem mencatatnya sendiri dan rujukan selesai tanpa Anda mengisi apa pun.',
            },
        ],
    },
    {
        kode: 'T-RUJUKAN-02',
        jenis: 'tips',
        judul: 'Papan penanggung jawab',
        ringkas: 'Beban rujukan tiap petugas dalam satu tabel.',
        versi: 1,
        durasi: '10 detik',
        kelompok: KELOMPOK,
        untuk: kelola,
        halaman: HALAMAN,
        langkah: [
            {
                sorot: 'rujukan.papan',
                judul: 'Beban tiap petugas',
                teks: 'Klik papan ini untuk melihat beban tiap petugas. Angka merah di kolom "Perlu tindakan" berarti ada warga yang menunggu petugas itu.',
            },
        ],
    },
];
