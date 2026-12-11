# 09 · Arsitektur teknis tur interaktif

Bagian ini menjelaskan cara tur dibangun, disimpan, diuji, dan dibatasi supaya tidak mengganggu kerja petugas atau mengubah data asli. Isi per fitur ada di file 01 sampai 08.

## 1. Komponen utama

| Komponen | Letak | Tugas |
|---|---|---|
| `TurProvider` | `resources/js/tur/provider.tsx`, dipasang di `app.tsx` | Menyimpan tur yang sedang berjalan, langkah aktif, melanjutkan tur setelah pindah halaman |
| Daftar tur (registry) | `resources/js/tur/daftar/*.ts`, satu file per kelompok (publik, chat, warga, admin-tiket, dst.) | Isi tur: kode, judul, siapa yang boleh, halaman, versi, langkah. Hanya data, tanpa komponen |
| Popover langkah | `resources/js/tur/popover.tsx` | Kotak penjelasan: judul, teks, "Langkah 2 dari 6", tombol "Kembali", "Lanjut", "Tutup panduan" |
| Penanda elemen | atribut `data-tour="halaman.elemen"` | Elemen yang disorot. Tidak memakai kelas CSS atau teks tombol supaya tidak putus saat tampilan berubah |
| Pusat Panduan | tombol "Panduan" di header admin dan menu publik, `resources/js/tur/pusat-panduan.tsx` | Daftar tur sesuai hak akses, tanda selesai, "Mulai di sini" per peran, latihan kasus |
| Penawaran tur | `resources/js/tur/tawaran.tsx` | Kartu kecil di pojok: "Cara pakai halaman ini · 6 langkah" dengan "Mulai", "Nanti", "Jangan tampilkan lagi" |
| Progres | tabel `tur_progres` + `localStorage` untuk tamu | Mencatat tur selesai, dilewati, atau berhenti di langkah ke berapa |
| Mode latihan | backend, lihat bagian 6 | Data contoh untuk latihan kasus admin |

### Pustaka sorotan

Rekomendasi: **driver.js** (lisensi MIT, tanpa dependensi, tidak terikat React) untuk lubang sorotan, gulir otomatis, dan posisi popover. Alur tur, izin, progres, dan pindah halaman tetap diatur `TurProvider` milik kita, jadi pustakanya bisa diganti tanpa menulis ulang isi tur.

Alasan tidak memakai pustaka tur khusus React: proyek memakai React 19, dan pustaka tur React yang populer pernah tertinggal dukungan versi React. driver.js hanya bekerja di DOM, sehingga aman. Cek ulang versi dan lisensi saat implementasi.

Popover digambar dengan komponen sendiri (token warna `--tcd-*` dan Tailwind), bukan gaya bawaan pustaka, supaya ikut tema terang, gelap, kontras tinggi, dan ukuran huruf dari panel Aksesibilitas.

## 2. Bentuk data tur

```ts
type Tur = {
  kode: string;               // 'F-TIKET-01'
  jenis: 'sambutan' | 'fitur' | 'latihan' | 'tips';
  judul: string;              // 'Memilah tiket'
  versi: number;              // naik bila isi berubah berarti
  durasi: string;             // '1 menit'
  untuk: (ctx: KonteksTur) => boolean;   // peran, hak akses, cakupan tiket
  halaman: string | RegExp;   // '/admin/tiket'
  langkah: Langkah[];
};

type Langkah = {
  sorot?: string;             // 'tiket.tab-lewat-sla'; kosong = popover di tengah
  judul: string;
  teks: string;               // maksimal 2 kalimat
  syarat?: (ctx: KonteksTur) => boolean; // langkah dilewati bila tidak terpenuhi (mis. tanpa hak Kelola)
  halaman?: string;           // pindah halaman sebelum langkah ini
  tunggu?: { acara: string }; // langkah lanjut setelah acara terjadi (lihat bagian 4)
  hp?: 'sama' | 'lewati' | { sorot: string }; // perilaku di layar kecil
  sebelum?: 'buka-menu-admin' | 'buka-aksesibilitas' | 'tutup-dialog';
};

type KonteksTur = {
  peran: 'tamu' | 'warga' | 'admin_kawasan' | 'super_admin';
  fitur: Record<FeatureKey, 'lihat' | 'kelola'> | null; // dari auth.user.fitur
  cakupanTiket: 'unit' | 'semua' | null;
  aiAktif: boolean;
  layar: 'hp' | 'desktop';
};
```

