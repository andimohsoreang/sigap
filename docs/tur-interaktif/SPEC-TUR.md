# SPEC-TUR · kontrak pembangunan tur interaktif (versi 1)

Dokumen ini kontrak bersama untuk semua yang mengerjakan tur. File 01 sampai 08 adalah bahan isi (ditulis sebelum perbaikan besar dan fitur WBS, jadi **wajib dicek ulang ke kode yang sekarang**). File 09 adalah rancangan awal; bila berbeda dengan dokumen ini, dokumen ini yang berlaku.

## 1. Cakupan versi 1

| Masuk | Tidak masuk (ditunda) |
|---|---|
| Mesin tur: sorotan, popover, pindah langkah, lanjut setelah pindah halaman | Mode latihan dengan data contoh (`latihan_milik`, nomor `LAT-`) |
| Tur sambutan per peran dan persona (`S-`) | Langkah yang menunggu aksi nyata tersimpan di server |
| Tur fitur per halaman (`F-`) | Tur yang membuka dialog atau lembar samping secara otomatis |
| Contoh kasus (`K-`): use case nyata dalam bentuk penjelasan langkah demi langkah di layar asli, tanpa mengubah data | Halaman `/panduan` dibangun ulang dari data tur |
| Tips sekali tampil (`T-`), yang paling berguna saja | |
| Pusat Panduan, kartu tawaran, progres per pengguna, laporan pemakaian untuk Super Admin | |

Tur versi 1 **tidak pernah mengubah data**. Tur hanya menyorot dan menjelaskan. Tombol di balik sorotan tidak bisa diklik, kecuali langkah bertanda `interaktif` (hanya untuk aksi yang tidak mengubah data, misalnya mengetik di kolom cari).

## 2. Tanpa pustaka baru

Sorotan dan popover dibuat sendiri (tanpa driver.js atau dependensi lain). Lapisan tur selalu paling atas (`z-[300]` ke atas).

## 3. Kontrak data

Tipe ada di `sigap/resources/js/tur/types.ts` dan **tidak boleh diubah** oleh penulis isi. Bila butuh kolom baru, tulis di laporan.

Aturan isi:

- `kode` unik. Format `S-ADMIN-PEMILAH`, `F-TIKET-01`, `K-TIKET-03`, `T-TIKET-02`.
- `teks` maksimal 2 kalimat dan 220 karakter. `judul` maksimal 48 karakter.
- Bahasa Indonesia biasa, sapaan "Anda". Tanpa tanda pisah panjang, tanpa emoji, tanpa "Mari" atau "Yuk", tanpa kata berlebihan. Nama tombol ditulis persis seperti di layar, dalam tanda kutip.
- Jangan menyebut aplikasi "SIGAP". Namanya "Contact Center".
- SP4N-LAPOR hanya disebut bila elemen yang disorot memang menampilkannya.
- Tur fitur 4 sampai 9 langkah. Tur sambutan 5 sampai 8 langkah. Contoh kasus 4 sampai 10 langkah. Tips 1 langkah.
- Langkah yang butuh hak tertentu memakai `syarat: (c) => c.boleh('tiket', 'kelola')`.
- Langkah yang elemennya hanya ada bila ada data (baris pertama tabel, lencana, tab bersyarat) diberi `opsional: true`.
- Jangan menulis langkah yang bergantung pada isi dialog, lembar samping, atau menu tarik-turun yang belum terbuka. Sorot tombol pembukanya dan jelaskan isinya di teks.
- `halaman` untuk halaman berparameter memakai pola, mis. `/^\/admin\/tiket\/[^/]+$/`, dengan `mulai: null` dan `petunjukBuka`.
- Tur sambutan admin berjalan di halaman mana pun di panel (`halaman: /^\/admin\//`) dan menyorot menu samping, supaya tidak perlu pindah halaman.
- `untuk` harus sejalan dengan izin halaman: tur tidak boleh tampil untuk orang yang tidak bisa membuka halamannya.

## 4. Penanda elemen

- Atribut `data-tour="<awalan>.<elemen>"`, huruf kecil dan tanda hubung, ditulis sebagai **teks tetap** di JSX (bukan hasil rangkaian string), supaya tes bisa mencocokkannya. Untuk daftar, tandai hanya butir pertama: `data-tour={i === 0 ? 'tiket.baris-pertama' : undefined}`.
- Pasang di elemen terluar yang terlihat dari bagian itu. Jangan mengubah tampilan, kelas, atau perilaku. Bila komponen tidak meneruskan atribut, bungkus dengan `<div data-tour="...">` hanya bila tidak merusak tata letak (cek flex dan grid induknya).
- Awalan per berkas isi:

