# 04 · Admin dasar, Pusat Panduan, Matriks Rekapitulasi, Sebaran Wilayah

Bagian ini merancang tur untuk hal-hal yang dilihat setiap admin Contact Center sejak pertama masuk: model hak akses dan persona, tur sambutan (`S-ADMIN-*`), pintu masuk "Pusat Panduan" di header, halaman Matriks Rekapitulasi (`/admin/matriks`), dan Sebaran Wilayah (`/admin/kawasan`).

Semua isi diambil dari kode. Rujukan `file:baris` memakai jalur relatif terhadap `sigap/`:

| Singkatan | Berkas |
|---|---|
| `Feature.php` | `app/Modules/Access/Feature.php` |
| `FeatureAccess.php` | `app/Modules/Access/FeatureAccess.php` |
| `Level.php` | `app/Modules/Access/Level.php` |
| `UserRole.php` | `app/Enums/UserRole.php` |
| `EnsureRole.php` | `app/Http/Middleware/EnsureRole.php` |
| `HandleInertiaRequests.php` | `app/Http/Middleware/HandleInertiaRequests.php` |
| `AdminController.php` | `app/Http/Controllers/Web/AdminController.php` |
| `MasukController.php` | `app/Http/Controllers/Web/MasukController.php` |
| `UserPolicy.php` | `app/Policies/UserPolicy.php` |
| `Ticket.php` | `app/Models/Ticket.php` |
| `MatrixService.php` | `app/Services/MatrixService.php` |
| `TicketFilters.php` | `app/Support/TicketFilters.php` |
| `TicketIntake.php` | `app/Support/TicketIntake.php` |
| `SurveyQuestionnaire.php` | `app/Support/SurveyQuestionnaire.php` |
| `ChatSatisfaction.php` | `app/Support/ChatSatisfaction.php` |
| `web.php` | `routes/web.php` |
| `fitur.ts` | `resources/js/lib/fitur.ts` |
| `admin-layout.tsx` | `resources/js/layouts/admin-layout.tsx` |
| `notification-bell.tsx` | `resources/js/components/sigap/notification-bell.tsx` |
| `accessibility.tsx` | `resources/js/components/sigap/accessibility.tsx` |
| `feature-access.tsx` | `resources/js/components/sigap/feature-access.tsx` |
| `matriks.tsx` | `resources/js/pages/admin/matriks.tsx` |
| `sebaran-wilayah.tsx` | `resources/js/pages/admin/sebaran-wilayah.tsx` |
| `data-table.tsx` | `resources/js/components/sigap/data-table.tsx` |

---

## 1. Model hak akses

### 1.1 Peran

`UserRole.php:7-12` punya empat peran: `warga`, `pegawai`, `admin_kawasan`, `super_admin`. Hanya dua yang boleh masuk panel admin (`UserRole::isAdmin()`, `UserRole.php:25-28`):

| Peran | Label di kode | Label di header panel (`admin-layout.tsx:130`) |
|---|---|---|
| `super_admin` | "Super Admin" | "Super Admin" |
| `admin_kawasan` | "Admin Kawasan" | "Admin Kawasan" (dipakai untuk **semua** admin non-Super Admin, termasuk petugas unit) |

Seluruh rute `/admin/*` dibungkus `auth` + `role:admin_kawasan,super_admin` (`web.php:132`). Perilaku `EnsureRole.php`:

- Belum masuk: diarahkan ke `/masuk` (`EnsureRole.php:58-65`).
- Akun nonaktif: sesi diakhiri, kembali ke `/masuk` dengan pesan "Akun Anda dinonaktifkan. Hubungi admin Contact Center." (`EnsureRole.php:68-95`).
- Admin membuka rute khusus Super Admin di bawah `/admin`: 403 "Akses khusus petugas" (`EnsureRole.php:108-111`).
- Admin membuka area warga (`/portal-warga`): diarahkan ke `/admin` (`EnsureRole.php:113`).

Rute khusus Super Admin dan **tidak bisa dicentang** untuk admin lain: Daftar Admin (`/admin/petugas`) dan Unit Kerja (`/admin/unit-kerja`) (`web.php:220-236`). Alasannya tertulis di `Feature.php:8-10`: agar admin tidak dapat memberi dirinya akses penuh.

### 1.2 Fitur dan tingkat Lihat/Kelola

Hak akses admin non-Super Admin diatur per fitur (`Feature.php:13-28`) dengan dua tingkat (`Level.php`): `lihat` dan `kelola`. "Kelola" selalu mencakup "Lihat" (`Level.php:11-14`, `fitur.ts:22-26`). Tidak semua fitur punya dua tingkat; tingkat yang tidak punya arti dibuang (`Feature.php:63-91`, `FeatureAccess.php:153-168`).

| Kunci | Label (`Feature.php:30-49`) | Kelompok menu | Lihat | Kelola | Halaman (`Feature.php:99-117`) |
|---|---|---|---|---|---|
| `matriks` | Matriks Rekapan | kerja | "Buka dasbor rekapan" | tidak ada | `/admin/matriks` |
| `tiket` | Manajemen Tiket | kerja | "Daftar, detail, dan lampiran tiket publik" | "Balas warga, ubah status, tinjau ulang" | `/admin/tiket` |
| `disposisi` | Disposisi Tiket | kerja | tidak ada | "Disposisi, tarik, atau alihkan tiket ke unit kerja" | tidak punya halaman |
| `tiket_internal` | Tiket Internal | kerja | "Daftar dan detail tiket internal pegawai" | "Balas dan ubah status tiket internal" | `/admin/tiket-internal` |
| `pesan_masuk` | Pesan Masuk | kerja | "Baca percakapan chat" | "Balas, ambil alih, tutup, rujuk, daftarkan akun warga" | `/admin/chat` |
| `rujukan` | Rujukan | kerja | "Daftar rujukan, catatan dan pesan; tandai berhasil, alihkan, atau tutup rujukan milik sendiri" | "Tandai berhasil, alihkan, atau tutup semua rujukan; papan beban petugas" | `/admin/rujukan` |
| `input_manual` | Input Manual | kerja | tidak ada | "Catat tiket dari kanal lain" | `/admin/input-manual` |
| `pengetahuan` | Basis Pengetahuan | pengetahuan | "Daftar artikel, dokumen, dan sumber resmi" | "Tulis draf artikel, unggah dokumen, tambah dan sinkron sumber" | `/admin/pengetahuan` |
| `terbitkan_pengetahuan` | Terbitkan Pengetahuan | pengetahuan | tidak ada | "Tinjau, terbitkan, kembalikan, dan hapus artikel, dokumen, sumber" | `/admin/pengetahuan/tinjau` |
| `wilayah` | Sebaran Wilayah | pengetahuan | "Peta dan daftar kawasan (Admin Kawasan tetap bisa mengubah kawasannya sendiri)" | "Tambah, ubah, dan hapus semua kawasan" | `/admin/kawasan` |
| `kanal` | Manajemen Kanal | konfigurasi | "Daftar kanal dan riwayat sinkron" | "Tambah kanal dan sinkron integrasi" | `/admin/kanal` |
| `portal` | Katalog Portal | konfigurasi | "Daftar portal dan cek tautan" | "Tambah, ubah, dan hapus portal" | `/admin/portal` |
| `pengaturan` | Pengaturan | konfigurasi | "Lihat SLA, kategori, notifikasi, kanal publik" | "Ubah pengaturan, kanal publik, dan kategori" | `/admin/pengaturan` |
| `kesehatan_ai` | Kesehatan AI | admin | "Pantau kinerja dan anggaran AI" | tidak ada | `/admin/kesehatan-ai` |
| `log_aktivitas` | Log Aktivitas | admin | "Riwayat tindakan semua admin" | tidak ada | `/admin/log-aktivitas` |

Server memeriksa setiap permintaan lewat `Controller::requireFeature()` (403 "Anda belum diberi akses ke fitur …") atau `User::canFeature()`. Di layar, `useFeature()` (`fitur.ts:32-36`) hanya menyembunyikan menu dan tombol. Komentar di kode menegaskan: "Hanya kenyamanan tampilan: server tetap memeriksa setiap permintaan." (`fitur.ts:29-30`).

Checklist di layar (`feature-access.tsx:27-31`) berisi tiga posisi per fitur: "Tidak", "Lihat", "Kelola". Catatan di bawah checklist: "Kelola sudah mencakup Lihat. Daftar Admin dan Unit Kerja selalu khusus Super Admin, dan Panduan Layanan terbuka untuk semua petugas." (`feature-access.tsx:146`).

### 1.3 Dari mana hak akses seorang admin berasal

`FeatureAccess::source()` (`FeatureAccess.php:110-126`) menentukan sumber, berurutan:

| Urutan | Sumber | Kode | Syarat | Isi hak akses |
|---|---|---|---|---|
| 1 | `semua` | `SOURCE_ALL` | peran `super_admin` | semua fitur pada tingkat tertinggi (`FeatureAccess.php:195-203`) |
| 2 | `khusus` | `SOURCE_CUSTOM` | `users.fitur` tidak null (Super Admin memilih "Atur khusus" di Daftar Admin, `admins.tsx:364`) | checklist admin itu saja |
| 3 | `unit` | `SOURCE_UNIT` | admin punya `unit_id` dan `units.fitur` sudah diatur ("Ikuti unit kerja", `admins.tsx:363`) | checklist unit kerjanya |
| 4 | `bawaan` | `SOURCE_ROLE` | selain di atas | `ADMIN_KAWASAN_DEFAULT` (`FeatureAccess.php:25-36`) |

Akses bawaan peran (`ADMIN_KAWASAN_DEFAULT`): `matriks` Lihat, `tiket` Kelola, `pesan_masuk` Kelola, `rujukan` Lihat, `input_manual` Kelola, `pengetahuan` Kelola, `wilayah` Lihat, `kanal` Lihat, `portal` Lihat, `pengaturan` Lihat. Tidak termasuk: `disposisi`, `tiket_internal`, `terbitkan_pengetahuan`, `kesehatan_ai`, `log_aktivitas`.

Akun nonaktif tidak punya akses apa pun (`FeatureAccess.php:128-136`).

### 1.4 Cakupan tiket: semua atau unit

`FeatureAccess::ticketScope()` (`FeatureAccess.php:71-79`):

- Super Admin: selalu `semua`.
- Admin "Atur khusus": memakai `users.cakupan_tiket`.
- Selain itu: memakai `units.cakupan_tiket` dari unit kerjanya. Admin tanpa unit: `semua`.

Pilihan di layar (`feature-access.tsx:177-184`):

| Nilai | Label | Petunjuk di layar |
|---|---|---|
| `semua` | "Semua tiket" | "Untuk pemilah, mis. petugas Contact Center. Melihat tiket yang belum didisposisi." |
| `unit` | "Hanya tiket unitnya" | "Untuk bidang teknis. Hanya tiket yang didisposisikan ke unitnya atau sub-unitnya; menanggapi setelah menekan Terima." |

Penerapan di query: `Ticket::scopeVisibleTo()` (`Ticket.php:366-390`):

1. Tiket publik terlihat bila admin punya `tiket`; tiket internal bila punya `tiket_internal`. Tanpa keduanya: tidak ada tiket sama sekali (`whereRaw('1 = 0')`, `Ticket.php:379`).
2. Bila cakupan `unit`: hanya tiket dengan `unit_id` di unit sendiri + sub-unitnya (`FeatureAccess.php:88-99`). Admin bercakupan unit **tanpa unit kerja** tidak melihat tiket apa pun (`FeatureAccess.php:84-85`, `FeatureAccess.php:95`).

Semua angka di Matriks dan Sebaran Wilayah melewati scope ini lewat `AdminController::scopedTickets()` (`AdminController.php:1308-1311`).

### 1.5 Wilayah tugas Admin Kawasan

Kolom `users.region_id` masih ada (`User.php:136-139`), tetapi **tidak lagi membatasi tiket**. Komentar di `Ticket.php:369-370` dan `AdminController.php:990-994` menyebut wilayah kini berasal dari pengaduan (provinsi pilihan pelapor), bukan kawasan tugas admin (perubahan 31-10-2026). Sisa pemakaian `region_id`:

- `UserPolicy::updateRegion()` (`UserPolicy.php:30-39`): admin dengan `wilayah` Lihat boleh mengubah **kawasannya sendiri** lewat `PUT /admin/kawasan/{region}`. Tidak ada tombol di layar untuk ini (lihat Temuan).
- Prop `own_region` dikirim ke halaman Matriks (`AdminController.php:140-141`) tetapi tidak dipakai di `matriks.tsx` (lihat Temuan).

Akibatnya bagi tur: persona "Admin Kawasan" tidak boleh dijelaskan sebagai "hanya melihat kawasannya". Label "Admin Kawasan" di header hanyalah nama peran.

### 1.6 Halaman pertama setelah masuk

1. Login sukses: `redirect()->intended('/admin')` untuk admin (`MasukController.php:44-46`). Bila sebelumnya admin membuka tautan `/admin/...` saat belum masuk, ia kembali ke tautan itu.
2. `/admin` dan `/admin/matriks` sama-sama memanggil `AdminController::matriks()` (`web.php:133-134`).
3. Admin tanpa `matriks` dialihkan ke `FeatureAccess::home()` (`AdminController.php:81-88`), yaitu fitur pertama yang punya halaman dan diizinkan, menurut urutan `Feature::cases()`: Matriks, Manajemen Tiket, (Disposisi dilewati), Tiket Internal, Pesan Masuk, Rujukan, Input Manual, Basis Pengetahuan, Terbitkan Pengetahuan, Sebaran Wilayah, Manajemen Kanal, Katalog Portal, Pengaturan, Kesehatan AI, Log Aktivitas (`FeatureAccess.php:139-148`).
4. Admin tanpa fitur apa pun dialihkan ke `/admin/pengaturan` dengan pesan merah "Akun Anda belum diberi akses fitur apa pun. Hubungi Super Admin." (`AdminController.php:85-87`). Halaman Pengaturan tetap terbuka (hanya butuh peran admin, `AdminController.php:1157`) dan hanya menampilkan tab "Profil saya" (`pengaturan.tsx:34`, `pengaturan.tsx:58`).

### 1.7 Data akses yang tersedia di layar

Shared props (`HandleInertiaRequests.php:46-62`):

| Prop | Isi | Catatan untuk tur |
|---|---|---|
| `auth.user.role` | `super_admin` / `admin_kawasan` | membedakan Super Admin |
| `auth.user.fitur` | `{fitur: lihat/kelola}` hasil `FeatureAccess::grants()` | dasar menyaring tur dan langkah |
| `chat_unread` | jumlah pesan chat belum dibaca, hanya bila punya `pesan_masuk` | lencana menu "Pesan Masuk" |
| `chat_waiting` | daftar "Menunggu petugas", hanya bila punya `pesan_masuk` | daftar di sidebar |
| `rujukan_perlu` | rujukan milik admin ini yang perlu tindakan, hanya bila punya `rujukan` | lencana menu "Rujukan" |

**Yang belum ada** dan dibutuhkan tur: cakupan tiket (`semua`/`unit`), sumber akses (`khusus`/`unit`/`bawaan`), dan nama unit kerja. Cakupan saat ini hanya dikirim ke halaman Manajemen Tiket (`AdminController.php:174-175`). Usulan: tambahkan `cakupan_tiket`, `sumber_akses`, dan `unit` (nama singkat) ke `auth.user` di `HandleInertiaRequests.php:47-55`.

---

## 2. Persona

Tur memilih persona dari data di atas. Urutan penentuan penting karena satu admin bisa cocok dengan beberapa ciri.

| Kode | Persona | Ciri di data | Contoh orang | Halaman pertama | Hal pertama yang perlu dikerjakan |
|---|---|---|---|---|---|
| P1 | Super Admin | `role = super_admin` | pengelola sistem di Pusdatin | `/admin/matriks` | Periksa Daftar Admin dan Unit Kerja: setiap petugas punya unit, hak akses, dan cakupan yang benar |
| P2 | Petugas pemilah | bukan P1; cakupan `semua`; punya `tiket` Kelola dan `disposisi` Kelola | petugas Contact Center yang memilah aduan | `/admin/matriks` bila punya `matriks`, selain itu `/admin/tiket` | Buka Manajemen Tiket tab "Belum didisposisi", lalu "Menunggu petugas" di chat |
| P3 | Petugas unit | bukan P1; cakupan `unit` | staf bidang teknis (mis. direktorat infrastruktur) | `/admin/matriks` bila punya `matriks` (bawaan unit biasanya ya), selain itu `/admin/tiket` | Buka Manajemen Tiket tab "Perlu diterima", tekan "Terima" sebelum menanggapi |
| P4 | Admin Lihat saja | bukan P1-P3; tidak punya Kelola pada `tiket`, `tiket_internal`, `pesan_masuk`, `input_manual`, `disposisi`, `rujukan`; punya `matriks` atau `tiket` Lihat | kepala bidang, pimpinan, pengawas | `/admin/matriks` | Pilih periode lalu baca rekap; latihan "rekap bulanan untuk rapat" |
| P5 | Admin Kawasan bawaan | `sumber_akses = bawaan` (belum punya unit atau unit belum diatur) | admin lama sebelum hak akses per unit ada | `/admin/matriks` | Melayani chat dan Input Manual; minta Super Admin menempatkan akun di unit kerja |
| P6a | Admin tanpa akses | `fitur` kosong | akun baru yang belum diatur | `/admin/pengaturan` dengan pesan merah | Hubungi Super Admin; sementara itu lengkapi "Profil saya" |
| P6b | Admin spesialis | punya fitur tetapi tidak punya `matriks`, `tiket`, `tiket_internal`, `pesan_masuk` | pengelola Basis Pengetahuan, operator kanal, auditor log | halaman `FeatureAccess::home()`, mis. `/admin/pengetahuan` | Buka satu-satunya menu kerjanya dan ikuti tur fitur halaman itu |

Varian di dalam persona:

