import type { KonteksTur, Tur } from '../types';

/**
 * Tur Manajemen Tiket, detail tiket (termasuk disposisi), Input Manual, dan Tiket Internal.
 * Istilah peran mengikuti halaman: petugas layanan yang memilah = punya fitur Disposisi (Kelola);
 * petugas unit = cakupan tiket "unit" (hanya tiket yang didisposisikan ke unitnya).
 */
type Syarat = (c: KonteksTur) => boolean;

const lihatTiket: Syarat = (c) => c.boleh('tiket');
const kelolaTiket: Syarat = (c) => c.boleh('tiket', 'kelola');
const petugasUnit: Syarat = (c) => c.cakupanTiket === 'unit';
const bukanPetugasUnit: Syarat = (c) => c.cakupanTiket !== 'unit';
const petugasLayanan: Syarat = (c) => c.boleh('tiket') && c.boleh('disposisi', 'kelola');
const inputManual: Syarat = (c) => c.boleh('input_manual', 'kelola');

/** Detail tiket dipakai tiket publik (fitur Manajemen Tiket) dan tiket internal (fitur Tiket Internal). */
const bukaDetail: Syarat = (c) => c.boleh('tiket') || c.boleh('tiket_internal');
const kelolaDetail: Syarat = (c) => c.boleh('tiket', 'kelola') || c.boleh('tiket_internal', 'kelola');
const hanyaLihatDetail: Syarat = (c) => bukaDetail(c) && !kelolaDetail(c);
const petugasLayananDetail: Syarat = (c) => bukaDetail(c) && c.boleh('disposisi', 'kelola');
const unitKelola: Syarat = (c) => petugasUnit(c) && kelolaTiket(c);

const DAFTAR = '/admin/tiket';
const DETAIL = /^\/admin\/tiket\/[^/]+$/;
const INPUT = '/admin/input-manual';
const INTERNAL = '/admin/tiket-internal';

const BUKA_TIKET = 'Buka salah satu tiket dari Manajemen Tiket, lalu tekan tombol Panduan.';

const K_TIKET = 'Manajemen Tiket';
const K_DETAIL = 'Detail Tiket';
const K_INPUT = 'Input Manual';
const K_INTERNAL = 'Tiket Internal';