| Berkas isi (`tur/daftar/`) | Awalan penanda | Halaman |
|---|---|---|
| `publik-halaman.ts` | `beranda`, `formulir`, `lacak`, `survei`, `katalog`, `peta`, `wbsform`, `wbspantau`, `internalform` | Beranda, formulir pengaduan, lacak, survei, katalog, peta, formulir WBS, pantau WBS, formulir internal |
| `publik-chat.ts` | `chat`, `rujukanwarga` | `/chat`, halaman rujukan warga |
| `akun-warga.ts` | `masuk`, `daftar`, `akun`, `portal` | masuk, daftar, verifikasi, lupa sandi, aktivasi, Portal Warga |
| `admin-sambutan.ts` | (hanya memakai penanda tata letak) | seluruh panel |
| `admin-matriks.ts` | `matriks`, `wilayah` | Matriks, Sebaran Wilayah |
| `admin-pesan-masuk.ts` | `pesan` | Pesan Masuk |
| `admin-rujukan.ts` | `rujukan` | Rujukan |
| `admin-tiket.ts` | `tiket`, `tiketdetail`, `inputmanual`, `internal` | Manajemen Tiket, detail, Input Manual, Tiket Internal |
| `admin-wbs.ts` | `wbs`, `wbsdetail`, `wbsbaru` | Laporan WBS |
| `admin-pengetahuan.ts` | `pengetahuan`, `dokumen`, `sumber`, `tinjau` | Basis Pengetahuan |
| `admin-portal-kanal.ts` | `portaladmin`, `kanal` | Katalog Portal, Manajemen Kanal |
| `admin-konfigurasi.ts` | `pengaturan`, `admins`, `unit`, `kesehatan`, `log` | Pengaturan, Daftar Admin, Unit Kerja, Kesehatan AI, Log Aktivitas |

### Penanda tata letak (dipasang oleh pembuat mesin, boleh dipakai semua tur)

Panel admin (`layouts/admin-layout.tsx`):

| Penanda | Elemen |
|---|---|
| `admin.menu` | seluruh menu samping |
| `menu.matriks`, `menu.tiket`, `menu.pesan_masuk`, `menu.rujukan`, `menu.input_manual`, `menu.tiket_internal`, `menu.wbs`, `menu.pengetahuan`, `menu.terbitkan_pengetahuan`, `menu.wilayah`, `menu.panduan`, `menu.kanal`, `menu.portal`, `menu.pengaturan`, `menu.petugas`, `menu.unit_kerja`, `menu.kesehatan_ai`, `menu.log_aktivitas` | butir menu samping (hanya ada bila pengguna punya aksesnya) |
| `admin.antrean` | daftar "Menunggu petugas" di menu samping |
| `admin.ciutkan` | tombol menciutkan menu |
| `admin.tema` | tombol tema terang/gelap |
| `admin.lonceng` | lonceng notifikasi |
| `admin.akun` | menu akun (nama dan label peran) |
| `admin.panduan` | tombol Pusat Panduan di header |
| `admin.judul` | remah roti / judul halaman di header |
| `admin.peringatan-unit` | peringatan "akun belum terhubung ke unit kerja" |

Halaman publik (`components/sigap/tara-shell.tsx` dan komponen aksesibilitas):

| Penanda | Elemen |
|---|---|
| `publik.menu` | navigasi utama (desktop) |
| `publik.menu-hp` | tombol "Buka menu" (HP) |
| `publik.masuk` | tombol "Masuk" atau menu akun |
| `publik.tara` | tombol TARA melayang |
| `publik.aksesibilitas` | tombol Aksesibilitas melayang |
| `publik.panduan` | tombol Pusat Panduan |
| `publik.footer` | footer |

Di layar HP, menu samping admin tersembunyi. Langkah yang menyorot `menu.*` tetap tampil di tengah layar tanpa sorotan, jadi teksnya harus tetap masuk akal tanpa melihat elemennya.

## 5. Perilaku mesin

- Kartu tawaran: saat pertama membuka halaman yang punya tur `tawarkan` dan belum selesai atau dilewati. Satu kartu per tampilan halaman. Tombol "Mulai", "Nanti" (sembunyi sampai sesi berikutnya), "Jangan tampilkan lagi".
- Tur sambutan `otomatis` berjalan sekali untuk pengguna yang masuk. Untuk tamu tidak ada yang otomatis; Beranda hanya menawarkan lewat kartu.
- Tidak menawarkan apa pun bila ada dialog terbuka, fokus sedang di kolom isian, atau (di `/chat`) pengunjung datang membawa pertanyaan.
- Tips tampil sekali, saat elemennya pertama kali ada di halaman, paling banyak satu per tampilan halaman, dan tidak bersamaan dengan kartu tawaran.
- Esc menutup tur dan menyimpan langkah terakhir. Panah kiri dan kanan untuk "Kembali" dan "Lanjut".
- Progres pengguna yang masuk disimpan di tabel `tur_progres` lewat `POST /tur/{kode}`; tamu di `localStorage` `cc-tur`.
- Pusat Panduan: tombol di header admin dan di halaman publik. Isinya "Mulai di sini" (sambutan), "Halaman ini", lalu per `kelompok`, dengan tanda selesai dan "Diperbarui".
- Laporan pemakaian (hanya Super Admin): jumlah selesai dan dilewati per tur, tanpa nama.

## 6. Tes yang menjaga

| Tes | Yang dijaga |
|---|---|
| Vitest `tur/__tests__/daftar.test.ts` | kode unik, awalan kode sesuai jenis, batas panjang, aturan nada, jumlah langkah, setiap `sorot` punya `data-tour` dengan teks yang sama di `resources/js` |
| Vitest mesin | pemilihan tur per konteks, urutan langkah dengan `syarat`, `opsional`, dan `hp` |
| PHPUnit | simpan progres, batas laju, kode tidak dikenal, laporan hanya untuk Super Admin |