- **P2 tanpa disposisi**: punya `tiket` Kelola tetapi tidak `disposisi`. Langkah "disposisikan ke unit" diganti "tugaskan atau tanggapi sendiri".
- **P2 tanpa matriks**: semua langkah Matriks di tur sambutan dilewati.
- **P3 tanpa unit kerja**: cakupan `unit` tetapi `unit_id` kosong. Tidak ada tiket yang terlihat sama sekali. Tur menampilkan peringatan dan mengarahkan ke Super Admin (lihat `T-ADMIN-06`).
- **P4 bercakupan unit**: masuk P3 menurut urutan, tetapi langkah Kelola tidak ditampilkan. Tur memakai varian "P3 Lihat".
- **Layar HP** (lebar < 768 px, `md:` di `admin-layout.tsx:272-276`): sidebar disembunyikan, diganti tombol "Buka menu".
- **Sidebar diciutkan**: status disimpan di `localStorage` kunci `sigap-admin-sidebar` (`admin-layout.tsx:115`, `admin-layout.tsx:132-149`). Dalam keadaan ciut, judul kelompok dan "Menunggu petugas" tidak tampil (`admin-layout.tsx:175`, `admin-layout.tsx:197`).

Aturan penentuan (untuk mesin tur, dijalankan sekali saat halaman admin pertama dimuat):

```
jika role = super_admin                       -> P1
jika fitur kosong                             -> P6a
jika cakupan_tiket = unit                     -> P3 (varian Lihat bila tidak ada Kelola tiket)
jika sumber_akses = bawaan                    -> P5
jika ada Kelola pada fitur kerja tiket/chat   -> P2 (varian tanpa disposisi bila perlu)
jika punya matriks atau tiket Lihat           -> P4
selain itu                                    -> P6b
```

Persona dihitung ulang setiap kali hak akses berubah (Super Admin mengubah checklist). Bila persona berubah, Pusat Panduan menampilkan titik penanda baru dan tur sambutan persona baru **ditawarkan**, tidak otomatis.

### 2.1 Matriks persona × tur

Keterangan: **O** = otomatis sekali, **T** = ditawarkan saat pertama membuka halaman, **P** = hanya dari Pusat Panduan, **·** = disembunyikan (tidak relevan atau tidak punya akses).

| Tur | P1 | P2 | P3 | P4 | P5 | P6a | P6b |
|---|---|---|---|---|---|---|---|
| S-ADMIN-01 Sambutan Super Admin | O | · | · | · | · | · | · |
| S-ADMIN-02 Sambutan petugas pemilah | · | O | · | · | · | · | · |
| S-ADMIN-03 Sambutan petugas unit | · | · | O | · | · | · | · |
| S-ADMIN-04 Sambutan admin Lihat saja | · | · | · | O | · | · | · |
| S-ADMIN-05 Sambutan Admin Kawasan bawaan | · | · | · | · | O | · | · |
| S-ADMIN-06 Sambutan akun tanpa akses | · | · | · | · | · | O | · |
| S-ADMIN-07 Sambutan admin spesialis | · | · | · | · | · | · | O |
| F-ADMIN-01 Mengenal Pusat Panduan | P | P | P | P | P | P | P |
| F-ADMIN-02 Panel admin di layar HP | T (HP) | T (HP) | T (HP) | T (HP) | T (HP) | T (HP) | T (HP) |
| F-MATRIKS-01 Mengenal Matriks Rekapitulasi | T | T | T | T | T | · | · |
| F-MATRIKS-02 Menyaring dengan klik | P | P | P | P | P | · | · |
| F-MATRIKS-03 Alur, grafik, dan peta | P | P | P | P | P | · | · |
| F-MATRIKS-04 Kepuasan dan layanan chat | P | P | P | P | P | · | · |
| F-MATRIKS-05 Kinerja, SLA, dan lewat tenggat | P | P | P | P | P | · | · |
| F-MATRIKS-06 Daftar tiket di Matriks | P | P | P | P | P | · | · |
| F-WILAYAH-01 Sebaran Wilayah | T | T bila `wilayah` | T bila `wilayah` | T bila `wilayah` | T | · | T bila `wilayah` |
| L-MATRIKS-01 Rekap bulanan untuk rapat | P | P | P | P (disarankan) | P | · | · |
| L-MATRIKS-02 Kanal dengan lewat tenggat terbanyak | P | P (disarankan) | P | P | P | · | · |
| L-MATRIKS-03 Membandingkan kinerja petugas | P (disarankan) | P | P | P | P | · | · |
| L-MATRIKS-04 Rekap unit sendiri | P | · | P (disarankan) | P bila cakupan unit | · | · | · |
| L-MATRIKS-05 Memantau IKM per unsur | P | P | P | P (disarankan) | P | · | · |
| L-WILAYAH-01 Provinsi teratas sampai ke tiketnya | P | P | P | P | P | · | P bila `wilayah` |

Semua tur `F-MATRIKS-*` dan `L-MATRIKS-*` butuh `matriks` Lihat. Langkah yang membuka Manajemen Tiket butuh `tiket` Lihat; bila tidak ada, langkah itu diganti penjelasan (lihat Temuan nomor 2).

---

## 3. Tata letak panel admin (bahan tur sambutan)

Rincian elemen `admin-layout.tsx` yang akan disorot.

| Elemen | Lokasi | Perilaku |
|---|---|---|
| Logo "Contact Center" + "Panel Admin · Contact Center" | `admin-layout.tsx:154-166` | tautan ke `/admin` (beranda = Matriks atau fitur pertama) |
| Menu samping `nav aria-label="Menu admin"` | `admin-layout.tsx:169` | dikelompokkan `GROUPS` (`admin-layout.tsx:75-80`): "Kerja harian", "Pengetahuan & wilayah", "Konfigurasi", "Administrasi". Kelompok kosong tidak tampil (`admin-layout.tsx:171-172`) |
| Penyaring menu | `admin-layout.tsx:127` | item `superAdminOnly` hanya untuk Super Admin; item lain tampil bila `can(fitur)` minimal Lihat; item tanpa `fitur` selalu tampil |
| Item menu | `NAV`, `admin-layout.tsx:82-113` | "Matriks Rekapan", "Manajemen Tiket", "Pesan Masuk", "Rujukan", "Input Manual", "Tiket Internal", "Basis Pengetahuan", "Sebaran Wilayah", "Panduan Layanan" (ke `/panduan`, selalu tampil), "Manajemen Kanal", "Katalog Portal", "Pengaturan", "Daftar Admin", "Unit Kerja", "Kesehatan AI", "Log Aktivitas" |
| Lencana angka | `admin-layout.tsx:186-188`, `admin-layout.tsx:432-442` | "Pesan Masuk" = `useChatUnread()` (realtime via kanal `admin.chat`, cadangan polling 30 detik); "Rujukan" = `rujukan_perlu`. Lebih dari 99 ditulis "99+". Label pembaca layar "{n} perlu ditindaklanjuti" |
| "Menunggu petugas" | `admin-layout.tsx:197-221` | daftar percakapan menunggu petugas, paling lama di atas; tiap item ke `/admin/chat?tab=menunggu&conversation={id}`. Kosong: "Tidak ada antrean." Tidak tampil saat sidebar ciut |
| "Keluar" (bawah sidebar) | `admin-layout.tsx:226-237` | `POST /keluar` |
| "Ciutkan menu" / "Lebarkan menu" | `admin-layout.tsx:239-257` | hanya di desktop (`md:flex`); lebar 256 px ↔ 76 px; ikon saja, nama menu jadi `title` |
| Laci menu HP | `admin-layout.tsx:283-298` | `role="dialog"`, tombol "Tutup menu"; klik di luar menutup |
| Tombol "Buka menu" | `admin-layout.tsx:303-310` | hanya di HP (`md:hidden`) |
| Remah roti | `admin-layout.tsx:311-319` | "Panel Admin" > nama menu aktif |
| Tombol tema | `admin-layout.tsx:322`, `accessibility.tsx:24-45` | `aria-label="Mode gelap"`, `title` "Ganti ke mode gelap"/"Ganti ke mode terang" |
| Lonceng notifikasi | `admin-layout.tsx:323`, `notification-bell.tsx:56-165` | kanal privat `user.{id}`: "Tiket baru · #nomor", "Status berubah · #nomor", dan notifikasi umum. Panel "Notifikasi", tombol "Tandai dibaca", kosong: "Belum ada notifikasi baru." Hanya berisi kejadian selama halaman terbuka |
| Menu akun | `admin-layout.tsx:324-361` | tombol (pembaca layar "Menu akun") berisi inisial, nama, dan peran. Isi: "Masuk sebagai {nama}", "Pengaturan akun" (ke `/admin/pengaturan`), "Keluar" |
| Judul halaman, subjudul, tombol aksi | `admin-layout.tsx:367-381` | `title`, `subtitle`, `actions` dari tiap halaman |
| Pesan flash | `admin-layout.tsx:383-395` | hijau (`success`) atau merah (`error`, `role="alert"`) |

### 3.1 Usulan: tombol "Pusat Panduan" di header

Saat ini tidak ada tombol bantuan di header panel admin. Yang ada hanya menu "Panduan Layanan" di sidebar, yang membuka halaman publik `/panduan` di tab yang sama.

**Letak.** Di header kanan, sebelum tombol tema: sisipkan di `admin-layout.tsx:321-322`, di dalam `div` `ml-auto flex items-center gap-2 md:gap-3`. Urutan menjadi: Pusat Panduan, Mode gelap, Notifikasi, Menu akun.

**Tombol.**

- Ikon `CircleHelp` (lucide), ukuran dan gaya sama dengan tombol tema (`h-9 w-9 rounded-lg`, `accessibility.tsx:37`).
- `aria-label="Pusat Panduan"`, `title="Pusat Panduan"`, `aria-expanded`, `aria-controls="pusat-panduan"`.
- `data-tour="admin.pusat-panduan"`.
- Titik penanda kecil (warna `--adm-accent`, 8 px, pojok kanan atas) bila masih ada butir "Mulai di sini" yang belum selesai atau ada tur baru karena hak akses berubah. Label pembaca layar: "Pusat Panduan, {n} langkah awal belum selesai".
- Pintasan papan ketik: `Shift + /` (tanda tanya) saat fokus **tidak** di kolom isian. Tidak memakai `F1` agar tidak bentrok dengan peramban.
- Tampil di HP juga (header tidak disembunyikan di HP).

**Panel.**

- Komponen `Sheet` dari kanan, lebar 400 px di desktop, layar penuh di HP. `id="pusat-panduan"`, `role="dialog"`, judul "Pusat Panduan", deskripsi "Tur singkat dan latihan sesuai hak akses Anda." Tombol tutup "Tutup".
- `data-tour="panduan.panel"`.
- Isi dari atas ke bawah:

1. **Kepala panel.** Nama persona dalam bahasa biasa, misalnya "Anda masuk sebagai petugas unit Bidang Infrastruktur. Anda melihat tiket yang didisposisikan ke unit ini." Teks diambil dari persona, nama unit dari `auth.user.unit`.
2. **"Mulai di sini"** (`data-tour="panduan.mulai-di-sini"`). Checklist 3–5 butir khusus persona, dengan bilah kemajuan "2 dari 4 selesai". Tiap butir: ikon lingkaran (kosong) atau centang (selesai), judul, satu kalimat, tombol "Mulai" atau "Ulangi". Butir selesai otomatis bila tur terkait selesai atau aksi nyata terdeteksi (lihat tabel di bawah).
3. **"Halaman ini"** (`data-tour="panduan.tur-halaman-ini"`). Tur `F-` untuk halaman yang sedang dibuka, misalnya di `/admin/matriks` tampil F-MATRIKS-01 sampai 06. Tiap baris: judul, perkiraan durasi ("1 menit"), status ("Belum", "Selesai"), tombol "Mulai".
4. **"Semua tur"** (`data-tour="panduan.daftar-tur"`). Dikelompokkan seperti sidebar: "Kerja harian", "Pengetahuan & wilayah", "Konfigurasi", "Administrasi". Hanya tur untuk fitur yang boleh dilihat (`useFeature()`). Kelompok bisa dilipat.
5. **"Latihan kasus"** (`data-tour="panduan.latihan"`). Daftar `L-` yang relevan, label "Disarankan" untuk yang cocok dengan persona. Tiap baris menjelaskan "Memakai data latihan, tidak mengubah data asli" atau, untuk latihan Matriks yang hanya membaca, "Hanya membaca data, tidak ada yang berubah".
6. **Kaki panel.** Tautan "Ulangi tur sambutan", tautan "Panduan Layanan" (ke `/panduan`, sama dengan menu sidebar), dan sakelar "Tawarkan tur saat membuka halaman baru" (bawaan aktif). Mematikan sakelar menghentikan tawaran `F-` otomatis dan tips `T-`, tetapi tur tetap bisa dimulai dari panel.

- Pencarian: kolom "Cari tur" di bawah kepala panel, menyaring judul tur di bagian 3-5.
- Status kemajuan disimpan per pengguna di server (rancangan di `09-arsitektur-teknis.md`), bukan `localStorage`, supaya ikut saat berganti perangkat.
- Tur yang butuh fitur yang tidak dimiliki tidak tampil sama sekali (bukan dinonaktifkan), sesuai prinsip menu di `admin-layout.tsx:127`.

**Checklist "Mulai di sini" per persona.**

| Persona | Butir | Selesai kalau |
|---|---|---|
| P1 | 1. Kenali panel admin (S-ADMIN-01) | tur selesai |
| | 2. Periksa Daftar Admin dan hak aksesnya | membuka `/admin/petugas` dan membuka panel "Hak akses" satu admin |
| | 3. Periksa Unit Kerja dan cakupan tiketnya | membuka `/admin/unit-kerja` |
| | 4. Kenali Matriks Rekapitulasi (F-MATRIKS-01) | tur selesai |
| | 5. Latihan: membandingkan kinerja petugas (L-MATRIKS-03) | latihan selesai |
| P2 | 1. Kenali panel admin (S-ADMIN-02) | tur selesai |
| | 2. Buka antrean "Menunggu petugas" | membuka `/admin/chat?tab=menunggu` |
| | 3. Buka tab "Belum didisposisi" di Manajemen Tiket | membuka `/admin/tiket?status=aktif&unit=none` (varian tanpa disposisi: tab "Belum ditugaskan") |
| | 4. Latihan: kanal dengan tiket lewat tenggat terbanyak (L-MATRIKS-02) | latihan selesai |
| P3 | 1. Kenali panel admin (S-ADMIN-03) | tur selesai |
| | 2. Buka tab "Perlu diterima" | membuka `/admin/tiket?status=aktif&unit=menunggu` |
| | 3. Latihan: rekap unit sendiri (L-MATRIKS-04) | latihan selesai |
| | 4. Lengkapi "Profil saya" | membuka `/admin/pengaturan` tab "Profil saya" |
| P4 | 1. Kenali panel admin (S-ADMIN-04) | tur selesai |
| | 2. Kenali Matriks Rekapitulasi (F-MATRIKS-01) | tur selesai |
| | 3. Latihan: rekap bulanan untuk rapat (L-MATRIKS-01) | latihan selesai |
| | 4. Latihan: memantau IKM per unsur (L-MATRIKS-05) | latihan selesai |
| P5 | 1. Kenali panel admin (S-ADMIN-05) | tur selesai |
| | 2. Buka antrean "Menunggu petugas" | membuka `/admin/chat?tab=menunggu` |
| | 3. Buka Input Manual | membuka `/admin/input-manual` |
| | 4. Kenali Sebaran Wilayah (F-WILAYAH-01) | tur selesai |
| P6a | 1. Kenali panel admin (S-ADMIN-06) | tur selesai |
| | 2. Lengkapi "Profil saya" | menyimpan profil (`PUT /admin/profil`) |
| P6b | 1. Kenali panel admin (S-ADMIN-07) | tur selesai |
| | 2. Tur halaman kerja Anda | tur `F-` pertama untuk halaman `home()` selesai |

---

## 4. Tur sambutan (S-ADMIN-*)

Aturan umum semua tur sambutan:

- Muncul **sekali**, saat halaman admin pertama kali dimuat setelah masuk, untuk persona yang terdeteksi. Bila admin datang lewat `intended` ke halaman selain beranda, tur tetap berjalan di halaman itu; langkah yang menyorot elemen Matriks dilewati.
- Tombol di setiap popover: "Lewati tur", "Kembali", "Lanjut" (langkah terakhir: "Selesai").
- Menekan "Lewati tur" dianggap selesai dan tidak muncul lagi; bisa diulang dari Pusat Panduan ("Ulangi tur sambutan").
- Bila sidebar sedang ciut di desktop, langkah pertama menyorot `admin.lebarkan-menu` dan menunggu pengguna mengkliknya, karena judul kelompok dan "Menunggu petugas" tidak tampil saat ciut.
- Di HP, setiap langkah yang menyorot elemen sidebar didahului langkah `admin.buka-menu` yang menunggu pengguna menekan "Buka menu", lalu popover tampil di dalam laci. Laci ditutup otomatis di akhir tur.
- Bila elemen yang disorot tidak ada (mis. lencana 0, antrean kosong), langkah tetap tampil dengan sorotan pada wadahnya dan teks versi kosong.

### S-ADMIN-01 · Sambutan Super Admin

- **Untuk:** P1, `super_admin`. Semua fitur Kelola, cakupan `semua`.
- **Halaman:** `/admin/matriks` (beranda).
- **Muncul:** otomatis, sekali, saat pertama masuk.
- **Tujuan:** Super Admin tahu susunan menu, menu khusus Super Admin, dan bahwa tugas pertamanya adalah memeriksa hak akses petugas.
- **Butuh data:** tidak ada. Bila belum ada tiket, langkah 6 menyorot panel kosong `matriks.kosong`.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `admin.sidebar` (admin-layout.tsx:169) | Menu panel admin | Menu dikelompokkan menjadi Kerja harian, Pengetahuan & wilayah, Konfigurasi, dan Administrasi. Sebagai Super Admin, Anda melihat semua menu. | Klik "Lanjut" |
| 2 | `admin.menu-grup-admin` (admin-layout.tsx:174) | Khusus Super Admin | "Daftar Admin" dan "Unit Kerja" hanya untuk Super Admin. Di sana Anda mengatur hak akses Lihat atau Kelola dan cakupan tiket. | Klik "Lanjut" |
| 3 | `admin.antrean-menunggu` (admin-layout.tsx:198) | Warga menunggu petugas | Daftar ini berisi warga di chat yang meminta petugas, paling lama di atas. Klik nama untuk membuka percakapannya. | Klik "Lanjut" |
| 4 | `admin.notifikasi` (admin-layout.tsx:323) | Notifikasi | Lonceng menampilkan tiket baru dan perubahan status selama halaman terbuka. Klik notifikasi untuk membuka tiketnya. | Klik "Lanjut" |
| 5 | `admin.pusat-panduan` (usulan, admin-layout.tsx:321) | Pusat Panduan | Tur lain dan latihan kasus ada di sini. Daftar "Mulai di sini" mencatat yang sudah Anda selesaikan. | Klik "Lanjut" |
| 6 | `matriks.kpi` (matriks.tsx:840) | Halaman pertama Anda | Ini Matriks Rekapitulasi untuk bulan berjalan. Tur lengkap halaman ini bisa dimulai dari Pusat Panduan. | Klik "Lanjut" |
| 7 | `admin.menu-daftar-admin` (admin-layout.tsx:419) | Mulai dari sini | Periksa "Daftar Admin" dan "Unit Kerja" lebih dulu. Pastikan setiap petugas punya unit, hak akses, dan cakupan tiket yang tepat. | Klik "Selesai" atau klik menu "Daftar Admin" |