Izin langkah memakai fungsi `allows()` yang sudah ada di `resources/js/lib/fitur.ts`, jadi tur selalu sejalan dengan menu dan tombol yang tampil. Server tetap memeriksa izin seperti biasa; tur tidak pernah membuka akses baru.

## 3. Kapan tur muncul

| Siapa | Tur sambutan | Tur fitur | Latihan kasus |
|---|---|---|---|
| Tamu (tanpa akun) | Tidak otomatis. Kartu kecil "Baru di sini? Lihat cara pakai (1 menit)" di Beranda, sekali per peramban | Ditawarkan sekali per halaman (formulir, lacak, survei, katalog, peta) | Tidak ada. Langkah kirim diganti penjelasan |
| Warga berakun | Otomatis sekali setelah pertama masuk Portal Warga | Ditawarkan sekali per halaman | Tidak ada |
| Admin dan Super Admin | Otomatis sekali setelah pertama masuk panel, sesuai persona | Ditawarkan sekali saat pertama membuka halaman fitur | Dari Pusat Panduan, dipilih sendiri |

Aturan agar tidak mengganggu:

- Hanya satu tawaran per tampilan halaman. Tidak menawarkan bila ada dialog atau sheet terbuka, atau kursor sedang di kolom isian.
- Tidak menawarkan apa pun di `/chat` bila pengunjung datang membawa pertanyaan dari Beranda (`sigap-chat-pending` di sessionStorage). Tur chat baru ditawarkan setelah balasan pertama selesai.
- Tidak menawarkan tur fitur saat ada percakapan "Menunggu petugas" lebih dari 5 menit. Petugas harus melayani dulu.
- "Nanti" menyembunyikan tawaran sampai sesi berikutnya. "Jangan tampilkan lagi" menandai tur sebagai dilewati.
- Bila `versi` tur naik, tur tidak diputar ulang otomatis. Pusat Panduan menandainya "Diperbarui".
- Esc menutup tur di langkah mana pun dan mencatat langkah terakhir. Dari Pusat Panduan, tur bisa dilanjutkan dari langkah itu.

## 4. Langkah yang menunggu aksi

Langkah tur fitur cukup "Lanjut". Latihan kasus menunggu pengguna benar-benar melakukan aksinya, misalnya menyimpan status atau mengirim tanggapan.

Cara menunggu: komponen halaman mengirim acara setelah aksi berhasil di server (bukan saat tombol diklik), misalnya:

```ts
router.post(url, data, { onSuccess: () => kabariTur('tiket.status-tersimpan') });
```

`kabariTur()` memanggil `window.dispatchEvent(new CustomEvent('cc-tur', { detail }))`. `TurProvider` mendengarkan acara itu. Dengan cara ini, langkah hanya lanjut kalau aksinya sungguh berhasil, termasuk saat validasi gagal (langkah tetap di tempat dan popover menunjuk pesan galat).

Daftar acara ditulis di masing-masing file 01 sampai 08, kolom "Lanjut saat".

## 5. Pindah halaman dan layar HP

- **Pindah halaman.** Bila langkah berikutnya punya `halaman` lain, popover menampilkan tombol "Buka halaman {nama}". Tur disimpan di sessionStorage `cc-tur-aktif`, lalu dilanjutkan setelah `router.on('navigate')`. Bila pengguna membuka halaman lain sendiri, tur dijeda dan muncul kartu "Lanjutkan panduan?".
- **Elemen belum ada.** Provider menunggu elemen sampai 3 detik (misalnya data yang dimuat tertunda). Bila tetap tidak ada, langkah ditampilkan di tengah layar tanpa sorotan, dan kejadian ini dicatat untuk perbaikan.
- **Menu samping admin di HP** tersembunyi di laci. Langkah dengan `sebelum: 'buka-menu-admin'` membuka laci lewat acara `cc-admin-menu` yang ditambahkan di `admin-layout.tsx`.
- **Panel Aksesibilitas** dibuka dengan `openAccessibilityMenu()` yang sudah ada.
- **Di bawah 640px**, popover tampil sebagai lembar bawah (bottom sheet) agar tidak menutupi elemen yang disorot.
- **Lapisan (z-index).** Header ada di z-50, tombol aksesibilitas z-95 dan z-96, peluncur TARA z-100, tautan lewati z-110, dialog z-120. Lapisan gelap tur dipasang di z-115 dan popover di z-118. Bila langkah menyorot isi dialog atau sheet, keduanya dinaikkan ke z-125 dan z-126.