export const TUR: Tur[] = [
    /* ------------------------------------------------------------------ */
    /* Manajemen Tiket: tur fitur                                          */
    /* ------------------------------------------------------------------ */
    {
        kode: 'F-TIKET-01',
        jenis: 'fitur',
        judul: 'Mengenal Manajemen Tiket',
        ringkas: 'Tab antrean, pencarian, saringan, dan cara membuka tiket.',
        versi: 2,
        durasi: '2 menit',
        kelompok: K_TIKET,
        untuk: lihatTiket,
        halaman: DAFTAR,
        langkah: [
            {
                sorot: 'tiket.tabs',
                judul: 'Tampilan antrean',
                teks: 'Setiap tab adalah antrean siap pakai, dan angkanya menunjukkan jumlah tiket dalam cakupan Anda. Saringan lain tetap terpakai saat Anda pindah tab.',
            },
            {
                sorot: 'tiket.tab-perlu-diterima',
                judul: 'Perlu diterima',
                teks: 'Tiket yang didisposisikan ke unit Anda dan belum diterima. Mulai dari tab ini setiap kali membuka halaman.',
                syarat: petugasUnit,
                opsional: true,
            },
            {
                sorot: 'tiket.tab-lewat-sla',
                judul: 'Lewat SLA dan Mendekati tenggat',
                teks: 'Tab ini memuat tiket berjalan yang sudah melewati tenggat SLA, jadi dahulukan bila angkanya merah. Tab "Mendekati tenggat" di sebelahnya memuat tiket yang tenggatnya habis dalam 24 jam.',
            },
            {
                sorot: 'tiket.tab-belum-ditugaskan',
                judul: 'Belum ditugaskan',
                teks: 'Tiket berjalan yang belum punya petugas. Petugas terisi saat unit kerja menerima disposisi tiketnya.',
                syarat: bukanPetugasUnit,
                opsional: true,
            },
            {
                sorot: 'tiket.tab-tinjau',
                judul: 'Perlu tinjau ulang',
                teks: 'Tiket yang diminta ditinjau ulang lewat survei kepuasan, apa pun statusnya. Buka tiketnya untuk membaca alasannya.',
            },
            {
                sorot: 'tiket.tabel',
                judul: 'Cari dan saring',
                teks: 'Ketik nomor atau judul lalu tekan Enter untuk mencari. Saring lewat "Semua dampak" dan "Semua provinsi", atau klik judul kolom untuk mengurutkan.',
            },
            {
                sorot: 'tiket.saringan-aktif',
                judul: 'Saringan bawaan dari Matriks',
                teks: 'Daftar ini sedang disaring, misalnya karena Anda mengklik angka di Matriks. Klik satu saringan untuk menghapusnya, atau "Hapus semua".',
                opsional: true,
            },
            {
                sorot: 'tiket.baris-pertama',
                judul: 'Buka tiket',
                teks: 'Setiap baris memuat nomor, judul, dan nama pelapor. Klik nomornya untuk membuka detail tiket.',
                opsional: true,
            },
            {
                sorot: 'tiket.input-manual',
                judul: 'Input manual',
                teks: 'Laporan dari telepon, surat, tatap muka, atau media sosial dicatat menjadi tiket lewat tombol ini.',
                syarat: inputManual,
                opsional: true,
            },
        ],
    },
    {
        kode: 'F-TIKET-02',
        jenis: 'fitur',
        judul: 'Membaca baris tiket',
        ringkas: 'Arti kolom dampak, tenggat SLA, status, petugas, dan unit.',
        versi: 2,
        durasi: '1 menit',
        kelompok: K_TIKET,
        untuk: lihatTiket,
        halaman: DAFTAR,
        tawarkan: false,
        langkah: [
            {
                sorot: 'tiket.tabel',
                judul: 'Isi tabel',
                teks: 'Tabel memuat tiket pada tab yang sedang dibuka. Baris berlatar merah muda berarti tenggat SLA tiket itu sudah lewat.',
            },
            {
                sorot: 'tiket.baris-pertama',
                judul: 'Nomor, judul, pelapor',
                teks: 'Nama pelapor tampil di bawah judul. Pada tiket Anonim atau Rahasia, nama itu disamarkan bila akses Anda hanya Lihat.',
                opsional: true,
            },
            {
                sorot: 'tiket.sla-pertama',
                judul: 'Dampak dan tenggat SLA',
                teks: 'Dampak menentukan tenggat: Kritis 3 hari kerja, Tinggi 7, Sedang dan Rendah 14. Kolom ini menunjukkan sisa waktu, kuning bila kurang dari 2 hari dan merah bila sudah lewat.',
                opsional: true,
            },
            {
                sorot: 'tiket.tabel',
                judul: 'Status tiket',
                teks: 'Urutan status: Menunggu, Diverifikasi, Diproses, lalu Selesai atau Ditolak. Tenggat SLA hanya berjalan selama tiket belum Selesai atau Ditolak.',
            },
            {
                sorot: 'tiket.petugas-pertama',
                judul: 'Petugas dan unit',
                teks: 'Nama petugas penanggung jawab, dengan unit kerja penangan di bawahnya. "Belum ada" berarti belum ada petugas unit yang menerima tiket ini.',
                opsional: true,
            },
            {
                sorot: 'tiket.belum-diterima',
                judul: 'Belum diterima',
                teks: 'Lama disposisi menunggu diterima unit: oranye masih dalam batas, merah sudah lewat batas eskalasi. Arahkan kursor untuk melihat unit dan waktu disposisinya.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'F-TIKET-03',
        jenis: 'fitur',
        judul: 'Antrean petugas layanan',
        ringkas: 'Tab untuk memilah, mendisposisikan, dan memantau disposisi ke unit.',
        versi: 1,
        durasi: '1 menit',
        kelompok: K_TIKET,
        untuk: petugasLayanan,
        halaman: DAFTAR,
        langkah: [
            {
                sorot: 'tiket.tab-belum-disposisi',
                judul: 'Belum didisposisi',
                teks: 'Tiket berjalan yang belum diteruskan ke unit kerja. Buka tiketnya, lalu pilih unit di panel "Disposisi unit".',
                opsional: true,
            },
            {
                sorot: 'tiket.tab-dikembalikan',
                judul: 'Dikembalikan unit',
                teks: 'Tab ini hanya muncul bila ada tiket yang dikembalikan unit. Baca alasannya di detail tiket, lalu disposisikan ke unit yang tepat.',
                opsional: true,
            },
            {
                sorot: 'tiket.tab-disposisi-lewat',
                judul: 'Disposisi lewat tenggat',
                teks: 'Tiket yang disposisinya masih berjalan tetapi sudah melewati tenggat untuk unit. Hubungi unitnya, atau alihkan tiket bila perlu.',
                opsional: true,
            },
            {
                sorot: 'tiket.tab-belum-ditugaskan',
                judul: 'Belum ditugaskan',
                teks: 'Tiket berjalan yang belum dipegang petugas, termasuk yang sudah didisposisikan tetapi belum diterima unit.',
                syarat: bukanPetugasUnit,
                opsional: true,
            },
            {
                sorot: 'tiket.petugas-pertama',
                judul: 'Pantau penerimaan',
                teks: 'Kolom ini menunjukkan petugas dan unit penangan. Unit sudah terisi tetapi petugas "Belum ada" berarti disposisi belum diterima.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'F-TIKET-04',
        jenis: 'fitur',
        judul: 'Antrean petugas unit',
        ringkas: 'Tiket yang didisposisikan ke unit Anda dan urutan mengerjakannya.',
        versi: 1,
        durasi: '1 menit',
        kelompok: K_TIKET,
        untuk: (c) => petugasUnit(c) && lihatTiket(c),
        halaman: DAFTAR,
        langkah: [
            {
                sorot: 'tiket.tabs',
                judul: 'Hanya tiket unit Anda',
                teks: 'Anda hanya melihat tiket yang didisposisikan ke unit Anda atau sub-unitnya. Tiket yang belum didisposisikan tidak tampil di sini.',
            },
            {
                sorot: 'tiket.tab-perlu-diterima',
                judul: 'Perlu diterima',
                teks: 'Tiket baru untuk unit Anda menunggu di tab ini. Buka tiketnya, lalu "Terima" atau "Kembalikan" lewat panel "Disposisi unit".',
                opsional: true,
            },
            {
                sorot: 'tiket.tab-lewat-sla',
                judul: 'Lewat SLA',
                teks: 'Setelah tab pertama kosong, kerjakan tiket yang sudah melewati tenggat SLA.',
            },
            {
                sorot: 'tiket.tab-tinjau',
                judul: 'Perlu tinjau ulang',
                teks: 'Tiket unit Anda yang diminta ditinjau ulang oleh pelapor. Petugas dengan akses Kelola boleh membukanya kembali atau menutup tinjauannya.',
            },
            {
                sorot: 'admin.peringatan-unit',
                judul: 'Belum terhubung ke unit',
                teks: 'Bila peringatan ini muncul, akun Anda belum punya unit kerja sehingga daftar tiket kosong. Hubungi Super Admin.',
                opsional: true,
            },
        ],
    },

    /* ------------------------------------------------------------------ */
    /* Detail tiket: tur fitur                                             */
    /* ------------------------------------------------------------------ */
    {
        kode: 'F-DETAIL-01',
        jenis: 'fitur',
        judul: 'Membaca detail tiket',
        ringkas: 'Letak ringkasan, laporan, tanggapan, riwayat, disposisi, dan pelapor.',
        versi: 1,
        durasi: '2 menit',
        kelompok: K_DETAIL,
        untuk: bukaDetail,
        halaman: DETAIL,
        mulai: null,
        petunjukBuka: BUKA_TIKET,
        langkah: [
            {
                sorot: 'tiketdetail.ringkasan',
                judul: 'Ringkasan tiket',
                teks: 'Status, dampak, tenggat SLA, dan petugas ada di satu baris. Periksa tenggatnya sebelum mulai bekerja.',
            },
            {
                sorot: 'tiketdetail.laporan',
                judul: 'Isi laporan',
                teks: 'Uraian pelapor, lalu kategori, wilayah asal, kanal, dan tanggal masuk. Tombol "Unduh lampiran" muncul bila pelapor menyertakan berkas.',
            },
            {
                sorot: 'tiketdetail.tanggapan',
                judul: 'Tanggapan',
                teks: 'Label "Ke pelapor" berarti terkirim ke pelapor. Label "Catatan internal" berlatar kuning dan hanya terlihat oleh petugas.',
            },
            {
                sorot: 'tiketdetail.riwayat',
                judul: 'Riwayat status',
                teks: 'Setiap perubahan status tercatat bersama pelaku, waktu, dan catatannya. Catatan status tidak tampil ke pelapor, kecuali alasan penolakan.',
            },
            {
                sorot: 'tiketdetail.disposisi',
                judul: 'Disposisi unit',
                teks: 'Panel ini menunjukkan unit kerja yang menangani tiket, tenggat untuk unit itu, dan riwayat disposisinya.',
            },
            {
                sorot: 'tiketdetail.tindak-lanjut',
                judul: 'Tindak lanjut',
                teks: 'Status tiket diubah dari panel ini. Bila Anda belum bisa mengubahnya, panel ini menjelaskan alasannya.',
            },
            {
                sorot: 'tiketdetail.pelapor',
                judul: 'Data pelapor',
                teks: 'Nama, kontak, dan pilihan visibilitas pelapor. NIK selalu ditampilkan tersamar untuk semua petugas.',
            },
            {
                sorot: 'tiketdetail.survei',
                judul: 'Survei kepuasan',
                teks: 'Jawaban survei pelapor setelah tiket selesai. Nilai unsur 2 ke bawah ditandai merah.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.semua-tiket',
                judul: 'Kembali ke daftar',
                teks: 'Tombol "Semua tiket" membawa Anda kembali ke daftar. Dari tiket internal, tombol ini kembali ke Tiket Internal.',
            },
        ],
    },
    {
        kode: 'F-DETAIL-02',
        jenis: 'fitur',
        judul: 'Pelapor dan kerahasiaannya',
        ringkas: 'Identitas yang disamarkan, kode akses lacak, email gagal, dan sumber laporan.',
        versi: 1,
        durasi: '2 menit',
        kelompok: K_DETAIL,
        untuk: bukaDetail,
        halaman: DETAIL,
        mulai: null,
        petunjukBuka: BUKA_TIKET,
        tawarkan: false,
        langkah: [
            {
                sorot: 'tiketdetail.pelapor',
                judul: 'Kartu pelapor',
                teks: 'Baris "Visibilitas" menunjukkan pilihan pelapor: Publik, Anonim, atau Rahasia. Pilihan itu menentukan siapa yang boleh melihat identitasnya.',
            },
            {
                sorot: 'tiketdetail.identitas-disamarkan',
                judul: 'Identitas disamarkan',
                teks: 'Pelapor memilih Anonim atau Rahasia, jadi nama dan kontaknya disamarkan untuk akses Lihat. Identitas lengkap hanya untuk petugas dengan akses Kelola.',
                syarat: hanyaLihatDetail,
                opsional: true,
            },
            {
                sorot: 'tiketdetail.pelapor',
                judul: 'Jaga identitas pelapor',
                teks: 'Dengan akses Kelola, Anda melihat identitas lengkap termasuk pada tiket Anonim dan Rahasia. Jangan kutip nama atau kontak pelapor di balasan maupun catatan.',
                syarat: kelolaDetail,
            },
            {
                sorot: 'tiketdetail.kode-akses',
                judul: 'Kode akses lacak',
                teks: 'Pelapor memakai kode ini bersama nomor tiket di halaman Lacak. Berikan hanya kepada pelapor yang sudah Anda pastikan orangnya.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.email-gagal',
                judul: 'Email tidak terkirim',
                teks: 'Email terakhir ke pelapor gagal terkirim. Kabari pelapor lewat telepon atau cara lain agar ia tetap tahu perkembangannya.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.lampiran',
                judul: 'Unduhan lampiran',
                teks: 'Setiap unduhan lampiran tercatat di Log Aktivitas atas nama Anda. Unduh hanya bila diperlukan untuk penanganan.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.sumber',
                judul: 'Sumber laporan',
                teks: 'Tiket dari Input Manual mencatat sumbernya, misalnya telepon atau surat. Nama petugas yang mencatat tampil di "Diterima oleh".',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.tracking-lapor',
                judul: 'Nomor tracking LAPOR',
                teks: 'Tiket ini dicatat dari aduan yang diteruskan, bersama nomor trackingnya. Pakai nomor ini saat mencocokkan perkembangan dengan aduan asalnya.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'F-DETAIL-03',
        jenis: 'fitur',
        judul: 'Menanggapi dan mengubah status',
        ringkas: 'Beda balasan ke pelapor dan catatan internal, serta akibat tiap perubahan status.',
        versi: 1,
        durasi: '2 menit',
        kelompok: K_DETAIL,
        untuk: kelolaDetail,
        halaman: DETAIL,
        mulai: null,
        petunjukBuka: BUKA_TIKET,
        tawarkan: false,
        langkah: [
            {
                sorot: 'tiketdetail.jenis-tanggapan',
                judul: 'Balas atau catat',
                teks: '"Balas ke pelapor" tampil di halaman Lacak dan dikirim ke email pelapor bila alamatnya ada. "Catatan internal" hanya terlihat oleh petugas.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.form-tanggapan',
                judul: 'Tulis tanggapan',
                teks: 'Tulis dengan bahasa yang mudah dipahami pelapor. Jangan cantumkan NIK atau data pribadi orang lain.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.kirim-tanggapan',
                judul: 'Periksa tombolnya',
                teks: 'Tombol berbunyi "Kirim tanggapan" untuk balasan ke pelapor dan "Simpan catatan" untuk catatan internal. Baca dulu sebelum menekan.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.status-baru',
                judul: 'Status Baru',
                teks: 'Daftar ini hanya berisi status yang boleh dituju dari status sekarang. Dari "Menunggu", tiket tidak bisa langsung "Selesai".',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.catatan-status',
                judul: 'Catatan atau alasan',
                teks: 'Catatan status hanya terlihat oleh petugas. Bila Anda memilih "Ditolak", isian ini menjadi "Alasan penolakan" yang wajib diisi dan dikirim ke pelapor.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.simpan-status',
                judul: 'Simpan Status',
                teks: 'Pelapor menerima kabar status baru lewat email bila alamatnya ada. Status "Selesai" juga mengirim ajakan mengisi survei kepuasan.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.tindak-lanjut',
                judul: 'Bila formulir tidak tampil',
                teks: 'Petugas unit perlu menerima disposisi lebih dulu. Tiket Selesai hanya bisa dibuka kembali ke "Diproses", dan tiket Ditolak ke "Diverifikasi".',
            },
        ],
    },
    {
        kode: 'F-DETAIL-04',
        jenis: 'fitur',
        judul: 'Disposisi untuk petugas layanan',
        ringkas: 'Mendisposisikan tiket ke unit, mengalihkan, menarik, dan memantau tenggat unit.',
        versi: 1,
        durasi: '2 menit',
        kelompok: K_DETAIL,
        untuk: petugasLayananDetail,
        halaman: DETAIL,
        mulai: null,
        petunjukBuka: BUKA_TIKET,
        tawarkan: false,
        langkah: [
            {
                sorot: 'tiketdetail.disposisi',
                judul: 'Disposisi unit',
                teks: 'Di panel ini Anda meneruskan tiket ke unit kerja. Satu tiket hanya punya satu disposisi yang berjalan.',
            },
            {
                sorot: 'tiketdetail.disposisi-unit',
                judul: 'Pilih unit',
                teks: 'Pilih unit kerja yang berwenang atas laporan ini. Daftar hanya memuat unit yang aktif.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.disposisi-tenggat',
                judul: 'Tenggat untuk unit',
                teks: 'Terisi tenggat SLA tiket, boleh diubah atau dikosongkan. Tenggat ini hanya untuk unit dan tidak mengubah tenggat SLA tiket.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.disposisi-instruksi',
                judul: 'Instruksi untuk unit',
                teks: 'Tulis apa yang perlu dicek atau dijawab unit. Petugas unit membaca instruksi ini saat membuka tiket.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.disposisi-kirim',
                judul: 'Kirim disposisi',
                teks: 'Setelah dikirim, petugas unit tujuan mendapat notifikasi dan tiket masuk tab "Perlu diterima" mereka. Status tiket tidak berubah.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.disposisi-ubah',
                judul: 'Alihkan atau Tarik',
                teks: '"Alihkan" memindahkan tiket ke unit lain, sedangkan "Tarik" mengembalikannya ke antrean "Belum didisposisi". Unit lama diberi tahu bahwa tiket tidak lagi mereka tangani.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.disposisi-lewat',
                judul: 'Lewat tenggat unit',
                teks: 'Tulisan merah ini muncul bila tenggat untuk unit sudah lewat dan tiket belum selesai. Tiket ini juga masuk tab "Disposisi lewat tenggat".',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.dikembalikan',
                judul: 'Dikembalikan unit',
                teks: 'Unit mengembalikan tiket ini beserta alasannya. Pilih unit yang tepat di formulir di bawahnya, lalu tekan "Disposisikan".',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.disposisi-riwayat',
                judul: 'Riwayat disposisi',
                teks: 'Disposisi yang sudah ditutup tersimpan di sini, lengkap dengan waktu, pelaku, dan alasannya. Klik untuk membukanya.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'F-DETAIL-05',
        jenis: 'fitur',
        judul: 'Disposisi untuk petugas unit',
        ringkas: 'Menerima atau mengembalikan tiket yang didisposisikan ke unit Anda.',
        versi: 1,
        durasi: '1 menit',
        kelompok: K_DETAIL,
        untuk: (c) => petugasUnit(c) && lihatTiket(c),
        halaman: DETAIL,
        mulai: null,
        petunjukBuka: 'Buka salah satu tiket di tab "Perlu diterima", lalu tekan tombol Panduan.',
        langkah: [
            {
                sorot: 'tiketdetail.disposisi',
                judul: 'Disposisi ke unit Anda',
                teks: 'Tiket ini diteruskan ke unit Anda. Baca instruksi petugas layanan dan tenggatnya di panel ini sebelum memutuskan.',
            },
            {
                sorot: 'tiketdetail.disposisi-aktif',
                judul: 'Status disposisi',
                teks: '"Menunggu diterima" berarti belum ada yang memegang tiket ini. Setelah diterima, statusnya menjadi "Diproses unit".',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.terima',
                judul: 'Terima',
                teks: 'Tekan "Terima" bila laporan ini kewenangan unit Anda. Anda menjadi petugas penanggung jawabnya, dan petugas layanan diberi tahu.',
                syarat: kelolaTiket,
                opsional: true,
            },
            {
                sorot: 'tiketdetail.kembalikan',
                judul: 'Kembalikan',
                teks: 'Bila bukan kewenangan unit Anda, tekan "Kembalikan" dan tulis alasannya. Tiket kembali ke antrean petugas layanan dan keluar dari daftar Anda.',
                syarat: kelolaTiket,
                opsional: true,
            },
            {
                sorot: 'tiketdetail.tindak-lanjut',
                judul: 'Sebelum diterima',
                teks: 'Selama disposisi belum diterima, pelapor belum bisa ditanggapi dan status belum bisa diubah. Hanya anggota unit dengan akses Kelola yang bisa menerima.',
            },
            {
                sorot: 'tiketdetail.disposisi-lewat',
                judul: 'Lewat tenggat unit',
                teks: 'Tenggat dari petugas layanan untuk unit Anda sudah lewat. Segera tanggapi pelapor dan tuntaskan tiketnya.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'F-DETAIL-06',
        jenis: 'fitur',
        judul: 'Menangani tinjau ulang',
        ringkas: 'Membuka kembali tiket atau menutup tinjauan yang diminta lewat survei.',
        versi: 1,
        durasi: '1 menit',
        kelompok: K_DETAIL,
        untuk: kelolaDetail,
        halaman: DETAIL,
        mulai: null,
        petunjukBuka: 'Buka salah satu tiket di tab "Perlu tinjau ulang", lalu tekan tombol Panduan.',
        tawarkan: false,
        langkah: [
            {
                sorot: 'tiketdetail.tinjau',
                judul: 'Perlu tinjau ulang',
                teks: 'Spanduk kuning "Perlu tinjau ulang" muncul di atas tiket bila pelapor memintanya atau nilai surveinya rendah. Alasannya tertulis di spanduk itu.',
            },
            {
                sorot: 'tiketdetail.survei',
                judul: 'Baca surveinya',
                teks: 'Lihat unsur yang dinilai rendah dan isian "Yang perlu diperbaiki". Dari sini terlihat apa yang menurut pelapor belum tuntas.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.status-baru',
                judul: 'Buka kembali',
                teks: 'Bila penanganan memang belum tuntas, pilih "Diproses" lalu "Simpan Status". Tiket berjalan lagi dan permintaan tinjau ulang tertutup otomatis.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.tinjau-tandai',
                judul: 'Tandai sudah ditinjau',
                teks: 'Bila penanganan sudah tepat, tekan tombol ini dan tulis catatan bila perlu. Status tiket tetap, dan catatannya tersimpan sebagai catatan internal.',
                opsional: true,
            },
        ],
    },

    /* ------------------------------------------------------------------ */
    /* Input Manual dan Tiket Internal: tur fitur                          */
    /* ------------------------------------------------------------------ */
    {
        kode: 'F-INPUT-01',
        jenis: 'fitur',
        judul: 'Mencatat laporan lewat Input Manual',
        ringkas: 'Dari memilih jenis dan sumber sampai tiket terbit.',
        versi: 1,
        durasi: '2 menit',
        kelompok: K_INPUT,
        untuk: inputManual,
        halaman: INPUT,
        langkah: [
            {
                sorot: 'inputmanual.jenis',
                judul: 'Jenis laporan',
                teks: 'Pilih jenisnya dulu karena isian di bawah menyesuaikan. Bawaannya "Pengaduan masyarakat", untuk aduan warga dari telepon, surat, tatap muka, atau media sosial.',
            },
            {
                sorot: 'inputmanual.sumber',
                judul: 'Sumber laporan',
                teks: 'Pilih dari mana pengaduan diterima. Untuk media sosial, isian nama berubah menjadi nama akun dan muncul isian "Tautan unggahan".',
                opsional: true,
            },
            {
                sorot: 'inputmanual.pelapor',
                judul: 'Pelapor',
                teks: 'Nama wajib diisi, sedangkan NIK, telepon, dan email boleh kosong. NIK disimpan terenkripsi dan selalu tampil tersamar di panel.',
                opsional: true,
            },
            {
                sorot: 'inputmanual.telepon',
                judul: 'Nomor telepon',
                teks: 'Nomor ini dipakai petugas untuk menghubungi pelapor. Tidak ada pesan otomatis yang dikirim ke nomor tersebut.',
                opsional: true,
            },
            {
                sorot: 'inputmanual.email',
                judul: 'Email pelapor',
                teks: 'Bila diisi, pelapor menerima nomor tiket, kode akses lacak, dan kabar perkembangan lewat email. Bila kosong, sampaikan sendiri nomor dan kodenya kepada pelapor.',
                opsional: true,
            },
            {
                sorot: 'inputmanual.laporan',
                judul: 'Isi laporan',
                teks: 'Isi judul, uraian, provinsi asal, dan kategori. Uraian yang jelas memudahkan petugas layanan meneruskan tiket ke unit yang tepat.',
                opsional: true,
            },
            {
                sorot: 'inputmanual.dampak',
                judul: 'Dampak dan tenggat',
                teks: 'Tiap pilihan dampak menuliskan target respons dan penyelesaiannya. Target bisa lebih ketat bila kategorinya punya SLA khusus.',
                opsional: true,
            },
            {
                sorot: 'inputmanual.kelengkapan',
                judul: 'Kelengkapan',
                teks: 'Daftar ini mencentang isian wajib yang sudah terisi. Tombol "Terbitkan tiket" baru aktif setelah semuanya lengkap.',
                opsional: true,
            },
            {
                sorot: 'inputmanual.terbitkan',
                judul: 'Setelah diterbitkan',
                teks: 'Anda langsung dibawa ke detail tiket barunya, tempat kode akses lacak bisa disalin untuk pelapor. Tiket berstatus "Menunggu" dan masuk antrean petugas layanan.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'F-INPUT-02',
        jenis: 'fitur',
        judul: 'Empat jenis laporan',
        ringkas: 'Arti tiap pilihan "Jenis laporan" dan ke mana laporannya masuk.',
        versi: 1,
        durasi: '1 menit',
        kelompok: K_INPUT,
        untuk: inputManual,
        halaman: INPUT,
        tawarkan: false,
        langkah: [
            {
                sorot: 'inputmanual.jenis',
                judul: 'Pilih jenis dulu',
                teks: 'Jenis laporan menentukan isian di bawahnya dan ke mana laporan masuk. Pilihan yang tidak bisa Anda pakai tetap tampil beserta alasannya.',
            },
            {
                sorot: 'inputmanual.jenis-pengaduan',
                judul: 'Pengaduan masyarakat',
                teks: 'Untuk aduan warga lewat telepon, surat, tatap muka, atau media sosial. Hasilnya tiket publik di Manajemen Tiket.',
            },
            {
                sorot: 'inputmanual.jenis-lapor',
                judul: 'Aduan dari SP4N-LAPOR',
                teks: 'Untuk aduan yang diteruskan ke Kementerian. Pemilih sumber diganti isian "Nomor tracking LAPOR" yang wajib, dan sumbernya tercatat otomatis.',
            },
            {
                sorot: 'inputmanual.jenis-internal',
                judul: 'Internal pegawai',
                teks: 'Untuk gangguan sarana dan TIK kantor yang dilaporkan pegawai. Butuh akses Kelola pada Tiket Internal, dan hasilnya masuk menu Tiket Internal.',
            },
            {
                sorot: 'inputmanual.jenis-wbs',
                judul: 'Laporan WBS',
                teks: 'Laporan WBS tidak menjadi tiket dan tidak punya isian di sini. Petugas Inspektorat diarahkan ke formulirnya, petugas lain mendapat tautan formulir WBS untuk pelapor.',
            },
            {
                sorot: 'inputmanual.wbs-panel',
                judul: 'Panel Laporan WBS',
                teks: 'Panel ini muncul saat "Laporan WBS" dipilih. Tanpa akses Kelola Laporan WBS, pakai "Salin tautan" lalu berikan alamat formulirnya kepada pelapor.',
                opsional: true,
            },
            {
                sorot: 'inputmanual.prefill',
                judul: 'Tiket dari live chat',
                teks: 'Bila Anda datang dari Pesan Masuk, isian sudah terisi dari ringkasan percakapan. Hanya jenis "Pengaduan masyarakat" yang ditautkan ke percakapan itu.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'F-INTERNAL-01',
        jenis: 'fitur',
        judul: 'Mengenal Tiket Internal',
        ringkas: 'Laporan gangguan sarana dan TIK kantor dari pegawai.',
        versi: 1,
        durasi: '1 menit',
        kelompok: K_INTERNAL,
        untuk: (c) => c.boleh('tiket_internal'),
        halaman: INTERNAL,
        langkah: [
            {
                sorot: 'internal.statistik',
                judul: 'Empat angka ringkasan',
                teks: 'Tiket yang sedang berjalan, yang lewat SLA, yang masuk bulan ini, dan rata-rata waktu penyelesaian. Kartu "Lewat SLA" berwarna merah bila ada isinya.',
            },
            {
                sorot: 'internal.tabel',
                judul: 'Cari dan saring',
                teks: 'Cari dengan nomor, judul, nama pegawai, atau unit, lalu tekan Enter. Saring status lewat "Semua status".',
            },
            {
                sorot: 'internal.pegawai-pertama',
                judul: 'Pegawai pelapor',
                teks: 'Nama pegawai, unit, lokasi, dan NIP. Tiket internal dibuat pegawai lewat formulir internal, atau dicatat petugas lewat Input Manual.',
                opsional: true,
            },
            {
                sorot: 'internal.baris-pertama',
                judul: 'Buka tiket',
                teks: 'Klik nomornya untuk membuka detail, di halaman yang sama dengan tiket publik. Menanggapi dan mengubah status butuh akses Kelola pada Tiket Internal.',
                opsional: true,
            },
            {
                sorot: 'internal.tabel',
                judul: 'Petugas dan SLA',
                teks: 'Tiket internal yang belum didisposisikan dipegang petugas pertama yang mengubah statusnya. Tenggat SLA berlaku seperti pada tiket publik.',
            },
            {
                sorot: 'internal.catatan-kaki',
                judul: 'Terpisah dari tiket publik',
                teks: 'Tiket internal tidak tampil di Manajemen Tiket maupun halaman publik. Hanya petugas dengan akses Tiket Internal yang melihat dan mendapat notifikasinya.',
            },
        ],
    },

    /* ------------------------------------------------------------------ */
    /* Contoh kasus                                                        */
    /* ------------------------------------------------------------------ */
    {
        kode: 'K-TIKET-01',
        jenis: 'kasus',
        judul: 'Memilah dan mendisposisikan tiket baru',
        ringkas: 'Dari membaca laporan baru sampai tiket dipegang unit kerja.',
        versi: 1,
        durasi: '3 menit',
        kelompok: K_DETAIL,
        untuk: (c) => petugasLayanan(c) && kelolaTiket(c),
        halaman: DETAIL,
        mulai: null,
        petunjukBuka: 'Buka salah satu tiket di tab "Belum didisposisi", lalu tekan tombol Panduan.',
        langkah: [
            {
                judul: 'Situasi',
                teks: 'Contoh: warga melaporkan jalan poros rusak lewat formulir. Tiket baru seperti ini ada di tab "Belum didisposisi", dan Anda sedang membuka salah satunya.',
            },
            {
                sorot: 'tiketdetail.laporan',
                judul: 'Baca laporannya',
                teks: 'Periksa uraian, lampiran, kategori, dan wilayah asal. Pastikan laporan ini memang kewenangan Kementerian sebelum diteruskan.',
            },
            {
                sorot: 'tiketdetail.tindak-lanjut',
                judul: 'Verifikasi',
                teks: 'Bila layak ditindaklanjuti, pilih "Diverifikasi" lalu "Simpan Status". Pelapor mendapat email status baru, dan petugas lain mendapat notifikasi.',
            },
            {
                sorot: 'tiketdetail.tanggapan',
                judul: 'Kabari pelapor',
                teks: 'Kirim "Balas ke pelapor" singkat bahwa laporannya sudah diperiksa dan diteruskan. Balasan ini masuk email pelapor dan halaman Lacak.',
            },
            {
                sorot: 'tiketdetail.disposisi',
                judul: 'Pilih unit dan tenggat',
                teks: 'Di panel ini pilih unit kerja, atur tenggat, dan tulis instruksi, lalu tekan "Disposisikan". Tenggat sudah terisi tenggat SLA tiket.',
            },
            {
                sorot: 'tiketdetail.disposisi',
                judul: 'Yang terjadi setelahnya',
                teks: 'Disposisi berstatus "Menunggu diterima" dan petugas unit tujuan mendapat notifikasi. Tiket keluar dari tab "Belum didisposisi".',
            },
            {
                sorot: 'tiketdetail.ringkasan-petugas',
                judul: 'Petugas masih kosong',
                teks: 'Kotak ini tetap "Belum ditugaskan" sampai ada petugas unit yang menekan "Terima". Saat itu Anda mendapat notifikasi bahwa disposisi diterima.',
            },
            {
                judul: 'Pantau sampai tuntas',
                teks: 'Pantau lewat tab "Disposisi lewat tenggat" dan "Dikembalikan unit". Bila unit mengembalikan tiket, baca alasannya lalu disposisikan ulang.',
            },
        ],
    },
    {
        kode: 'K-TIKET-02',
        jenis: 'kasus',
        judul: 'Petugas unit: menerima sampai menyelesaikan',
        ringkas: 'Menerima disposisi, menanggapi pelapor, memproses, lalu menyelesaikan tiket.',
        versi: 1,
        durasi: '3 menit',
        kelompok: K_DETAIL,
        untuk: unitKelola,
        halaman: DETAIL,
        mulai: null,
        petunjukBuka: 'Buka salah satu tiket di tab "Perlu diterima", lalu tekan tombol Panduan.',
        langkah: [
            {
                judul: 'Situasi',
                teks: 'Contoh: petugas layanan meneruskan laporan jalan rusak ke unit Anda. Tiket seperti ini ada di tab "Perlu diterima", dan Anda sedang membuka salah satunya.',
            },
            {
                sorot: 'tiketdetail.disposisi',
                judul: 'Baca instruksi',
                teks: 'Baca instruksi petugas layanan dan tenggat untuk unit Anda. Cocokkan dengan isi laporan di panel "Laporan".',
            },
            {
                sorot: 'tiketdetail.terima',
                judul: 'Terima',
                teks: 'Tekan "Terima" bila ini kewenangan unit Anda. Anda tercatat sebagai petugas tiket, disposisi menjadi "Diproses unit", dan petugas layanan diberi tahu.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.tanggapan',
                judul: 'Tanggapi pelapor',
                teks: 'Setelah diterima, formulir tanggapan muncul di panel ini. Kirim "Balas ke pelapor" berisi rencana penanganan agar pelapor tahu laporannya dikerjakan.',
            },
            {
                sorot: 'tiketdetail.tindak-lanjut',
                judul: 'Ubah ke Diproses',
                teks: 'Pilih "Diproses" saat pekerjaan dimulai. Pelapor menerima email status baru, tetapi tenggat SLA tidak bergeser.',
            },
            {
                sorot: 'tiketdetail.tanggapan',
                judul: 'Sampaikan hasil',
                teks: 'Sebelum menutup tiket, kirim balasan yang menjelaskan hasil penanganan. Pelapor membaca balasan ini sebelum mengisi survei.',
            },
            {
                sorot: 'tiketdetail.tindak-lanjut',
                judul: 'Selesaikan',
                teks: 'Pilih "Selesai" lalu "Simpan Status". Disposisi ikut selesai, dan pelapor menerima email berisi ajakan mengisi survei kepuasan.',
            },
            {
                sorot: 'tiketdetail.ringkasan-sla',
                judul: 'Setelah selesai',
                teks: 'Tenggat SLA menjadi "Tidak berlaku". Tiket tetap bisa Anda buka, dan Anda masih boleh menulis catatan internal.',
            },
        ],
    },
    {
        kode: 'K-TIKET-03',
        jenis: 'kasus',
        judul: 'Petugas unit: mengembalikan disposisi',
        ringkas: 'Mengembalikan tiket yang salah alamat ke petugas layanan dengan alasan.',
        versi: 1,
        durasi: '2 menit',
        kelompok: K_DETAIL,
        untuk: unitKelola,
        halaman: DETAIL,
        mulai: null,
        petunjukBuka: 'Buka salah satu tiket di tab "Perlu diterima", lalu tekan tombol Panduan.',
        langkah: [
            {
                judul: 'Situasi',
                teks: 'Contoh: laporan sertifikat lahan diteruskan ke unit Anda, padahal itu urusan unit lain. Jangan diterima, kembalikan ke petugas layanan dengan alasan yang jelas.',
            },
            {
                sorot: 'tiketdetail.laporan',
                judul: 'Pastikan dulu',
                teks: 'Baca uraian dan kategorinya. Pastikan laporan ini memang di luar kewenangan unit Anda, bukan sekadar kurang data.',
            },
            {
                sorot: 'tiketdetail.kembalikan',
                judul: 'Kembalikan',
                teks: 'Tekan "Kembalikan", lalu isi "Alasan mengembalikan". Sebutkan unit yang menurut Anda tepat agar petugas layanan mudah meneruskannya.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.disposisi',
                judul: 'Yang terjadi',
                teks: 'Disposisi ditutup sebagai "Dikembalikan" dan petugas layanan mendapat notifikasi berisi alasan Anda. Tiket masuk tab "Dikembalikan unit" milik petugas layanan.',
            },
            {
                judul: 'Tiket keluar dari daftar Anda',
                teks: 'Anda dibawa kembali ke Manajemen Tiket karena tiket ini tidak lagi termasuk cakupan unit Anda. Bila sebelumnya sudah Anda terima, nama Anda dilepas dari tiket.',
            },
        ],
    },
    {
        kode: 'K-TIKET-04',
        jenis: 'kasus',
        judul: 'Menolak tiket di luar kewenangan',
        ringkas: 'Menolak laporan dengan alasan yang dikirim ke pelapor.',
        versi: 1,
        durasi: '2 menit',
        kelompok: K_DETAIL,
        untuk: kelolaDetail,
        halaman: DETAIL,
        mulai: null,
        petunjukBuka: BUKA_TIKET,
        langkah: [
            {
                judul: 'Situasi',
                teks: 'Contoh: warga mengadukan jalan kabupaten yang bukan kewenangan Kementerian. Tiket seperti ini ditolak dengan alasan yang jelas, bukan dibiarkan.',
            },
            {
                sorot: 'tiketdetail.laporan',
                judul: 'Periksa kewenangan',
                teks: 'Baca uraian dan wilayah asalnya. Bila sebagian laporan masih urusan Kementerian, jangan ditolak, teruskan ke unit yang berwenang.',
            },
            {
                sorot: 'tiketdetail.status-baru',
                judul: 'Pilih Ditolak',
                teks: 'Pada "Status Baru" pilih "Ditolak". Isian di bawahnya berubah menjadi "Alasan penolakan" dan wajib diisi.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.catatan-status',
                judul: 'Tulis alasannya',
                teks: 'Alasan ini dikirim ke pelapor sebagai tanggapan dan tampil di halaman Lacak. Tulis dengan sopan, dan sebutkan ke mana pelapor sebaiknya melapor.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.tindak-lanjut',
                judul: 'Simpan',
                teks: 'Tombol "Simpan Status" baru aktif setelah alasan terisi. Setelah disimpan, disposisi yang masih berjalan ikut ditutup dan tenggat SLA berhenti.',
            },
            {
                sorot: 'tiketdetail.riwayat',
                judul: 'Bila ternyata keliru',
                teks: 'Penolakan tercatat di riwayat status. Tiket yang ditolak masih bisa dibuka lagi dengan memilih status "Diverifikasi".',
            },
        ],
    },
    {
        kode: 'K-TIKET-05',
        jenis: 'kasus',
        judul: 'Pelapor minta tinjau ulang',
        ringkas: 'Menilai permintaan tinjau ulang, lalu membuka kembali tiket atau menutup tinjauan.',
        versi: 1,
        durasi: '2 menit',
        kelompok: K_DETAIL,
        untuk: kelolaTiket,
        halaman: DETAIL,
        mulai: null,
        petunjukBuka: 'Buka salah satu tiket di tab "Perlu tinjau ulang", lalu tekan tombol Panduan.',
        langkah: [
            {
                judul: 'Situasi',
                teks: 'Contoh: tiket sudah Selesai, lalu pelapor menilai penanganannya belum tuntas lewat survei. Tiket masuk tab "Perlu tinjau ulang" dan petugas yang berwenang mendapat notifikasi.',
            },
            {
                sorot: 'tiketdetail.tinjau',
                judul: 'Baca alasannya',
                teks: 'Spanduk ini menyebut alasannya: pelapor mengajukan tinjau ulang, atau nilai surveinya rendah.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.survei',
                judul: 'Lihat jawaban survei',
                teks: 'Unsur bernilai 2 ke bawah ditandai merah. Baca juga isian "Yang perlu diperbaiki" bila pelapor mengisinya.',
                opsional: true,
            },
            {
                sorot: 'tiketdetail.tanggapan',
                judul: 'Periksa penanganan',
                teks: 'Baca kembali balasan dan catatan internal. Nilai apakah yang dikeluhkan pelapor memang belum terjawab.',
            },
            {
                sorot: 'tiketdetail.tindak-lanjut',
                judul: 'Pilihan 1: buka kembali',
                teks: 'Pilih "Diproses" lalu "Simpan Status". Tiket berjalan lagi, unit yang menanganinya kembali memegang tiket, dan permintaan tinjau ulang tertutup otomatis.',
            },
            {
                sorot: 'tiketdetail.tinjau-tandai',
                judul: 'Pilihan 2: tutup tinjauan',
                teks: 'Bila penanganan sudah tepat, tekan "Tandai sudah ditinjau" dan tulis catatan. Status tiket tetap, dan catatan tersimpan sebagai catatan internal.',
                opsional: true,
            },
            {
                judul: 'Hasilnya',
                teks: 'Tiket keluar dari tab "Perlu tinjau ulang". Bila tinjauan ditutup tanpa membuka tiket, keterangannya tampil di bawah panel "Survei kepuasan".',
            },
        ],
    },
    {
        kode: 'K-TIKET-06',
        jenis: 'kasus',
        judul: 'Mencatat aduan lewat telepon',
        ringkas: 'Menerbitkan tiket dari aduan telepon dan memberi pelapor nomor tiketnya.',
        versi: 1,
        durasi: '2 menit',
        kelompok: K_INPUT,
        untuk: inputManual,
        halaman: INPUT,
        langkah: [
            {
                judul: 'Situasi',
                teks: 'Contoh: warga menelepon dan melaporkan bantuan yang belum ia terima. Catat sambil berbicara dengan pelapor agar datanya lengkap.',
            },
            {
                sorot: 'inputmanual.jenis-pengaduan',
                judul: 'Jenis laporan',
                teks: 'Biarkan pada "Pengaduan masyarakat", pilihan bawaan untuk aduan warga.',
            },
            {
                sorot: 'inputmanual.sumber',
                judul: 'Pilih Telepon',
                teks: 'Pada "Sumber laporan" pilih "Telepon". Sumber ini tampil di detail tiket dan dihitung sebagai kanal telepon di Matriks.',
                opsional: true,
            },
            {
                sorot: 'inputmanual.pelapor',
                judul: 'Data pelapor',
                teks: 'Tanyakan nama dan nomor yang bisa dihubungi. Tawarkan juga mengisi email, karena kabar otomatis hanya dikirim lewat email.',
                opsional: true,
            },
            {
                sorot: 'inputmanual.laporan',
                judul: 'Isi laporan',
                teks: 'Tulis judul singkat dan uraian dengan kata-kata pelapor, lalu pilih provinsi dan kategori.',
                opsional: true,
            },
            {
                sorot: 'inputmanual.dampak',
                judul: 'Tingkat dampak',
                teks: 'Pilih dampak sesuai besarnya akibat bagi warga. Pilihan ini menentukan tenggat SLA tiket.',
                opsional: true,
            },
            {
                sorot: 'inputmanual.target',
                judul: 'Penerima dan target',
                teks: 'Nama Anda tercatat sebagai penerima laporan. Target penyelesaian muncul di sini setelah dampak dipilih, dan boleh Anda sampaikan kepada pelapor.',
                opsional: true,
            },
            {
                sorot: 'inputmanual.terbitkan',
                judul: 'Terbitkan dan sampaikan',
                teks: 'Setelah tiket terbit, Anda dibawa ke detailnya. Bacakan nomor tiket dan "Kode akses lacak" kepada pelapor selagi masih di telepon.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'K-TIKET-07',
        jenis: 'kasus',
        judul: 'Mencatat aduan dengan nomor tracking',
        ringkas: 'Mencatat aduan yang diteruskan ke Kementerian bersama nomor trackingnya.',
        versi: 1,
        durasi: '2 menit',
        kelompok: K_INPUT,
        untuk: inputManual,
        halaman: INPUT,
        langkah: [
            {
                judul: 'Situasi',
                teks: 'Contoh: sebuah aduan diteruskan ke Kementerian lengkap dengan nomor trackingnya. Aduan seperti ini dicatat sebagai tiket agar bisa ditangani di sini.',
            },
            {
                sorot: 'inputmanual.jenis-lapor',
                judul: 'Pilih jenisnya',
                teks: 'Klik "Aduan dari SP4N-LAPOR" sekarang. Pemilih sumber laporan hilang karena sumbernya tercatat otomatis.',
                interaktif: true,
            },
            {
                sorot: 'inputmanual.tracking-lapor',
                judul: 'Nomor tracking LAPOR',
                teks: 'Salin nomor tracking persis seperti di aduan asalnya, paling banyak 60 karakter. Isian ini wajib.',
                opsional: true,
            },
            {
                sorot: 'inputmanual.pelapor',
                judul: 'Pelapor',
                teks: 'Isi nama pelapor seperti di aduan asalnya. Email boleh kosong, dan bila diisi pelapor mendapat nomor tiket serta kabar perkembangan.',
                opsional: true,
            },
            {
                sorot: 'inputmanual.laporan',
                judul: 'Isi aduan',
                teks: 'Salin judul dan uraiannya, lalu pilih provinsi, kategori, dan dampak seperti pada pengaduan biasa.',
                opsional: true,
            },
            {
                sorot: 'inputmanual.kelengkapan',
                judul: 'Kelengkapan',
                teks: 'Butir pertama berubah menjadi nomor tracking. Tombol "Terbitkan tiket" aktif setelah semua butir tercentang.',
                opsional: true,
            },
            {
                judul: 'Di detail tiket',
                teks: 'Nomor tracking tampil di panel "Laporan" pada detail tiket. Pakai nomor itu saat mencocokkan perkembangan dengan aduan asalnya.',
            },
        ],
    },
    {
        kode: 'K-TIKET-08',
        jenis: 'kasus',
        judul: 'Mencatat gangguan kantor dari pegawai',
        ringkas: 'Membuat tiket internal untuk pegawai yang melapor lewat telepon atau langsung.',
        versi: 1,
        durasi: '2 menit',
        kelompok: K_INPUT,
        untuk: (c) => inputManual(c) && c.boleh('tiket_internal', 'kelola'),
        halaman: INPUT,
        langkah: [
            {
                judul: 'Situasi',
                teks: 'Contoh: pegawai menelepon karena jaringan di ruangannya mati dan ia tidak sempat mengisi formulir internal. Anda mencatatkannya dari Input Manual.',
            },
            {
                sorot: 'inputmanual.jenis-internal',
                judul: 'Pilih Internal pegawai',
                teks: 'Klik "Internal pegawai" sekarang. Pilihan ini hanya aktif bagi petugas dengan akses Kelola pada Tiket Internal.',
                interaktif: true,
            },
            {
                sorot: 'inputmanual.pegawai',
                judul: 'Data pegawai',
                teks: 'Isi NIP, nama, unit, dan nomor telepon atau ekstensi. Email boleh kosong, dan bila diisi pegawai menerima nomor tiket serta kabar perkembangan.',
                opsional: true,
            },
            {
                sorot: 'inputmanual.gangguan',
                judul: 'Detail gangguan',
                teks: 'Pilih kategori gangguan, tulis lokasi ruangan, dan jelaskan masalahnya minimal 10 karakter. Tingkat urgensi menentukan target penyelesaian.',
                opsional: true,
            },
            {
                sorot: 'inputmanual.kelengkapan',
                judul: 'Terbitkan',
                teks: 'Setelah delapan butir tercentang, tekan "Terbitkan tiket". Tiket masuk menu Tiket Internal, bukan Manajemen Tiket.',
                opsional: true,
            },
        ],
    },

    /* ------------------------------------------------------------------ */
    /* Tips sekali tampil                                                  */
    /* ------------------------------------------------------------------ */
    {
        kode: 'T-TIKET-01',
        jenis: 'tips',
        judul: 'Ada tiket dikembalikan unit',
        ringkas: 'Tab "Dikembalikan unit" muncul saat ada tiket yang dikembalikan.',
        versi: 1,
        durasi: '10 detik',
        kelompok: K_TIKET,
        untuk: petugasLayanan,
        halaman: DAFTAR,
        langkah: [
            {
                sorot: 'tiket.tab-dikembalikan',
                judul: 'Dikembalikan unit',
                teks: 'Ada tiket yang dikembalikan unit kerja. Buka tiketnya untuk membaca alasan, lalu disposisikan ke unit yang tepat.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'T-TIKET-02',
        jenis: 'tips',
        judul: 'Terima dulu sebelum menanggapi',
        ringkas: 'Petugas unit perlu menerima disposisi sebelum bisa menanggapi pelapor.',
        versi: 1,
        durasi: '10 detik',
        kelompok: K_DETAIL,
        untuk: unitKelola,
        halaman: DETAIL,
        mulai: null,
        petunjukBuka: 'Buka salah satu tiket di tab "Perlu diterima".',
        langkah: [
            {
                sorot: 'tiketdetail.terima',
                judul: 'Terima dulu',
                teks: 'Tekan "Terima" agar Anda bisa menanggapi pelapor dan mengubah status. Bila bukan kewenangan unit Anda, pilih "Kembalikan" dan tulis alasannya.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'T-TIKET-03',
        jenis: 'tips',
        judul: 'Email ke pelapor gagal',
        ringkas: 'Peringatan saat email terakhir ke pelapor tidak terkirim.',
        versi: 1,
        durasi: '10 detik',
        kelompok: K_DETAIL,
        untuk: kelolaDetail,
        halaman: DETAIL,
        mulai: null,
        petunjukBuka: BUKA_TIKET,
        langkah: [
            {
                sorot: 'tiketdetail.email-gagal',
                judul: 'Email tidak terkirim',
                teks: 'Email terakhir ke pelapor gagal terkirim, jadi ia belum tahu kabar terbarunya. Hubungi pelapor lewat telepon atau cara lain.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'T-TIKET-04',
        jenis: 'tips',
        judul: 'Tiket ini perlu ditinjau ulang',
        ringkas: 'Dua pilihan saat spanduk tinjau ulang muncul.',
        versi: 1,
        durasi: '10 detik',
        kelompok: K_DETAIL,
        untuk: kelolaDetail,
        halaman: DETAIL,
        mulai: null,
        petunjukBuka: 'Buka salah satu tiket di tab "Perlu tinjau ulang".',
        langkah: [
            {
                sorot: 'tiketdetail.tinjau',
                judul: 'Perlu tinjau ulang',
                teks: 'Pelapor menilai penanganan belum tuntas. Buka kembali tiket lewat "Tindak lanjut", atau tekan "Tandai sudah ditinjau" bila penanganan sudah tepat.',
                opsional: true,
            },
        ],
    },
    {
        kode: 'T-TIKET-05',
        jenis: 'tips',
        judul: 'Isian dari percakapan live chat',
        ringkas: 'Formulir Input Manual yang terisi dari ringkasan percakapan.',
        versi: 1,
        durasi: '10 detik',
        kelompok: K_INPUT,
        untuk: inputManual,
        halaman: INPUT,
        langkah: [
            {
                sorot: 'inputmanual.prefill',
                judul: 'Periksa isian otomatis',
                teks: 'Isian ini diambil dari ringkasan percakapan. Periksa lagi, lalu pilih kategori dan dampak sebelum menerbitkan tiket.',
                opsional: true,
            },
        ],
    },
];