- **Varian:** HP: langkah 1-3 dan 7 didahului `admin.buka-menu`. Sidebar ciut: langkah 0 `admin.lebarkan-menu`. Antrean kosong: teks langkah 3 menjadi "Saat ini tidak ada antrean. Warga yang meminta petugas di chat akan muncul di sini." Belum ada tiket: langkah 6 menyorot `matriks.kosong` dengan teks "Belum ada tiket bulan ini. Panel ini menunjukkan tiga pintu masuk aduan."
- **Selesai kalau:** langkah 7 ditutup dengan "Selesai" atau pengguna mengklik "Daftar Admin".

### S-ADMIN-02 · Sambutan petugas pemilah

- **Untuk:** P2. Cakupan `semua`, `tiket` Kelola. Varian berdasarkan `disposisi` Kelola, `pesan_masuk`, dan `matriks`.
- **Halaman:** `/admin/matriks`, atau `/admin/tiket` bila tidak punya `matriks`.
- **Muncul:** otomatis, sekali.
- **Tujuan:** pemilah tahu di mana aduan baru datang (chat, tiket belum didisposisi) dan mana yang mendesak.
- **Butuh data:** tidak ada. Lencana dan antrean memakai teks versi kosong bila 0.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `admin.sidebar` (admin-layout.tsx:169) | Menu sesuai tugas Anda | Menu hanya menampilkan fitur yang diberikan kepada Anda. Bila ada fitur yang Anda perlukan, minta Super Admin menambahkannya. | Klik "Lanjut" |
| 2 | `admin.menu-pesan_masuk` (admin-layout.tsx:419) | Pesan Masuk | Angka di menu ini adalah pesan warga yang belum dibaca petugas. Angka diperbarui otomatis tanpa memuat ulang halaman. | Klik "Lanjut" |
| 3 | `admin.antrean-menunggu` (admin-layout.tsx:198) | Warga menunggu petugas | Warga yang meminta petugas di chat muncul di sini, paling lama di atas. Layani dari yang paling atas. | Klik "Lanjut" |
| 4 | `admin.menu-tiket` (admin-layout.tsx:419) | Semua tiket terlihat | Anda melihat semua tiket, termasuk yang belum didisposisi. Tugas Anda memilah tiket baru lalu mendisposisikannya ke unit. | Klik "Lanjut" |
| 5 | `matriks.kpi-lewat-tenggat` (matriks.tsx:850) | Yang paling mendesak | Angka merah ini adalah tiket yang belum selesai dan sudah lewat tenggat. Daftar lengkapnya ada di kartu "Perlu tindakan". | Klik "Lanjut" |
| 6 | `admin.pusat-panduan` (usulan) | Pusat Panduan | Tur lain dan latihan kasus ada di sini. Coba latihan "Kanal dengan tiket lewat tenggat terbanyak". | Klik "Lanjut" |
| 7 | `admin.menu-tiket` (admin-layout.tsx:419) | Mulai kerja | Buka "Manajemen Tiket" lalu tab "Belum didisposisi". Tiket di sana menunggu Anda pilah. | Klik "Selesai" atau klik menu |

- **Varian:** tanpa `disposisi`: teks langkah 4 "Anda melihat semua tiket. Tugaskan atau tanggapi tiket baru dari Manajemen Tiket." dan langkah 7 merujuk tab "Belum ditugaskan". Tanpa `pesan_masuk`: langkah 2-3 dilewati (antrean tidak berisi data, lihat Temuan 10). Tanpa `matriks`: langkah 5 menyorot tab "Lewat SLA" di Manajemen Tiket (`data-tour` milik bagian Manajemen Tiket). HP dan sidebar ciut seperti aturan umum.
- **Selesai kalau:** langkah 7 ditutup atau menu "Manajemen Tiket" diklik.

### S-ADMIN-03 · Sambutan petugas unit

- **Untuk:** P3. Cakupan `unit`. Varian "Lihat" bila tidak punya `tiket` Kelola.
- **Halaman:** `/admin/matriks` bila punya `matriks`, selain itu `/admin/tiket`.
- **Muncul:** otomatis, sekali.
- **Tujuan:** petugas unit paham bahwa ia hanya melihat tiket yang didisposisikan ke unitnya, dan harus menekan "Terima" sebelum menanggapi.
- **Butuh data:** nama unit (`auth.user.unit`, usulan). Bila `unit_id` kosong, tur ini diganti `T-ADMIN-06`.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `admin.menu-akun` (admin-layout.tsx:326) | Akun unit {nama unit} | Anda masuk sebagai petugas {nama unit}. Anda hanya melihat tiket yang didisposisikan ke unit ini dan sub-unitnya. | Klik "Lanjut" |
| 2 | `admin.sidebar` (admin-layout.tsx:169) | Menu sesuai unit | Menu yang tampil mengikuti hak akses unit Anda. Kebutuhan fitur lain disampaikan ke Super Admin. | Klik "Lanjut" |
| 3 | `matriks.kpi` (matriks.tsx:840) | Rekap unit Anda | Angka di halaman ini hanya menghitung tiket unit Anda. Tiket yang belum didisposisi tidak ikut. | Klik "Lanjut" |
| 4 | `matriks.layanan-chat` (matriks.tsx:1375) | Data seluruh layanan | Kartu "Layanan chat TARA" dan IKM per tahun berisi data seluruh Contact Center, bukan hanya unit Anda. | Klik "Lanjut" |
| 5 | `admin.menu-tiket` (admin-layout.tsx:419) | Tiket baru untuk unit | Tiket dari pemilah masuk ke tab "Perlu diterima". Tekan "Terima" dulu, baru Anda bisa menanggapi pelapor. | Klik "Lanjut" |
| 6 | `admin.notifikasi` (admin-layout.tsx:323) | Notifikasi | Tiket baru dan perubahan status muncul di lonceng selama halaman terbuka. | Klik "Lanjut" |
| 7 | `admin.pusat-panduan` (usulan) | Pusat Panduan | Coba latihan "Rekap unit sendiri" untuk membaca angka unit Anda. | Klik "Selesai" |

- **Varian:** P3 Lihat: teks langkah 5 "Tiket untuk unit Anda ada di Manajemen Tiket. Akun Anda hanya untuk melihat, jadi tombol tanggapan tidak tampil." Tanpa `matriks`: langkah 3-4 dilewati. Langkah 4 dihapus setelah Temuan 1 diperbaiki (kartu ikut cakupan unit).
- **Selesai kalau:** langkah 7 ditutup.

### S-ADMIN-04 · Sambutan admin Lihat saja

- **Untuk:** P4. `matriks` Lihat dan/atau `tiket` Lihat, tanpa Kelola pada fitur kerja.
- **Halaman:** `/admin/matriks`.
- **Muncul:** otomatis, sekali.
- **Tujuan:** pimpinan tahu cara memilih periode, membaca rekap, dan mencetak.
- **Butuh data:** tidak ada.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `admin.sidebar` (admin-layout.tsx:169) | Akun untuk memantau | Akun Anda untuk melihat dan memantau. Tombol yang mengubah data tidak ditampilkan. | Klik "Lanjut" |
| 2 | `matriks.periode` (matriks.tsx:404) | Pilih periode | Pilih bulan yang ingin direkap. "Semua waktu" menampilkan seluruh data sejak tiket pertama. | Klik "Lanjut" |
| 3 | `matriks.kpi` (matriks.tsx:840) | Angka utama | Enam angka ini merangkum laporan masuk, pelapor, tiket berjalan, lewat tenggat, ketepatan SLA, dan lama penyelesaian. | Klik "Lanjut" |
| 4 | `matriks.tabel-rekap` (matriks.tsx:892) | Rekap per kanal | Tabel ini memecah tiket per kanal, kategori, provinsi, atau petugas. Klik nama baris untuk menyaring seluruh halaman. | Klik "Lanjut" |
| 5 | `matriks.print` (matriks.tsx:438) | Cetak untuk rapat | Tombol "Print" mencetak halaman ini tanpa menu samping. Pilih "Simpan sebagai PDF" di jendela cetak bila perlu berkas. | Klik "Lanjut" |
| 6 | `admin.pusat-panduan` (usulan) | Latihan rekap bulanan | Latihan "Rekap bulanan untuk rapat" memandu Anda dari memilih bulan sampai mencetak. | Klik "Selesai" |

- **Varian:** tanpa `matriks` (hanya `tiket` Lihat): langkah 2-5 dilewati, langkah tambahan menyorot `admin.menu-tiket` dengan teks "Daftar tiket bisa Anda buka dan baca. Tanggapan ke warga dilakukan petugas dengan akses Kelola."
- **Selesai kalau:** langkah 6 ditutup.

### S-ADMIN-05 · Sambutan Admin Kawasan bawaan

- **Untuk:** P5. Akses bawaan peran (`FeatureAccess.php:25-36`), cakupan `semua`.
- **Halaman:** `/admin/matriks`.
- **Muncul:** otomatis, sekali.
- **Tujuan:** admin tahu menu kerjanya (chat, Input Manual, tiket) dan bahwa aksesnya masih bawaan.
- **Butuh data:** tidak ada.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `admin.sidebar` (admin-layout.tsx:169) | Menu Anda | Akun Anda memakai akses bawaan Admin Kawasan. Super Admin bisa menyesuaikannya lewat Unit Kerja. | Klik "Lanjut" |
| 2 | `admin.menu-pesan_masuk` (admin-layout.tsx:419) | Pesan Masuk | Angka di menu ini adalah pesan warga yang belum dibaca petugas. Anda bisa membalas dan mengambil alih percakapan. | Klik "Lanjut" |
| 3 | `admin.antrean-menunggu` (admin-layout.tsx:198) | Warga menunggu petugas | Warga yang meminta petugas di chat muncul di sini. Layani dari yang paling atas. | Klik "Lanjut" |
| 4 | `admin.menu-input_manual` (admin-layout.tsx:419) | Input Manual | Aduan dari telepon, surat, media sosial, atau tatap muka dicatat di sini supaya menjadi tiket. | Klik "Lanjut" |
| 5 | `admin.menu-wilayah` (admin-layout.tsx:419) | Sebaran Wilayah | Daftar provinsi asal pengaduan ada di sini. Klik provinsi untuk melihat tiketnya. | Klik "Lanjut" |
| 6 | `admin.pusat-panduan` (usulan) | Pusat Panduan | Tur lain dan latihan kasus ada di sini. | Klik "Selesai" |

- **Varian:** HP dan sidebar ciut seperti aturan umum.
- **Selesai kalau:** langkah 6 ditutup.

### S-ADMIN-06 · Sambutan akun tanpa akses

- **Untuk:** P6a. `fitur` kosong.
- **Halaman:** `/admin/pengaturan` (hasil pengalihan, `AdminController.php:85-87`).
- **Muncul:** otomatis, sekali. Tur ini sengaja hanya 4 langkah karena tidak ada fitur untuk dikenalkan.
- **Tujuan:** pengguna tidak bingung dengan pesan merah dan tahu harus menghubungi Super Admin.
- **Butuh data:** pesan flash `error` di halaman.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `admin.pesan-flash` (admin-layout.tsx:384) | Akses belum diberikan | Akun Anda sudah aktif, tetapi belum punya akses fitur. Hubungi Super Admin agar diberi akses sesuai tugas. | Klik "Lanjut" |
| 2 | `pengaturan.tab-profil` (bagian Pengaturan) | Profil saya | Sambil menunggu, periksa nama dan ganti kata sandi Anda di "Profil saya". | Klik "Lanjut" |
| 3 | `admin.menu-panduan-layanan` (admin-layout.tsx:419) | Panduan Layanan | Halaman ini menjelaskan layanan Contact Center dan selalu bisa Anda buka. | Klik "Lanjut" |
| 4 | `admin.menu-akun` (admin-layout.tsx:326) | Keluar | Menu akun berisi "Pengaturan akun" dan "Keluar". Setelah akses diberikan, masuk ulang atau muat ulang halaman. | Klik "Selesai" |

- **Varian:** HP: langkah 3 didahului `admin.buka-menu`.
- **Selesai kalau:** langkah 4 ditutup. Saat hak akses kemudian diberikan, persona berubah dan sambutan persona baru ditawarkan.

### S-ADMIN-07 · Sambutan admin spesialis

- **Untuk:** P6b. Punya fitur, tetapi bukan fitur tiket atau chat.
- **Halaman:** hasil `FeatureAccess::home()`, misalnya `/admin/pengetahuan`.
- **Muncul:** otomatis, sekali.
- **Tujuan:** admin tahu menu kerjanya dan di mana tur halaman itu.
- **Butuh data:** tidak ada.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `admin.sidebar` (admin-layout.tsx:169) | Menu Anda | Menu hanya menampilkan fitur yang diberikan kepada Anda. | Klik "Lanjut" |
| 2 | `admin.judul-halaman` (admin-layout.tsx:371) | Halaman kerja Anda | Ini halaman pertama yang bisa Anda buka. Klik logo Contact Center kapan saja untuk kembali ke sini. | Klik "Lanjut" |
| 3 | `admin.tema` (admin-layout.tsx:322) | Mode gelap | Tombol ini mengganti tampilan terang dan gelap. | Klik "Lanjut" |
| 4 | `admin.menu-akun` (admin-layout.tsx:326) | Akun Anda | "Pengaturan akun" untuk mengganti nama dan kata sandi. "Keluar" untuk mengakhiri sesi. | Klik "Lanjut" |
| 5 | `admin.pusat-panduan` (usulan) | Tur halaman ini | Tur langkah demi langkah untuk halaman ini ada di Pusat Panduan, bagian "Halaman ini". | Klik "Selesai" |

- **Varian:** hanya `terbitkan_pengetahuan`: halaman pertama `/admin/pengetahuan/tinjau` tidak punya menu sidebar (Temuan 12). Langkah 2 diganti teks "Halaman ini tidak punya menu sendiri. Klik logo Contact Center untuk kembali ke sini."
- **Selesai kalau:** langkah 5 ditutup.

### F-ADMIN-01 · Mengenal Pusat Panduan

- **Untuk:** semua admin.
- **Halaman:** semua halaman `/admin/*`.
- **Muncul:** dari Pusat Panduan; juga ditawarkan sekali saat pengguna pertama kali membuka panel itu sendiri.
- **Tujuan:** pengguna tahu cara memulai, mengulang, dan mematikan tawaran tur.
- **Butuh data:** tidak ada.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `panduan.mulai-di-sini` | Mulai di sini | Daftar ini disusun sesuai tugas Anda. Centang muncul otomatis setelah langkahnya selesai. | Klik "Lanjut" |
| 2 | `panduan.tur-halaman-ini` | Tur halaman ini | Tur untuk halaman yang sedang Anda buka. Bisa diulang kapan saja. | Klik "Lanjut" |
| 3 | `panduan.daftar-tur` | Semua tur | Tur dikelompokkan seperti menu samping. Hanya tur untuk fitur Anda yang tampil. | Klik "Lanjut" |
| 4 | `panduan.latihan` | Latihan kasus | Latihan memakai data latihan atau hanya membaca data. Tidak ada data asli yang berubah. | Klik "Lanjut" |
| 5 | `panduan.sakelar-tawaran` | Tawaran tur | Matikan sakelar ini bila Anda tidak ingin ditawari tur saat membuka halaman baru. | Klik "Selesai" |

- **Varian:** HP: panel layar penuh, sorotan tetap sama.
- **Selesai kalau:** langkah 5 ditutup.

### F-ADMIN-02 · Panel admin di layar HP

- **Untuk:** semua admin, layar < 768 px.
- **Halaman:** halaman admin pertama yang dibuka dari HP.
- **Muncul:** ditawarkan sekali saat pertama membuka panel dari HP, setelah tur sambutan (bila tur sambutan sudah selesai di desktop).
- **Tujuan:** pengguna HP menemukan menu dan antrean.
- **Butuh data:** tidak ada.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `admin.buka-menu` (admin-layout.tsx:303) | Buka menu | Di HP, menu ada di balik tombol ini. Ketuk untuk membukanya. | Pengguna mengetuk "Buka menu" |
| 2 | `admin.sidebar` (dalam laci, admin-layout.tsx:295) | Menu Anda | Menu dan antrean "Menunggu petugas" ada di sini. Ketuk menu untuk pindah halaman. | Klik "Lanjut" |
| 3 | `admin.tutup-menu` (admin-layout.tsx:287) | Tutup menu | Ketuk tanda silang atau area gelap untuk menutup menu. | Pengguna menutup laci |
| 4 | `admin.pusat-panduan` (usulan) | Pusat Panduan | Tur dan latihan tetap bisa dibuka dari HP lewat tombol ini. | Klik "Selesai" |

- **Varian:** tidak ada.
- **Selesai kalau:** langkah 4 ditutup.

---

## 5. Matriks Rekapitulasi `/admin/matriks`

### 5.1 Siapa yang bisa membuka dan apa yang dihitung

- **Akses:** `matriks` Lihat (tingkat satu-satunya). Tanpa itu, admin dialihkan ke `home()` (`AdminController.php:81-88`).
- **Cakupan:** semua query memakai `scopedTickets()` → `Ticket::scopeVisibleTo()`. Akibatnya:
  - Super Admin dan admin cakupan `semua`: semua tiket.
  - Admin cakupan `unit`: hanya tiket yang didisposisikan ke unitnya dan sub-unitnya. Tiket yang belum didisposisi tidak dihitung.
  - Admin dengan `tiket` saja: hanya tiket publik. Dengan `tiket_internal` saja: hanya tiket internal. Dengan keduanya: semua.
  - Admin dengan `matriks` tetapi tanpa `tiket` dan `tiket_internal`: semua angka tiket 0 (Temuan 3).
