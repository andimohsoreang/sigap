import type { KonteksTur, Tur } from '../types';

/**
 * Tur Laporan WBS (Inspektorat). Hanya untuk pemegang fitur `wbs`; Super Admin
 * tidak otomatis memilikinya. Tingkat Lihat: baca saja, identitas pelapor
 * disamarkan. Tingkat Kelola: telaah, status, pesan, penelaah, catat laporan.
 */
type Syarat = (c: KonteksTur) => boolean;

const lihatWbs: Syarat = (c) => c.boleh('wbs');
const kelolaWbs: Syarat = (c) => c.boleh('wbs', 'kelola');
const hanyaLihatWbs: Syarat = (c) => c.boleh('wbs') && !c.boleh('wbs', 'kelola');

const DAFTAR = '/admin/wbs';
const BARU = '/admin/wbs/baru';
/** Detail laporan; `/admin/wbs/baru` adalah formulir, bukan detail. */
const DETAIL = /^\/admin\/wbs\/(?!baru$)[^/]+$/;

const BUKA_LAPORAN = 'Buka salah satu laporan dari Laporan WBS, lalu tekan tombol Panduan.';
const KELOMPOK = 'Laporan WBS';

export const TUR: Tur[] = [
    /* ------------------------------------------------------------------ */
    /* Tur fitur                                                           */
    /* ------------------------------------------------------------------ */
    {
        kode: 'F-WBS-01',
        jenis: 'fitur',
        judul: 'Mengenal daftar Laporan WBS',
        ringkas: 'Angka ringkasan, tab tahap, pencarian, dan tanda pada tiap laporan.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK,
        untuk: lihatWbs,
        halaman: DAFTAR,
        langkah: [
            {
                sorot: 'wbs.statistik',
                judul: 'Empat angka ringkasan',
                teks: '"Baru" adalah laporan yang menunggu ditelaah. "Pesan pelapor belum dibaca" menghitung laporan yang punya pesan baru dari pelapor.',
            },
            {
                sorot: 'wbs.tabs',
                judul: 'Tahap laporan',
                teks: 'Tab mengikuti tahap penanganan: Diterima, Ditelaah, Ditindaklanjuti, lalu Selesai. Tab "Selesai" juga memuat laporan yang tidak dapat ditindaklanjuti.',
            },
            {
                sorot: 'wbs.tab-diterima',
                judul: 'Mulai dari Diterima',
                teks: 'Angka berwarna kuning berarti ada laporan baru yang belum ditelaah. Kerjakan tab ini lebih dulu.',
                opsional: true,
            },
            {
                sorot: 'wbs.cari',
                judul: 'Cari laporan',
                teks: 'Cari dengan nomor, judul, atau nama terlapor. Hasil muncul sendiri setelah Anda berhenti mengetik.',
            },
            {
                sorot: 'wbs.jenis',
                judul: 'Saring jenis pelanggaran',
                teks: 'Saring menurut jenis pelanggaran, misalnya korupsi atau pungutan liar. Tombol "Hapus saringan" muncul selama pencarian atau saringan aktif.',
            },
            {
                sorot: 'wbs.baris-pertama',
                judul: 'Baris laporan',
                teks: 'Tiap baris memuat nomor, judul, jenis, terlapor, status, sumber, dan penelaah. Klik barisnya untuk membuka laporan.',
                opsional: true,
                hp: { sorot: 'wbs.kartu-pertama' },
            },
            {
                sorot: 'wbs.baris-pertama',
                judul: 'Pesan baru dan Anonim',
                teks: 'Label "Pesan baru" berarti pelapor mengirim pesan yang belum dibuka petugas. Label "Anonim" berarti pelapor melapor tanpa identitas.',
                opsional: true,
                hp: { sorot: 'wbs.kartu-pertama' },
            },
            {
                sorot: 'wbs.catat',
                judul: 'Catat laporan',
                teks: 'Laporan yang datang lewat surat, tatap muka, telepon, email, atau limpahan instansi lain dicatat lewat tombol ini.',
                syarat: kelolaWbs,
                opsional: true,
            },
            {
                judul: 'Kerahasiaan',
                teks: 'Isi laporan WBS bersifat rahasia dan hanya untuk pemegang akses Laporan WBS. Setiap kali sebuah laporan dibuka, pembukaannya tercatat di Log Aktivitas.',
            },
        ],
    },
    {
        kode: 'F-WBS-02',
        jenis: 'fitur',
        judul: 'Membaca detail laporan WBS',
        ringkas: 'Ringkasan, isi laporan, bukti, riwayat, penelaah, dan kartu pelapor.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK,
        untuk: lihatWbs,
        halaman: DETAIL,
        mulai: null,
        petunjukBuka: BUKA_LAPORAN,
        langkah: [
            {
                sorot: 'wbsdetail.ringkasan',
                judul: 'Ringkasan laporan',
                teks: 'Status, jenis pelanggaran, penelaah, serta waktu dan sumber laporan diterima. Hasil penanganan tampil di bawah status setelah laporan selesai.',
            },
            {
                sorot: 'wbsdetail.uraian',
                judul: 'Uraian, terlapor, kejadian',
                teks: 'Tiga panel pertama memuat kronologi, pihak yang dilaporkan, serta waktu, lokasi, saksi, dan perkiraan kerugian.',
            },
            {
                sorot: 'wbsdetail.bukti',
                judul: 'Bukti',
                teks: 'Berkas bukti diunduh satu per satu lewat tombol "Unduh". Setiap unduhan tercatat di Log Aktivitas, jadi unduh hanya bila perlu.',
            },
            {
                sorot: 'wbsdetail.riwayat',
                judul: 'Riwayat',
                teks: 'Semua kejadian berurutan di sini. Perhatikan labelnya: "Hanya Inspektorat", "Terkirim ke pelapor", atau "Dari pelapor".',
            },
            {
                sorot: 'wbsdetail.status',
                judul: 'Ubah status',
                teks: 'Tahap laporan diubah dari panel ini dan hanya bisa maju. Laporan yang sudah ditutup tidak dapat diubah lagi.',
                syarat: kelolaWbs,
            },
            {
                sorot: 'wbsdetail.status',
                judul: 'Tindak lanjut',
                teks: 'Akses Anda hanya Lihat, jadi panel ini tidak memuat formulir. Menelaah, mengubah status, dan membalas pelapor butuh akses Kelola.',
                syarat: hanyaLihatWbs,
            },
            {
                sorot: 'wbsdetail.penelaah',
                judul: 'Penelaah',
                teks: 'Petugas yang bertanggung jawab menelaah laporan ini. Pesan baru dari pelapor diberitahukan kepadanya, atau kepada semua pemegang akses bila belum ada penelaah.',
            },
            {
                sorot: 'wbsdetail.pelapor',
                judul: 'Pelapor',
                teks: 'Identitas pelapor hanya tampil untuk akses Kelola. Pelapor anonim tidak punya nama, dan emailnya hanya ada bila ia ingin dikabari.',
                syarat: kelolaWbs,
            },
            {
                sorot: 'wbsdetail.pelapor',
                judul: 'Identitas disamarkan',
                teks: 'Untuk akses Lihat, identitas pelapor tidak dikirim ke layar Anda. Hanya petugas dengan akses Kelola yang dapat melihatnya.',
                syarat: hanyaLihatWbs,
            },
        ],
    },
    {
        kode: 'F-WBS-03',
        jenis: 'fitur',
        judul: 'Status, pesan, dan penelaah',
        ringkas: 'Mengubah tahap laporan, menulis catatan atau pesan, dan menetapkan penelaah.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK,
        untuk: kelolaWbs,
        halaman: DETAIL,
        mulai: null,
        petunjukBuka: BUKA_LAPORAN,
        tawarkan: false,
        langkah: [
            {
                sorot: 'wbsdetail.status-baru',
                judul: 'Alur status',
                teks: 'Alurnya Diterima, Ditelaah, Ditindaklanjuti, lalu Selesai. Dari tahap mana pun, laporan bisa ditutup sebagai "Tidak dapat ditindaklanjuti".',
                opsional: true,
            },
            {
                sorot: 'wbsdetail.status-baru',
                judul: 'Status penutup',
                teks: '"Selesai" dan "Tidak dapat ditindaklanjuti" menutup laporan, dan peringatannya muncul saat dipilih. Setelah disimpan, status tidak dapat diubah lagi.',
                opsional: true,
            },
            {
                sorot: 'wbsdetail.catatan-status',
                judul: 'Hasil dan catatan',
                teks: 'Status "Selesai" meminta "Hasil" dan "Catatan hasil", sedangkan penutupan lainnya meminta "Alasan". Pada tahap lain, catatan boleh kosong.',
                opsional: true,
            },
            {
                sorot: 'wbsdetail.sampaikan',
                judul: 'Sampaikan ke pelapor',
                teks: 'Tanpa centang, catatan hanya terlihat Inspektorat dan pelapor hanya melihat status barunya. Dengan centang, pelapor membaca catatan itu di halaman Pantau Laporan.',
                opsional: true,
            },
            {
                sorot: 'wbsdetail.simpan-status',
                judul: 'Simpan status',
                teks: 'Tombol aktif setelah isian wajib terpenuhi. Pelapor yang mengisi email mendapat kabar ada pembaruan, tanpa isi laporan maupun kode akses.',
                opsional: true,
            },
            {
                sorot: 'wbsdetail.tujuan',
                judul: 'Catatan atau pesan',
                teks: 'Bawaannya "Catatan internal" supaya tidak ada yang terkirim tanpa sengaja. Pilih "Pesan ke pelapor" hanya bila tulisan memang untuk pelapor.',
                opsional: true,
            },
            {
                sorot: 'wbsdetail.kirim-pesan',
                judul: 'Periksa tombolnya',
                teks: 'Tombol berbunyi "Simpan catatan" atau "Kirim ke pelapor" sesuai pilihan di atasnya. Baca dulu sebelum menekan.',
                opsional: true,
            },
            {
                sorot: 'wbsdetail.penelaah',
                judul: 'Tetapkan penelaah',
                teks: 'Pilih petugas lalu tekan "Tetapkan penelaah". Hanya petugas aktif dengan akses Laporan WBS yang bisa dipilih.',
            },
            {
                sorot: 'wbsdetail.kode-baru',
                judul: 'Kode akses, tampil sekali',
                teks: 'Kotak ini hanya muncul tepat setelah Anda mencatat laporan. Salin nomor dan kode aksesnya lalu berikan kepada pelapor, karena kode tidak ditampilkan lagi.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'F-WBS-04',
        jenis: 'fitur',
        judul: 'Formulir Catat Laporan WBS',
        ringkas: 'Mencatat laporan yang diterima di luar formulir web.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK,
        untuk: kelolaWbs,
        halaman: BARU,
        langkah: [
            {
                sorot: 'wbsbaru.sumber',
                judul: 'Sumber laporan',
                teks: 'Pilih lewat apa laporan diterima: surat, tatap muka, telepon, email, atau limpahan instansi lain.',
            },
            {
                sorot: 'wbsbaru.apa',
                judul: 'Jenis dan judul',
                teks: 'Pilih jenis pelanggaran dan tulis judul ringkas, 10 sampai 150 karakter.',
            },
            {
                sorot: 'wbsbaru.terlapor',
                judul: 'Pihak yang dilaporkan',
                teks: 'Nama pihak yang dilaporkan wajib diisi. Bila pelapor tidak tahu namanya, tulis jabatan atau ciri yang diketahui.',
            },
            {
                sorot: 'wbsbaru.kejadian',
                judul: 'Kejadian',
                teks: 'Uraian minimal 50 karakter, dan lokasi wajib diisi. Untuk waktu, isi salah satu: tanggal pasti atau keterangan perkiraan.',
            },
            {
                sorot: 'wbsbaru.bukti',
                judul: 'Bukti',
                teks: 'Tidak wajib. Pindai atau foto dokumen dari pelapor sebagai JPG, PNG, atau PDF, dengan batas jumlah dan ukuran tertulis di bawah kotak unggah.',
            },
            {
                sorot: 'wbsbaru.identitas',
                judul: 'Identitas pelapor',
                teks: 'Tanyakan dulu apakah pelapor mau menyebut identitasnya. Pada "Tanpa identitas (anonim)", nama, NIK, dan telepon tidak dicatat, sedangkan email tetap boleh diisi untuk kabar pembaruan.',
            },
            {
                sorot: 'wbsbaru.kelengkapan',
                judul: 'Kelengkapan',
                teks: 'Delapan butir wajib tercentang saat isiannya terpenuhi. Tombol "Simpan laporan" baru aktif setelah semuanya lengkap.',
            },
            {
                sorot: 'wbsbaru.simpan',
                judul: 'Setelah disimpan',
                teks: 'Anda dibawa ke detail laporan, dan nomor serta kode akses tampil satu kali. Berikan keduanya kepada pelapor agar ia bisa memantau laporannya.',
            },
        ],
    },

    /* ------------------------------------------------------------------ */
    /* Contoh kasus                                                        */
    /* ------------------------------------------------------------------ */
    {
        kode: 'K-WBS-01',
        jenis: 'kasus',
        judul: 'Inspektorat: menelaah laporan sampai selesai',
        ringkas: 'Dari laporan baru, penelaahan, tindak lanjut, sampai laporan ditutup.',
        versi: 1,
        durasi: '3 menit',
        kelompok: KELOMPOK,
        untuk: kelolaWbs,
        halaman: DETAIL,
        mulai: null,
        petunjukBuka: 'Buka salah satu laporan di tab "Diterima", lalu tekan tombol Panduan.',
        langkah: [
            {
                judul: 'Situasi',
                teks: 'Contoh: laporan dugaan pungutan liar masuk lewat formulir web. Laporan baru ada di tab "Diterima", dan pemegang akses Laporan WBS mendapat notifikasi berisi nomornya saja.',
            },
            {
                sorot: 'wbsdetail.uraian',
                judul: 'Baca laporannya',
                teks: 'Baca uraian, terlapor, kejadian, dan bukti. Pembukaan laporan dan setiap unduhan bukti tercatat di Log Aktivitas.',
            },
            {
                sorot: 'wbsdetail.penelaah',
                judul: 'Tetapkan penelaah',
                teks: 'Tetapkan siapa yang menelaah laporan ini. Setelah itu, pesan baru dari pelapor diberitahukan kepada penelaah saja.',
            },
            {
                sorot: 'wbsdetail.status',
                judul: 'Mulai menelaah',
                teks: 'Ubah status ke "Ditelaah". Pelapor melihat status baru di halaman Pantau Laporan, dan mendapat email pemberitahuan bila ia mengisi email.',
            },
            {
                sorot: 'wbsdetail.pesan',
                judul: 'Minta tambahan informasi',
                teks: 'Bila data kurang, pilih "Pesan ke pelapor" dan tulis pertanyaannya. Temuan sementara ditulis sebagai "Catatan internal".',
            },
            {
                sorot: 'wbsdetail.riwayat',
                judul: 'Balasan pelapor',
                teks: 'Jawaban pelapor muncul di riwayat berlabel "Dari pelapor", beserta berkas tambahannya. Di daftar, laporannya bertanda "Pesan baru".',
            },
            {
                sorot: 'wbsdetail.status',
                judul: 'Tindak lanjuti',
                teks: 'Bila layak, ubah ke "Ditindaklanjuti". Bila tidak, tutup sebagai "Tidak dapat ditindaklanjuti" dengan alasan yang wajib diisi.',
            },
            {
                sorot: 'wbsdetail.status',
                judul: 'Selesaikan',
                teks: 'Pilih "Selesai", lalu isi "Hasil" dan "Catatan hasil". Hasil tidak tampil ke pelapor, jadi centang "Sampaikan catatan ini ke pelapor" bila catatannya perlu ia baca.',
            },
            {
                sorot: 'wbsdetail.ringkasan',
                judul: 'Laporan ditutup',
                teks: 'Setelah disimpan, status tidak dapat diubah lagi dan laporan pindah ke tab "Selesai". Laporan WBS tidak bisa dihapus dari panel.',
            },
        ],
    },
    {
        kode: 'K-WBS-02',
        jenis: 'kasus',
        judul: 'Inspektorat: mencatat laporan dari surat',
        ringkas: 'Mencatat laporan yang datang lewat surat dan memberi pelapor kode aksesnya.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK,
        untuk: kelolaWbs,
        halaman: BARU,
        langkah: [
            {
                judul: 'Situasi',
                teks: 'Contoh: sepucuk surat berisi dugaan penyalahgunaan wewenang tiba di Inspektorat. Catat di sini agar ditangani seperti laporan dari formulir web.',
            },
            {
                sorot: 'wbsbaru.sumber',
                judul: 'Pilih Surat',
                teks: 'Pada "Sumber laporan" pilih "Surat". Sumber ini tampil di daftar dan di ringkasan laporan.',
            },
            {
                sorot: 'wbsbaru.kejadian',
                judul: 'Salin isi surat',
                teks: 'Isi jenis, judul, terlapor, dan uraian sesuai isi surat. Tulis apa yang disampaikan pelapor, tanpa tafsiran tambahan.',
            },
            {
                sorot: 'wbsbaru.bukti',
                judul: 'Lampirkan pindaian',
                teks: 'Pindai surat dan lampirannya, lalu unggah di sini. Jelaskan isi tiap berkas di "Keterangan bukti".',
            },
            {
                sorot: 'wbsbaru.identitas',
                judul: 'Identitas pengirim',
                teks: 'Surat tanpa nama dicatat sebagai "Tanpa identitas (anonim)". Bila pengirim mencantumkan nama, pilih "Dengan identitas" dan isi datanya.',
            },
            {
                sorot: 'wbsbaru.simpan',
                judul: 'Simpan',
                teks: 'Tekan "Simpan laporan" setelah kelengkapan terpenuhi. Laporan masuk tab "Diterima" dengan nama Anda sebagai pencatatnya.',
            },
            {
                judul: 'Kode akses untuk pelapor',
                teks: 'Nomor laporan dan kode akses tampil satu kali di halaman berikutnya. Bila pengirim surat bisa dihubungi, sampaikan keduanya agar ia bisa memantau lewat halaman Pantau Laporan.',
            },
        ],
    },
    {
        kode: 'K-WBS-03',
        jenis: 'kasus',
        judul: 'Inspektorat: membalas pesan pelapor',
        ringkas: 'Membaca informasi tambahan dari pelapor dan menjawabnya dengan aman.',
        versi: 1,
        durasi: '2 menit',
        kelompok: KELOMPOK,
        untuk: kelolaWbs,
        halaman: DETAIL,
        mulai: null,
        petunjukBuka: 'Buka laporan bertanda "Pesan baru", lalu tekan tombol Panduan.',
        langkah: [
            {
                judul: 'Situasi',
                teks: 'Contoh: pelapor mengirim informasi tambahan lewat halaman Pantau Laporan. Kartu "Pesan pelapor belum dibaca" bertambah dan laporannya bertanda "Pesan baru".',
            },
            {
                sorot: 'wbsdetail.riwayat',
                judul: 'Baca pesannya',
                teks: 'Pesan berlabel "Dari pelapor" ada di riwayat, lengkap dengan berkas yang ia lampirkan. Tanda "Pesan baru" hilang setelah laporan dibuka petugas dengan akses Kelola.',
            },
            {
                sorot: 'wbsdetail.tujuan',
                judul: 'Pilih tujuan',
                teks: 'Untuk menjawab, pilih "Pesan ke pelapor". Kotak peringatan kuning mengingatkan bahwa pelapor akan membaca tulisan itu.',
                opsional: true,
            },
            {
                sorot: 'wbsdetail.pesan',
                judul: 'Tulis dengan hati-hati',
                teks: 'Jangan menyebut nama saksi, penelaah, atau temuan yang belum final. Pesan minimal 5 karakter, dan periksa lagi isinya sebelum dikirim.',
            },
            {
                sorot: 'wbsdetail.kirim-pesan',
                judul: 'Kirim ke pelapor',
                teks: 'Pelapor membaca pesan di halaman Pantau Laporan dengan nomor dan kode aksesnya. Bila ia mengisi email, ia mendapat pemberitahuan tanpa isi pesan.',
                opsional: true,
            },
        ],
    },

    /* ------------------------------------------------------------------ */
    /* Tips sekali tampil                                                  */
    /* ------------------------------------------------------------------ */
    {
        kode: 'T-WBS-01',
        jenis: 'tips',
        judul: 'Salin kode akses sekarang',
        ringkas: 'Kode akses pelapor hanya tampil sekali setelah laporan dicatat.',
        versi: 1,
        durasi: '10 detik',
        kelompok: KELOMPOK,
        untuk: kelolaWbs,
        halaman: DETAIL,
        mulai: null,
        petunjukBuka: 'Tips ini muncul tepat setelah Anda mencatat laporan baru.',
        langkah: [
            {
                sorot: 'wbsdetail.kode-baru',
                judul: 'Kode hanya tampil sekali',
                teks: 'Salin nomor laporan dan kode akses sekarang, lalu berikan kepada pelapor. Setelah Anda meninggalkan halaman ini, kode tidak bisa ditampilkan lagi.',
                opsional: true,
            },
        ],
    },
];