## 6. Mode latihan (khusus latihan kasus admin)

Tujuan: petugas bisa mencoba alur nyata, seperti disposisi, balasan, ubah status, ambil percakapan, dan rujukan, tanpa menyentuh data warga dan tanpa mengirim apa pun keluar.

### Data

- Kolom `latihan_milik` (user id, nullable) di tabel `tickets`, `chat_conversations`, `chat_messages`, `referrals`, `surveys`, `ticket_dispositions`, `ticket_histories`, `ticket_replies`, `activity_logs`.
- Nomor tiket latihan memakai awalan `LAT-` sehingga halaman Lacak publik menolaknya.
- Satu perintah membuat paket data per kasus: `php artisan latihan:siapkan {kasus} {user}`. Perintah yang sama dipanggil dari tombol "Mulai latihan" di Pusat Panduan.

### Isolasi

- **Global scope** `TanpaLatihan` dipasang di model `Ticket`, `ChatConversation`, `Referral`, dan `Survey`. Semua kueri yang ada otomatis tidak melihat data latihan.
- Halaman admin memakai `->denganLatihanMilik($user)` hanya bila tur latihan aktif. Data latihan milik orang lain tidak pernah terlihat.
- **Kueri mentah** (`DB::table('tickets')` dan sejenisnya, misalnya di `MatrixService`, `StatsService`, peta publik) wajib ditambah `whereNull('latihan_milik')`. Daftar lokasinya dicari dengan grep saat implementasi, dan setiap lokasi dijaga tes (lihat bagian 8).

### Efek samping yang dimatikan

| Efek | Cara mematikan |
|---|---|
| Email ke pelapor (tanggapan, selesai, survei, pengingat) | Setiap Notification/Mailable memeriksa `latihan_milik` di `via()` dan mengembalikan `[]` |
| Notifikasi lonceng ke admin lain | Sama, di `via()` |
| Siaran real-time (Reverb) | Event `broadcastWhen()` mengembalikan `false` untuk data latihan |
| Panggilan AI | Percakapan latihan memakai jawaban contoh yang sudah ditulis di paket kasus, tanpa memanggil penyedia AI |
| Tautan aktivasi akun dan pemulihan sandi | Akun latihan tidak pernah dibuat. Langkah menampilkan tautan contoh yang tidak bisa dibuka |
| Statistik (Matriks, IKM, SLA, Sebaran Wilayah, Kesehatan AI) | Global scope dan filter kueri mentah |
| Log Aktivitas | Tetap dicatat, dengan kolom `latihan_milik` terisi dan label "Latihan" di halaman log |

Data latihan dihapus saat latihan selesai, dan juga oleh perintah terjadwal `latihan:bersihkan` setiap jam untuk data berumur lebih dari 24 jam.

### Pengaturan dan akun

Latihan di halaman konfigurasi (Pengaturan, Daftar Admin, Unit Kerja, Kanal, Portal) **tidak memakai data latihan**. Tur berjalan dalam mode pratinjau: isian boleh diubah untuk dicoba, tetapi tombol simpan diganti "Simpan (dinonaktifkan selama panduan)". Mengubah pengaturan sistem lewat data tiruan terlalu berisiko bocor ke perilaku asli.

## 7. Progres dan laporan

Tabel `tur_progres`:

| Kolom | Isi |
|---|---|
| `user_id` | pemilik |
| `kode` | kode tur, misal `F-TIKET-01` |
| `versi` | versi tur saat dikerjakan |
| `status` | `berjalan`, `selesai`, `dilewati` |
| `langkah` | langkah terakhir yang dilihat |
| `updated_at` | |

Ketentuan:

- Unik per `(user_id, kode)`.
- Rute `POST /tur/{kode}` dengan throttle. Shared prop `tur` (lazy) berisi peta kode ke status untuk pengguna yang masuk.
- Tamu memakai localStorage `cc-tur`, mengikuti pola kunci `cc-theme` dan `cc-a11y`.