- **Periode:** parameter `periode` (`YYYY-MM` atau `semua`), bawaan bulan berjalan (`TicketFilters.php:32-41`, `AdminController.php:91`). Periode menyaring tiket berdasarkan `created_at` di antara awal dan akhir bulan (`TicketFilters.php:48-57`, `MatrixService.php:66`).
- **Dua query terpisah** di `AdminController::matriks()`:
  - **Rekap** (`AdminController.php:107-116`): cakupan + saringan klik `provinsi`, `kanal`, `category_id`, `petugas` (dan `region_id` lama). Periode diterapkan di `MatrixService`. `status`, `impact`, `q`, `ews` **tidak** memengaruhi rekap.
  - **Daftar tiket** (`AdminController.php:96-104`): cakupan + periode + semua saringan `TicketFilters::apply()`, termasuk `status`, `impact`, `q`, `ews`. 10 baris per halaman bawaan, maksimum 100.

### 5.2 Bagian halaman dari atas ke bawah

| Urutan | Bagian | Lokasi | Isi dan perilaku |
|---|---|---|---|
| 1 | Judul | `matriks.tsx:400-401` | "Matriks Rekapitulasi". Subjudul "Rekap pengaduan per periode. Klik nama kanal, kategori, provinsi, atau petugas untuk menyaring seluruh halaman." |
| 2 | Pemilih periode | `matriks.tsx:404-420` | daftar bulan dari bulan berjalan mundur sampai bulan tiket pertama dalam cakupan, maksimal 24 bulan (`MatrixService.php:123-141`), ditambah "Semua waktu". Label pembaca layar "Periode: {label}" |
| 3 | Pemilih provinsi | `matriks.tsx:421-437` | "Semua provinsi" + daftar provinsi (`PROVINCE_OPTIONS`). Mengubah provinsi juga mengosongkan `region_id` |
| 4 | Tombol "Print" | `matriks.tsx:438-440` | `window.print()`. Saat cetak: sidebar, header, tombol aksi, bilah "Disaring", sakelar tampilan, sumbu disembunyikan (`print:hidden`); muncul baris "Periode: {label} · Provinsi: {provinsi}" (`matriks.tsx:445-447`); tabel matriks selalu dicetak walau tampilan Grafik (`matriks.tsx:962`); daftar tiket mulai di halaman baru (`matriks.tsx:558`) |
| 5 | Bilah "Disaring:" | `matriks.tsx:449-471` | muncul bila ada saringan klik (`kanal`, `category_id`, `provinsi`, `petugas`, `matriks.tsx:243`, `matriks.tsx:316`). Tiap chip ("Kanal: …", "Kategori: …", "Provinsi: …", "Petugas: …", label dari `TicketFilters.php:139-185`) bisa diklik untuk melepas. "Lepas semua" mengosongkan kelimanya |
| 6 | Baris KPI | `matriks.tsx:473-480`, `matriks.tsx:819-868` | enam kartu, lihat 5.3 |
| 7 | Kartu matriks | `matriks.tsx:482-489`, `matriks.tsx:870-1097` | eyebrow "Matriks rekapitulasi", judul sesuai sumbu, sakelar "Tabel"/"Grafik", tab sumbu, lihat 5.4 |
| 8 | Kartu alur | `matriks.tsx:491-496`, `matriks.tsx:641-777` | eyebrow "Alur penanganan tiket", lihat 5.5 |
| 9 | Grafik tren, komposisi status, dampak | `matriks.tsx:498-523` | hanya bila ada tiket, lihat 5.6 |
| 10 | Peta provinsi | `matriks.tsx:525-531`, `matriks.tsx:1483-1553` | lihat 5.7 |
| 11 | Kartu IKM | `matriks.tsx:533`, `matriks.tsx:1226-1327` | lihat 5.8 |
| 12 | Layanan chat TARA dan Kinerja petugas | `matriks.tsx:535-538` | lihat 5.9 dan 5.10. Kinerja petugas hanya bila ada tiket |
| 13 | Panel kosong, atau kartu SLA dan "Perlu tindakan" | `matriks.tsx:540-555` | lihat 5.11 dan 5.12 |
| 14 | Daftar tiket | `matriks.tsx:557-617` | lihat 5.13 |

### 5.3 Arti angka di baris KPI

Semua angka dihitung dari tiket dalam cakupan + saringan klik + periode, dengan agregat SQL di `MatrixService::aggregate()` (`MatrixService.php:151-176`). "Status terbuka" = `baru`, `verifikasi`, `diproses` (`TicketFilters.php:194-197`).

| Kartu (label persis) | Angka | Cara hitung | Keterangan kecil di kartu |
|---|---|---|---|
| "Laporan masuk" | `rekap.total` | `COUNT(*)` tiket yang `created_at` di periode | "Sesuai saringan" bila ada chip, selain itu "Dari semua kanal" |
| "Jumlah pelapor" | `rekap.pelapor` | `COUNT(DISTINCT kunci)`, kunci = akun pelapor (`reporter_id`), bila kosong hash NIK, bila kosong surel (huruf kecil), bila kosong telepon, bila semua kosong nomor tiket (dihitung satu orang per tiket) (`MatrixService.php:41-45`) | "Satu orang dihitung sekali" |
| "Tiket berjalan" | `kpi.berjalan` | jumlah status `baru` + `verifikasi` + `diproses` (`MatrixService.php:86`) | "Menunggu {n} · Diverifikasi {n} · Diproses {n}" |
| "Lewat tenggat" | `kpi.ews` | status terbuka, `sla_due_at` tidak kosong dan sudah lewat dari sekarang (`MatrixService.php:160`) | "Belum selesai dan lewat tenggat"; bila periode bukan "Semua waktu" dan ada tiket lewat tenggat yang masuk di bulan lain: "+{n} dari periode lain" (`ews_luar_periode`, `MatrixService.php:89`, `matriks.tsx:834-837`) |
| "Selesai tepat waktu" | `kpi.sla_pct` % | `met / finished × 100`, satu desimal. `finished` = status `selesai` dengan `sla_due_at` terisi; `met` = yang `resolved_at <= sla_due_at` (`MatrixService.php:161-162`, `MatrixService.php:197`). Tiket selesai tanpa tenggat tidak dihitung | satuan "{tepat} dari {selesai}", atau "belum ada yang selesai" bila `finished = 0` (ditampilkan "—", bukan 100%) |
| "Lama penyelesaian" | `kpi.penyelesaian_hari` | rata-rata `resolved_at - created_at` (jam) untuk tiket `selesai`, dibagi 24, satu desimal (`MatrixService.php:72-73`, `MatrixService.php:94`). **Hari kalender**, bukan hari kerja | "Rata-rata, hari kalender", atau "Rata-rata. Respons pertama {n} jam" bila ada data `responded_at` (`kpi.respons_jam`, rata-rata `responded_at - created_at`, `app/Services/StatsService.php:172-175`) |

Hal yang perlu dijelaskan tur karena sering disalahpahami:

- Jumlah "Pelapor" per baris matriks bisa berjumlah lebih besar dari baris "Total", karena satu orang yang melapor di dua kategori dihitung sekali di Total tetapi muncul di dua baris.
- Orang yang sama bisa terhitung dua kali bila sekali melapor dengan akun dan sekali tanpa akun dengan surel berbeda.
- "Lewat tenggat" hanya menghitung tiket yang **masuk** di periode itu. Tiket bulan lalu yang masih terlambat muncul sebagai "+{n} dari periode lain".
- Tenggat SLA dihitung dalam hari kerja (catatan di kartu target SLA, `matriks.tsx:1184-1187`), sedangkan "Lama penyelesaian" dalam hari kalender.

### 5.4 Kartu matriks: tabel, grafik, sumbu, dan klik

- **Sakelar tampilan** "Tabel" / "Grafik" (`matriks.tsx:896-921`): status lokal di layar, tidak masuk URL, kembali ke "Tabel" saat halaman dimuat ulang. Grafik = `StackedBarChart` per status (`matriks.tsx:947-960`).
- **Tab sumbu** (`matriks.tsx:922-942`, `matriks.tsx:235-240`): "Kanal layanan" (bawaan), "Kategori", "Provinsi", "Petugas". Mengganti sumbu memuat ulang data dengan `sumbu` di URL.
- **Kolom tabel**: nama baris, "Pelapor", "Laporan", "Menunggu", "Diverifikasi", "Diproses", "Selesai", "Ditolak", "Lewat tenggat", "SLA" (`matriks.tsx:964-987`). Baris kaki "Total".
- **Isi baris per sumbu** (`MatrixService.php:388-461`):
  - Kanal: selalu enam kanal utama ("Formulir web", "Chat TARA → petugas", "Media sosial (IG, X, FB, TikTok)", "Call center", "Tatap muka", "Surat"), ditambah "Formulir internal pegawai", "Kanal terhubung", "Lainnya" bila ada datanya (`TicketIntake.php:36-49`). Baris "Formulir internal pegawai" tidak bisa diklik (`MatrixService.php:439-440`).
  - Kategori: semua kategori aktif + kategori nonaktif yang punya tiket, urut id; "Tanpa kategori" tidak bisa diklik.
  - Provinsi: urut terbanyak; "Internal / tanpa provinsi" tidak bisa diklik.
  - Petugas: urut terbanyak; "Belum ditugaskan" bisa diklik (`petugas=none`).
- **Klik nama baris** (`matriks.tsx:1011-1020`, `matriks.tsx:318-324`): memasang saringan ke seluruh halaman (rekap + daftar tiket). Baris terpilih berlatar biru muda dengan tanda silang; klik lagi untuk melepas. `title` tombol: "Saring dashboard: {label}" atau "Lepas saringan".
- **Klik angka sel** (`matriks.tsx:1029-1039`, `matriks.tsx:1099-1125`): membuka **Manajemen Tiket** (`/admin/tiket`) dengan saringan baris + status + provinsi + periode. Sel bernilai 0 tidak bisa diklik. Warna sel makin pekat bila angkanya makin besar dibanding baris lain di kolom yang sama.
- **Kolom "Lewat tenggat"**: lencana merah bila > 0, selain itu "—".
- **Kolom "SLA"**: bilah hijau (≥ 85%), kuning (≥ 60%), merah (< 60%), abu-abu bila belum ada (`matriks.tsx:291-296`).
- **Catatan bawah** (`matriks.tsx:1087-1094`): tabel: "Klik nama {sumbu} untuk menyaring seluruh halaman. Klik angka untuk membuka daftar tiketnya. SLA: selesai sebelum tenggat." Grafik: "Klik nama {sumbu} untuk membuka tiketnya."
- **Kosong**: "Belum ada tiket pada periode ini." di dalam tabel (`matriks.tsx:989-995`).

### 5.5 Kartu alur penanganan (FlowCard)

- Judul: "{n} tiket bulan ini" / "{n} tiket pada {bulan}" / "{n} tiket sepanjang waktu", atau "Belum ada tiket pada {bulan}" / "Belum ada tiket tercatat" (`matriks.tsx:653-659`).
- Petunjuk "Klik tahap untuk menyaring tabel di bawah" (`matriks.tsx:666-668`).
- **"Pintu masuk"** (`matriks.tsx:673-691`): tiga pintu dari `TicketIntake::PINTU`: "Formulir web" (kanal web, internal, kanal terhubung), "Input manual petugas" (medsos, call center, tatap muka, surat, lainnya), "Chat TARA → petugas" (`TicketIntake.php:29-61`).
- **Tahap terbuka** "Menunggu" ("Belum diverifikasi"), "Diverifikasi" ("Data & lokasi dicek"), "Diproses" ("Didisposisikan ke petugas") (`matriks.tsx:229-233`): angka per status + lencana "{n} lewat tenggat" bila ada.
- **Tahap akhir** "Selesai" (catatan "{n} tepat waktu") dan "Ditolak" (catatan "Di luar kewenangan").
- Klik tahap: menambah `status` ke URL dan melompat ke `#daftar-tiket`. **Hanya daftar tiket yang tersaring**; rekap tetap. Tahap aktif diberi cincin warna.
- **"Ditangani tanpa tiket"** (`matriks.tsx:757-774`, `MatrixService.php:254-285`): "Dijawab TARA (sumber resmi): {n} percakapan" (percakapan tanpa tiket yang punya jawaban AI jenis `jawaban`), "Dirujuk ke portal: {n} · {n} berhasil" (tautan ke `/admin/rujukan`), "Diarahkan ke PPID: {n} percakapan". Angka ini **tidak** ikut cakupan unit maupun saringan klik; hanya periode.

### 5.6 Tren, komposisi status, dan dampak

Hanya tampil bila `rekap.total > 0` (`matriks.tsx:498`).

- **"Masuk dan selesai per hari/bulan"** (`matriks.tsx:500-505`, `MatrixService.php:599-637`): periode satu bulan = per hari sampai hari ini; "Semua waktu" = per bulan sejak tiket pertama, maksimal 24 bulan. "Masuk" dari `created_at`, "Selesai" dari `resolved_at` di rentang itu, **termasuk tiket yang masuk sebelum periode**. Karena itu jumlah "selesai" di tren bisa berbeda dari tahap "Selesai".
- **"Komposisi status"** (`matriks.tsx:506-520`): donat lima status, angka tengah "tiket". Klik irisan = sama seperti klik tahap (menyaring daftar tiket).
- **"Tingkat dampak aduan"** (`matriks.tsx:1200-1212`): pai per dampak Kritis, Tinggi, Sedang, Rendah.

### 5.7 Peta provinsi

- Eyebrow "Peta wilayah", judul "Sebaran per provinsi", label periode di kanan (`matriks.tsx:1500-1502`).
- "Klik provinsi untuk menyaring halaman." Klik provinsi memasang `provinsi` (sama dengan pemilih provinsi); klik lagi kembali ke nasional. Tombol "Nasional" melepas.
- Tooltip: "Total pengaduan", "Sedang berjalan", "Selesai", "Lewat tenggat SLA", "Selesai tepat SLA", "Lokasi teratas:" (maks. 4, dari teks bebas `tickets.location`), atau "Pelapor belum menulis lokasi." (`matriks.tsx:1524-1549`).
- Tiket tanpa provinsi tidak tampil di peta (`matriks.tsx:1496`).

### 5.8 Kartu IKM

- Eyebrow "Survei kepuasan masyarakat", judul "Indeks Kepuasan Masyarakat (IKM)", keterangan "9 unsur SKM sesuai Permenpan RB No. 14 Tahun 2017, skala 1 sampai 4." (`matriks.tsx:1229-1230`).
- **Gauge "IKM {periode}"**: rata-rata `skm_index` (skala 25-100) dari survei versi kuesioner terkini (`VERSION = 3`) yang tiketnya ada di cakupan + saringan klik + periode (berdasarkan tanggal tiket masuk) (`MatrixService.php:648-669`). Keterangan "Mutu {huruf} ({mutu}) · {responden} dari {selesai} tiket selesai", atau "Belum ada survei".
- **Mutu** (`SurveyQuestionnaire.php:159-164`, `matriks.tsx:1215-1220`): A 88,31-100 "Sangat baik"; B 76,61-88,30 "Baik"; C 65,00-76,60 "Kurang baik"; D 25,00-64,99 "Tidak baik".
- **"IKM tahun {tahun}"**: tahun berjalan dan tahun sebelumnya (bila ada datanya), dari **seluruh** survei tiket publik menurut tanggal survei (`SurveyQuestionnaire.php:201-233`). **Tidak** ikut cakupan unit, saringan, maupun periode (Temuan 1).
- **"Nilai per unsur · {periode}"**: U1 "Persyaratan", U2 "Sistem, mekanisme, dan prosedur", U3 "Waktu penyelesaian", U4 "Biaya/tarif", U5 "Produk spesifikasi jenis pelayanan", U6 "Kompetensi pelaksana", U7 "Perilaku pelaksana", U8 "Penanganan pengaduan, saran, dan masukan", U9 "Sarana dan prasarana". Rata-rata 1-4; di bawah 2,6 diwarnai merah (`matriks.tsx:1288`, `matriks.tsx:1296`). Kosong: "Belum ada survei pada periode ini."
- **"Kepuasan chat tanpa tiket (di luar IKM)"**: persen penilaian chat 3-4 dari skala 1-4, hanya periode (`ChatSatisfaction.php:50-69`). Tidak ikut cakupan unit.
- "{n} survei dengan kuesioner lama tidak ikut dihitung." bila ada survei versi lama.

### 5.9 Kartu "Layanan chat TARA"

- Eyebrow "Layanan Contact Center", tautan "Buka Pesan Masuk" (`matriks.tsx:1376-1379`). Keterangan "Hasil akhir percakapan warga · {periode}. Tidak ikut saringan di atas."
- Corong (`MatrixService.php:296-341`): "Semua percakapan" dibagi habis menjadi "Selesai oleh TARA", "Ditangani petugas", "Tanpa jawaban / ditinggalkan". "Ditangani petugas" dipecah: "Jadi tiket", "Dirujuk ke portal", "Diarahkan ke LAPOR! / Inspektorat", "Dijawab petugas", "Masih ditangani", "Tidak selesai / diakhiri warga".
- Kalimat bawah: "TARA mengarahkan {n} pertanyaan kebijakan ke PPID." dan "Rujukan portal: {n} dibuat, {n} berhasil."
- Angka **seluruh** Contact Center pada periode itu, tidak ikut cakupan unit (Temuan 1). Tautan "Buka Pesan Masuk" tampil juga untuk admin tanpa `pesan_masuk` (Temuan 2).

### 5.10 Kartu "Kinerja petugas"

- Eyebrow "Kinerja petugas", judul "Tiket per petugas", keterangan "Status tiket yang ditangani tiap petugas. Klik nama untuk membuka tiketnya." (`matriks.tsx:1424-1425`).
- Grafik batang bertumpuk per petugas (`assignee_id`) (`MatrixService.php:350-383`): "Selesai tepat waktu" (termasuk tiket selesai tanpa tenggat), "Selesai terlambat", "Berjalan" (terbuka, belum lewat tenggat), "Lewat tenggat", "Ditolak". Urut terbanyak; "Belum ditugaskan" paling bawah.
- Tabel ringkas: "Petugas", "Tiket", "Selesai tepat SLA" (persen dari tiket selesai **bertenggat**), "Rata-rata respons" (jam, `responded_at - created_at`).
- 8 petugas teratas; tombol "Tampilkan semua {n} petugas" / "Tampilkan 8 teratas".
- Klik nama di grafik: membuka Manajemen Tiket dengan `petugas={id}` (bukan saringan halaman). Untuk menyaring Matriks per petugas, pakai sumbu "Petugas" di kartu matriks.

### 5.11 Kartu SLA per dampak

Hanya bila ada tiket.

- **"Target SLA per tingkat dampak"** (`matriks.tsx:1138-1190`, `MatrixService.php:466-488`): kolom "Dampak", "Target", "Tiket", "Berjalan", "Lewat", "Tepat waktu" ({tepat}/{selesai}, hijau bila semua tepat). Target dari `TicketImpact`: Kritis "Respons 1×24 jam · selesai 3 hari kerja"; Tinggi "Respons 3×24 jam · selesai 7 hari kerja"; Sedang dan Rendah "Respons 5 hari · selesai 14 hari kerja". Catatan: "Tenggat dihitung dalam hari kerja (Sabtu–Minggu dilewati); kategori dengan SLA khusus memakai yang lebih ketat."
- **"Ketepatan waktu tiap tingkat dampak"** (`matriks.tsx:1329-1356`): kolom bertumpuk "Selesai tepat waktu", "Selesai terlambat", "Berjalan, masih aman", "Berjalan, lewat SLA".

### 5.12 Kartu "Perlu tindakan" dan panel kosong

- **"Perlu tindakan — {n} tiket melewati tenggat SLA"** (`matriks.tsx:1555-1653`): maksimal 8 tiket terbuka dengan tenggat paling lama terlewati (`MatrixService.php:672-696`). Kolom "Tiket" (nomor, tautan ke detail), "Kategori · Wilayah", "Dampak", "Tahap", "Petugas" (atau "Belum ditugaskan"), "Lewat tenggat" ("2 hari 4 jam", "19 jam", "35 menit"). Teks kecil "Peringatan EWS juga dikirim ke petugas & koordinator. Urut dari keterlambatan terlama · menampilkan 8 teratas · +{n} dari periode lain." Tautan "Buka di Manajemen Tiket" ke `/admin/tiket?ews=1&periode=…&provinsi=…`.
- Bila periode ini tidak ada tiket lewat tenggat tetapi periode lain ada: strip merah "Tidak ada tiket lewat tenggat pada periode ini, tetapi {n} tiket dari periode lain masih melewati tenggat." dengan tautan "Lihat semua waktu" (`matriks.tsx:1566-1575`).
- **Panel kosong** (`matriks.tsx:1655-1741`), bila `rekap.total = 0`: judul "Belum ada tiket pada periode ini"; teks "Belum ada aduan yang dijadikan tiket. TARA sudah melayani {n} percakapan dan {n} rujukan ke portal instansi. Angka itu ada di Pesan Masuk dan Rujukan." atau "Belum ada tiket, percakapan TARA, atau rujukan pada periode ini." Tiga kartu pintu masuk: "Formulir web publik" ("Buka formulir", tab baru ke `/pengaduan/baru`), "Input manual petugas" ("Input aduan", hanya bila `input_manual`), "Chat TARA → petugas" ("Buka Pesan Masuk", hanya bila `pesan_masuk`). Baris alur "Setiap tiket melewati: Menunggu → Diverifikasi → Diproses → Selesai / Ditolak. …".

### 5.13 Daftar tiket di bawah Matriks

- `section id="daftar-tiket"` (`matriks.tsx:558`). Judul tabel "Daftar tiket · {periode}".
- "Saringan tambahan:" chip "Lewat tenggat SLA" bila `ews=1` (`matriks.tsx:559-574`).
- Pencarian "Cari ID / judul tiket..."; penyaring "Semua Provinsi", "Semua Kategori", "Semua Dampak", "Semua Status"; tombol "Reset"; menu "Kolom" ("Tampilkan kolom") (`matriks.tsx:575-616`, `data-table.tsx`).
- Kolom: "No", "ID & Judul Laporan", "Tgl Masuk", "Wilayah", "Kategori", "Tingkat Dampak", "SLA / EWS" ("EWS" merah atau "Aman"), "Status", "Aksi" (ikon mata "Lihat detail" ke `/admin/tiket/{nomor}`). Baris lewat tenggat berlatar merah muda.
- Kosong: "Tidak ada tiket yang cocok."
- Daftar ini **berisi tiket internal juga** bila admin punya `tiket_internal`, berbeda dengan Manajemen Tiket yang hanya tiket publik (Temuan 5).

### 5.14 Admin bercakupan unit di Matriks

Yang dilihat P3 (dan P4 bercakupan unit):

| Bagian | Ikut cakupan unit? | Sumber |
|---|---|---|
| KPI, kartu matriks, alur (pintu dan tahap), tren, komposisi, dampak, peta, SLA per dampak, Perlu tindakan, daftar tiket | Ya, hanya tiket dengan `unit_id` di unitnya + sub-unit | `scopedTickets()` |
| IKM periode dan nilai per unsur | Ya (survei dari tiket dalam cakupan) | `MatrixService.php:651` |
| IKM per tahun | Tidak, seluruh tiket publik | `SurveyQuestionnaire.php:201-233` |
| "Ditangani tanpa tiket" | Tidak | `MatrixService.php:254-285` |
| "Layanan chat TARA" | Tidak | `MatrixService.php:296-341` |
| "Kepuasan chat tanpa tiket" | Tidak | `ChatSatisfaction.php:50-69` |
| Pilihan bulan | Ya, mulai bulan tiket pertama unit | `AdminController.php:136-138` |

Tiket yang dikembalikan unit atau ditarik pemilah keluar dari cakupan unit karena `unit_id` berubah, sehingga angka unit bisa turun tanpa ada tiket yang selesai.

### 5.15 Tur fitur Matriks

#### F-MATRIKS-01 · Mengenal Matriks Rekapitulasi

- **Untuk:** semua admin dengan `matriks` Lihat. Cakupan apa pun.
- **Halaman:** `/admin/matriks`
- **Muncul:** ditawarkan saat pertama membuka halaman (setelah tur sambutan selesai atau dilewati); bisa diulang dari Pusat Panduan.
- **Tujuan:** pengguna bisa memilih periode dan provinsi, membaca enam angka utama, dan memakai tabel rekap.
- **Butuh data:** minimal satu tiket di periode. Bila kosong, tur menawarkan pindah ke "Semua waktu" (langkah 2 menunggu pengguna memilihnya) atau berhenti di langkah panel kosong.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `matriks.periode` (matriks.tsx:404) | Periode | Halaman ini menampilkan bulan berjalan. Pilih bulan lain atau "Semua waktu" di sini. | Klik "Lanjut" |
| 2 | `matriks.provinsi` (matriks.tsx:421) | Provinsi | Pilih provinsi untuk melihat aduan dari provinsi itu saja. Provinsi diisi pelapor, bukan wilayah tugas Anda. | Klik "Lanjut" |
| 3 | `matriks.kpi-laporan` (matriks.tsx:841) | Laporan dan pelapor | "Laporan masuk" menghitung tiket. "Jumlah pelapor" menghitung orang, jadi satu orang yang melapor dua kali dihitung sekali. | Klik "Lanjut" |
| 4 | `matriks.kpi-lewat-tenggat` (matriks.tsx:850) | Lewat tenggat | Tiket yang belum selesai dan sudah lewat tenggat SLA. Tiket bulan lain yang masih terlambat ditulis "+n dari periode lain". | Klik "Lanjut" |
| 5 | `matriks.kpi-tepat-waktu` (matriks.tsx:851) | Ketepatan SLA | Persen tiket selesai sebelum tenggat. Tiket selesai tanpa tenggat tidak dihitung. | Klik "Lanjut" |
| 6 | `matriks.kpi-lama` (matriks.tsx:859) | Lama penyelesaian | Rata-rata hari kalender dari tiket masuk sampai selesai. Tenggat SLA sendiri memakai hari kerja. | Klik "Lanjut" |
| 7 | `matriks.tabel-rekap` (matriks.tsx:963) | Tabel rekap | Setiap baris memecah tiket per tahap. Angka sel yang diklik membuka daftar tiketnya di Manajemen Tiket. | Klik "Lanjut" |
| 8 | `matriks.sumbu` (matriks.tsx:922) | Ganti sudut pandang | Pilih "Kanal layanan", "Kategori", "Provinsi", atau "Petugas" untuk mengubah isi baris. | Pengguna mengklik salah satu tab sumbu |
| 9 | `matriks.print` (matriks.tsx:438) | Cetak | "Print" mencetak halaman tanpa menu. Periode dan provinsi ikut tercetak di bagian atas. | Klik "Selesai" |

- **Varian:** layar < 640 px: KPI tampil 2 kolom, langkah 3-6 tetap. Tabel matriks bergulir mendatar (lebar minimum 980 px); langkah 7 menambahkan "Geser tabel ke samping untuk melihat semua kolom." Admin cakupan unit: langkah 1 menambah kalimat "Angka hanya untuk tiket unit Anda." menggantikan kalimat kedua. Admin tanpa `tiket`: langkah 7 kalimat kedua diganti "Angka sel belum bisa dibuka karena Anda tidak punya akses Manajemen Tiket." (sampai Temuan 2 diperbaiki).
- **Selesai kalau:** langkah 9 ditutup.

#### F-MATRIKS-02 · Menyaring dengan klik

- **Untuk:** `matriks` Lihat.
- **Halaman:** `/admin/matriks`
- **Muncul:** Pusat Panduan; ditawarkan lewat `T-MATRIKS-01` saat chip saringan pertama kali muncul.
- **Tujuan:** pengguna bisa memasang saringan dari baris tabel atau peta, memahami chip, dan melepasnya.
- **Butuh data:** minimal satu baris yang bisa diklik (punya `param`) pada sumbu aktif.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `matriks.baris-pertama` (matriks.tsx:1011) | Klik nama baris | Klik nama ini untuk menyaring seluruh halaman, bukan hanya tabel. Coba sekarang. | Pengguna mengklik nama baris |
| 2 | `matriks.saringan-aktif` (matriks.tsx:450) | Saringan aktif | Saringan yang terpasang muncul sebagai chip. Klik chip untuk melepas satu saringan. | Klik "Lanjut" |
| 3 | `matriks.kpi` (matriks.tsx:840) | Angka ikut berubah | Semua angka sekarang hanya untuk saringan itu. Keterangan "Sesuai saringan" menandainya. | Klik "Lanjut" |
| 4 | `matriks.sumbu` (matriks.tsx:922) | Gabungkan saringan | Ganti sumbu lalu klik baris lain untuk menambah saringan, misalnya kanal lalu kategori. | Klik "Lanjut" |
| 5 | `matriks.peta` (matriks.tsx:1519) | Saring dari peta | Klik provinsi di peta untuk menyaring halaman. Klik lagi untuk kembali ke nasional. | Klik "Lanjut" |
| 6 | `matriks.lepas-semua` (matriks.tsx:463) | Lepas semua | Klik "Lepas semua" untuk kembali ke tampilan awal. | Pengguna mengklik "Lepas semua" |

- **Varian:** sumbu tanpa baris yang bisa diklik (mis. hanya "Tanpa kategori"): langkah 1 meminta pengguna pindah ke sumbu "Kanal layanan" lebih dulu. HP: peta tetap tampil; langkah 5 bisa dilewati bila peta di luar layar.
- **Selesai kalau:** pengguna mengklik "Lepas semua" di langkah 6.

#### F-MATRIKS-03 · Alur, grafik, dan peta

- **Untuk:** `matriks` Lihat.
- **Halaman:** `/admin/matriks`
- **Muncul:** Pusat Panduan.
- **Tujuan:** pengguna bisa membaca kartu alur, grafik tren, komposisi status, dan peta.
- **Butuh data:** `rekap.total > 0` (grafik tidak tampil bila kosong). Bila kosong, tur hanya menjalankan langkah 1-3 lalu berhenti dengan pesan "Grafik muncul setelah ada tiket pada periode ini."

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `matriks.pintu-masuk` (matriks.tsx:673) | Pintu masuk | Asal tiket: formulir web, input manual petugas, atau chat TARA yang diteruskan ke petugas. | Klik "Lanjut" |
| 2 | `matriks.tahap` (matriks.tsx:700) | Tahap penanganan | Klik tahap untuk menyaring daftar tiket di bawah. Angka rekap di atas tidak berubah. | Pengguna mengklik satu tahap |
| 3 | `matriks.tanpa-tiket` (matriks.tsx:757) | Ditangani tanpa tiket | Pertanyaan yang selesai di chat, dirujuk ke portal, atau diarahkan ke PPID. Angka ini untuk seluruh layanan. | Klik "Lanjut" |
| 4 | `matriks.tren` (matriks.tsx:500) | Tren | Garis masuk dan selesai per hari dalam bulan ini. "Selesai" termasuk tiket yang masuk bulan sebelumnya. | Klik "Lanjut" |
| 5 | `matriks.komposisi-status` (matriks.tsx:506) | Komposisi status | Klik irisan untuk menyaring daftar tiket berdasarkan status. | Klik "Lanjut" |
| 6 | `matriks.peta` (matriks.tsx:1519) | Peta | Arahkan kursor ke provinsi untuk melihat jumlah, lewat tenggat, dan lokasi teratas. | Klik "Selesai" |

- **Varian:** periode "Semua waktu": langkah 4 teks "Garis masuk dan selesai per bulan, paling lama 24 bulan." HP: tooltip peta muncul saat ketuk.
- **Selesai kalau:** langkah 6 ditutup.

#### F-MATRIKS-04 · Kepuasan dan layanan chat

- **Untuk:** `matriks` Lihat.
- **Halaman:** `/admin/matriks`
- **Muncul:** Pusat Panduan.
- **Tujuan:** pengguna bisa membaca IKM, mutu, nilai per unsur, dan corong layanan chat.
- **Butuh data:** minimal satu survei versi terkini di periode untuk langkah 2-3. Bila kosong, langkah 2-3 menampilkan teks "Belum ada survei pada periode ini. Coba pilih bulan lain atau Semua waktu."

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `matriks.ikm` (matriks.tsx:1233) | Indeks Kepuasan Masyarakat | Nilai 25 sampai 100 dari survei warga setelah tiket selesai. Huruf A sampai D menunjukkan mutu pelayanan. | Klik "Lanjut" |
| 2 | `matriks.ikm-unsur` (matriks.tsx:1272) | Nilai per unsur | Sembilan unsur survei, skala 1 sampai 4. Unsur di bawah 2,6 ditandai merah. | Klik "Lanjut" |
| 3 | `matriks.ikm-tahunan` (matriks.tsx:1246) | IKM per tahun | Nilai tahun ini dan tahun lalu dari seluruh tiket publik. Angka ini tidak ikut saringan halaman. | Klik "Lanjut" |
| 4 | `matriks.layanan-chat` (matriks.tsx:1375) | Layanan chat TARA | Hasil akhir semua percakapan chat di periode ini. Kartu ini tidak ikut saringan di atas. | Klik "Lanjut" |
| 5 | `matriks.layanan-petugas` (matriks.tsx:1387) | Hasil kerja petugas | Percakapan yang ditangani petugas dipecah menurut hasilnya, misalnya jadi tiket atau dirujuk ke portal. | Klik "Selesai" |

- **Varian:** admin cakupan unit: langkah 4 menambahkan "Ini data seluruh Contact Center, bukan hanya unit Anda." sebagai kalimat kedua.
- **Selesai kalau:** langkah 5 ditutup.

#### F-MATRIKS-05 · Kinerja, SLA, dan lewat tenggat

- **Untuk:** `matriks` Lihat.
- **Halaman:** `/admin/matriks`
- **Muncul:** Pusat Panduan; ditawarkan lewat `T-MATRIKS-02` saat kartu "Perlu tindakan" pertama kali tampil.
- **Tujuan:** pengguna bisa membaca kinerja petugas, target SLA per dampak, dan daftar tiket yang lewat tenggat.
- **Butuh data:** `rekap.total > 0`. Langkah 4-5 butuh `perlu_tindakan.total > 0`; bila 0 langkah itu dilewati dengan catatan "Tidak ada tiket lewat tenggat pada periode ini."

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `matriks.kinerja-petugas` (matriks.tsx:1423) | Kinerja petugas | Batang menunjukkan tiket tiap petugas menurut hasilnya. Klik nama untuk membuka tiket petugas itu. | Klik "Lanjut" |
| 2 | `matriks.target-sla` (matriks.tsx:1140) | Target SLA | Target respons dan penyelesaian tiap tingkat dampak, dihitung dalam hari kerja. | Klik "Lanjut" |
| 3 | `matriks.sla-dampak` (matriks.tsx:1331) | Ketepatan per dampak | Bandingkan tiket tepat waktu, terlambat, dan lewat SLA untuk tiap tingkat dampak. | Klik "Lanjut" |
| 4 | `matriks.perlu-tindakan` (matriks.tsx:1579) | Perlu tindakan | Delapan tiket dengan keterlambatan terlama. Klik nomor tiket untuk membukanya. | Klik "Lanjut" |
| 5 | `matriks.buka-di-tiket` (matriks.tsx:1590) | Semua yang terlambat | "Buka di Manajemen Tiket" menampilkan semua tiket lewat tenggat, tidak hanya delapan. | Klik "Selesai" |

- **Varian:** lebih dari 8 petugas: langkah 1 menambah sorotan tombol "Tampilkan semua {n} petugas". Admin tanpa `tiket`: langkah 5 dilewati.
- **Selesai kalau:** langkah 5 (atau langkah terakhir yang tampil) ditutup.

#### F-MATRIKS-06 · Daftar tiket di Matriks