Laporan untuk Super Admin berupa satu kartu di Pusat Panduan, "Pemakaian panduan". Isinya jumlah selesai dan dilewati per tur, dan langkah tempat orang paling sering berhenti. Hanya angka gabungan, tanpa nama. Untuk tamu tidak ada pencatatan ke server.

## 8. Pengujian

| Tes | Alat | Yang dijaga |
|---|---|---|
| Penanda elemen tidak putus | Playwright, per persona (tamu, warga, Super Admin, petugas pemilah, petugas unit, admin akses Lihat), desktop dan HP | Setiap `sorot` dari langkah yang berlaku untuk persona itu ada dan terlihat. Gagal bila ada elemen yang diganti nama atau dihapus |
| Tur berjalan sampai selesai | Playwright | Setiap tur fitur bisa diklik "Lanjut" sampai akhir tanpa galat konsol |
| Aksesibilitas | `@axe-core/playwright` (sudah terpasang) | Tidak ada pelanggaran saat popover terbuka. Fokus pindah ke popover dan Esc menutup |
| Filter izin | Vitest | `untuk()` dan `syarat()` menghasilkan daftar tur yang benar per persona |
| Nada tulisan | Vitest | Menolak teks langkah yang memuat "—", emoji, "Mari", "Yuk", lebih dari 2 kalimat, atau lebih dari 220 karakter |
| Isolasi latihan | PHPUnit | Data latihan tidak muncul di Matriks, IKM, Lacak, Peta, Sebaran Wilayah, daftar tiket petugas lain. `Notification::fake()` dan `Mail::fake()` tidak menerima apa pun. Tidak ada panggilan AI |
| Progres | PHPUnit | Simpan, lanjut, versi naik, throttle |

## 9. Aksesibilitas

- Popover memakai `role="dialog"`, `aria-labelledby` ke judul, dan `aria-describedby` ke teks. "Langkah 2 dari 6" diumumkan lewat `aria-live="polite"`.
- Fokus pindah ke popover. Tab berputar di dalam popover, ditambah elemen yang disorot bila langkah menunggu aksi. Esc menutup. Panah kiri dan kanan untuk Kembali dan Lanjut.
- Mengikuti preferensi "Hentikan animasi" (`cc-a11y.motion`) dan `prefers-reduced-motion`: tanpa animasi geser dan gulir halus.
- Mengikuti ukuran teks A, A+, A++ dan mode kontras tinggi.
- Lubang sorotan diberi garis fokus tebal, supaya tetap terlihat di mode abu-abu dan kontras tinggi.

## 10. Halaman Panduan

Halaman `/panduan` sekarang ditulis tangan dan sudah tertinggal dari aplikasi. Setelah tur jadi, halaman itu dibuat dari registry yang sama: setiap tur tampil sebagai teks langkah dengan tombol "Coba di aplikasi". Dengan begitu, isi panduan dan tur tidak pernah berbeda.

## 11. Tahap kerja

| Tahap | Isi | Perkiraan |
|---|---|---|
| 0. Fondasi | TurProvider, popover, registry, `tur_progres`, Pusat Panduan, tawaran tur, tes penanda elemen, tes nada tulisan | 4–5 hari |
| 1. Petugas harian | Tur sambutan admin per persona, tur fitur Matriks, Manajemen Tiket, Detail Tiket, Pesan Masuk, Rujukan, Input Manual | 5–6 hari |
| 2. Publik dan warga | Sambutan pengunjung (kartu tawaran), Chat TARA, Formulir, Lacak, Survei, Katalog, Peta, akun, Portal Warga, formulir internal | 4–5 hari |
| 3. Mode latihan | Kolom dan scope latihan, pematian efek samping, paket data per kasus, latihan kasus admin | 6–8 hari |
| 4. Konfigurasi dan penyempurnaan | Tur Pengetahuan, Portal, Kanal, Pengaturan, Daftar Admin, Unit Kerja, Kesehatan AI, Log, laporan pemakaian, halaman Panduan dari registry | 4–5 hari |

Setiap tahap selesai dengan UAT oleh lu sebelum lanjut, dan tidak dideploy tanpa persetujuan.