- **Untuk:** `matriks` Lihat.
- **Halaman:** `/admin/matriks#daftar-tiket`
- **Muncul:** Pusat Panduan.
- **Tujuan:** pengguna bisa mencari dan menyaring daftar tiket tanpa pindah halaman.
- **Butuh data:** minimal satu tiket. Kosong: langkah 1 lalu selesai dengan teks "Tidak ada tiket yang cocok."

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `matriks.daftar-tiket` (matriks.tsx:575) | Daftar tiket | Tiket di periode dan saringan yang sama dengan rekap di atas. | Klik "Lanjut" |
| 2 | `matriks.daftar-cari` (data-table.tsx, kolom cari) | Cari tiket | Ketik nomor atau judul tiket lalu tekan Enter. | Klik "Lanjut" |
| 3 | `matriks.daftar-penyaring` (data-table.tsx, penyaring) | Penyaring daftar | Status dan dampak di sini hanya menyaring daftar, angka rekap tidak berubah. | Klik "Lanjut" |
| 4 | `matriks.daftar-baris-ews` (matriks.tsx:609) | Tanda EWS | Baris merah muda dengan tanda "EWS" sudah lewat tenggat. | Klik "Lanjut" |
| 5 | `matriks.daftar-aksi` (matriks.tsx:389) | Buka detail | Ikon mata membuka detail tiket. | Klik "Selesai" |

- **Varian:** HP: tabel bergulir mendatar.
- **Selesai kalau:** langkah 5 ditutup.

### 5.16 Latihan kasus Matriks

Matriks hanya membaca data. Satu-satunya aksi yang mengubah sesuatu adalah mencetak (berkas di komputer pengguna) dan membuka halaman lain. Karena itu latihan Matriks punya dua mode:

1. **Data asli, hanya baca** (bawaan). Latihan memakai angka nyata dalam cakupan pengguna. Tidak ada data yang dibuat. Langkah yang akan membuka halaman yang bisa mengubah data (detail tiket) berhenti di halaman itu tanpa meminta aksi.
2. **Data contoh** (cadangan). Dipakai bila data asli tidak cukup untuk langkah tertentu (mis. tidak ada tiket lewat tenggat, belum ada survei). Halaman dimuat dengan `rekap` dan `tickets` dari fixture tetap (bukan dari basis data), diberi label "Latihan" di judul dan pita "Data contoh, bukan data asli". Tautan ke Manajemen Tiket dan detail tiket dinonaktifkan selama mode ini dan diganti popover penjelasan. Rancangan teknis fixture masuk `09-arsitektur-teknis.md`.

Dalam kedua mode, data latihan dari latihan lain (tiket, percakapan, rujukan latihan) **tidak boleh** ikut terhitung di Matriks. Lihat Temuan 23.

#### L-MATRIKS-01 · Kepala bidang menyiapkan rekap bulanan untuk rapat

- **Situasi:** Pada awal Desember, kepala bidang diminta membawa rekap pengaduan November ke rapat pimpinan, dipecah per kategori, dalam bentuk cetak.
- **Pemeran:** P4 (`matriks` Lihat), juga cocok untuk P1, P2, P5.
- **Alur nyata di sistem:**
  1. Memilih "November 2026" di pemilih periode: URL berubah ke `?periode=2026-11`, `MatrixService::build()` membatasi tiket dengan `created_at` 1-30 November (`TicketFilters.php:48-57`).
  2. Provinsi "Semua provinsi": tanpa saringan `provinsi`.
  3. Tab sumbu "Kategori": `?sumbu=kategori`, baris dari `categoryMatrix()` (`MatrixService.php:405-421`).
  4. Membaca KPI: total, pelapor, lewat tenggat (+ dari periode lain), persen tepat waktu, lama penyelesaian.
  5. Membaca IKM November dan nilai per unsur.
  6. Menekan "Print": `window.print()`; tampilan cetak menyembunyikan menu dan kontrol, menampilkan baris "Periode: November 2026 · Provinsi: Semua provinsi", tabel matriks tetap tercetak walau tampilan Grafik dipilih, daftar tiket mulai di halaman baru.
  7. Tidak ada data berubah, tidak ada log aktivitas, tidak ada notifikasi.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `matriks.periode` (matriks.tsx:404) | Pilih bulan rapat | Buka pilihan periode lalu pilih bulan lalu. | Nilai `periode` berubah ke bulan sebelum bulan berjalan |
| 2 | `matriks.provinsi` (matriks.tsx:421) | Seluruh provinsi | Pastikan tertulis "Semua provinsi" agar rekap mencakup seluruh Indonesia. | `filters.provinsi` kosong (bila tidak, menunggu pengguna memilih "Semua provinsi") |
| 3 | `matriks.saringan-aktif` (matriks.tsx:450) | Tanpa saringan | Bila ada chip saringan, klik "Lepas semua" supaya angka tidak terpotong. | Tidak ada chip (dilewati otomatis bila memang tidak ada) |
| 4 | `matriks.sumbu` (matriks.tsx:922) | Rekap per kategori | Klik tab "Kategori" untuk memecah tiket per jenis aduan. | `sumbu = kategori` |
| 5 | `matriks.kpi` (matriks.tsx:840) | Angka untuk dilaporkan | Catat laporan masuk, lewat tenggat, dan persen selesai tepat waktu. Ketiganya biasanya ditanyakan pimpinan. | Klik "Lanjut" |
| 6 | `matriks.ikm` (matriks.tsx:1233) | Kepuasan warga | IKM bulan itu dan mutunya ada di sini. Sebutkan juga jumlah responden agar angka tidak disalahartikan. | Klik "Lanjut" |
| 7 | `matriks.tampilan` (matriks.tsx:896) | Tabel untuk dicetak | Tabel tetap tercetak walau Anda memilih Grafik. Pilih tampilan yang lebih mudah Anda jelaskan di layar. | Klik "Lanjut" |
| 8 | `matriks.print` (matriks.tsx:438) | Cetak | Klik "Print", lalu pilih printer atau "Simpan sebagai PDF". | Pengguna mengklik "Print" (event `beforeprint`) |
| 9 | (tanpa sorotan) | Rekap siap | Bulan dan provinsi tercetak di bagian atas kertas. Ulangi langkah ini setiap awal bulan. | Klik "Selesai" |

- **Data latihan:** mode data asli. Bila bulan lalu kosong, tur menawarkan mode data contoh dengan fixture 120 tiket November (4 kategori, 6 kanal, 3 tiket lewat tenggat, 28 survei). Tidak boleh terjadi: perubahan data, entri Log Aktivitas, notifikasi. Mencetak tidak dicatat.
- **Kesalahan yang sering terjadi:**
  - Lupa melepas saringan kanal atau petugas dari kunjungan sebelumnya, sehingga rekap terpotong dan kertas tidak menyebutkannya (baris cetak hanya memuat periode dan provinsi, Temuan 19). Langkah 3 mencegahnya.
  - Memilih "Semua waktu" alih-alih bulan. Langkah 1 menunggu nilai bulan.
  - Mengira "Lewat tenggat" sudah mencakup tiket bulan lain. Langkah 5 bisa menyorot keterangan "+n dari periode lain" bila ada.
- **Hasil yang terlihat:** pratinjau cetak berisi baris periode, KPI, tabel per kategori, kartu-kartu, lalu daftar tiket di halaman berikutnya.

#### L-MATRIKS-02 · Mencari kanal dengan tiket lewat tenggat terbanyak lalu turun ke tiketnya

- **Situasi:** Koordinator pemilah melihat angka "Lewat tenggat" naik. Ia ingin tahu kanal mana penyumbang terbesar, lalu membuka tiket yang paling lama terlambat.
- **Pemeran:** P2 (cakupan `semua`, `matriks` Lihat, `tiket` Lihat atau Kelola).
- **Alur nyata di sistem:**
  1. Sumbu "Kanal layanan" (bawaan). Kolom "Lewat tenggat" per kanal dari `aggregate()` kolom `ews`.
  2. Klik nama kanal dengan angka terbesar, misalnya "Call center": URL `?kanal=call_center`; rekap dan daftar tiket tersaring (`TicketIntake::applyKanal`). Bilah "Disaring:" menampilkan "Kanal: Call center".
  3. Kartu "Perlu tindakan" kini hanya berisi tiket call center yang lewat tenggat, urut `sla_due_at` paling lama.
  4. Klik nomor tiket teratas: membuka `/admin/tiket/{nomor}`. Membuka detail tidak mengubah data.
  5. "Buka di Manajemen Tiket" menghasilkan `/admin/tiket?ews=1&periode=…&provinsi=…` **tanpa** `kanal`, sehingga daftar di sana berisi semua kanal (Temuan 4). Tur tidak memakai tautan ini.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `matriks.sumbu` (matriks.tsx:922) | Per kanal | Pastikan tab "Kanal layanan" aktif. | `sumbu = kanal` |
| 2 | `matriks.kolom-lewat-tenggat` (matriks.tsx:1040) | Cari angka merah terbesar | Kolom ini menghitung tiket belum selesai yang lewat tenggat per kanal. Temukan kanal dengan angka terbesar. | Klik "Lanjut" |
| 3 | `matriks.baris-ews-terbanyak` (matriks.tsx:1011) | Saring kanal itu | Klik nama kanal dengan angka lewat tenggat terbesar. | `filters.kanal` sama dengan kanal yang `ews` terbesar |
| 4 | `matriks.saringan-aktif` (matriks.tsx:450) | Halaman tersaring | Seluruh halaman kini hanya untuk kanal itu. | Klik "Lanjut" |
| 5 | `matriks.perlu-tindakan` (matriks.tsx:1579) | Paling lama terlambat | Tiket paling atas adalah yang paling lama lewat tenggat. Perhatikan kolom "Petugas": "Belum ditugaskan" perlu ditangani lebih dulu. | Klik "Lanjut" |
| 6 | `matriks.perlu-tindakan-tiket-pertama` (matriks.tsx:1613) | Buka tiketnya | Klik nomor tiket paling atas untuk melihat detailnya. | Pengguna membuka `/admin/tiket/{nomor}` |
| 7 | (halaman detail tiket) | Lanjutkan di detail tiket | Dari sini Anda bisa menugaskan atau mendisposisikan tiket. Tur Manajemen Tiket menjelaskan caranya. | Klik "Selesai" |

- **Data latihan:** mode data asli bila ada minimal satu tiket lewat tenggat di periode; selain itu mode data contoh (fixture: kanal "Call center" 5 lewat tenggat, "Formulir web" 2, lainnya 0). Di mode data contoh, langkah 6 tidak membuka detail asli; popover menjelaskan "Di data asli, klik nomor ini membuka detail tiket." Tidak boleh terjadi: penugasan, disposisi, atau balasan dari dalam latihan ini; langkah 7 hanya mengarahkan.
- **Kesalahan yang sering terjadi:**
  - Mengklik angka sel "Menunggu" alih-alih nama kanal: pengguna pindah ke Manajemen Tiket dengan saringan status, bukan lewat tenggat. Langkah 3 hanya menerima klik nama baris; bila pengguna keluar halaman, tur menampilkan "Anda pindah halaman. Kembali ke Matriks untuk melanjutkan." dengan tombol "Kembali".
  - Mengandalkan "Buka di Manajemen Tiket" yang membuang saringan kanal. Tur memakai baris kartu "Perlu tindakan".
  - Periode bulan berjalan tidak memuat tiket lama yang terlambat. Bila `ews_luar_periode > 0`, langkah 5 menambahkan kalimat "Ada tiket terlambat dari bulan lain; pilih Semua waktu untuk melihatnya."
- **Hasil yang terlihat:** halaman detail tiket yang paling lama terlambat untuk kanal penyumbang terbesar.

#### L-MATRIKS-03 · Membandingkan kinerja petugas

- **Situasi:** Super Admin menyiapkan evaluasi bulanan dan ingin membandingkan petugas: siapa yang banyak tiket lewat tenggat, siapa yang paling cepat merespons.
- **Pemeran:** P1 (juga P2, P4).
- **Alur nyata di sistem:**
  1. Kartu "Kinerja petugas": per `assignee_id` (`MatrixService.php:350-383`), batang "Selesai tepat waktu", "Selesai terlambat", "Berjalan", "Lewat tenggat", "Ditolak"; tabel "Selesai tepat SLA" dan "Rata-rata respons".
  2. Tab sumbu "Petugas": baris per petugas di kartu matriks, termasuk "Belum ditugaskan" (`assigneeMatrix()`).
  3. Klik nama petugas di kartu matriks: `?petugas={id}`, seluruh halaman tersaring untuk petugas itu, termasuk IKM periode (survei dari tiket petugas itu).
  4. "Lepas semua" untuk membandingkan petugas berikutnya.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `matriks.kinerja-petugas` (matriks.tsx:1423) | Kinerja petugas | Setiap batang adalah satu petugas. Merah berarti tiket berjalan yang lewat tenggat. | Klik "Lanjut" |
| 2 | `matriks.kinerja-tabel` (matriks.tsx:1434) | Ketepatan dan respons | "Selesai tepat SLA" hanya menghitung tiket bertenggat. "Rata-rata respons" adalah jam sampai tanggapan pertama. | Klik "Lanjut" |
| 3 | `matriks.kinerja-semua` (matriks.tsx:1470) | Semua petugas | Klik untuk menampilkan semua petugas, bukan hanya delapan teratas. | Pengguna mengklik "Tampilkan semua {n} petugas" (dilewati bila ≤ 8) |
| 4 | `matriks.sumbu` (matriks.tsx:922) | Matriks per petugas | Klik tab "Petugas" untuk melihat tahap tiket tiap petugas dalam satu tabel. | `sumbu = petugas` |
| 5 | `matriks.baris-pertama` (matriks.tsx:1011) | Fokus ke satu petugas | Klik nama petugas untuk menyaring seluruh halaman, termasuk nilai kepuasan dari tiketnya. | `filters.petugas` terisi |
| 6 | `matriks.ikm` (matriks.tsx:1233) | Kepuasan dari tiketnya | IKM ini sekarang hanya dari survei tiket petugas tersebut. | Klik "Lanjut" |
| 7 | `matriks.lepas-semua` (matriks.tsx:463) | Bandingkan berikutnya | Klik "Lepas semua", lalu ulangi untuk petugas lain. | Pengguna mengklik "Lepas semua" |

- **Data latihan:** mode data asli bila minimal 2 petugas punya tiket di periode; selain itu data contoh (5 petugas fiktif "Petugas Latihan A" sampai "E" dengan pola berbeda: cepat tetapi banyak lewat tenggat, lambat tetapi tepat, dan seterusnya). Tidak boleh terjadi: nama petugas asli muncul di data contoh; latihan tidak mengubah penugasan.
- **Kesalahan yang sering terjadi:**
  - Membandingkan hanya jumlah tiket. Langkah 2 menekankan persen tepat SLA dan respons.
  - Menganggap batang hijau sama dengan persen tepat SLA. Batang hijau ikut menghitung tiket selesai tanpa tenggat, persen tidak (Temuan 14). Langkah 2 menyebut "hanya tiket bertenggat".
  - Mengklik nama di grafik kinerja (membuka Manajemen Tiket) padahal ingin menyaring Matriks. Langkah 4-5 memakai kartu matriks.
- **Hasil yang terlihat:** halaman tersaring per petugas, lalu kembali ke tampilan awal.

#### L-MATRIKS-04 · Admin unit melihat rekap unitnya saja

- **Situasi:** Staf Bidang Infrastruktur ingin tahu berapa tiket yang didisposisikan ke unitnya bulan ini, berapa yang belum diterima, dan berapa yang lewat tenggat.
- **Pemeran:** P3 (cakupan `unit`, `matriks` Lihat, `tiket` Lihat/Kelola).
- **Alur nyata di sistem:**
  1. Semua query tiket dibatasi `whereIn('unit_id', [unit sendiri + sub-unit])` (`Ticket.php:384-386`).
  2. KPI, matriks, alur hanya untuk tiket itu. Pilihan bulan dimulai dari bulan tiket pertama unit.
  3. Kartu "Layanan chat TARA", "Ditangani tanpa tiket", IKM per tahun, dan kepuasan chat tetap data seluruh Contact Center (Temuan 1).
  4. Klik angka sel "Menunggu" pada sumbu kanal: membuka `/admin/tiket?kanal=…&status=baru&periode=…`; di Manajemen Tiket, petugas unit punya tab "Perlu diterima".
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `matriks.kpi-laporan` (matriks.tsx:841) | Tiket unit Anda | Angka ini hanya tiket yang didisposisikan ke {nama unit} dan sub-unitnya. | Klik "Lanjut" |
| 2 | `matriks.tahap` (matriks.tsx:700) | Tahap tiket unit | "Menunggu" dan "Diverifikasi" biasanya tiket yang baru Anda terima atau belum Anda tanggapi. | Klik "Lanjut" |
| 3 | `matriks.kpi-lewat-tenggat` (matriks.tsx:850) | Tenggat unit | Tiket unit yang lewat tenggat juga memicu peringatan ke petugas dan koordinator. | Klik "Lanjut" |
| 4 | `matriks.layanan-chat` (matriks.tsx:1375) | Bukan data unit | Kartu ini berisi seluruh layanan chat, bukan hanya unit Anda. Jangan dipakai untuk laporan unit. | Klik "Lanjut" |
| 5 | `matriks.ikm` (matriks.tsx:1233) | Kepuasan atas tiket unit | IKM periode ini dari survei tiket unit Anda. IKM per tahun di bawahnya adalah angka nasional. | Klik "Lanjut" |
| 6 | `matriks.sel-angka` (matriks.tsx:1031) | Buka tiketnya | Klik angka di kolom "Menunggu" untuk membuka tiket itu di Manajemen Tiket. | Pengguna membuka `/admin/tiket` lewat sel |
| 7 | (Manajemen Tiket, tab "Perlu diterima") | Terima dulu | Tiket yang baru didisposisikan ada di tab "Perlu diterima". Tekan "Terima" sebelum menanggapi pelapor. | Klik "Selesai" |

- **Data latihan:** mode data asli bila unit punya tiket di periode; selain itu data contoh: 14 tiket fiktif unit "Unit Latihan" (3 menunggu diterima, 2 lewat tenggat, 6 selesai, 5 survei). Tidak boleh terjadi: tur menekan "Terima" atas tiket asli; langkah 7 hanya menyorot, aksi "Terima" dilatih di latihan Manajemen Tiket dengan tiket latihan.
- **Kesalahan yang sering terjadi:**
  - Melaporkan angka "Layanan chat TARA" sebagai kinerja unit. Langkah 4.
  - Bingung mengapa tiket yang kemarin ada sekarang hilang: tiket dikembalikan atau ditarik keluar dari cakupan unit. Langkah 2 dapat menambah tips `T-MATRIKS-05`.
  - Akun unit tanpa `unit_id`: semua angka 0. Tur tidak dimulai; tampil `T-ADMIN-06`.
- **Hasil yang terlihat:** Manajemen Tiket dengan saringan dari sel, dan pemahaman bahwa angka Matriks hanya untuk unit.

#### L-MATRIKS-05 · Memantau IKM per unsur

- **Situasi:** Tim mutu layanan diminta menjelaskan unsur SKM mana yang paling rendah dalam tiga bulan terakhir dan kategori aduan mana penyebabnya.
- **Pemeran:** P4 (juga P1, P2).
- **Alur nyata di sistem:**
  1. Per bulan, kartu IKM menampilkan indeks (`skm_index` rata-rata survei versi 3 dari tiket yang masuk di bulan itu) dan rata-rata 9 unsur.
  2. Unsur < 2,6 diwarnai merah.
  3. Sumbu "Kategori", klik kategori: IKM periode dihitung ulang hanya dari survei tiket kategori itu.
  4. IKM per tahun dan kepuasan chat tidak ikut saringan.
  5. Tiket dengan survei buruk ditandai tinjau ulang dan bisa dibuka di Manajemen Tiket tab "Perlu tinjau ulang" (`tinjau=1`, `TicketFilters.php:102-104`).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `matriks.periode` (matriks.tsx:404) | Mulai dari satu bulan | Pilih salah satu dari tiga bulan terakhir. | `periode` berisi bulan (bukan "semua") |
| 2 | `matriks.ikm` (matriks.tsx:1233) | Indeks dan mutu | Lihat indeks, huruf mutu, dan jumlah responden dibanding tiket selesai. | Klik "Lanjut" |
| 3 | `matriks.ikm-unsur` (matriks.tsx:1272) | Unsur terendah | Cari unsur dengan nilai terkecil. Nilai di bawah 2,6 berwarna merah. | Klik "Lanjut" |
| 4 | `matriks.sumbu` (matriks.tsx:922) | Per kategori | Klik tab "Kategori". | `sumbu = kategori` |
| 5 | `matriks.baris-pertama` (matriks.tsx:1011) | Pilih kategori | Klik satu kategori. Nilai unsur akan dihitung ulang dari survei kategori itu saja. | `filters.category_id` terisi |
| 6 | `matriks.ikm-unsur` (matriks.tsx:1272) | Bandingkan | Bandingkan unsur terendah dengan langkah sebelumnya. Kategori dengan nilai jauh lebih rendah perlu ditelusuri. | Klik "Lanjut" |
| 7 | `matriks.ikm-tahunan` (matriks.tsx:1246) | Angka tahunan | IKM per tahun tidak ikut saringan. Pakai untuk pembanding nasional. | Klik "Lanjut" |
| 8 | `matriks.periode` (matriks.tsx:404) | Ulangi untuk bulan lain | Ganti bulan dan ulangi langkah ini. Saringan kategori tetap terpasang. | `periode` berubah, lalu klik "Selesai" |

- **Data latihan:** mode data asli bila ada minimal 5 survei versi terkini di salah satu dari tiga bulan terakhir; selain itu data contoh (3 bulan, 60 survei, unsur U3 "Waktu penyelesaian" rendah di kategori "Infrastruktur Dasar"). Tidak boleh terjadi: survei latihan masuk IKM asli.
- **Kesalahan yang sering terjadi:**
  - Membaca IKM dengan responden sangat sedikit. Langkah 2 menyorot "{responden} dari {selesai} tiket selesai".
  - Menganggap survei lama ikut dihitung. Bila ada, tur menyorot "{n} survei dengan kuesioner lama tidak ikut dihitung."
  - Mencampur kepuasan chat dengan IKM. Kartu sudah menulis "(di luar IKM)"; langkah 7 mengingatkan.
- **Hasil yang terlihat:** unsur terendah per kategori untuk tiga bulan.

---

## 6. Sebaran Wilayah `/admin/kawasan`

### 6.1 Akses dan data

- Rute `GET /admin/kawasan` → `AdminController::kawasan()` (`web.php:202`, `AdminController.php:995-1033`), butuh `wilayah` Lihat.
- Halaman **hanya membaca**: daftar provinsi asal pengaduan dari tiket dalam cakupan (`scopedTickets()`), **sepanjang waktu** (tidak ada pemilih periode).
- Per provinsi: "Total", "Berjalan" (status terbuka), "Selesai", "Lewat SLA" (terbuka dan `sla_due_at` lewat), "Terakhir masuk" (`MAX(created_at)`), dan maksimal 5 "Lokasi teratas" (teks bebas `tickets.location`). Urut total terbanyak.
- Tiket tanpa provinsi dihitung terpisah (`tanpa_provinsi`).
- Admin cakupan unit hanya melihat provinsi dari tiket unitnya.

### 6.2 Tampilan

| Elemen | Lokasi | Isi |
|---|---|---|
| Judul dan subjudul | `sebaran-wilayah.tsx:35-38` | "Sebaran Wilayah"; "{n} provinsi asal · {n} pengaduan. Diambil dari pengaduan yang masuk." |
| Kotak info | `sebaran-wilayah.tsx:40-44` | "Provinsi dipilih warga saat bertanya ke TARA, mengisi formulir, atau oleh petugas di Input Manual. Lokasi adalah teks bebas yang ditulis pelapor (kabupaten, kawasan, atau desa)." |
| Kosong | `sebaran-wilayah.tsx:46-49` | "Belum ada pengaduan yang mencantumkan provinsi." |
| Tabel | `sebaran-wilayah.tsx:51-123` | kolom "Provinsi" (nama + bilah relatif terhadap provinsi terbanyak), "Lokasi teratas" (layar ≥ lg), "Total", "Berjalan" dan "Selesai" (≥ sm), "Lewat SLA" (≥ md, merah dengan ikon bila > 0), "Terakhir masuk" (≥ xl) |
| Tautan provinsi | `sebaran-wilayah.tsx:69-75` | ke `/admin/tiket?provinsi={nama}` (Manajemen Tiket, semua periode) |
| Catatan bawah | `sebaran-wilayah.tsx:126-130` | "{n} pengaduan lama belum mencantumkan provinsi dan tidak masuk daftar ini." |

### 6.3 Ubah kawasan: siapa yang boleh

Rute data master kawasan masih ada, tetapi **tidak punya tombol di layar**:

| Rute | Aksi | Syarat server | Pesan sukses |
|---|---|---|---|
| `POST /admin/kawasan` (`web.php:203`) | tambah kawasan | `wilayah` Kelola (`AdminController.php:1037`) | "Kawasan baru berhasil ditambahkan." |
| `PUT /admin/kawasan/{region}` (`web.php:204`) | ubah kawasan | `wilayah` Kelola, **atau** `wilayah` Lihat dan `region_id` admin sama dengan kawasan itu (`UserPolicy.php:30-39`) | "Data kawasan diperbarui." |
| `DELETE /admin/kawasan/{region}` (`web.php:205`) | hapus kawasan | `wilayah` Kelola (`AdminController.php:1076`) | "Kawasan dihapus." |

Karena tidak ada antarmuka, tur **tidak** membuat langkah tambah, ubah, atau hapus kawasan. Arti Kelola di checklist ("Tambah, ubah, dan hapus semua kawasan") tidak bisa dipraktikkan dari layar (Temuan 7).

### F-WILAYAH-01 · Sebaran Wilayah

- **Untuk:** `wilayah` Lihat. Cakupan apa pun.
- **Halaman:** `/admin/kawasan`
- **Muncul:** ditawarkan saat pertama membuka halaman; bisa diulang dari Pusat Panduan.
- **Tujuan:** pengguna paham asal data provinsi dan bisa membuka tiket per provinsi.
- **Butuh data:** minimal satu baris provinsi. Kosong: langkah 1 lalu langkah khusus menyorot `wilayah.kosong` dengan teks "Belum ada pengaduan yang mencantumkan provinsi. Daftar terisi setelah warga atau petugas memilih provinsi."

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `wilayah.info` (sebaran-wilayah.tsx:40) | Asal data | Provinsi dipilih warga atau petugas saat aduan dibuat. Halaman ini hanya untuk dibaca. | Klik "Lanjut" |
| 2 | `wilayah.tabel` (sebaran-wilayah.tsx:51) | Semua waktu | Angka di sini menghitung seluruh pengaduan sejak awal, bukan per bulan seperti Matriks. | Klik "Lanjut" |
| 3 | `wilayah.lokasi` (sebaran-wilayah.tsx:86) | Lokasi teratas | Lima lokasi yang paling sering ditulis pelapor di provinsi itu. | Klik "Lanjut" |
| 4 | `wilayah.lewat-sla` (sebaran-wilayah.tsx:106) | Lewat SLA | Jumlah tiket di provinsi itu yang belum selesai dan sudah lewat tenggat. | Klik "Lanjut" |
| 5 | `wilayah.provinsi-pertama` (sebaran-wilayah.tsx:69) | Buka tiketnya | Klik nama provinsi untuk membuka tiketnya di Manajemen Tiket. | Pengguna mengklik nama provinsi, atau klik "Selesai" |

- **Varian:** layar < 1024 px: kolom "Lokasi teratas" tersembunyi, langkah 3 dilewati. Layar < 768 px: kolom "Lewat SLA" tersembunyi, langkah 4 dilewati. Admin cakupan unit: langkah 2 menambah "Hanya tiket unit Anda yang dihitung." Admin tanpa `tiket`: langkah 5 diganti penjelasan tanpa klik (Temuan 2).
- **Selesai kalau:** langkah 5 ditutup atau provinsi diklik.

### L-WILAYAH-01 · Provinsi dengan aduan terbanyak sampai ke tiketnya

- **Situasi:** Pimpinan bertanya provinsi mana yang paling banyak mengadu bulan ini dan apa isi aduannya.
- **Pemeran:** P1, P2, P4, P5 (`matriks` Lihat dan `wilayah` Lihat; `tiket` Lihat untuk langkah terakhir).
- **Alur nyata di sistem:**
  1. Di Matriks (periode bulan berjalan), sumbu "Provinsi" mengurutkan provinsi terbanyak (`provinceMatrix()`); peta memberi gambaran sebaran.
  2. Klik provinsi di peta atau tabel: `?provinsi=…`, seluruh Matriks tersaring.
  3. Sebaran Wilayah menampilkan provinsi yang sama untuk **semua waktu** beserta lokasi teratas, untuk pembanding jangka panjang.
  4. Klik provinsi di Sebaran Wilayah: Manajemen Tiket `?provinsi=…` (tanpa periode).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `matriks.sumbu` (matriks.tsx:922) | Per provinsi | Klik tab "Provinsi". Baris teratas adalah provinsi dengan aduan terbanyak bulan ini. | `sumbu = kawasan` |
| 2 | `matriks.peta` (matriks.tsx:1519) | Lihat di peta | Klik provinsi teratas di peta untuk menyaring halaman. | `filters.provinsi` terisi |
| 3 | `matriks.kpi` (matriks.tsx:840) | Angka provinsi | Semua angka kini hanya untuk provinsi itu. Perhatikan lewat tenggat dan kategori terbanyak. | Klik "Lanjut" |
| 4 | `admin.menu-wilayah` (admin-layout.tsx:419) | Bandingkan jangka panjang | Buka "Sebaran Wilayah" untuk melihat provinsi yang sama sepanjang waktu. | Pengguna membuka `/admin/kawasan` |
| 5 | `wilayah.provinsi-pertama` (sebaran-wilayah.tsx:69) | Lokasi dan tiket | Lihat lokasi teratas, lalu klik nama provinsi untuk membuka tiketnya. | Pengguna membuka `/admin/tiket?provinsi=…` |
| 6 | (Manajemen Tiket) | Daftar tiket provinsi | Ini semua tiket dari provinsi itu, dari semua periode. Tambahkan saringan bulan bila perlu. | Klik "Selesai" |

- **Data latihan:** mode data asli (hanya baca). Data contoh bila bulan berjalan kosong: 3 provinsi fiktif dengan pola berbeda. Tidak boleh terjadi: perubahan data kawasan.
- **Kesalahan yang sering terjadi:**
  - Membandingkan angka Matriks (bulan ini) dengan Sebaran Wilayah (semua waktu) seolah sama. Langkah 4 dan 6 menyebut rentang waktunya.
  - Mengira lokasi adalah data resmi kawasan. Kotak info dan langkah 5 menyebut teks bebas pelapor.
- **Hasil yang terlihat:** daftar tiket Manajemen Tiket untuk provinsi teratas.

---

## 7. Tips sekali tampil (T-)

| Kode | Pemicu | Sorot (`data-tour`) | Teks popover |
|---|---|---|---|
| T-ADMIN-01 | sidebar pertama kali diciutkan | `admin.lebarkan-menu` (admin-layout.tsx:250) | Menu sedang diciutkan. Arahkan kursor ke ikon untuk melihat namanya, atau klik tombol ini untuk melebarkan. |
| T-ADMIN-02 | lencana "Pesan Masuk" pertama kali > 0 | `admin.lencana-pesan` (admin-layout.tsx:432) | Ada pesan warga yang belum dibaca. Angka hilang setelah percakapannya dibuka. |
| T-ADMIN-03 | "Menunggu petugas" pertama kali berisi | `admin.antrean-menunggu` (admin-layout.tsx:198) | Seorang warga meminta petugas di chat. Klik namanya untuk melayani. |
| T-ADMIN-04 | lencana "Rujukan" pertama kali > 0 | `admin.lencana-rujukan` (admin-layout.tsx:432) | Ada rujukan milik Anda yang perlu ditindaklanjuti. |
| T-ADMIN-05 | notifikasi pertama masuk ke lonceng | `admin.notifikasi` (admin-layout.tsx:323) | Notifikasi baru masuk. Daftar ini kosong lagi setelah Anda pindah halaman. |
| T-ADMIN-06 | cakupan `unit` tetapi tidak punya unit kerja | `admin.menu-akun` (admin-layout.tsx:326) | Akun Anda belum ditempatkan di unit kerja, jadi belum ada tiket yang terlihat. Hubungi Super Admin. |
| T-ADMIN-07 | hak akses berubah sejak kunjungan terakhir | `admin.pusat-panduan` (usulan) | Hak akses Anda berubah. Tur untuk menu baru tersedia di Pusat Panduan. |
| T-MATRIKS-01 | chip saringan klik pertama kali muncul | `matriks.saringan-aktif` (matriks.tsx:450) | Seluruh halaman sekarang tersaring. Klik chip atau "Lepas semua" untuk kembali. |
| T-MATRIKS-02 | kartu "Perlu tindakan" pertama kali tampil | `matriks.perlu-tindakan` (matriks.tsx:1579) | Ada tiket yang lewat tenggat. Yang paling atas paling lama terlambat. |
| T-MATRIKS-03 | `ews_luar_periode > 0` pertama kali | `matriks.kpi-lewat-tenggat` (matriks.tsx:850) | Ada tiket dari bulan lain yang masih lewat tenggat. Pilih "Semua waktu" untuk melihat semuanya. |
| T-MATRIKS-04 | pertama kali memilih tampilan "Grafik" | `matriks.tampilan` (matriks.tsx:896) | Saat dicetak, tabel tetap ikut tercetak walau Anda memilih Grafik. |
| T-MATRIKS-05 | pertama kali admin cakupan unit membuka Matriks | `matriks.kpi` (matriks.tsx:840) | Angka di halaman ini hanya untuk tiket yang didisposisikan ke unit Anda. |
| T-MATRIKS-06 | `survei.lama > 0` pertama kali | `matriks.ikm-lama` (matriks.tsx:1316) | Survei dengan kuesioner lama tidak dihitung dalam IKM karena unsurnya berbeda. |
| T-MATRIKS-07 | pertama kali admin klik sel dan mendapat 403 (tidak punya `tiket`) | `matriks.tabel-rekap` (matriks.tsx:963) | Anda belum punya akses Manajemen Tiket, jadi daftar tiket tidak bisa dibuka. Minta Super Admin bila perlu. |
| T-WILAYAH-01 | `tanpa_provinsi > 0` pertama kali | `wilayah.tanpa-provinsi` (sebaran-wilayah.tsx:127) | Sebagian pengaduan tidak mencantumkan provinsi sehingga tidak masuk daftar. |

---

## 8. Anchor yang perlu ditambah

Semua berkas di bawah `sigap/resources/js/`. Nomor baris mengacu ke elemen yang diberi atribut.

### 8.1 `layouts/admin-layout.tsx`

| `data-tour` | Baris | Elemen |
|---|---|---|
| `admin.logo` | 154 | `Link` logo "Contact Center" |
| `admin.sidebar` | 169 | `nav aria-label="Menu admin"` (dipakai di sidebar desktop dan laci HP) |
| `admin.menu-grup-{key}` (`kerja`, `pengetahuan`, `konfigurasi`, `admin`) | 174 | `div` per kelompok |
| `admin.menu-{fitur}` untuk item ber-`fitur` (mis. `admin.menu-matriks`, `admin.menu-tiket`, `admin.menu-pesan_masuk`, `admin.menu-rujukan`, `admin.menu-input_manual`, `admin.menu-tiket_internal`, `admin.menu-pengetahuan`, `admin.menu-wilayah`, `admin.menu-kanal`, `admin.menu-portal`, `admin.menu-pengaturan`, `admin.menu-kesehatan_ai`, `admin.menu-log_aktivitas`) | 419 | `Link` di `NavLink`; perlu field baru `tour` di `NavEntry` (`admin-layout.tsx:55-66`) atau diturunkan dari `fitur` |
| `admin.menu-daftar-admin`, `admin.menu-unit-kerja`, `admin.menu-panduan-layanan` | 419 | item tanpa `fitur` (`admin-layout.tsx:105`, `109`, `110`) |
| `admin.lencana-pesan`, `admin.lencana-rujukan` | 433 | `span` lencana di `NavLink`, dibedakan per `item.href` |
| `admin.antrean-menunggu` | 198 | `div` "Menunggu petugas" |
| `admin.keluar-sidebar` | 226 | tombol "Keluar" di bawah sidebar |
| `admin.ciutkan-menu` | 239 | tombol "Ciutkan menu" |
| `admin.lebarkan-menu` | 250 | tombol "Lebarkan menu" |
| `admin.laci-menu` | 284 | `div role="dialog"` laci HP |
| `admin.tutup-menu` | 287 | tombol "Tutup menu" |
| `admin.buka-menu` | 303 | tombol "Buka menu" |
| `admin.remah-roti` | 311 | `nav aria-label="Remah roti"` |
| `admin.pusat-panduan` | 321 (sisip baru sebelum 322) | tombol baru "Pusat Panduan" |
| `admin.tema` | 322 | `ThemeToggle`; perlu prop `data-tour` diteruskan di `components/sigap/accessibility.tsx:28` |
| `admin.notifikasi` | 323 | `NotificationBell`; perlu prop `data-tour` diteruskan di `components/sigap/notification-bell.tsx:104` |
| `admin.menu-akun` | 326 | tombol pemicu menu akun |
| `admin.pengaturan-akun` | 353 | item "Pengaturan akun" |
| `admin.keluar` | 357 | item "Keluar" |
| `admin.judul-halaman` | 371 | `h1` |
| `admin.aksi-halaman` | 380 | wadah `actions` |
| `admin.pesan-flash` | 384 | kotak pesan flash |

`AdminStat` (`admin-layout.tsx:447-497`) perlu prop opsional `tour?: string` yang dipasang di `div` terluar (baris 473), dipakai oleh kartu KPI Matriks.

### 8.2 Pusat Panduan (komponen baru, mis. `components/sigap/pusat-panduan.tsx`)

`panduan.panel`, `panduan.cari`, `panduan.mulai-di-sini`, `panduan.tur-halaman-ini`, `panduan.daftar-tur`, `panduan.latihan`, `panduan.sakelar-tawaran`, `panduan.ulangi-sambutan`.

### 8.3 `pages/admin/matriks.tsx`

| `data-tour` | Baris | Elemen |
|---|---|---|
| `matriks.aksi` | 403 | wadah periode, provinsi, Print |
| `matriks.periode` | 405 | `SelectTrigger` periode |
| `matriks.provinsi` | 422 | `SelectTrigger` provinsi |
| `matriks.print` | 438 | tombol "Print" |
| `matriks.saringan-aktif` | 450 | bilah "Disaring:" |
| `matriks.lepas-semua` | 463 | tombol "Lepas semua" |
| `matriks.kpi` | 840 | `div` grid KPI |
| `matriks.kpi-laporan` | 841 | `AdminStat` "Laporan masuk" |
| `matriks.kpi-pelapor` | 842 | `AdminStat` "Jumlah pelapor" |
| `matriks.kpi-berjalan` | 843 | `AdminStat` "Tiket berjalan" |
| `matriks.kpi-lewat-tenggat` | 850 | `AdminStat` "Lewat tenggat" |
| `matriks.kpi-tepat-waktu` | 851 | `AdminStat` "Selesai tepat waktu" |
| `matriks.kpi-lama` | 859 | `AdminStat` "Lama penyelesaian" |
| `matriks.kartu-matriks` | 892 | `Card` kartu matriks |
| `matriks.tampilan` | 896 | grup "Tabel"/"Grafik" |
| `matriks.sumbu` | 922 | `nav aria-label="Sumbu baris matriks"` |
| `matriks.grafik-matriks` | 948 | wadah `StackedBarChart` |
| `matriks.tabel-rekap` | 963 | `table` matriks |
| `matriks.baris-pertama` | 1011 | tombol nama pada baris pertama yang punya `param` (pasang hanya pada indeks pertama yang bisa diklik) |
| `matriks.baris-ews-terbanyak` | 1011 | tombol nama pada baris dengan `ews` terbesar (dihitung di render) |
| `matriks.sel-angka` | 1031 | `MatrixCell` pertama bernilai > 0 di kolom "Menunggu" |
| `matriks.kolom-lewat-tenggat` | 981 | `th` "Lewat tenggat" |
| `matriks.kolom-sla` | 983 | `th` "SLA" |
| `matriks.alur` | 664 | `Card` FlowCard |
| `matriks.pintu-masuk` | 673 | kotak "Pintu masuk" |
| `matriks.tahap` | 700 | `Link` tahap pertama ("Menunggu") |
| `matriks.tahap-akhir` | 736 | wadah "Selesai"/"Ditolak" |
| `matriks.tanpa-tiket` | 757 | baris "Ditangani tanpa tiket" |
| `matriks.tren` | 500 | `Card` tren |
| `matriks.komposisi-status` | 506 | `Card` komposisi status |
| `matriks.dampak-pie` | 1202 | `Card` "Tingkat dampak aduan" |
| `matriks.peta` | 1499 | `Card` peta |
| `matriks.ikm` | 1228 | `Card` IKM (sorotan utama gauge di 1233) |
| `matriks.ikm-tahunan` | 1246 | `dl` IKM per tahun |
| `matriks.ikm-unsur` | 1272 | `ul` nilai per unsur |
| `matriks.ikm-lama` | 1316 | kalimat survei lama |
| `matriks.layanan-chat` | 1375 | `Card` "Layanan chat TARA" |
| `matriks.layanan-petugas` | 1383 | wadah `FunnelChart` (bagian drill petugas di dalam komponen grafik) |
| `matriks.kinerja-petugas` | 1423 | `Card` "Kinerja petugas" |
| `matriks.kinerja-tabel` | 1434 | wadah tabel ringkas |
| `matriks.kinerja-semua` | 1470 | tombol "Tampilkan semua {n} petugas" |
| `matriks.target-sla` | 1140 | `Card` "Target SLA per tingkat dampak" |
| `matriks.sla-dampak` | 1331 | `Card` "Ketepatan waktu tiap tingkat dampak" |
| `matriks.perlu-tindakan` | 1579 | `Card` "Perlu tindakan" |
| `matriks.perlu-tindakan-tiket-pertama` | 1613 | `Link` nomor tiket baris pertama |
| `matriks.buka-di-tiket` | 1590 | tautan "Buka di Manajemen Tiket" |
| `matriks.ews-luar-periode` | 1568 | strip "Tidak ada tiket lewat tenggat pada periode ini, …" |
| `matriks.kosong` | 1689 | `Card` panel kosong |
| `matriks.daftar-tiket` | 558 | `section id="daftar-tiket"` |
| `matriks.daftar-aksi` | 389 | tombol mata "Lihat detail" pada baris pertama |
| `matriks.daftar-baris-ews` | 609 | baris pertama dengan `overdue` (lewat `rowClassName` tidak bisa; perlu prop `rowAttributes` di `DataTable`) |
| `matriks.daftar-cari` | `components/sigap/data-table.tsx` kolom cari (sekitar 203) | perlu prop `tourPrefix` di `DataTable` |
| `matriks.daftar-penyaring` | `components/sigap/data-table.tsx` wadah penyaring (sekitar 233) | idem |

### 8.4 `pages/admin/sebaran-wilayah.tsx`

| `data-tour` | Baris | Elemen |
|---|---|---|
| `wilayah.info` | 40 | kotak info |
| `wilayah.kosong` | 47 | kotak kosong |
| `wilayah.tabel` | 51 | wadah tabel |
| `wilayah.provinsi-pertama` | 69 | `Link` provinsi baris pertama |
| `wilayah.lokasi` | 86 | sel "Lokasi teratas" baris pertama |
| `wilayah.lewat-sla` | 106 | sel "Lewat SLA" baris pertama |
| `wilayah.tanpa-provinsi` | 127 | catatan tanpa provinsi |

### 8.5 Data tambahan untuk mesin tur

- `app/Http/Middleware/HandleInertiaRequests.php:47-55`: tambah `cakupan_tiket` (`FeatureAccess::ticketScope()`), `sumber_akses` (`FeatureAccess::source()`), `unit` (nama singkat unit kerja), dan `punya_unit` (bool) ke `auth.user`.
- Status kemajuan tur per pengguna: lihat `09-arsitektur-teknis.md`.

---

## 9. Temuan

1. **Kartu Matriks yang tidak ikut cakupan unit.** "Layanan chat TARA" (`MatrixService.php:296-341`), "Ditangani tanpa tiket" (`MatrixService.php:254-285`), kepuasan chat (`ChatSatisfaction.php:50-69`), dan IKM per tahun (`SurveyQuestionnaire.php:201-233`) dihitung untuk seluruh Contact Center. Admin bercakupan unit melihat angka nasional di samping angka unitnya, tanpa penanda. Kartu layanan menulis "Tidak ikut saringan di atas", tetapi tidak menyebut cakupan. Komentar kode menyebut ini disengaja ("tidak terikat kawasan"), namun sejak ada cakupan unit maknanya berubah. Usulan: beri label "Seluruh Contact Center" untuk admin cakupan unit, atau sembunyikan.
2. **Tautan tanpa pemeriksaan akses di Matriks dan Sebaran Wilayah.** "Buka Pesan Masuk" (`matriks.tsx:1377`) tampil walau tidak punya `pesan_masuk` (server 403, `AdminController.php:510`). "Dirujuk ke portal" (`matriks.tsx:763`) ke `/admin/rujukan` tanpa cek `rujukan` (`ReferralController.php:41`). Sel matriks (`matriks.tsx:1035`), grafik matriks (`matriks.tsx:956`), nama di grafik petugas (`matriks.tsx:1430`), "Buka di Manajemen Tiket" (`matriks.tsx:1590`), dan nama provinsi Sebaran Wilayah (`sebaran-wilayah.tsx:70`) ke `/admin/tiket` tanpa cek `tiket` (`AdminController.php:148`). Panel kosong sudah benar memakai `can()` (`matriks.tsx:1724`); pola yang sama perlu diterapkan di tempat lain.
3. **Matriks kosong menyesatkan untuk admin tanpa fitur tiket.** Admin dengan `matriks` tetapi tanpa `tiket` dan `tiket_internal` mendapat `whereRaw('1 = 0')` (`Ticket.php:379`). Semua angka 0 dan panel berkata "Belum ada tiket pada periode ini", padahal tiketnya ada. Kombinasi ini bisa dibuat di checklist (`matriks` Lihat saja).
4. **Saringan klik hilang saat pindah ke Manajemen Tiket.** `ticketUrl` (`matriks.tsx:309-310`) hanya membawa `provinsi`, `periode`, parameter baris, dan `status`. Bila pengguna sudah menyaring `kanal=web` lalu mengganti sumbu ke Kategori dan mengklik sel, saringan kanal tidak terbawa. Tautan "Buka di Manajemen Tiket" di kartu "Perlu tindakan" (`matriks.tsx:551`) hanya membawa `ews`, `periode`, `provinsi`; jumlahnya bisa jauh lebih besar dari angka kartu.
5. **Tiket internal ikut di Matriks, tidak di Manajemen Tiket.** Matriks memakai `scopedTickets()` tanpa `public()` (`AdminController.php:96`, `AdminController.php:107`), Manajemen Tiket memakai `->public()` (`AdminController.php:151`). Admin dengan `tiket_internal` melihat total Matriks lebih besar dari Manajemen Tiket. Baris kanal "Formulir internal pegawai" sengaja tidak ditautkan (`MatrixService.php:439-440`), tetapi tiket internal tetap ikut di sumbu lain (kategori, petugas) yang selnya ditautkan ke Manajemen Tiket, sehingga angka sel dan daftar di sana bisa berbeda.
6. **Prop `own_region` tidak dipakai.** `AdminController.php:139-141` mengirim `own_region` dengan komentar "A-11: admin kawasan hanya melihat kawasannya sendiri", tetapi `matriks.tsx` tidak mendeklarasikan atau memakainya (`matriks.tsx:197-204`), dan wilayah tidak lagi membatasi tiket (`Ticket.php:368-370`). Komentar menyesatkan pembaca kode.
7. **Rute CRUD kawasan tanpa antarmuka.** `POST/PUT/DELETE /admin/kawasan` (`web.php:203-205`) masih aktif, tetapi `sebaran-wilayah.tsx` hanya membaca. Arti `wilayah` Kelola di checklist ("Tambah, ubah, dan hapus semua kawasan", `Feature.php:84`) dan Lihat ("Admin Kawasan tetap bisa mengubah kawasannya sendiri") menjanjikan hal yang tidak bisa dilakukan dari layar. `storeRegion` dan `destroyRegion` mencatat audit dengan subjek `null`.
8. **Label peran "Admin Kawasan" untuk semua admin non-Super Admin.** `admin-layout.tsx:130` menulis "Admin Kawasan" untuk petugas unit dan pemilah juga. Bisa membingungkan petugas unit yang tidak punya kawasan. Usulan: tampilkan nama unit kerja bila ada.
9. **Nama kelompok berbeda.** Sidebar menyebut kelompok keempat "Administrasi" (`admin-layout.tsx:79`), checklist hak akses menyebut "Pemantauan" (`feature-access.tsx:24`).
10. **"Menunggu petugas" tampil untuk admin tanpa akses chat.** Bagian ini selalu dirender saat sidebar lebar (`admin-layout.tsx:197-221`). Untuk admin tanpa `pesan_masuk`, `chat_waiting` bernilai null (`HandleInertiaRequests.php:60`) sehingga tertulis "Tidak ada antrean.", seolah antrean kosong padahal tidak boleh dilihat.
11. **Lonceng notifikasi tidak menyimpan riwayat.** Isi lonceng hanya di state React (`notification-bell.tsx:59`); `AdminLayout` dirender di dalam setiap halaman, sehingga pindah halaman lewat Inertia mengosongkan daftar. Tanpa Reverb (`echoIsConfigured()` false) lonceng tidak pernah berisi. Tur tidak boleh menjanjikan riwayat notifikasi.
12. **"Terbitkan Pengetahuan" tanpa menu.** `Feature::TerbitkanPengetahuan` punya halaman `/admin/pengetahuan/tinjau` dan bisa menjadi `home()`, tetapi tidak ada di `NAV` (`admin-layout.tsx:82-113`). Admin yang hanya punya fitur ini tidak punya menu untuk kembali. Urutan `home()` juga berbeda dari urutan sidebar (Tiket Internal sebelum Pesan Masuk di `Feature::cases()`, sebaliknya di sidebar).
13. **Data persona tidak tersedia di layar.** Cakupan tiket, sumber akses, dan unit kerja tidak ada di shared props (`HandleInertiaRequests.php:47-55`). Cakupan hanya dikirim ke halaman Manajemen Tiket. Tur tidak bisa membedakan P3 dan P5 tanpa tambahan ini.
14. **Dua definisi "tepat waktu" di kartu Kinerja petugas.** Batang "Selesai tepat waktu" menghitung tiket selesai tanpa tenggat sebagai tepat (`MatrixService.php:368-369`), sedangkan kolom "Selesai tepat SLA" hanya tiket bertenggat (`MatrixService.php:375`). Petugas dengan banyak tiket tanpa tenggat terlihat hijau penuh di grafik tetapi persennya "—" atau rendah.
15. **Tren "selesai" dan tahap "Selesai" berbeda dasar.** Tren menghitung `resolved_at` di rentang termasuk tiket lama (`MatrixService.php:590-594`, `MatrixService.php:634`), tahap dan KPI menghitung tiket yang masuk di periode. Tidak salah, tetapi tidak dijelaskan di layar.
16. **Penghitungan pelapor.** Kunci pelapor (`MatrixService.php:45`) memprioritaskan akun, lalu NIK, surel, telepon. Orang yang sama yang sekali melapor dengan akun dan sekali tanpa akun dihitung dua kali. Jumlah kolom "Pelapor" per baris bisa melebihi "Total". Keduanya wajar, tetapi perlu dijelaskan di tur (sudah dimasukkan ke F-MATRIKS-01).
17. **"Lama penyelesaian" hari kalender, SLA hari kerja.** Keterangan kartu sudah menyebut "hari kalender" (`matriks.tsx:863`), tetapi tanpa penjelasan, angka 6 hari bisa dibaca melanggar target 7 hari kerja atau sebaliknya.
18. **Sebaran Wilayah tanpa periode.** Halaman selalu sepanjang waktu (`AdminController.php:999-1011`), sedangkan Matriks bawaan bulan berjalan. Angka provinsi yang sama berbeda jauh antara dua halaman tanpa penjelasan di layar Sebaran Wilayah. Tautan provinsi ke Manajemen Tiket juga tanpa periode.
19. **Cetakan tidak menyebut saringan klik.** Baris cetak hanya "Periode: … · Provinsi: …" (`matriks.tsx:445-447`), sedangkan bilah "Disaring:" disembunyikan saat cetak (`matriks.tsx:450`). Rekap yang tersaring kanal, kategori, atau petugas tercetak tanpa keterangan bahwa angkanya terpotong.
20. **Catatan "pengaduan lama" di Sebaran Wilayah kurang tepat.** "{n} pengaduan lama belum mencantumkan provinsi" (`sebaran-wilayah.tsx:128`), padahal tiket internal pegawai memang tidak berprovinsi (`MatrixService.php:519`) dan ikut terhitung bila admin punya `tiket_internal`.
21. **Admin cakupan unit tanpa unit kerja tidak melihat apa pun tanpa penjelasan.** `ticketUnitIds()` mengembalikan `[]` (`FeatureAccess.php:95`), sehingga Matriks, Manajemen Tiket, dan Sebaran Wilayah kosong. Tidak ada pesan di layar. Tur mengisi celah ini dengan `T-ADMIN-06`, tetapi sebaiknya server memberi pesan.
22. **Tidak ada penanda kunjungan pertama.** Tidak ada kolom seperti `last_login_at` atau penyimpanan status tur di `users`. Tur sambutan "sekali saat pertama masuk" butuh penyimpanan baru (lihat `09-arsitektur-teknis.md`).
23. **Data latihan harus dikecualikan di banyak tempat.** Sebagian besar angka tiket lewat `Ticket::scopeVisibleTo()`, tetapi `withoutTicket()`, `serviceFunnel()` (`MatrixService.php:254-341`), `ChatSatisfaction::summary()`, `SurveyQuestionnaire::publicSummary()`, dan query `Survey` di `MatrixService::survey()` langsung membaca tabel tanpa scope itu. Agar data latihan tidak masuk Matriks, IKM, dan Sebaran Wilayah, pengecualian harus ditambahkan di setiap query ini, bukan hanya di `scopeVisibleTo()`.
