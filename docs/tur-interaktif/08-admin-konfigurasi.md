# 08 · Admin: konfigurasi, petugas, unit kerja, dan pemantauan

Bagian plan tur interaktif untuk halaman konfigurasi dan pemantauan panel admin Contact Center Kementerian Transmigrasi:

| Halaman | Rute | Halaman React | Controller |
|---|---|---|---|
| Manajemen Kanal | `/admin/kanal` | `resources/js/pages/admin/kanal.tsx` | `AdminController::kanal`, `storeChannel`, `syncChannel` (AdminController.php:1087-1151) |
| Pengaturan | `/admin/pengaturan` | `resources/js/pages/admin/pengaturan.tsx`, `components/sigap/kanal-publik-form.tsx` | `AdminController::pengaturan`, `updatePengaturan`, `updateKanalPublik`, `updateOwnProfile`, `storeCategory`, `destroyCategory` (AdminController.php:1155-1304) |
| Daftar Admin | `/admin/petugas` | `resources/js/pages/admin/admins.tsx`, `components/sigap/feature-access.tsx` | `AdminController::admins` s.d. `updateAdminAccess` (AdminController.php:672-866), `app/Modules/Access/*` |
| Unit Kerja | `/admin/unit-kerja` | `resources/js/pages/admin/unit-kerja.tsx` | `UnitController` |
| Kesehatan AI | `/admin/kesehatan-ai` | `resources/js/pages/admin/kesehatan-ai.tsx` | `AiHealthController`, `App\Modules\Ai\AiHealth` |
| Log Aktivitas | `/admin/log-aktivitas` | `resources/js/pages/admin/log-aktivitas.tsx` | `AdminController::activityLog` (AdminController.php:944) |

Semua isi di bawah diambil dari kode. Rujukan `file:baris` memakai path relatif dari `sigap/`.

---

## 1. Peta hak akses halaman ini

Panel admin hanya untuk peran `admin_kawasan` (label "Admin Kawasan") dan `super_admin` (label "Super Admin") (routes/web.php:132, app/Enums/UserRole.php). Hak akses per fitur ditentukan `App\Modules\Access\FeatureAccess`.

| Halaman | Kunci fitur | Lihat berarti | Kelola berarti | Catatan |
|---|---|---|---|---|
| Manajemen Kanal | `kanal` | "Daftar kanal dan riwayat sinkron" | "Tambah kanal dan sinkron integrasi" | Bawaan Admin Kawasan: Lihat (FeatureAccess.php:38) |
| Pengaturan | `pengaturan` | "Lihat SLA, kategori, notifikasi, kanal publik" | "Ubah pengaturan, kanal publik, dan kategori" | Tab "Profil saya" terbuka untuk semua admin, tanpa fitur (AdminController.php:1157-1170) |
| Daftar Admin | tidak ada | - | - | Khusus Super Admin, tidak bisa dicentang (routes/web.php:220, Feature.php:7-12) |
| Unit Kerja | tidak ada | - | - | Khusus Super Admin, tidak bisa dicentang |
| Kesehatan AI | `kesehatan_ai` | "Pantau kinerja dan anggaran AI" | tidak ada tingkat Kelola | Tidak ada di bawaan Admin Kawasan; bisa dicentang Super Admin |
| Log Aktivitas | `log_aktivitas` | "Riwayat tindakan semua admin" | tidak ada tingkat Kelola | Tidak ada di bawaan Admin Kawasan; bisa dicentang Super Admin |

Menu samping disaring di `resources/js/layouts/admin-layout.tsx:106-112` dan `:126`: menu berfitur muncul bila admin punya fitur itu minimal Lihat; "Daftar Admin" dan "Unit Kerja" hanya untuk Super Admin. Membuka URL fitur tanpa hak mendapat 403 dengan pesan "Anda belum diberi akses ke fitur {nama fitur}." (app/Http/Controllers/Controller.php:17).

### 1.1 Urutan penentu hak akses Admin Kawasan

Dari `FeatureAccess::source()` dan `grants()` (FeatureAccess.php:54-62, 136-152):

1. **Diatur khusus** (`users.fitur` tidak null): checklist milik admin itu sendiri. Cakupan tiket memakai `users.cakupan_tiket`.
2. **Ikut unit kerja** (admin punya unit dan `units.fitur` unit itu tidak null): checklist fitur bawaan unit.
3. **Bawaan peran**: `ADMIN_KAWASAN_DEFAULT` = Matriks Lihat, Manajemen Tiket Kelola, Pesan Masuk Kelola, Rujukan Lihat, Input Manual Kelola, Basis Pengetahuan Kelola, Sebaran Wilayah Lihat, Manajemen Kanal Lihat, Katalog Portal Lihat, Pengaturan Lihat (FeatureAccess.php:29-40).

Cakupan tiket (`FeatureAccess::ticketScope`, FeatureAccess.php:76-84): Super Admin selalu "semua". Admin "Diatur khusus" memakai pilihannya sendiri; admin lain memakai `cakupan_tiket` unit kerjanya, **walaupun fitur unit belum diatur**. Cakupan "unit" berarti hanya tiket yang didisposisikan ke unitnya dan sub-unitnya (`selfAndDescendantIds`). Admin bercakupan unit tanpa unit kerja tidak melihat tiket apa pun (FeatureAccess.php:86-104).

Super Admin selalu punya semua fitur pada tingkat tertinggi. Akun nonaktif tidak punya fitur apa pun (`allows()` memeriksa `is_active`, FeatureAccess.php:154-162).

### 1.2 Apa yang dilihat petugas setelah Super Admin mengubah sesuatu

| Perubahan | Kapan berlaku | Yang terlihat oleh petugas |
|---|---|---|
| Hak akses (khusus atau unit) | Permintaan halaman berikutnya. `auth.user.fitur` dikirim ulang setiap permintaan Inertia (HandleInertiaRequests.php:53-54) | Menu bertambah atau hilang. Tombol aksi yang butuh Kelola hilang (contoh: "Tambah kanal" disembunyikan, kanal.tsx:174). Halaman yang sedang terbuka tetap tampil sampai pindah halaman |
| Fitur dicabut saat petugas sedang di halaman itu | Saat aksi atau pindah halaman | 403 "Anda belum diberi akses ke fitur ...". Membuka `/admin` membawa petugas ke fitur pertama yang ia punya (AdminController.php:82-88) |
| Semua fitur dicabut | Halaman berikutnya | `/admin` mengalihkan ke `/admin/pengaturan` dengan pesan "Akun Anda belum diberi akses fitur apa pun. Hubungi Super Admin." (AdminController.php:87) |
| Unit kerja diganti | Halaman berikutnya | Bila "Ikut unit kerja": fitur dan cakupan tiket ikut unit baru. Bila "Diatur khusus": fitur tidak berubah |
| Cakupan tiket jadi "Hanya tiket unitnya" | Halaman berikutnya | Daftar tiket menyusut ke tiket yang didisposisikan ke unitnya; notifikasi tiket juga hanya untuk tiket unitnya (NotificationService.php:86-89) |
| Akun dinonaktifkan | Segera | Semua sesi web (bila driver sesi `database`), token API, dan "ingat saya" diputus (AdminController.php:870-877). Permintaan berikutnya ditolak `EnsureRole` dan tercatat `auth.blocked_inactive` (EnsureRole.php:35, 67) |
| Email petugas diisi | Notifikasi berikutnya | Notifikasi tiket baru, status, EWS, rujukan mulai masuk ke email; tanpa email hanya lonceng di panel |

---

## 2. Fakta sistem per halaman (bahan wajib penulis popover)

### 2.1 Manajemen Kanal

- **Isi tabel "Kanal terdaftar"** dari tabel `channels` (AdminController.php:1092-1101): kolom "Kanal" (nama + akun), "Jenis" (`ChannelType::label`: "Media Sosial", "Kantor Pemerintahan", "Kanal Nasional", "Internal"), "Tautan", "Status" (kosong ditampilkan "Aktif", kanal.tsx:130).
- **Peran daftar ini terbatas.** Di alur web, tiket tidak pernah diberi `channel_id` (Input Manual memakai kolom `source`, TicketIntake.php:72-77). Daftar ini tidak tampil di beranda publik; kanal yang dilihat warga diatur di Pengaturan, tab "Kanal resmi publik" (PublicChannels.php:11-12 menyebut keduanya sengaja terpisah). Daftar ini hanya dipakai API publik `GET /api/v1/katalog/kanal` (routes/api.php:55) dan ringkasan `StatsService::publicOverview` (dipakai API). Tur harus menyebut ini supaya admin tidak mengira menambah kanal di sini mengubah beranda.
- **Dialog "Tambah kanal"** (kanal.tsx:189-275): dua jenis, "Media sosial" dan "Kantor pengaduan".
  - Media sosial: "Platform" (Instagram, Facebook, X / Twitter, TikTok; disimpan di `account_name`), "Nama akun / username" (`name`), "Tautan akun" (`url`).
  - Kantor pengaduan: "Nama instansi / kantor" (`name`), "Penanggung jawab (PIC)" (`account_name`), "Tautan (opsional)".
  - Tombol "Simpan kanal" mengirim `POST /admin/kanal`. Validasi server (AdminController.php:1117-1123): `type` salah satu `sosmed|kantor|nasional|internal`, `name` wajib maks 120, `account_name` dan `url` boleh kosong, `url` harus http/https. Berhasil: flash "Kanal berhasil ditambahkan.", log `channel.created`.
  - Tidak ada tombol ubah atau hapus kanal di layar.
- **"Integrasi kanal nasional"** (kanal.tsx:286-344): dua kartu dari `ChannelAdapterManager::keys()` (`sp4n`, `wbs`), dengan label "Uji coba". Keterangan di layar sudah jujur: adapter masih stub, data belum dari sistem sungguhan.
  - **Integrasi ini stub, bukan integrasi nyata.** `Sp4nLaporStubAdapter` dan `WbsStubAdapter` tidak memanggil jaringan; setiap sinkron menulis satu baris `channel_sync_logs` dengan angka tetap 950 dan 30, status "berhasil", pesan "STUB: ..." (Sp4nLaporStubAdapter.php:16-36, WbsStubAdapter.php:15-34). Tidak ada tiket yang benar-benar ditarik.
  - "Sinkron sekarang" (`POST /admin/integrasi/{key}`, butuh `kanal` Kelola) menulis log sinkron, memperbarui `last_synced_at` kanal yang namanya mengandung "SP4N" atau "Whistle", mencatat `channel.synced`, dan flash "Sinkronisasi {key} selesai ({n} data)." (AdminController.php:1130-1151).
  - Terjadwal setiap hari 06.00 (`sigap:sync-channels`, bootstrap/app.php:29).
- **"Riwayat sinkronisasi"**: 50 log terbaru, kolom "Kanal", "Waktu", "Data ditarik" (ditulis "{n} tiket"), "Hasil" ("Berhasil"/"Gagal"; pesan muncul sebagai tooltip). Subjudul halaman menghitung "{n} sinkronisasi gagal" bila ada.
- **Mode Lihat**: tombol "Tambah kanal" dan "Sinkron sekarang" tidak tampil; muncul kotak info "Anda dapat melihat kanal. Penambahan kanal dan sinkronisasi integrasi nasional butuh akses Kelola dari Super Admin." (kanal.tsx:182-187).

### 2.2 Pengaturan

Tab disimpan di hash URL (`#profil`, `#sla`, `#kategori`, `#notifikasi`, `#kanal`, pengaturan.tsx:31-45). Tanpa fitur `pengaturan`, hanya tab "Profil saya" yang ada. Dengan Lihat saja, tab lain diberi label kecil "lihat" (pengaturan.tsx:162), semua isian `fieldset disabled`, tombol simpan nonaktif, dan muncul kotak info "Anda dapat melihat pengaturan sistem. Mengubah SLA, kategori, notifikasi, dan kanal publik butuh akses Kelola dari Super Admin. Profil Anda sendiri tetap dapat diperbarui." (pengaturan.tsx:131-137). Server tetap menolak simpan tanpa Kelola (`requireFeature(..., Kelola)`).

Admin tanpa menu Pengaturan tetap bisa membuka tab profil dari menu akun "Pengaturan akun" (admin-layout.tsx:353).

#### Tab "Profil saya" (pengaturan.tsx:167-227)

- "Nama Lengkap", "Email Notifikasi" (keterangan: untuk notifikasi tiket baru, perubahan status, EWS, dan rujukan; kosongkan bila tidak ingin email), "Kata Sandi Saat Ini", "Kata Sandi Baru" (min. 12 karakter, huruf besar, huruf kecil, angka), "Konfirmasi Kata Sandi Baru", tombol "Simpan Profil".
- `PUT /admin/profil` (AdminController.php:1242-1276): email unik; kata sandi baru wajib kata sandi saat ini ("Masukkan kata sandi saat ini untuk mengganti kata sandi.", "Kata sandi saat ini tidak sesuai.", "Konfirmasi kata sandi tidak cocok."). Ganti kata sandi lewat `AccountService::updateProfile` yang mencabut sesi lain. Log `account.profile_updated`. Flash "Profil berhasil diperbarui.".

#### Tab "SLA & EWS" (pengaturan.tsx:229-267), judul kartu "Konfigurasi SLA & EWS"

Tiga isian dan tombol "Simpan Sistem" (`PUT /admin/pengaturan`). Efek nyata tiap isian:

| Isian di layar | Kunci setting | Efek nyata di kode |
|---|---|---|
| "Batas Waktu Respon Awal (Menit)" | `sla_response_minutes` (bawaan 60) | **Tidak dipakai di perhitungan apa pun.** Hanya dibaca untuk ditampilkan dan di API (AdminController.php:1176, Api/V1/Admin/MasterController.php:177). Lihat Temuan 1 |
| "Aktifkan Peringatan EWS" | `ews_enabled` (bawaan aktif) | Dipakai `sigap:ews-check` pukul 07.00 setiap hari (bootstrap/app.php:30, EwsCheckCommand.php:41). Bila mati, pemeriksaan dilewati seluruhnya |
| "Otomatisasi Disposisi Tiket" | `auto_disposition` (bawaan mati) | **Tidak dipakai di mana pun.** Disposisi tetap manual. Lihat Temuan 2 |

**Dari mana tenggat SLA sebenarnya.** Tenggat dihitung sekali saat tiket dibuat (`TicketService::insert`, TicketService.php:316-360) dari **tingkat dampak** tiket, bukan dari halaman Pengaturan:

| Dampak | Prioritas | Target respons awal | Tenggat selesai (`sla_due_at`) |
|---|---|---|---|
| Kritis | Darurat | 24 jam | 3 hari kerja |
| Tinggi | Prioritas | 72 jam | 7 hari kerja |
| Sedang | Umum | 120 jam | 14 hari kerja |
| Rendah | Umum | 120 jam | 14 hari kerja |

Sumber: `TicketImpact::resolveDays()`, `responseHours()`, `priority()` (app/Enums/TicketImpact.php:17-45). Hari kerja melewati Sabtu dan Minggu, belum termasuk libur nasional (SlaCalculator.php:86-100). Bila kategori punya `sla_days`, dipakai yang lebih ketat: `min(hari dampak, sla_days kategori)` (SlaCalculator.php:39-48). Kategori baru dari layar mendapat `sla_days` bawaan 14 dari skema (migrasi master, baris 17), jadi tidak mengubah apa pun; `sla_days` tidak bisa diubah dari layar. Target respons awal hanya ditampilkan di Input Manual (AdminController.php:410) dan dipakai untuk rata-rata waktu respons; tidak ada tenggat respons yang ditegakkan (`SlaCalculator::respondAt` tidak dipanggil).

Status SLA tiket: "berjalan", "terlambat", "terpenuhi" (SlaCalculator.php:69-84).

**Apa yang dilakukan EWS** (EwsCheckCommand.php:39-126): setiap hari 07.00, ambil tiket berstatus Baru, Verifikasi, atau Diproses yang `sla_due_at` sudah lewat dan belum pernah diperingatkan (`ews_notified_at` kosong), termasuk tiket internal. Setiap admin penerima (punya fitur Manajemen Tiket atau Tiket Internal dan tiket masuk cakupannya) menerima **satu ringkasan** "[Contact Center] Peringatan EWS - {n} tiket melewati SLA" lewat lonceng panel dan email, berisi maksimal 20 tiket. Tiket lalu ditandai supaya tidak diperingatkan lagi. Akibatnya, bila EWS dimatikan lalu dinyalakan kembali, semua tiket terlambat yang belum diperingatkan terkirim sekaligus pada pemeriksaan pertama.

#### Tab "Kategori laporan" (pengaturan.tsx:269-312), judul kartu "Manajemen Kategori Laporan"

- Isian "Tambah kategori baru..." dan tombol "+" (atau Enter): `POST /admin/kategori`, nama wajib maks 120, slug dibuat otomatis, `is_active` true. Flash "Kategori ditambahkan.", log `category.created` (AdminController.php:1278-1293).
- Ikon tempat sampah "Hapus kategori": `DELETE /admin/kategori/{id}` **langsung tanpa konfirmasi** (pengaturan.tsx:300). Tiket yang memakai kategori itu kehilangan kategorinya (`category_id` `nullOnDelete`, migrasi tiket baris 25). Flash "Kategori dihapus.", log `category.deleted`.
- Tempat kategori aktif muncul: formulir pengaduan publik (PengaduanFormController.php:26), pilihan Input Manual (AdminController.php:1371), saran tiket dari chat (AdminController.php:568), filter tiket (TicketFilters.php:154), rekap per kategori.

#### Tab "Notifikasi internal" (pengaturan.tsx:314-366), judul kartu "Notifikasi Tiket Internal"

- Keterangan di layar: tujuan notifikasi saat pegawai mengirim laporan gangguan sarana dan TIK.
- "Email PIC Biro Umum & TIK", "No. WhatsApp PIC (Eskalasi Kritis)", kotak nonaktif "Kirim WhatsApp otomatis untuk urgensi Kritis" (selalu mati, server memaksa `whatsapp_enabled=false`, AdminController.php:1204-1208). Tombol "Simpan Notifikasi".
- **Kedua isian tersimpan tetapi tidak dipakai pengirim notifikasi.** `NotificationService::settings()` tidak pernah dipanggil; notifikasi tiket internal dikirim ke admin aktif yang punya fitur Tiket Internal (NotificationService.php:76-90). Lihat Temuan 3.

#### Tab "Kanal resmi publik" (`KanalPublikForm`, kanal-publik-form.tsx), judul kartu "Kanal Resmi di Beranda & Katalog"

Disimpan sebagai satu setting `kanal_publik` lewat `PUT /admin/pengaturan/kanal-publik`, tombol "Simpan Kanal", pesan "Tersimpan." di samping tombol dan flash "Kanal beranda disimpan.", log `settings.updated` "Kanal resmi di beranda publik diperbarui." (AdminController.php:1223-1234). Cache setting dihapus saat simpan, jadi halaman publik langsung memakai nilai baru (Setting.php:30-34).

| Bagian | Isian | Tampil di mana |
|---|---|---|
| "Social Media" + "Tampilkan" | "Label tombol", "Email", "Hotline WhatsApp", "Akun media sosial" (Platform, Nama akun, URL; maks 10, tombol "Tambah akun") | Beranda: strip kanal resmi dan modal Social Media (`KanalResmi`, `SosmedList`, kanal-resmi.tsx:232-245). Katalog: bagian Social Media bila "Tampilkan" dicentang (katalog.tsx:115-119). Halaman chat: tombol "Hotline WA" dari `sosmed.whatsapp` (public/chat.tsx:130). Direktori kantor: WhatsApp dan akun sosmed Kantor Pusat (PublicChannels.php:118-143) |
| "Kantor" + "Tampilkan" | "Label tombol", "Nama kantor", "Alamat lengkap", "Telepon", "Jam layanan", "Latitude", "Longitude" (kosongkan keduanya untuk menyembunyikan peta) | Beranda: modal Kantor dan direktori kantor (Kantor Pusat paling atas, lalu balai). Katalog: direktori kantor |
| "Tautan langsung" (tiga kartu) | "Label tombol", "URL", "Deskripsi di Katalog", "Tampilkan" | Beranda dan Katalog (`activeLinks`, kanal-resmi.tsx:85). Dua di antaranya juga menjadi tombol di halaman chat (public/chat.tsx:129-132) |

Validasi (PublicChannels.php:212-244): WhatsApp hanya angka, spasi, `+ - ( )`, maks 30; URL harus `http(s)://...` atau path internal diawali `/`; URL tautan wajib bila "Tampilkan" dicentang. Nomor WhatsApp diubah menjadi tautan `wa.me` dengan awalan `0` diganti `62` (kanal-resmi.tsx:79-82).

Catatan untuk tur: kartu tautan langsung pertama adalah kanal nasional. Sesuai arahan, tur tidak menyorot kartu itu secara khusus; popover menyebut "tautan langsung" secara umum.

### 2.3 Daftar Admin

- **Hanya Super Admin** (route group `role:super_admin`, routes/web.php:220-228; `authorize('manageAdmins')`).
- Subjudul: "{n} akun petugas · {n} aktif · {n} belum punya email notifikasi" (admins.tsx:260).
- **Tabel** (admins.tsx:104-208): "Petugas" (inisial, nama, NIP), "Email Notifikasi" (ubah di tempat), "Unit Kerja" (pilih di tempat), "Peran", "Status", "Hak akses" (sumber + ringkasan seperti "9 fitur · 6 Kelola", dan "Tiket unitnya · " bila cakupan unit), tombol tindakan (ikon titik tiga). Filter "Semua Peran" dan "Semua Status", cari "Cari nama atau NIP…".
- **"Tambah admin"** (admins.tsx:262-332). Deskripsi dialog: "Akun langsung aktif. Sampaikan kata sandi awal secara langsung, bukan lewat chat." Isian: "Nama lengkap"*, "NIP / ID pegawai"*, "Email notifikasi", "Peran"* (keterangan per peran), "Unit kerja" (hanya unit aktif), "Kata sandi awal"* (min. 12, huruf besar, huruf kecil, angka). Tombol "Simpan admin". Server: `adminRules` (AdminController.php:916-930): NIP unik (dipakai sebagai username masuk), email unik, peran `admin_kawasan|super_admin`, unit aktif ("Unit kerja tidak ditemukan atau sudah nonaktif."). Akun dibuat aktif, hak akses "Ikut unit kerja" (kolom `fitur` null). Log `admin.created`. Flash "Admin baru berhasil disimpan.". Tidak ada email sambutan yang dikirim.
- **Email di tempat** (admins.tsx:487-556): ikon pensil, isian, tombol centang "Simpan email", tombol X "Batal". `PUT /admin/petugas/{id}/email`; kosong = hapus email. Flash "Email {nama} disimpan." atau "Email {nama} dihapus.", log `admin.email_updated`. Bila kosong tampil label "Belum ada email".
- **Unit di tempat** (admins.tsx:467-484): memilih unit di kolom **langsung menyimpan** tanpa konfirmasi (`PUT /admin/petugas/{id}/unit`). Pilihan "Tanpa unit". Flash "Unit kerja {nama} disimpan.", log `admin.unit_updated`. Tidak mengubah mode hak akses.
- **Menu tindakan** (admins.tsx:176-203): "Atur hak akses" (untuk Super Admin tertulis "Super Admin: semua fitur" dan nonaktif), "Nonaktifkan akun" / "Aktifkan kembali", "Hapus akun". Dua yang terakhir tidak muncul di baris akun sendiri.
- **Panel "Hak akses {nama}"** (`AccessSheet`, feature-access.tsx:197-371; dipasang di admins.tsx:357-375). Deskripsi: "Menentukan menu dan tombol yang muncul untuk admin ini. Perubahan berlaku saat halaman berikutnya dibuka."
  - "Sumber hak akses": "Ikuti unit kerja" (petunjuk sesuai keadaan: "Fitur bawaan unit {unit}.", "Unit {unit} belum diatur, jadi memakai akses bawaan Admin Kawasan.", atau "Belum punya unit kerja, jadi memakai akses bawaan Admin Kawasan.") atau "Atur khusus" ("Hanya checklist di bawah yang berlaku untuk admin ini.").
  - "Cakupan tiket": "Semua tiket" (untuk pemilah, misalnya petugas Contact Center; melihat tiket yang belum didisposisi) atau "Hanya tiket unitnya" (untuk bidang teknis; hanya tiket yang didisposisikan ke unitnya atau sub-unitnya; menanggapi setelah menekan Terima). Di mode "Ikuti unit kerja" pilihan ini terkunci dengan tulisan "mengikuti “Ikuti unit kerja”".
  - Checklist dikelompokkan "Kerja harian", "Pengetahuan & wilayah", "Konfigurasi", "Pemantauan". Tiap fitur tiga posisi "Tidak", "Lihat", "Kelola"; tingkat yang tidak tersedia digambar garis. Arti tiap tingkat tampil di bawah nama fitur (`Feature::meaning`). Catatan bawah: "Kelola sudah mencakup Lihat. Daftar Admin dan Unit Kerja selalu khusus Super Admin, dan Panduan Layanan terbuka untuk semua petugas."
  - Di mode "Atur khusus" ada tombol "Samakan dengan “Ikuti unit kerja”" (menyalin checklist warisan) dan "Kosongkan".
  - "Simpan hak akses": `PUT /admin/petugas/{id}/akses` dengan `mode` `unit|khusus`. Mode unit menghapus checklist dan cakupan khusus. Flash "Hak akses {nama} kini mengikuti unit kerjanya." atau "Hak akses khusus {nama} disimpan.", log `admin.access_updated` (AdminController.php:835-856).
  - Fitur yang perlu diingat: menulis draf pengetahuan = "Basis Pengetahuan" Kelola; menerbitkan = fitur terpisah "Terbitkan Pengetahuan" Kelola. Menerima atau mengembalikan disposisi butuh cakupan "Hanya tiket unitnya" dan "Manajemen Tiket" Kelola (TicketPolicy.php:64-74). Mendisposisikan tiket ke unit butuh "Disposisi Tiket" Kelola.
- **Nonaktifkan vs hapus**:
  - Dialog "Nonaktifkan {nama}?": "Akun langsung keluar dari semua perangkat dan tidak bisa masuk lagi. Tiket, chat, dan rujukan yang pernah ditangani tetap tercatat atas namanya. Akun dapat diaktifkan kembali kapan saja." Tombol "Nonaktifkan". Mengaktifkan kembali: "Akun dapat masuk lagi dengan kata sandi lamanya, dengan hak akses seperti sebelum dinonaktifkan." (admins.tsx:377-398).
  - Penjaga (AdminController.php:858-867): "Anda tidak bisa menonaktifkan akun Anda sendiri." dan "Tidak bisa menonaktifkan Super Admin aktif terakhir; panel admin akan terkunci." (sama untuk "menghapus").
  - **Aturan hapus**: admin yang punya jejak kerja hanya boleh dinonaktifkan (`AdminFootprint`, app/Modules/Access/AdminFootprint.php). Jejak dicek di: tiket (penanggung jawab, pelapor, peninjau, balasan, riwayat status, disposisi), chat, rujukan, basis pengetahuan, akun warga yang didaftarkan, dan log aktivitas. Karena setiap login tercatat di log aktivitas (`auth.login`), **admin yang pernah masuk sekali pun praktis tidak bisa dihapus**.
  - Dialog hapus bila ada jejak: judul "{nama} tidak bisa dihapus", isi "Akun ini sudah punya riwayat {jenis}. Menghapusnya akan membuat riwayat itu kehilangan nama petugas. Nonaktifkan saja: akun tidak bisa masuk, riwayat tetap utuh.", tombol "Tutup" dan "Nonaktifkan saja" (hanya bila masih aktif). Tanpa jejak: "Akun ini belum pernah dipakai bekerja, jadi aman dihapus permanen. Tindakan ini tidak bisa dibatalkan." tombol "Hapus permanen" (admins.tsx:400-433). Server menolak lagi dengan pesan "{nama} tidak bisa dihapus: {alasan}. Nonaktifkan saja agar riwayatnya tetap tercatat atas namanya.".
  - Log: `admin.activated`, `admin.deactivated`, `admin.deleted`.
- **Yang tidak ada di layar**: mengubah nama, NIP, atau peran admin lain, dan mengatur ulang kata sandi admin lain. Petugas yang lupa kata sandi bergantung pada "lupa sandi" lewat email (routes/web.php:89-92). Lihat Temuan 10.

### 2.4 Unit Kerja

- **Hanya Super Admin.** Subjudul: "Struktur unit Kementerian Transmigrasi. Pengaduan didisposisikan ke unit ini; unit bercakupan “Hanya tiket unitnya” hanya melihat tiket yang didisposisikan kepadanya."
- Kartu angka: "Unit Eselon I", "Unit aktif", "Petugas terhubung", "Unit tanpa petugas" (unit-kerja.tsx:175-180). Hitungan petugas hanya akun aktif (UnitController.php:33).
- Cari "Cari nama, singkatan, atau kode…" dan centang "Tampilkan unit nonaktif".
- **Pohon**: satu kartu per unit akar (biasanya Eselon I, latar berwarna), anak berindentasi. Tiap baris: nama (klik = ubah), kode, singkatan, tingkat, jumlah petugas atau "Belum ada petugas" (atau label "Nonaktif"), tombol "Sub-unit" (hanya unit aktif), tombol kunci "Fitur bawaan" (berisi ringkasan seperti "Tiket unit · 8 fitur · 3 Kelola"), ikon pensil "Ubah", ikon tempat sampah "Hapus" (unit-kerja.tsx:363-485).
- **"Unit baru" / "Sub-unit"** (unit-kerja.tsx:101-112, 242-358). Dialog "Unit baru" dengan deskripsi "Unit yang sudah punya sub-unit, petugas, atau tiket tidak bisa dihapus. Nonaktifkan saja agar riwayat tiket tetap merujuk unitnya." Isian: "Nama resmi"*, "Singkatan" ("Untuk tampilan ringkas, mis. Pusdatin"), "Kode"* ("Huruf besar, angka, tanda hubung"; otomatis huruf besar; dari "Sub-unit" terisi kode induk diikuti "-"), "Induk" ("Tanpa induk (unit teratas)" atau unit aktif; unit sendiri dan turunannya tidak bisa jadi induk), "Tingkat"* (Eselon I, Eselon II, Lainnya; dari "Sub-unit" Eselon I terisi Eselon II), "Urutan" ("Angka kecil tampil lebih dulu"), "Email unit" ("Opsional. Notifikasi tetap dikirim ke email masing-masing petugas."), centang "Aktif" ("Unit nonaktif tidak bisa dipilih untuk petugas atau disposisi baru."). Tombol "Tambah unit" atau "Simpan perubahan".
  - Validasi (UnitController.php:163-187): kode unik, pola `^[A-Z0-9-]+$` ("Kode hanya huruf besar, angka, dan tanda hubung (mis. SETJEN-HUKUM).", "Kode unit sudah dipakai."), induk tidak boleh diri sendiri atau turunannya ("Induk tidak boleh unit ini sendiri atau unit di bawahnya.").
  - Log `unit.created`, `unit.updated`, `unit.activated`, `unit.deactivated`. Flash "Unit {nama} ditambahkan." / "Unit {nama} diperbarui.".
- **"Fitur bawaan {unit}"** (AccessSheet, unit-kerja.tsx:225-240). Deskripsi: "Berlaku untuk Admin Kawasan di unit ini ({n} petugas) yang hak aksesnya “Ikuti unit kerja”. Admin yang diatur khusus dan Super Admin tidak terpengaruh. Sub-unit tidak ikut berubah; tiket sub-unit tetap terlihat oleh unit induknya."
  - Sumber: "Bawaan peran" ("Sama dengan akses Admin Kawasan sebelum ada checklist.") atau "Atur untuk unit ini" ("Checklist di bawah menjadi fitur bawaan admin di unit ini.").
  - **"Cakupan tiket" selalu bisa diubah di sini** (`alwaysEditable: true`), juga saat memilih "Bawaan peran". Server menyimpan cakupan dari kedua mode (UnitController.php:115-118).
  - `PUT /admin/unit-kerja/{id}/akses`, flash "Fitur bawaan unit {nama} disimpan." atau "Unit {nama} kini memakai akses bawaan peran.", log `unit.access_updated` (isi log menyebut mode dan cakupan).
- **Nonaktif vs hapus**: hapus hanya untuk unit yang belum dirujuk. Penghalang (UnitController.php:144-160): "masih punya sub-unit", "masih ada petugas di unit ini" (termasuk akun nonaktif), "sudah dipakai di tiket" (unit penangan, unit pelapor internal, termasuk tiket terhapus lunak, atau riwayat disposisi). Klik ikon hapus menampilkan konfirmasi di baris: "Yakin hapus" + "Batal", atau "Tidak bisa dihapus: {alasan}." + "Tutup". Pesan server: "Unit {nama} tidak bisa dihapus: {alasan}. Nonaktifkan saja agar riwayatnya tetap utuh." Menonaktifkan dilakukan lewat dialog ubah, centang "Aktif" dilepas.

### 2.5 Kesehatan AI

Halaman baca saja; tidak ada tombol yang mengubah konfigurasi. Semua batas diatur lewat variabel lingkungan oleh tim teknis (config/services.php:51-90). Tombol satu-satunya "Muat ulang" (kesehatan-ai.tsx:147-155) memuat ulang angka.

| Kartu (urut layar) | Isi | Sumber |
|---|---|---|
| "Status penyedia" (kesehatan-ai.tsx:160-185) | Label status, pil "Berjalan" / "Tanpa model" / "Perlu perhatian", keterangan, "Sampai {waktu}" bila ada, serta "Penyedia", "Model", "Jalur jawaban", "Batas per percakapan" | `AiHealth::status()` (AiHealth.php:138-159) |
| "Panggilan hari ini", "Tingkat galat", "Waktu respons P95", "Token hari ini" (kesehatan-ai.tsx:192-222) | Total panggilan dan rinciannya; persen galat dari panggilan ke penyedia (merah bila ≥20% dan ≥3 galat); P95 dan P50, sasaran P95 < 12 dtk; token dan rata-rata token per percakapan | `summarize()` (AiHealth.php:102-124) |
| "Anggaran token harian" (kesehatan-ai.tsx:415-466) | Terpakai dari batas, persen (hijau, kuning ≥80, merah ≥100), garis 80%. Bila tanpa batas, teks meminta mengisi `AI_DAILY_TOKEN_BUDGET` | `TokenBudget` |
| "Antrean & pemutus sirkuit" (kesehatan-ai.tsx:227-245) | "Menunggu di antrean jawaban", "Job jawaban gagal (24 jam)", "Kegagalan penyedia (2 menit terakhir)" {n} dari {ambang}; catatan ambang dan jeda sirkuit | `queueInfo()`, `CircuitBreaker` (jendela 120 detik) |
| "Panggilan per tugas" (kesehatan-ai.tsx:249-306) | Per tugas: "Jawab warga", "Saran tiket untuk petugas", "Usulan artikel dari dokumen": Panggilan, Berhasil, Galat, Cadangan, Ditolak, P50, P95, Token | `per_tugas` |
| "Panggilan AI per hari" (kesehatan-ai.tsx:309-328) | Grafik 14 hari (layar sempit 7 hari): Berhasil, Ditolak pengaman, Cadangan / dilewati, Galat | `trend()` |
| "Uji kualitas" (kesehatan-ai.tsx:469-571) | Hasil uji mingguan (Senin 03.00 WIB, hanya bila model sungguhan aktif, bootstrap/app.php:42-45): "Lulus"/"Gagal", alasan, "Pencarian tepat" (ambang 95%), "Klasifikasi tepat" (85%), "Tanpa sumber" (0), "Waktu jawab P95"; riwayat 8 uji | `ai_quality_runs` |
| "Galat terakhir" (kesehatan-ai.tsx:333-367) | 10 galat terbaru: tugas, waktu, jenis ("Galat", "Batas waktu", "Cadangan", "Ditolak pengaman"), arti kode | `errorMeaning()` (kesehatan-ai.tsx:80-92) |

Urutan status (yang paling mendesak menang) dan tindakan admin:

| Kode status | Label layar | Artinya | Tindakan yang dianjurkan tur |
|---|---|---|---|
| `nonaktif` | "AI dimatikan" | Semua percakapan langsung ke petugas | Pastikan petugas Pesan Masuk siaga. Bila tidak disengaja, hubungi tim teknis |
| `sirkuit_terbuka` | "Sirkuit terbuka" | Penyedia gagal ≥ ambang (bawaan 5) dalam 2 menit; model tidak dipanggil sampai jeda selesai (bawaan 5 menit), warga diteruskan ke petugas | Siagakan petugas sampai jam di "Sampai". Baca "Galat terakhir": `http_401/403` kunci API, `http_429` kuota, `http_5xx` server penyedia, `koneksi`/`timeout` jaringan. Bila sirkuit terus terbuka kembali, laporkan ke tim teknis beserta kodenya |
| `anggaran_habis` | "Anggaran habis" | Token hari ini mencapai batas; sampai tengah malam WIB warga diteruskan ke petugas | Siagakan petugas. Periksa "Token hari ini" dan token per percakapan untuk pola tak wajar. Keputusan menaikkan batas ada pada tim teknis |
| `uji` | "Mode uji" | Jawaban dibuat tanpa model sungguhan | Wajar di lingkungan uji. Bila muncul di produksi, laporkan ke tim teknis |
| `terganggu` | "Banyak galat" | ≥20% panggilan hari ini gagal dan ≥3 galat | Baca kode di "Galat terakhir" dan kolom "Galat" per tugas untuk tahu tugas mana yang terdampak |
| `normal` | "Normal" | Penyedia menjawab dan sirkuit tertutup | Tidak perlu tindakan |

Sinyal lain:

| Sinyal | Arti | Tindakan |
|---|---|---|
| Anggaran ≥80% (pil kuning) | Super Admin aktif menerima notifikasi "Anggaran token AI hampir habis" sekali per hari (TokenBudget.php:66-90) | Pantau sampai sore; siapkan petugas bila mendekati 100% |
| "Job jawaban gagal (24 jam)" > 0 | Pekerja antrean jawaban gagal | Laporkan ke tim teknis. Warga yang jawabannya macet otomatis diserahkan ke petugas setelah sekitar 90 sampai 105 detik (`sigap:ai-macet`, bootstrap/app.php:34-36) |
| "Menunggu di antrean jawaban" terus tinggi | Pekerja antrean lambat atau berhenti | Laporkan ke tim teknis |
| "Kegagalan penyedia" mendekati ambang | Sirkuit hampir terbuka | Siagakan petugas |
| P95 > 12 dtk | Jawaban lambat | Lihat P95 per tugas; bila hanya "Jawab warga", laporkan ke tim teknis |
| "Ditolak pengaman" naik | Jawaban memuat angka yang tidak ada di sumber resmi; bukan kerusakan penyedia | Periksa Basis Pengetahuan: artikel dan sumber resmi untuk topik yang sering ditanyakan |
| "Cadangan" naik | Model tidak dipanggil (sirkuit, anggaran, batas per percakapan) atau balasan tidak sesuai format | Cocokkan dengan status dan anggaran |
| Uji kualitas "Gagal" | Ada metrik di bawah ambang; alasan ditampilkan | Pencarian rendah atau "Tanpa sumber" > 0: perbaiki Basis Pengetahuan. P95 tinggi: laporkan ke tim teknis |

### 2.6 Log Aktivitas

- Subjudul: "Jejak audit: siapa melakukan apa dan kapan. Tidak dapat diubah." Kolom "Waktu", "Pengguna", "Aksi" (pil berwarna: merah untuk gagal, diblokir, dihapus, reset, ditolak; hijau untuk dibuat, diterbitkan, dikonfirmasi, diaktifkan), "Keterangan", "IP" (log-aktivitas.tsx:95-130).
- "Pengguna" berisi `username` saat aksi terjadi (untuk admin: NIP), atau nama, atau "Sistem" (AdminController.php:967, AuditService.php:31-33). Nama di log tetap ada walau akun kemudian dihapus.
- Filter "Semua aksi" (daftar kode aksi yang pernah tercatat, diberi label bila ada di `ACTION_LABEL`), cari "Cari pengguna atau keterangan..." (mencari di `username` dan `description` saja), urut per kolom, 20 per halaman (maks 100). Semua penyaringan di server (AdminController.php:944-990). Tidak ada filter tanggal.
- Retensi: log lebih dari 1 tahun dihapus otomatis setiap hari 02.00 (ActivityLog.php:44-47, bootstrap/app.php:48-50).
- Yang tercatat (kode aksi dari `AuditService::safe` di seluruh `app/`):

| Kelompok | Kode aksi |
|---|---|
| Masuk dan akun | `auth.login`, `auth.logout`, `auth.login_failed`, `auth.blocked_inactive`, `auth.password_reset_requested`, `account.*` (daftar, aktivasi, verifikasi email, atur ulang dan ganti sandi, ubah profil, pemulihan) |
| Admin dan unit | `admin.created`, `admin.email_updated`, `admin.unit_updated`, `admin.access_updated`, `admin.activated`, `admin.deactivated`, `admin.deleted`, `unit.created`, `unit.updated`, `unit.activated`, `unit.deactivated`, `unit.access_updated`, `unit.deleted` |
| Tiket | `ticket.status_changed`, `ticket.replied`, `ticket.created_manual`, `ticket.deleted_by_reporter`, `ticket.attachment_downloaded`, `ticket.review_requested`, `ticket.reviewed`, `ticket.disposed`, `ticket.redirected`, `ticket.disposition_accepted`, `ticket.disposition_returned`, `ticket.withdrawn` |
| Chat dan rujukan | `chat.taken`, `chat.closed`, `chat.referred`, `chat.data_confirmation_requested`, `referral.confirmed`, `referral.failed`, `referral.reassigned` |
| Pengetahuan, portal, wilayah | `knowledge.*`, `portal.*`, `region.*` |
| Konfigurasi | `channel.created`, `channel.synced`, `settings.updated`, `category.created`, `category.deleted` |
| Data | `data.reset_transaksi` |

- Keterangan perubahan status hanya "Status tiket {nomor} diubah." Status tujuan tersimpan di `properties` tetapi tidak ditampilkan (AdminController.php:282-284). Untuk tahu "dari status apa ke apa", buka detail tiket, panel "Riwayat status" (tiket-detail.tsx:342).

---

## 3. Mode latihan untuk halaman konfigurasi

Halaman di bagian ini mengubah hal yang **berlaku untuk seluruh sistem** (pengaturan tunggal, akun petugas, struktur unit). Data latihan per pengguna seperti tiket latihan tidak cukup. Rancangan umum ada di `09-arsitektur-teknis.md`; bagian ini menetapkan perlakuan khusus per aksi. Prinsip: **latihan tidak pernah mengubah pengaturan, akun, atau unit sungguhan.**

### 3.1 Tiga kelas perlakuan

**Kelas A · Pratinjau tanpa simpan (uji kering).** Untuk pengaturan tunggal yang tidak bisa dibuat per pengguna.

- Selama tur, tombol simpan diganti label "Simpan (latihan)" dan halaman diberi pita "Latihan: perubahan tidak disimpan".
- Permintaan dikirim dengan penanda sesi latihan (misalnya header `X-Tur-Latihan: {id sesi}`). Server menjalankan validasi yang sama persis, lalu **tidak menulis apa pun** dan mengembalikan flash "Latihan: isian valid, tidak disimpan." Kesalahan validasi tampil seperti biasa, jadi pengguna belajar aturan isian yang sebenarnya.
- Setelah uji kering berhasil, tur menampilkan **panel pratinjau** dengan nilai draf (contoh: tampilan Social Media di beranda dengan nomor WhatsApp baru, daftar kategori dengan kategori baru berlabel "Latihan").
- Tetap tercatat di Log Aktivitas dengan kode yang sama dan `properties.latihan = {id sesi}`, keterangan diawali "[Latihan]".

**Kelas B · Rekaman latihan terisolasi.** Untuk Daftar Admin dan Unit Kerja, karena pengguna perlu melihat baris baru, panel hak akses, dan hasilnya.

- Baris `users` dan `units` latihan diberi penanda sesi latihan (kolom baru, misalnya `latihan_sesi_id`). Nama diberi akhiran "(Latihan)", kode unit diawali `LATIHAN-`, NIP diawali `LATIHAN-`, email memakai domain `contoh.invalid`.
- **Akun latihan tidak bisa dipakai masuk**: `AuthService` menolak akun bertanda latihan; kata sandi awal dibuat otomatis oleh tur (memenuhi aturan 12 karakter), isian "Kata sandi awal" terisi dan dikunci, pengguna tidak diminta mengetik kata sandi.
- Isolasi yang wajib (semua query berikut mengecualikan baris latihan milik sesi lain, dan baris latihan apa pun untuk pengguna yang tidak sedang berlatih):
  - Daftar Admin (`AdminController::admins`), hitungan subjudul.
  - `Unit::activeTree()` (pilihan unit di Tambah admin, kolom unit, disposisi tiket).
  - Hitungan "petugas" dan penghalang hapus unit (`UnitController::index`, `deleteBlockers`): admin latihan di unit asli tidak boleh membuat unit asli "masih ada petugas".
  - Penerima notifikasi (`NotificationService::recipientsFor`, `TokenBudget::send`, EWS).
  - `AdminFootprint::blockers` untuk akun asli tidak terpengaruh baris latihan.
- Selama latihan Kelas B, **aksi pada baris asli dinonaktifkan**: pilihan unit, ubah email, menu tindakan, tombol "Fitur bawaan" dan "Ubah" unit asli tampil abu-abu dengan tooltip "Tidak tersedia saat latihan". Baris asli tetap terlihat untuk konteks.
- Unit asli boleh dipilih sebagai unit kerja admin latihan (hanya dibaca). Mengubah "Fitur bawaan" unit asli selama latihan tidak diizinkan; untuk latihan fitur bawaan dipakai unit latihan.
- Dihapus otomatis saat latihan selesai atau 24 jam, dengan perintah yang mengabaikan penjaga `AdminFootprint` khusus untuk baris latihan. Log aktivitas latihan tetap ada (kolom `username` menyimpan NIP latihan).

**Kelas C · Baca saja.** Kesehatan AI dan Log Aktivitas tidak mengubah apa pun, jadi tur membaca data sungguhan. Bila keadaan sungguhan tidak memperlihatkan sinyal yang ingin diajarkan (misalnya status "Normal"), tur menampilkan **lapisan contoh** di sisi klien: kartu status atau angka contoh berlabel "Contoh", tanpa permintaan ke server.

### 3.2 Perlakuan setiap aksi selama tur

| Aksi | Endpoint | Kelas | Selama tur fitur (F-) | Selama latihan kasus (L-) |
|---|---|---|---|---|
| "Simpan kanal" | `POST /admin/kanal` | A | Tombol nonaktif | Uji kering + pratinjau baris berlabel "Latihan" |
| "Sinkron sekarang" | `POST /admin/integrasi/{key}` | A | Tombol nonaktif (tidak boleh menambah log sinkron) | Tidak dipakai; dijelaskan saja |
| "Simpan Profil" | `PUT /admin/profil` | A | Tombol nonaktif; isian kata sandi dikunci | Tidak ada latihan ganti kata sandi |
| "Simpan Sistem" | `PUT /admin/pengaturan` | A | Tombol nonaktif | Uji kering + pratinjau efek |
| "Simpan Notifikasi" | `PUT /admin/pengaturan` | A | Tombol nonaktif | Uji kering |
| Tambah kategori (+) | `POST /admin/kategori` | A | Tombol nonaktif | Uji kering + kategori draf berlabel "Latihan" di daftar dan pratinjau formulir |
| Hapus kategori | `DELETE /admin/kategori/{id}` | A | Ikon nonaktif | Hanya boleh pada kategori draf latihan (hapus di sisi klien) |
| "Simpan Kanal" (kanal publik) | `PUT /admin/pengaturan/kanal-publik` | A | Tombol nonaktif | Uji kering + pratinjau beranda, katalog, chat |
| "Simpan admin" | `POST /admin/petugas` | B | Tombol nonaktif | Membuat admin latihan |
| Ubah email, unit, status, hak akses, hapus | `PUT/DELETE /admin/petugas/{id}/...` | B | Nonaktif | Hanya pada admin latihan |
| "Tambah unit", "Simpan perubahan", fitur bawaan, hapus | `/admin/unit-kerja...` | B | Nonaktif | Hanya pada unit latihan |
| "Muat ulang" | `GET /admin/kesehatan-ai` | C | Boleh | Boleh |
| Cari dan filter log | `GET /admin/log-aktivitas` | C | Boleh | Boleh |

### 3.3 Komponen tur tambahan yang dibutuhkan bagian ini

- **"Pratinjau sebagai petugas"**: panel kecil yang menghitung menu samping dari checklist (logika `NAV` + `useFeature` di admin-layout.tsx:83-126) untuk admin latihan, ditampilkan setelah "Simpan hak akses". Tidak perlu masuk sebagai akun latihan.
- **"Pratinjau tenggat"**: pilih dampak dan kategori, tampilkan tenggat selesai. Sebaiknya memanggil endpoint baca saja yang memakai `SlaCalculator` asli supaya tidak menyimpang dari kode.
- **"Pratinjau kanal publik"**: merender `SosmedList`, `KanalResmi`, dan strip tombol chat dengan data draf.

---

## 4. Tur fitur

### F-KANAL-01 · Mengenal Manajemen Kanal

- **Untuk:** Admin Kawasan dengan `kanal` Lihat (bawaan) atau Kelola; Super Admin
- **Halaman:** /admin/kanal
- **Muncul:** ditawarkan saat pertama membuka halaman; bisa diulang dari Pusat Panduan
- **Tujuan:** memahami isi daftar kanal, bedanya dengan kanal di beranda, dan status integrasi kanal nasional.
- **Butuh data:** minimal satu baris kanal. Bila kosong, langkah 2 menyorot pesan "Belum ada kanal." dengan teks pengganti "Belum ada kanal tercatat. Super Admin atau petugas dengan akses Kelola dapat menambahkannya." Riwayat sinkron kosong: langkah 6 menyorot pesan "Belum ada riwayat sinkronisasi.".

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `menu.kanal` (admin-layout.tsx:181) | Manajemen Kanal | Halaman ini mencatat akun media sosial dan kantor resmi yang menerima pengaduan. | Klik "Lanjut" |
| 2 | `kanal.tabel` (kanal.tsx:277) | Kanal terdaftar | Setiap baris berisi nama kanal, jenis, tautan, dan status. Gunakan kotak cari untuk menemukan akun tertentu. | Klik "Lanjut" |
| 3 | `kanal.tambah` (kanal.tsx:175) | Tambah kanal | Tombol ini mendaftarkan akun media sosial atau kantor pengaduan baru. Selama tur tombol tidak menyimpan apa pun. | Klik "Lanjut" |
| 4 | `kanal.integrasi` (kanal.tsx:286) | Integrasi kanal nasional | Bagian ini masih uji coba. Angka yang muncul adalah data contoh, belum berasal dari sistem sungguhan. | Klik "Lanjut" |
| 5 | `kanal.sinkron` (kanal.tsx:322) | Sinkron sekarang | Tombol ini menjalankan satu sinkronisasi uji coba. Sinkronisasi otomatis juga berjalan setiap hari pukul 06.00. | Klik "Lanjut" |
| 6 | `kanal.riwayat` (kanal.tsx:336) | Riwayat sinkronisasi | Hasil "Gagal" berarti sinkronisasi perlu diperiksa. Arahkan kursor ke label untuk membaca pesannya. | Klik "Lanjut" |
| 7 | `menu.pengaturan` (admin-layout.tsx:181) | Kanal di beranda | Daftar di halaman ini tidak tampil untuk warga. Kanal yang tampil di beranda diatur di Pengaturan, tab "Kanal resmi publik". | Klik "Selesai" |

- **Varian:**
  - Lihat: langkah 3 dan 5 diganti satu langkah yang menyorot `kanal.info-lihat` (kanal.tsx:183), judul "Akses Lihat", teks "Anda dapat melihat daftar dan riwayat. Minta akses Kelola ke Super Admin bila perlu menambah kanal."
  - Admin tanpa fitur `pengaturan`: langkah 7 menyorot `kanal.tabel` dengan teks yang sama tanpa menyebut menu.
  - Layar HP: menu samping tertutup; langkah 1 dan 7 menyorot tombol "Buka menu" (admin-layout.tsx:307) dengan teks yang sama. Tabel berubah jadi kartu; sorotan tetap pada pembungkus `kanal.tabel`.
- **Selesai kalau:** pengguna mencapai langkah 7 atau menekan "Selesai".

### F-PENGATURAN-01 · Navigasi Pengaturan dan Profil saya

- **Untuk:** semua admin (tanpa fitur); Super Admin
- **Halaman:** /admin/pengaturan#profil
- **Muncul:** ditawarkan saat pertama membuka Pengaturan
- **Tujuan:** tahu letak tiap bagian pengaturan dan cara memperbarui profil sendiri.
- **Butuh data:** tidak ada.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pengaturan.tabs` (pengaturan.tsx:140) | Bagian pengaturan | Pengaturan dibagi per tab. Tab yang terakhir dibuka tersimpan di alamat halaman. | Klik "Lanjut" |
| 2 | `pengaturan.tab-profil` (pengaturan.tsx:145) | Profil saya | Tab ini selalu tersedia untuk setiap admin, termasuk yang tidak punya akses Pengaturan. | Klik "Lanjut" |
| 3 | `pengaturan.profil-email` (pengaturan.tsx:179) | Email Notifikasi | Isi email dinas agar Anda menerima kabar tiket baru, perubahan status, EWS, dan rujukan. Tanpa email, kabar hanya muncul di lonceng panel. | Klik "Lanjut" |
| 4 | `pengaturan.profil-sandi` (pengaturan.tsx:192) | Ganti kata sandi | Isi "Kata Sandi Saat Ini" hanya bila ingin mengganti kata sandi. Setelah diganti, sesi di perangkat lain ikut keluar. | Klik "Lanjut" |
| 5 | `pengaturan.simpan-profil` (pengaturan.tsx:220) | Simpan Profil | Tekan "Simpan Profil" untuk menyimpan. Selama tur tombol ini tidak aktif. | Klik "Lanjut" |
| 6 | `pengaturan.tab-sla` (pengaturan.tsx:145) | Pengaturan sistem | Tab berikutnya mengatur EWS, kategori, notifikasi, dan kanal publik. Tiap tab punya tur singkat sendiri. | Klik "Selesai" |

- **Varian:**
  - Tanpa fitur `pengaturan`: langkah 6 dihapus. Bila datang dari pengalihan "Akun Anda belum diberi akses fitur apa pun. Hubungi Super Admin.", tur tidak ditawarkan otomatis; cukup tampil T-PENGATURAN-03.
  - Lihat: langkah 6 menambah kalimat dalam teks: "Label "lihat" berarti Anda hanya dapat membaca isinya." (tetap ≤ 2 kalimat dengan menggabungkan kalimat kedua).
  - Layar HP: tab berupa baris gulir mendatar; sorot tetap `pengaturan.tabs`.
- **Selesai kalau:** langkah 6 tercapai (atau 5 untuk tanpa fitur).

### F-PENGATURAN-02 · SLA & EWS

- **Untuk:** `pengaturan` Lihat atau Kelola; Super Admin
- **Halaman:** /admin/pengaturan#sla
- **Muncul:** ditawarkan saat pertama membuka tab "SLA & EWS"
- **Tujuan:** memahami bahwa tenggat tiket ditentukan tingkat dampak, dan apa yang terjadi bila EWS dimatikan.
- **Butuh data:** tidak ada.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pengaturan.sla` (pengaturan.tsx:230) | Konfigurasi SLA & EWS | Tenggat penyelesaian tiket dihitung dari tingkat dampak saat tiket dibuat. Tinggi 7 hari kerja, Kritis 3, Sedang dan Rendah 14. | Klik "Lanjut" |
| 2 | `pengaturan.sla-menit` (pengaturan.tsx:239) | Batas Waktu Respon Awal | Angka ini tersimpan tetapi belum dipakai menghitung tenggat. Target respons awal mengikuti tingkat dampak tiket. | Klik "Lanjut" |
| 3 | `pengaturan.ews` (pengaturan.tsx:246) | Peringatan EWS | Bila aktif, setiap pagi pukul 07.00 petugas menerima satu ringkasan tiket yang lewat tenggat. Bila dimatikan, ringkasan tidak dikirim sama sekali. | Klik "Lanjut" |
| 4 | `pengaturan.auto-disposisi` (pengaturan.tsx:252) | Otomatisasi Disposisi | Pilihan ini belum menjalankan apa pun. Disposisi tiket ke unit tetap dilakukan petugas. | Klik "Lanjut" |
| 5 | `pengaturan.simpan-sla` (pengaturan.tsx:260) | Simpan Sistem | Perubahan berlaku untuk seluruh sistem. Untuk mencoba tanpa risiko, gunakan latihan "SLA dampak Tinggi dan EWS" di Pusat Panduan. | Klik "Selesai" |

- **Varian:**
  - Lihat: langkah 5 menyorot label "lihat" pada `pengaturan.tab-sla` dengan teks "Anda hanya dapat membaca pengaturan ini. Perubahan butuh akses Kelola dari Super Admin."
  - Setelah Temuan 1 dan 2 diperbaiki (isian dihapus atau dihubungkan), langkah 2 dan 4 wajib ditulis ulang; tandai tur ini untuk ditinjau ulang setiap kali `SlaCalculator`, `TicketImpact`, atau `updatePengaturan` berubah.
- **Selesai kalau:** langkah 5 tercapai.

### F-PENGATURAN-03 · Kategori laporan

- **Untuk:** `pengaturan` Lihat atau Kelola
- **Halaman:** /admin/pengaturan#kategori
- **Muncul:** ditawarkan saat pertama membuka tab "Kategori laporan"
- **Tujuan:** tahu fungsi kategori, akibat menghapusnya, dan cara menambah.
- **Butuh data:** minimal satu kategori (seeder membuat empat).

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pengaturan.kategori-daftar` (pengaturan.tsx:291) | Daftar kategori | Kategori ini muncul di formulir pengaduan warga, Input Manual, dan filter tiket. | Klik "Lanjut" |
| 2 | `pengaturan.kategori-input` (pengaturan.tsx:279) | Tambah kategori | Ketik nama kategori lalu tekan Enter atau tombol "+". Pastikan nama belum ada di daftar. | Klik "Lanjut" |
| 3 | `pengaturan.kategori-hapus` (pengaturan.tsx:299) | Hapus kategori | Ikon ini langsung menghapus tanpa konfirmasi. Tiket yang memakai kategori itu akan kehilangan kategorinya. | Klik "Selesai" |

- **Varian:** Lihat: langkah 2 dan 3 tidak ada (isian dan ikon tidak dirender); langkah 1 menambah kalimat "Perubahan butuh akses Kelola." sebagai kalimat kedua.
- **Selesai kalau:** langkah terakhir tercapai.

### F-PENGATURAN-04 · Notifikasi internal

- **Untuk:** `pengaturan` Lihat atau Kelola
- **Halaman:** /admin/pengaturan#notifikasi
- **Muncul:** ditawarkan saat pertama membuka tab
- **Tujuan:** memahami siapa yang sebenarnya menerima kabar tiket internal.
- **Butuh data:** tidak ada.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pengaturan.notifikasi` (pengaturan.tsx:315) | Notifikasi tiket internal | Saat ini kabar tiket internal dikirim ke admin yang punya akses Tiket Internal, lewat lonceng dan email mereka. | Klik "Lanjut" |
| 2 | `pengaturan.notif-email` (pengaturan.tsx:327) | Email dan WhatsApp PIC | Kedua isian ini tersimpan sebagai catatan kontak PIC. Belum ada kiriman otomatis ke alamat atau nomor ini. | Klik "Lanjut" |
| 3 | `pengaturan.notif-wa-otomatis` (pengaturan.tsx:348) | WhatsApp otomatis | Kiriman WhatsApp otomatis belum diaktifkan. Notifikasi hanya lewat email dan panel. | Klik "Selesai" |

- **Varian:** setelah Temuan 3 diperbaiki, teks langkah 1 dan 2 ditulis ulang.
- **Selesai kalau:** langkah 3 tercapai.

### F-PENGATURAN-05 · Kanal resmi publik

- **Untuk:** `pengaturan` Lihat atau Kelola
- **Halaman:** /admin/pengaturan#kanal
- **Muncul:** ditawarkan saat pertama membuka tab
- **Tujuan:** tahu isian mana tampil di mana untuk warga.
- **Butuh data:** tidak ada (nilai bawaan selalu ada, PublicChannels.php:146-191).

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pengaturan.kanal-publik` (kanal-publik-form.tsx:48) | Kanal di halaman publik | Isian di sini tampil untuk warga di beranda, Katalog, dan halaman chat. Perubahan langsung terlihat setelah disimpan. | Klik "Lanjut" |
| 2 | `pengaturan.kanal-sosmed` (kanal-publik-form.tsx:62) | Social Media | Berisi akun resmi, email, dan Hotline WhatsApp. Lepas centang "Tampilkan" untuk menyembunyikan bagian ini. | Klik "Lanjut" |
| 3 | `pengaturan.kanal-wa` (kanal-publik-form.tsx:81) | Hotline WhatsApp | Nomor ini menjadi tombol "Hotline WA" di halaman chat dan kontak WhatsApp Kantor Pusat. Tulis dengan angka, contoh 0812-xxxx-xxxx. | Klik "Lanjut" |
| 4 | `pengaturan.kanal-kantor` (kanal-publik-form.tsx:160) | Kantor | Alamat, telepon, dan jam layanan Kantor Pusat. Kosongkan Latitude dan Longitude untuk menyembunyikan peta. | Klik "Lanjut" |
| 5 | `pengaturan.kanal-tautan` (kanal-publik-form.tsx:210) | Tautan langsung | Tombol yang langsung membuka alamat tujuan. "Deskripsi di Katalog" tampil di halaman Katalog. | Klik "Lanjut" |
| 6 | `pengaturan.simpan-kanal` (kanal-publik-form.tsx:233) | Simpan Kanal | Satu tombol menyimpan semua bagian sekaligus. Untuk mencoba tanpa risiko, gunakan latihan di Pusat Panduan. | Klik "Selesai" |

- **Varian:** Lihat: semua isian nonaktif; langkah 6 diganti "Anda hanya dapat membaca isian ini. Perubahan butuh akses Kelola dari Super Admin." Layar HP: form satu kolom; langkah tetap sama.
- **Selesai kalau:** langkah 6 tercapai.

### F-PETUGAS-01 · Daftar Admin

- **Untuk:** Super Admin
- **Halaman:** /admin/petugas
- **Muncul:** ditawarkan saat pertama membuka halaman
- **Tujuan:** mengenal tabel petugas, kolom yang bisa diubah di tempat, dan menu tindakan.
- **Butuh data:** minimal satu Admin Kawasan selain diri sendiri. Bila hanya ada akun sendiri, langkah 5 dan 6 menyorot baris sendiri dengan teks tambahan "Untuk akun sendiri, nonaktifkan dan hapus tidak tersedia." sebagai pengganti kalimat kedua.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `petugas.tabel` (admins.tsx:334) | Daftar petugas | Semua akun Admin Kawasan dan Super Admin ada di sini. Saring dengan "Semua Peran" dan "Semua Status". | Klik "Lanjut" |
| 2 | `petugas.kolom-email` (admins.tsx:536) | Email Notifikasi | Klik ikon pensil untuk mengisi email petugas. Label "Belum ada email" berarti petugas hanya menerima kabar di panel. | Klik "Lanjut" |
| 3 | `petugas.kolom-unit` (admins.tsx:480) | Unit Kerja | Memilih unit di kolom ini langsung tersimpan. Petugas yang mengikuti unit kerja akan memakai fitur unit barunya. | Klik "Lanjut" |
| 4 | `petugas.kolom-akses` (admins.tsx:155) | Hak akses | Menunjukkan asal hak akses dan jumlah fitur. Klik untuk membuka panel pengaturan hak akses. | Klik "Lanjut" |
| 5 | `petugas.aksi` (admins.tsx:178) | Tindakan | Di sini ada "Atur hak akses", "Nonaktifkan akun", dan "Hapus akun". | Klik "Lanjut" |
| 6 | `petugas.aksi` (admins.tsx:178) | Nonaktifkan atau hapus | Petugas yang sudah pernah bekerja hanya bisa dinonaktifkan agar riwayatnya tetap bernama. Hapus hanya untuk akun yang belum pernah dipakai. | Klik "Lanjut" |
| 7 | `petugas.tambah` (admins.tsx:262) | Tambah admin | Gunakan tombol ini untuk membuat akun petugas baru. Latihan lengkapnya ada di Pusat Panduan. | Klik "Selesai" |

- **Varian:** layar HP: tabel jadi kartu, kolom email dan unit tetap bisa diubah; sorotan memakai pembungkus sel yang sama.
- **Selesai kalau:** langkah 7 tercapai.

### F-PETUGAS-02 · Panel Hak akses

- **Untuk:** Super Admin
- **Halaman:** /admin/petugas, panel "Hak akses {nama}"
- **Muncul:** ditawarkan saat pertama kali panel dibuka
- **Tujuan:** memahami "Ikuti unit kerja" vs "Atur khusus", cakupan tiket, dan tingkat Tidak/Lihat/Kelola.
- **Butuh data:** panel dibuka untuk seorang Admin Kawasan.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `akses.sumber` (feature-access.tsx:263) | Sumber hak akses | "Ikuti unit kerja" memakai fitur bawaan unit petugas. "Atur khusus" memakai checklist milik petugas ini saja. | Klik "Lanjut" |
| 2 | `akses.cakupan` (feature-access.tsx:293) | Cakupan tiket | "Semua tiket" untuk pemilah. "Hanya tiket unitnya" untuk bidang teknis yang menerima disposisi. | Klik "Lanjut" |
| 3 | `akses.checklist` (feature-access.tsx:351) | Fitur dan tingkat | Lihat hanya membaca, Kelola boleh mengubah. Garis berarti tingkat itu tidak ada untuk fitur tersebut. | Klik "Lanjut" |
| 4 | `akses.sumber` (feature-access.tsx:263) | Coba Atur khusus | Pilih "Atur khusus" untuk membuka checklist. | Pengguna memilih "Atur khusus" |
| 5 | `akses.samakan` (feature-access.tsx:336) | Mulai dari yang ada | "Samakan dengan “Ikuti unit kerja”" menyalin fitur unit sebagai titik awal. "Kosongkan" mencabut semua fitur. | Klik "Lanjut" |
| 6 | `akses.simpan` (feature-access.tsx:363) | Simpan hak akses | Perubahan berlaku saat petugas membuka halaman berikutnya. Selama tur tombol ini tidak menyimpan. | Klik "Selesai" (panel ditutup tanpa simpan) |

- **Varian:** panel dibuka untuk admin yang sudah "Diatur khusus": langkah 4 dilewati. Super Admin: panel tidak bisa dibuka; tur tidak ditawarkan.
- **Selesai kalau:** langkah 6 tercapai.

### F-UNIT-01 · Pohon Unit Kerja

- **Untuk:** Super Admin
- **Halaman:** /admin/unit-kerja
- **Muncul:** ditawarkan saat pertama membuka halaman
- **Tujuan:** membaca struktur unit dan aturan nonaktif vs hapus.
- **Butuh data:** minimal satu unit akar dengan satu sub-unit (seeder `UnitSeeder` membuat struktur kementerian). Bila kosong, langkah 2 menyorot pesan "Belum ada unit kerja. Tambahkan unit Eselon I terlebih dahulu." dan tur berhenti di langkah 2 dengan tombol "Selesai".

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `unit.statistik` (unit-kerja.tsx:175) | Ringkasan unit | Angka "Unit tanpa petugas" membantu menemukan unit yang belum bisa menerima disposisi. | Klik "Lanjut" |
| 2 | `unit.pohon` (unit-kerja.tsx:207) | Struktur unit | Setiap kartu berisi satu unit teratas beserta unit di bawahnya. Klik nama unit untuk mengubahnya. | Klik "Lanjut" |
| 3 | `unit.sub-unit` (unit-kerja.tsx:418) | Sub-unit | Tombol ini membuat unit di bawah unit tersebut, dengan kode dan tingkat terisi otomatis. | Klik "Lanjut" |
| 4 | `unit.fitur-bawaan` (unit-kerja.tsx:428) | Fitur bawaan | Mengatur fitur dan cakupan tiket untuk petugas di unit ini yang mengikuti unit kerja. | Klik "Lanjut" |
| 5 | `unit.hapus` (unit-kerja.tsx:471) | Hapus atau nonaktifkan | Unit yang punya sub-unit, petugas, atau tiket tidak bisa dihapus. Nonaktifkan lewat tombol ubah agar riwayatnya tetap utuh. | Klik "Lanjut" |
| 6 | `unit.tampilkan-nonaktif` (unit-kerja.tsx:196) | Unit nonaktif | Centang ini untuk melihat unit yang sudah dinonaktifkan. | Klik "Lanjut" |
| 7 | `unit.baru` (unit-kerja.tsx:170) | Unit baru | Gunakan tombol ini untuk membuat unit teratas baru. Latihan lengkapnya ada di Pusat Panduan. | Klik "Selesai" |

- **Varian:** layar HP: tombol baris membungkus ke baris kedua; sorotan tetap.
- **Selesai kalau:** langkah 7 tercapai.

### F-UNIT-02 · Fitur bawaan unit

- **Untuk:** Super Admin
- **Halaman:** /admin/unit-kerja, panel "Fitur bawaan {unit}"
- **Muncul:** ditawarkan saat pertama kali panel dibuka
- **Tujuan:** memahami bahwa cakupan tiket unit selalu bisa diubah dan siapa yang terdampak.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `akses.judul` (feature-access.tsx:251) | Siapa yang terdampak | Berlaku untuk Admin Kawasan di unit ini yang mengikuti unit kerja. Admin yang diatur khusus dan sub-unit tidak ikut berubah. | Klik "Lanjut" |
| 2 | `akses.sumber` (feature-access.tsx:263) | Bawaan peran atau atur | "Bawaan peran" memakai akses standar Admin Kawasan. "Atur untuk unit ini" memakai checklist di bawah. | Klik "Lanjut" |
| 3 | `akses.cakupan` (feature-access.tsx:293) | Cakupan tiket unit | Pilihan ini selalu bisa diubah di sini. "Hanya tiket unitnya" membuat petugas unit hanya melihat tiket yang didisposisikan ke unitnya. | Klik "Lanjut" |
| 4 | `akses.checklist` (feature-access.tsx:351) | Fitur unit | Untuk unit teknis yang menerima disposisi, beri "Manajemen Tiket" Kelola agar petugas bisa menekan Terima dan membalas. | Klik "Lanjut" |
| 5 | `akses.simpan` (feature-access.tsx:363) | Simpan | Perubahan berlaku untuk semua petugas unit ini yang mengikuti unit kerja. Selama tur tombol ini tidak menyimpan. | Klik "Selesai" |

- **Selesai kalau:** langkah 5 tercapai.

### F-AI-01 · Membaca Kesehatan AI

- **Untuk:** `kesehatan_ai` Lihat; Super Admin
- **Halaman:** /admin/kesehatan-ai
- **Muncul:** ditawarkan saat pertama membuka halaman
- **Tujuan:** tahu kartu mana yang dibaca lebih dulu dan kapan perlu bertindak.
- **Butuh data:** tidak ada. Bila belum ada panggilan hari ini, angka tampil 0 atau tanda kosong; langkah tetap berjalan.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `kesehatan-ai.status` (kesehatan-ai.tsx:160) | Status penyedia | Baca kartu ini lebih dulu. Selain "Normal", artinya warga sedang diteruskan ke petugas atau jawaban terganggu. | Klik "Lanjut" |
| 2 | `kesehatan-ai.angka` (kesehatan-ai.tsx:192) | Angka hari ini | Tingkat galat merah berarti 20% panggilan atau lebih gagal. Sasaran waktu respons P95 di bawah 12 detik. | Klik "Lanjut" |
| 3 | `kesehatan-ai.anggaran` (kesehatan-ai.tsx:226) | Anggaran token | Di 80% Super Admin diberi kabar. Di 100% asisten AI berhenti menjawab sampai tengah malam WIB. | Klik "Lanjut" |
| 4 | `kesehatan-ai.ketahanan` (kesehatan-ai.tsx:227) | Antrean dan sirkuit | Job gagal di atas 0 atau kegagalan yang mendekati ambang perlu dilaporkan ke tim teknis. | Klik "Lanjut" |
| 5 | `kesehatan-ai.per-tugas` (kesehatan-ai.tsx:249) | Per tugas | Lihat tugas mana yang bermasalah: menjawab warga, saran tiket, atau usulan artikel. | Klik "Lanjut" |
| 6 | `kesehatan-ai.uji` (kesehatan-ai.tsx:331) | Uji kualitas | Uji berjalan setiap Senin. Hasil "Gagal" karena pencarian atau sumber biasanya diperbaiki lewat Basis Pengetahuan. | Klik "Lanjut" |
| 7 | `kesehatan-ai.galat` (kesehatan-ai.tsx:333) | Galat terakhir | Setiap baris menjelaskan arti kodenya. Sertakan kode ini saat melapor ke tim teknis. | Klik "Lanjut" |
| 8 | `kesehatan-ai.muat-ulang` (kesehatan-ai.tsx:147) | Muat ulang | Angka tidak diperbarui sendiri. Tekan "Muat ulang" untuk melihat keadaan terbaru. | Klik "Selesai" |

- **Varian:** layar sempit: tren 7 hari dan per tugas berupa kartu; sorotan tetap pada pembungkus. Admin Kawasan yang diberi akses: teks langkah 3 tetap, karena kabar 80% hanya ke Super Admin.
- **Selesai kalau:** langkah 8 tercapai.

### F-LOG-01 · Membaca Log Aktivitas

- **Untuk:** `log_aktivitas` Lihat; Super Admin
- **Halaman:** /admin/log-aktivitas
- **Muncul:** ditawarkan saat pertama membuka halaman
- **Tujuan:** tahu cara menyaring dan membaca satu baris log.
- **Butuh data:** minimal satu baris log (setiap login tercatat, jadi praktis selalu ada).

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `log.tabel` (log-aktivitas.tsx:134) | Jejak audit | Setiap tindakan penting tercatat di sini dan tidak dapat diubah. Log disimpan satu tahun. | Klik "Lanjut" |
| 2 | `log.filter-aksi` (data-table.tsx:219) | Saring per aksi | Pilih jenis tindakan, misalnya "Ubah status tiket" atau "Gagal masuk". | Klik "Lanjut" |
| 3 | `log.cari` (data-table.tsx:195) | Cari | Cari dengan NIP petugas atau kata di keterangan, misalnya nomor tiket. Nama lengkap petugas tidak selalu tercatat. | Klik "Lanjut" |
| 4 | `log.kolom-aksi` (log-aktivitas.tsx:109) | Warna aksi | Merah untuk kegagalan, pemblokiran, dan penghapusan. Hijau untuk pembuatan dan penerbitan. | Klik "Lanjut" |
| 5 | `log.kolom-keterangan` (log-aktivitas.tsx:115) | Keterangan | Untuk perubahan status, keterangan hanya menyebut nomor tiket. Status asal dan tujuan dilihat di "Riwayat status" pada detail tiket. | Klik "Selesai" |

- **Varian:** layar HP: kolom IP disembunyikan, aksi menjadi judul kartu.
- **Selesai kalau:** langkah 5 tercapai.

---

## 5. Tips sekali tampil

| Kode | Muncul saat | Sorot (`data-tour`) | Teks |
|---|---|---|---|
| T-KANAL-01 | Riwayat sinkronisasi pertama kali berisi baris "Gagal" | `kanal.riwayat` | Ada sinkronisasi yang gagal. Arahkan kursor ke label "Gagal" untuk membaca pesannya. |
| T-PENGATURAN-01 | Pertama kali membuka tab berlabel "lihat" | `pengaturan.tab-sla` | Label "lihat" berarti Anda hanya dapat membaca isi tab ini. Perubahan butuh akses Kelola dari Super Admin. |
| T-PENGATURAN-02 | Pertama kali "Tampilkan" pada Social Media dilepas (sebelum simpan) | `pengaturan.kanal-wa` | Bagian Social Media akan tersembunyi di beranda dan Katalog. Tombol "Hotline WA" di halaman chat tetap muncul selama nomornya terisi. |
| T-PENGATURAN-03 | Tiba di Pengaturan karena dialihkan dengan pesan "Akun Anda belum diberi akses fitur apa pun. Hubungi Super Admin." | `pengaturan.tab-profil` | Akun Anda belum punya fitur. Sambil menunggu Super Admin, lengkapi email notifikasi Anda di tab ini. |
| T-PENGATURAN-04 | Pertama kali ikon hapus kategori diarahkan kursor | `pengaturan.kategori-hapus` | Hapus langsung terjadi tanpa konfirmasi. Tiket yang memakai kategori ini akan kehilangan kategorinya. |
| T-PETUGAS-01 | Subjudul Daftar Admin pertama kali memuat "belum punya email notifikasi" | `petugas.kolom-email` | Beberapa petugas belum punya email. Tanpa email, mereka tidak menerima kabar tiket dan EWS di luar panel. |
| T-PETUGAS-02 | Pertama kali dialog hapus menampilkan "tidak bisa dihapus" | `petugas.nonaktifkan-saja` (admins.tsx:416) | Petugas ini sudah punya riwayat kerja. "Nonaktifkan saja" menutup aksesnya tanpa menghapus namanya dari riwayat. |
| T-PETUGAS-03 | Super Admin mengganti unit petugas yang hak aksesnya "Diatur khusus" | `petugas.kolom-akses` | Petugas ini diatur khusus, jadi fiturnya tidak ikut unit baru. Buka "Atur hak akses" bila perlu menyesuaikan. |
| T-PETUGAS-04 | Pertama kali menyimpan Admin Kawasan tanpa unit kerja | `petugas.kolom-unit` | Petugas tanpa unit memakai akses bawaan Admin Kawasan. Pilih unitnya agar fitur dan cakupan tiket sesuai tugas. |
| T-UNIT-01 | Menyimpan cakupan "Hanya tiket unitnya" pada unit yang belum punya petugas | `unit.fitur-bawaan` | Cakupan tersimpan. Unit ini belum punya petugas, jadi tiket yang didisposisikan ke sini belum ada yang menerima. |
| T-UNIT-02 | Menonaktifkan unit yang masih punya petugas aktif | `unit.pohon` | Petugas di unit ini tetap terhubung dan tetap memakai fitur unitnya. Pindahkan mereka ke unit lain di Daftar Admin. |
| T-UNIT-03 | Pertama kali konfirmasi hapus menampilkan "Tidak bisa dihapus" | `unit.hapus` | Unit ini sudah dipakai. Buka tombol ubah dan lepas centang "Aktif" untuk menonaktifkannya. |
| T-AI-01 | Status penyedia pertama kali bukan "Normal" dan bukan "Mode uji" | `kesehatan-ai.status` | Warga sedang diteruskan ke petugas. Pastikan petugas Pesan Masuk siaga sampai status kembali "Normal". |
| T-AI-02 | Anggaran pertama kali ≥80% | `kesehatan-ai.anggaran` | Anggaran token hari ini hampir habis. Siapkan petugas bila pemakaian terus naik sebelum tengah malam. |
| T-AI-03 | "Job jawaban gagal (24 jam)" pertama kali > 0 | `kesehatan-ai.ketahanan` | Ada jawaban AI yang gagal diproses. Laporkan ke tim teknis; warga yang tertahan otomatis diserahkan ke petugas. |
| T-LOG-01 | Pertama kali filter aksi menampilkan kode tanpa label (misal `admin.deactivated`) | `log.filter-aksi` | Beberapa aksi tampil sebagai kode. Bagian sebelum titik menunjukkan kelompoknya, misalnya admin, unit, atau ticket. |

---

## 6. Latihan kasus

### L-PETUGAS-01 · Membuat akun petugas baru untuk Direktorat Pembangunan Kawasan Transmigrasi

- **Situasi:** Direktorat Pembangunan Kawasan Transmigrasi (kode `PPKT-BANGKAWASAN`) menugaskan satu pegawai untuk menangani tiket yang didisposisikan ke direktorat itu. Super Admin perlu membuat akunnya dengan akses mengikuti unit.
- **Pemeran:** Super Admin.
- **Alur nyata di sistem:**
  1. "Tambah admin" membuka dialog (admins.tsx:262-273).
  2. Isi "Nama lengkap", "NIP / ID pegawai" (menjadi nama pengguna saat masuk), "Email notifikasi", "Peran" = "Admin Kawasan", "Unit kerja" = Direktorat Pembangunan Kawasan Transmigrasi, "Kata sandi awal".
  3. "Simpan admin" mengirim `POST /admin/petugas` (AdminController.php:717-741). Validasi `adminRules`; akun dibuat aktif, `fitur` null, sehingga sumber hak akses "Ikut unit kerja" bila unit sudah diatur, atau "Bawaan peran" bila belum. Cakupan tiket mengikuti `cakupan_tiket` unit.
  4. Log `admin.created` "Akun admin {nama} ({NIP}) dibuat.". Flash "Admin baru berhasil disimpan.". Tidak ada email yang dikirim ke petugas.
  5. Super Admin menyampaikan NIP dan kata sandi awal langsung kepada petugas. Petugas masuk di `/masuk`, lalu `/admin` membawanya ke Matriks atau fitur pertama yang ia punya.
  6. Petugas dianjurkan mengganti kata sandi di "Profil saya".
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `petugas.tambah` (admins.tsx:262) | Mulai dari sini | Klik "Tambah admin" untuk membuat akun latihan. Akun ini tidak bisa dipakai masuk dan akan dihapus otomatis. | Pengguna mengklik "Tambah admin" |
| 2 | `petugas.form-nama` (admins.tsx:274) | Identitas petugas | Isi nama dan NIP contoh yang sudah disiapkan. NIP dipakai petugas sebagai nama pengguna saat masuk. | Kedua isian terisi |
| 3 | `petugas.form-email` (admins.tsx:281) | Email notifikasi | Isi email dinas petugas agar ia menerima kabar tiket dan EWS. Untuk latihan, gunakan alamat contoh yang tersedia. | Isian email terisi |
| 4 | `petugas.form-peran` (admins.tsx:295) | Peran | Pilih "Admin Kawasan". "Super Admin" hanya untuk pengelola sistem karena membuka semua fitur. | Pengguna memilih "Admin Kawasan" |
| 5 | `petugas.form-unit` (admins.tsx:310) | Unit kerja | Pilih Direktorat Pembangunan Kawasan Transmigrasi. Fitur dan cakupan tiket petugas akan mengikuti unit ini. | Unit yang diminta terpilih |
| 6 | `petugas.form-sandi` (admins.tsx:314) | Kata sandi awal | Untuk latihan, kata sandi sudah dibuat otomatis. Pada akun sungguhan, sampaikan kata sandi langsung kepada petugas, bukan lewat chat. | Klik "Lanjut" |
| 7 | `petugas.simpan` (admins.tsx:326) | Simpan admin | Tekan "Simpan admin". Akun langsung aktif. | Respons sukses diterima |
| 8 | `petugas.kolom-akses` (admins.tsx:155) | Hak akses petugas | Kolom ini kini menunjukkan "Ikut unit kerja" atau "Bawaan peran" beserta jumlah fiturnya. | Klik "Lanjut" |
| 9 | `tur.pratinjau-petugas` (komponen tur) | Yang dilihat petugas | Ini menu yang akan muncul saat petugas masuk. Bila belum sesuai, atur fitur bawaan unitnya atau hak akses khusus. | Klik "Selesai" |

- **Data latihan:** admin latihan "Rina Wulandari (Latihan)", NIP `LATIHAN-{sesi}-01`, email `rina.latihan@contoh.invalid`, kata sandi acak yang dibuat tur dan tidak ditampilkan. Unit asli boleh dipilih (hanya dibaca). Yang TIDAK boleh terjadi: akun bisa dipakai masuk, akun muncul di Daftar Admin Super Admin lain, akun menerima notifikasi tiket atau EWS, unit asli terhitung "1 petugas" atau jadi tidak bisa dihapus, email terkirim.
- **Kesalahan yang sering terjadi:**
  - Email dikosongkan: langkah 3 tidak lanjut sebelum terisi; tips T-PETUGAS-01 menjelaskan akibatnya.
  - Memilih "Super Admin": langkah 4 menunggu pilihan "Admin Kawasan".
  - Unit dibiarkan "Tanpa unit": langkah 5 menunggu unit yang diminta; T-PETUGAS-04 untuk kasus sungguhan.
  - NIP sudah dipakai: pesan validasi server tampil di isian; popover langkah 2 tetap terbuka.
- **Hasil yang terlihat:** baris "Rina Wulandari (Latihan)" berlabel "Latihan" di tabel, kolom Hak akses terisi, panel pratinjau menu petugas.

### L-PETUGAS-02 · Memberi satu petugas akses khusus Kelola Basis Pengetahuan

- **Situasi:** seorang petugas Contact Center diminta membantu menulis draf artikel Basis Pengetahuan. Unitnya hanya memberi Lihat. Hanya petugas ini yang perlu Kelola.
- **Pemeran:** Super Admin.
- **Alur nyata di sistem:**
  1. Menu tindakan "Atur hak akses" atau klik kolom "Hak akses" membuka panel (admins.tsx:155, 183).
  2. Pilih "Atur khusus". Checklist awal = checklist khusus lama, atau checklist warisan bila belum pernah diatur (feature-access.tsx:230, 239).
  3. Set "Basis Pengetahuan" = Kelola ("Tulis draf artikel, unggah dokumen, tambah dan sinkron sumber"). Menerbitkan artikel butuh fitur terpisah "Terbitkan Pengetahuan" Kelola; dalam kasus ini tidak diberikan.
  4. Tentukan "Cakupan tiket" (sekarang dapat diubah karena mode khusus).
  5. "Simpan hak akses" mengirim `PUT /admin/petugas/{id}/akses` dengan `mode=khusus` (AdminController.php:835-856). Checklist dinormalisasi; tingkat yang tidak tersedia ditolak dengan "Pilihan akses tidak dikenal: {fitur}.".
  6. Log `admin.access_updated` "Hak akses {nama} ({NIP}) diubah: diatur khusus.". Flash "Hak akses khusus {nama} disimpan.".
  7. Akibat jangka panjang: petugas ini tidak lagi ikut perubahan fitur bawaan unitnya maupun pergantian unit, sampai dikembalikan ke "Ikuti unit kerja".
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `petugas.kolom-akses` (admins.tsx:155) | Buka hak akses | Klik hak akses "Budi Santoso (Latihan)" untuk membuka panelnya. | Panel terbuka untuk admin latihan |
| 2 | `akses.sumber` (feature-access.tsx:263) | Atur khusus | Pilih "Atur khusus" karena hanya petugas ini yang butuh akses tambahan. | Pengguna memilih "Atur khusus" |
| 3 | `akses.samakan` (feature-access.tsx:336) | Mulai dari fitur unit | Klik "Samakan dengan “Ikuti unit kerja”" agar fitur lain tetap sama seperti sebelumnya. | Pengguna mengklik tombol itu |
| 4 | `akses.fitur-pengetahuan` (feature-access.tsx:80) | Basis Pengetahuan | Pilih "Kelola" pada baris "Basis Pengetahuan". Petugas akan bisa menulis draf dan mengunggah dokumen. | Baris Basis Pengetahuan bernilai Kelola |
| 5 | `akses.fitur-terbitkan` (feature-access.tsx:80) | Menerbitkan terpisah | "Terbitkan Pengetahuan" adalah fitur tersendiri. Biarkan "Tidak" agar draf tetap ditinjau sebelum terbit. | Klik "Lanjut" |
| 6 | `akses.cakupan` (feature-access.tsx:293) | Cakupan tiket | Dalam mode khusus, cakupan tiket ikut diatur di sini. Biarkan sesuai tugas petugas saat ini. | Klik "Lanjut" |
| 7 | `akses.simpan` (feature-access.tsx:363) | Simpan hak akses | Tekan "Simpan hak akses". | Respons sukses diterima |
| 8 | `petugas.kolom-akses` (admins.tsx:155) | Sumber berubah | Kolom kini tertulis "Diatur khusus". Petugas ini tidak lagi ikut perubahan fitur unitnya. | Klik "Lanjut" |
| 9 | `tur.pratinjau-petugas` (komponen tur) | Yang dilihat petugas | Menu "Basis Pengetahuan" kini memberi akses menulis. Menu "Tinjau" untuk menerbitkan tidak muncul. | Klik "Selesai" |

- **Data latihan:** admin latihan "Budi Santoso (Latihan)" dibuat otomatis saat latihan dimulai, unit Biro Perencanaan, Kerja Sama, dan Hubungan Masyarakat (unit asli, hanya dibaca), sumber "Ikut unit kerja". Yang TIDAK boleh terjadi: hak akses petugas asli berubah; fitur bawaan unit asli berubah.
- **Kesalahan yang sering terjadi:**
  - Menekan "Kosongkan" lalu hanya memilih Basis Pengetahuan, sehingga fitur lain hilang: langkah 3 mewajibkan "Samakan" lebih dulu; bila setelah itu jumlah fitur turun drastis, tur menampilkan peringatan sebelum langkah 7.
  - Memberi "Terbitkan Pengetahuan" tanpa disengaja: langkah 5 menjelaskan pemisahannya.
  - Lupa bahwa "Atur khusus" memutus ikatan dengan unit: langkah 8.
- **Hasil yang terlihat:** kolom Hak akses "Diatur khusus · {n} fitur · {n} Kelola", pratinjau menu.

### L-PETUGAS-03 · Petugas pindah unit kerja

- **Situasi:** petugas di Biro Hukum dimutasi ke Direktorat Pengembangan Kawasan Transmigrasi.
- **Pemeran:** Super Admin.
- **Alur nyata di sistem:**
  1. Di kolom "Unit Kerja", pilih unit baru. Pilihan langsung tersimpan (`PUT /admin/petugas/{id}/unit`, AdminController.php:765-779), tanpa dialog konfirmasi. Hanya unit aktif yang bisa dipilih.
  2. Log `admin.unit_updated` "Unit kerja admin {nama} ({NIP}) diubah ke {unit}.". Flash "Unit kerja {nama} disimpan.".
  3. Bila sumber "Ikut unit kerja": mulai halaman berikutnya petugas memakai fitur bawaan dan cakupan tiket unit baru. Bila unit baru bercakupan "Hanya tiket unitnya", tiket unit lama hilang dari daftarnya. Bila sumber "Diatur khusus": fitur dan cakupan tidak berubah.
  4. Riwayat tiket yang pernah ia tangani tetap tercatat atas namanya.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `petugas.kolom-akses` (admins.tsx:155) | Sebelum pindah | Perhatikan hak akses "Sari Lestari (Latihan)" saat ini: mengikuti unit kerja lamanya. | Klik "Lanjut" |
| 2 | `petugas.kolom-unit` (admins.tsx:480) | Pilih unit baru | Pilih Direktorat Pengembangan Kawasan Transmigrasi. Pilihan di kolom ini langsung tersimpan. | Unit baru tersimpan |
| 3 | `petugas.kolom-akses` (admins.tsx:155) | Sesudah pindah | Jumlah fitur dan cakupan tiket kini mengikuti unit baru. | Klik "Lanjut" |
| 4 | `tur.pratinjau-petugas` (komponen tur) | Yang dilihat petugas | Bandingkan menu sebelum dan sesudah pindah. Tiket unit lama tidak lagi terlihat bila unit baru bercakupan tiket unit. | Klik "Lanjut" |
| 5 | `petugas.kolom-akses` (admins.tsx:155) | Bila diatur khusus | Untuk petugas yang diatur khusus, fitur tidak ikut berubah. Buka "Atur hak akses" bila perlu menyesuaikan. | Klik "Selesai" |

- **Data latihan:** admin latihan "Sari Lestari (Latihan)" di Biro Hukum (unit asli) dengan sumber "Ikut unit kerja"; latihan menyiapkan unit latihan "Direktorat Pengembangan Kawasan Transmigrasi (Latihan)" bercakupan "Hanya tiket unitnya" dan fitur bawaan berbeda, supaya perubahan terlihat tanpa menyentuh unit asli. Yang TIDAK boleh terjadi: hitungan petugas di unit asli berubah; log tanpa tanda latihan.
- **Kesalahan yang sering terjadi:** memilih unit yang salah karena nama mirip; tur menunggu unit latihan yang tepat dan menolak pilihan lain dengan popover "Pilih unit yang disebut di langkah ini.". Mengira fitur khusus ikut pindah: langkah 5.
- **Hasil yang terlihat:** kolom unit dan hak akses berubah, pratinjau menu dengan perbandingan sebelum dan sesudah.

### L-PETUGAS-04 · Petugas mengundurkan diri: nonaktifkan, bukan hapus

- **Situasi:** petugas Pesan Masuk mengundurkan diri. Ia sudah pernah membalas tiket dan menangani chat.
- **Pemeran:** Super Admin.
- **Alur nyata di sistem:**
  1. Sebelum menonaktifkan, alihkan pekerjaan terbuka: rujukan miliknya lewat "alihkan" di Rujukan, chat yang sedang ia tangani, tiket yang ia pegang. Sistem tidak memindahkan otomatis (lihat Temuan 11).
  2. Menu tindakan "Hapus akun": dialog menampilkan "{nama} tidak bisa dihapus" karena `AdminFootprint` menemukan riwayat (AdminController.php:812-833). Tombol "Nonaktifkan saja" membuka dialog nonaktif.
  3. "Nonaktifkan" mengirim `PUT /admin/petugas/{id}/status` dengan `aktif=false` (AdminController.php:786-806). Penjaga menolak akun sendiri dan Super Admin aktif terakhir.
  4. `is_active=false`, semua sesi dan token diputus, log `admin.deactivated`. Flash "{nama} dinonaktifkan dan sudah dikeluarkan dari semua perangkat.".
  5. Petugas tidak bisa masuk; percobaan memakai sesi lama tercatat `auth.blocked_inactive`. Ia tidak lagi menerima notifikasi (`recipientsFor` hanya akun aktif). Namanya tetap tampil di riwayat tiket, chat, rujukan.
  6. Bisa diaktifkan kembali lewat "Aktifkan kembali" dengan hak akses yang sama.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `petugas.aksi` (admins.tsx:178) | Buka tindakan | Buka menu tindakan pada "Dedi Kurniawan (Latihan)". | Menu terbuka |
| 2 | `petugas.menu-hapus` (admins.tsx:194) | Coba hapus | Pilih "Hapus akun" untuk melihat apa yang terjadi pada petugas yang sudah bekerja. | Dialog hapus terbuka |
| 3 | `petugas.dialog-hapus` (admins.tsx:401) | Tidak bisa dihapus | Petugas ini sudah punya riwayat tiket. Menghapusnya akan membuat riwayat kehilangan nama petugas. | Klik "Lanjut" |
| 4 | `petugas.nonaktifkan-saja` (admins.tsx:416) | Nonaktifkan saja | Klik "Nonaktifkan saja". | Dialog nonaktif terbuka |
| 5 | `petugas.dialog-status` (admins.tsx:378) | Akibat nonaktif | Akun langsung keluar dari semua perangkat dan tidak bisa masuk. Riwayat kerjanya tetap tercatat atas namanya. | Klik "Lanjut" |
| 6 | `petugas.konfirmasi-nonaktif` (admins.tsx:393) | Konfirmasi | Tekan "Nonaktifkan". | Respons sukses diterima |
| 7 | `petugas.kolom-status` (admins.tsx:143) | Status Nonaktif | Akun kini berstatus "Nonaktif". Anda dapat mengaktifkannya kembali dari menu yang sama. | Klik "Lanjut" |
| 8 | `menu.rujukan` (admin-layout.tsx:181) | Pekerjaan terbuka | Pada kasus sungguhan, alihkan rujukan dan chat yang masih dipegang petugas sebelum menonaktifkan. | Klik "Selesai" |

- **Data latihan:** admin latihan "Dedi Kurniawan (Latihan)" dengan satu tiket latihan yang pernah ia balas (data latihan bagian tiket), sehingga `AdminFootprint` menemukan "riwayat tiket". Yang TIDAK boleh terjadi: sesi akun asli terputus; notifikasi ke petugas lain; tiket latihan masuk statistik.
- **Kesalahan yang sering terjadi:** mencari jalan untuk menghapus karena mengira hapus lebih "bersih": langkah 3 menjelaskan. Menonaktifkan tanpa mengalihkan pekerjaan: langkah 8.
- **Hasil yang terlihat:** status "Nonaktif", pil abu-abu, menu tindakan berisi "Aktifkan kembali".

### L-UNIT-01 · Membuat unit baru beserta fitur bawaan dan cakupan tiket unit

- **Situasi:** organisasi menambah satu direktorat teknis di bawah Direktorat Jenderal Pembangunan dan Pengembangan Kawasan Transmigrasi. Petugasnya hanya boleh melihat tiket yang didisposisikan ke direktorat itu dan menanggapinya.
- **Pemeran:** Super Admin.
- **Alur nyata di sistem:**
  1. Tombol "Sub-unit" pada unit akar (unit-kerja.tsx:418) membuka dialog "Unit baru" dengan induk terisi, tingkat Eselon II, kode diawali kode induk dan "-", urutan = jumlah anak + 1 (unit-kerja.tsx:101-112).
  2. "Tambah unit" mengirim `POST /admin/unit-kerja` (UnitController.php:74-82). Log `unit.created`. Flash "Unit {nama} ditambahkan.". Unit baru langsung bisa dipilih di Daftar Admin dan disposisi.
  3. Tombol "Fitur bawaan" membuka panel. Pilih "Atur untuk unit ini", centang fitur, dan "Cakupan tiket" = "Hanya tiket unitnya". `PUT /admin/unit-kerja/{id}/akses` (UnitController.php:106-122). Log `unit.access_updated` menyebut mode dan cakupan. Flash "Fitur bawaan unit {nama} disimpan.".
  4. Akibat: Admin Kawasan di unit ini dengan sumber "Ikuti unit kerja" memakai checklist dan cakupan ini. Unit induk tetap melihat tiket sub-unit (`selfAndDescendantIds`). Sub-unit dari unit ini tidak mewarisi checklist.
  5. Agar petugas unit bisa menekan Terima dan Kembalikan pada disposisi, fitur "Manajemen Tiket" harus Kelola (TicketPolicy.php:64-74).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `unit.sub-unit` (unit-kerja.tsx:418) | Tambah di bawah induk | Klik "Sub-unit" pada Direktorat Jenderal yang disorot. Induk, tingkat, dan awalan kode terisi otomatis. | Dialog terbuka dengan induk yang benar |
| 2 | `unit.form-nama` (unit-kerja.tsx:255) | Nama resmi | Isi nama resmi dan singkatan contoh yang disiapkan. Singkatan dipakai di tampilan ringkas. | Nama terisi |
| 3 | `unit.form-kode` (unit-kerja.tsx:267) | Kode unit | Lengkapi kode setelah tanda hubung. Kode hanya huruf besar, angka, dan tanda hubung, dan tidak boleh sama dengan unit lain. | Kode valid terisi |
| 4 | `unit.form-aktif` (unit-kerja.tsx:334) | Aktif | Biarkan tercentang agar unit bisa dipilih untuk petugas dan disposisi. | Klik "Lanjut" |
| 5 | `unit.simpan` (unit-kerja.tsx:352) | Tambah unit | Tekan "Tambah unit". | Respons sukses diterima |
| 6 | `unit.fitur-bawaan` (unit-kerja.tsx:428) | Fitur bawaan | Klik tombol ini pada unit yang baru dibuat. | Panel fitur bawaan terbuka |
| 7 | `akses.cakupan` (feature-access.tsx:293) | Cakupan tiket unit | Pilih "Hanya tiket unitnya". Petugas unit ini hanya melihat tiket yang didisposisikan ke unitnya. | Cakupan "unit" terpilih |
| 8 | `akses.sumber` (feature-access.tsx:263) | Atur untuk unit ini | Pilih "Atur untuk unit ini" agar unit punya checklist sendiri. | Mode "atur" terpilih |
| 9 | `akses.fitur-tiket` (feature-access.tsx:80) | Manajemen Tiket | Pilih "Kelola" pada "Manajemen Tiket" agar petugas bisa menekan Terima dan membalas warga. | Baris Manajemen Tiket bernilai Kelola |
| 10 | `akses.simpan` (feature-access.tsx:363) | Simpan | Tekan "Simpan hak akses". | Respons sukses diterima |
| 11 | `unit.fitur-bawaan` (unit-kerja.tsx:428) | Ringkasan unit | Tombol kini menampilkan "Tiket unit" dan jumlah fitur. Petugas di unit ini yang mengikuti unit kerja langsung memakainya. | Klik "Lanjut" |
| 12 | `unit.baris` (unit-kerja.tsx:381) | Langkah berikutnya | Unit belum punya petugas. Tambahkan petugas di Daftar Admin dengan unit kerja ini. | Klik "Selesai" |

- **Data latihan:** unit latihan "Direktorat Contoh Kawasan (Latihan)", singkatan "Dit. Contoh", kode `LATIHAN-{sesi}` (tur mengisi awalan karena kode harus unik dan diawali `LATIHAN-`); induk = unit asli `DITJEN-PPKT` (hanya dibaca, tidak menambah "masih punya sub-unit" pada unit asli bagi penghalang hapus). Yang TIDAK boleh terjadi: unit latihan muncul di pilihan disposisi petugas lain atau di Daftar Admin Super Admin lain; fitur bawaan unit asli berubah.
- **Kesalahan yang sering terjadi:**
  - Kode berisi huruf kecil atau spasi: isian mengubah otomatis ke huruf besar dan tanda hubung; pesan server tampil bila tetap salah.
  - Cakupan "Hanya tiket unitnya" tanpa "Manajemen Tiket" Kelola: langkah 9 mewajibkannya.
  - Mengira sub-unit ikut mewarisi checklist: popover langkah 11 dan deskripsi panel.
- **Hasil yang terlihat:** unit baru berlabel "Latihan" di bawah induknya, tombol "Tiket unit · {n} fitur · {n} Kelola", T-UNIT-01 bila ditampilkan.

### L-UNIT-02 · Unit dilebur: nonaktifkan, bukan hapus

- **Situasi:** sebuah biro dilebur ke biro lain. Unit lama sudah pernah menerima disposisi tiket.
- **Pemeran:** Super Admin.
- **Alur nyata di sistem:**
  1. Ikon hapus pada unit menampilkan "Tidak bisa dihapus: sudah dipakai di tiket." (atau alasan lain dari `deleteBlockers`).
  2. Pindahkan petugasnya lebih dulu di Daftar Admin (L-PETUGAS-03). Menonaktifkan unit tidak memindahkan petugas dan tidak mencabut fitur unit mereka (lihat Temuan 15).
  3. Buka dialog ubah unit, lepas centang "Aktif", "Simpan perubahan". `PUT /admin/unit-kerja/{id}`, log `unit.deactivated`. Unit hilang dari pilihan petugas dan disposisi baru; riwayat tiket tetap merujuk unit lama.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `unit.hapus` (unit-kerja.tsx:471) | Coba hapus | Klik ikon hapus pada "Biro Contoh Lama (Latihan)". | Konfirmasi di baris tampil |
| 2 | `unit.konfirmasi-hapus` (unit-kerja.tsx:454) | Sudah dipakai | Unit ini sudah dipakai di tiket, jadi tidak bisa dihapus. Klik "Tutup". | Pengguna mengklik "Tutup" |
| 3 | `menu.petugas` (admin-layout.tsx:181) | Pindahkan petugas dulu | Pada kasus sungguhan, pindahkan petugas unit ini ke unit tujuan di Daftar Admin. | Klik "Lanjut" |
| 4 | `unit.ubah` (unit-kerja.tsx:443) | Ubah unit | Klik ikon pensil pada unit yang sama. | Dialog ubah terbuka |
| 5 | `unit.form-aktif` (unit-kerja.tsx:334) | Nonaktifkan | Lepas centang "Aktif". Unit tidak bisa dipilih lagi, tetapi riwayat tiketnya tetap utuh. | Centang dilepas |
| 6 | `unit.simpan` (unit-kerja.tsx:352) | Simpan perubahan | Tekan "Simpan perubahan". | Respons sukses diterima |
| 7 | `unit.tampilkan-nonaktif` (unit-kerja.tsx:196) | Unit tersembunyi | Unit nonaktif disembunyikan. Centang "Tampilkan unit nonaktif" untuk melihatnya lagi. | Klik "Selesai" |

- **Data latihan:** unit latihan "Biro Contoh Lama (Latihan)" dengan satu tiket latihan yang didisposisikan kepadanya. Yang TIDAK boleh terjadi: unit asli berubah status.
- **Kesalahan yang sering terjadi:** menonaktifkan unit tanpa memindahkan petugas; tur memeriksa jumlah petugas dan menampilkan T-UNIT-02.
- **Hasil yang terlihat:** unit hilang dari pohon, muncul lagi dengan label "Nonaktif" saat dicentang.

### L-PENGATURAN-01 · SLA dampak Tinggi dan EWS

- **Situasi:** pimpinan meminta tiket berdampak Tinggi diselesaikan lebih cepat dan bertanya apakah tenggatnya bisa diubah dari Pengaturan. Super Admin perlu tahu dari mana tenggat berasal dan apa pengaruh tombol EWS.
- **Pemeran:** Super Admin, atau admin dengan `pengaturan` Kelola.
- **Alur nyata di sistem:**
  1. Tenggat tiket dampak Tinggi = 7 hari kerja sejak tiket dibuat, prioritas "Prioritas", target respons 72 jam (TicketImpact.php). Nilai ini **tidak bisa diubah dari layar**. Mengubahnya butuh perubahan kode oleh tim teknis.
  2. Kategori dapat memperketat tenggat lewat `sla_days` (min dengan dampak), tetapi `sla_days` tidak bisa diubah dari layar.
  3. "Batas Waktu Respon Awal (Menit)" dan "Otomatisasi Disposisi Tiket" tersimpan tetapi tidak memengaruhi apa pun.
  4. "Aktifkan Peringatan EWS" menentukan apakah ringkasan pukul 07.00 dikirim. Simpan: `PUT /admin/pengaturan`, log `settings.updated` "Pengaturan sistem diperbarui." dengan daftar kunci, flash "Pengaturan disimpan.".
  5. Mematikan EWS tidak menghentikan status SLA "terlambat" di daftar tiket; hanya kiriman ringkasan yang berhenti.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pengaturan.tab-sla` (pengaturan.tsx:145) | Buka SLA & EWS | Klik tab "SLA & EWS". | Tab SLA terbuka |
| 2 | `pengaturan.sla` (pengaturan.tsx:230) | Sumber tenggat | Tenggat tiket tidak diatur di sini. Tenggat dihitung dari tingkat dampak yang dipilih saat tiket dibuat. | Klik "Lanjut" |
| 3 | `tur.pratinjau-tenggat` (komponen tur) | Coba hitung | Pilih dampak "Tinggi" pada pratinjau ini. | Pengguna memilih "Tinggi" |
| 4 | `tur.pratinjau-tenggat` (komponen tur) | Hasilnya | Dampak Tinggi diselesaikan dalam 7 hari kerja; Sabtu dan Minggu dilewati. Untuk mengubah angka ini, ajukan ke tim teknis. | Klik "Lanjut" |
| 5 | `pengaturan.sla-menit` (pengaturan.tsx:239) | Isian menit | Angka ini belum dipakai menghitung tenggat, jadi mengubahnya tidak mempercepat tiket. | Klik "Lanjut" |
| 6 | `pengaturan.ews` (pengaturan.tsx:246) | Coba matikan EWS | Lepas centang "Aktifkan Peringatan EWS". | Centang dilepas |
| 7 | `pengaturan.simpan-sla` (pengaturan.tsx:260) | Simpan (latihan) | Tekan "Simpan (latihan)". Pengaturan sungguhan tidak berubah. | Respons uji kering diterima |
| 8 | `pengaturan.ews` (pengaturan.tsx:246) | Akibatnya | Bila disimpan sungguhan, ringkasan tiket lewat tenggat tidak dikirim lagi. Saat dinyalakan kembali, semua tiket terlambat yang tertunda dikirim sekaligus. | Klik "Selesai" |

- **Data latihan:** tidak membuat data. Uji kering memakai nilai draf. Pratinjau tenggat memakai tanggal hari ini dan kategori contoh dari daftar kategori. Yang TIDAK boleh terjadi: `ews_enabled`, `sla_response_minutes`, atau `auto_disposition` sungguhan berubah; log tanpa tanda latihan.
- **Kesalahan yang sering terjadi:** mengisi angka menit lebih kecil dengan harapan tiket lebih cepat: langkah 5. Mematikan EWS untuk "mengurangi email": langkah 8 menjelaskan akibatnya.
- **Hasil yang terlihat:** pesan "Latihan: isian valid, tidak disimpan.", pratinjau tenggat Tinggi, centang EWS kembali ke nilai sungguhan saat tur selesai.

### L-PENGATURAN-02 · Menambah kategori laporan

- **Situasi:** banyak pengaduan tentang fasilitas umum di permukiman transmigrasi masuk ke kategori umum. Super Admin menambah kategori "Fasilitas Umum Permukiman".
- **Pemeran:** Super Admin, atau admin dengan `pengaturan` Kelola.
- **Alur nyata di sistem:**
  1. Tab "Kategori laporan", ketik nama di "Tambah kategori baru...", tekan Enter atau "+".
  2. `POST /admin/kategori` (AdminController.php:1278-1293): nama wajib maks 120; slug dibuat dari nama; `is_active` true; `sla_days` bawaan 14. Log `category.created`. Flash "Kategori ditambahkan.".
  3. Kategori langsung muncul di formulir pengaduan warga, Input Manual, saran tiket dari chat, dan filter tiket.
  4. Nama yang sudah ada atau slug yang sama menyebabkan galat server, bukan pesan validasi (Temuan 5).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pengaturan.tab-kategori` (pengaturan.tsx:145) | Buka kategori | Klik tab "Kategori laporan". | Tab kategori terbuka |
| 2 | `pengaturan.kategori-daftar` (pengaturan.tsx:291) | Periksa dulu | Pastikan kategori serupa belum ada agar warga tidak bingung memilih. | Klik "Lanjut" |
| 3 | `pengaturan.kategori-input` (pengaturan.tsx:279) | Ketik nama | Ketik "Fasilitas Umum Permukiman". | Isian berisi nama yang diminta |
| 4 | `pengaturan.kategori-tambah` (pengaturan.tsx:285) | Tambahkan | Tekan tombol "+" atau Enter. | Respons uji kering diterima |
| 5 | `pengaturan.kategori-daftar` (pengaturan.tsx:291) | Kategori baru | Kategori tampil di daftar dengan label "Latihan". Pada kasus sungguhan, kategori ini langsung muncul di formulir warga. | Klik "Lanjut" |
| 6 | `tur.pratinjau-formulir` (komponen tur) | Di formulir warga | Beginilah pilihan kategori di formulir pengaduan setelah ditambah. | Klik "Lanjut" |
| 7 | `pengaturan.kategori-hapus` (pengaturan.tsx:299) | Menghapus | Hapus kategori latihan dengan ikon ini. Pada kategori sungguhan, hapus terjadi tanpa konfirmasi dan tiketnya kehilangan kategori. | Kategori latihan dihapus (di sisi klien) |

- **Data latihan:** kategori draf hanya ada di layar pengguna, berlabel "Latihan". Tur memeriksa nama terhadap daftar sebelum uji kering dan menolak nama yang sudah ada dengan popover "Nama ini sudah ada di daftar. Pilih nama lain.". Yang TIDAK boleh terjadi: kategori masuk tabel `categories`, tampil di formulir warga sungguhan, ikon hapus kategori asli aktif.
- **Kesalahan yang sering terjadi:** nama ganda (dicegah tur); menghapus kategori asli (ikon kategori asli nonaktif selama latihan).
- **Hasil yang terlihat:** kategori latihan di daftar dan di pratinjau formulir, lalu hilang setelah langkah 7.

### L-PENGATURAN-03 · Mengubah nomor WhatsApp hotline di kanal resmi publik

- **Situasi:** nomor Hotline WhatsApp Kementerian berganti. Super Admin memperbaruinya agar warga menghubungi nomor yang benar.
- **Pemeran:** Super Admin, atau admin dengan `pengaturan` Kelola.
- **Alur nyata di sistem:**
  1. Tab "Kanal resmi publik", bagian "Social Media", isian "Hotline WhatsApp".
  2. "Simpan Kanal" mengirim seluruh form (`PUT /admin/pengaturan/kanal-publik`). Validasi nomor: angka, spasi, `+ - ( )`, maks 30.
  3. `PublicChannels::put` menyimpan setting `kanal_publik`, cache dihapus. Log `settings.updated` "Kanal resmi di beranda publik diperbarui.". Pesan "Tersimpan." dan flash "Kanal beranda disimpan.".
  4. Nomor baru langsung tampil di: modal Social Media di beranda dan bagian Social Media di Katalog (bila "Tampilkan" dicentang), tombol "Hotline WA" di halaman chat (selalu, bila nomor terisi), dan kontak WhatsApp Kantor Pusat di direktori kantor. Tautan dibentuk ke `wa.me/62...`.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pengaturan.tab-kanal` (pengaturan.tsx:145) | Buka kanal publik | Klik tab "Kanal resmi publik". | Tab terbuka |
| 2 | `pengaturan.kanal-wa` (kanal-publik-form.tsx:81) | Nomor baru | Ganti isi "Hotline WhatsApp" dengan nomor contoh 0812-0000-0000. | Isian berisi nomor contoh |
| 3 | `pengaturan.kanal-sosmed` (kanal-publik-form.tsx:62) | Tampilkan | Pastikan "Tampilkan" tercentang agar bagian Social Media terlihat di beranda dan Katalog. | Klik "Lanjut" |
| 4 | `pengaturan.simpan-kanal` (kanal-publik-form.tsx:233) | Simpan (latihan) | Tekan "Simpan (latihan)". Halaman publik sungguhan tidak berubah. | Respons uji kering diterima |
| 5 | `tur.pratinjau-kanal` (komponen tur) | Di beranda | Nomor baru tampil di daftar Social Media dan bisa diklik untuk membuka WhatsApp. | Klik "Lanjut" |
| 6 | `tur.pratinjau-kanal` (komponen tur) | Di halaman chat | Nomor yang sama menjadi tombol "Hotline WA" di atas kolom pesan warga. | Klik "Lanjut" |
| 7 | `tur.pratinjau-kanal` (komponen tur) | Di direktori kantor | Kontak WhatsApp Kantor Pusat juga memakai nomor ini. Setelah menyimpan sungguhan, coba klik nomornya dari halaman publik. | Klik "Selesai" |

- **Data latihan:** nomor contoh `0812-0000-0000`. Uji kering memvalidasi seluruh form dengan nilai sungguhan lainnya tidak berubah. Yang TIDAK boleh terjadi: setting `kanal_publik` berubah, cache setting dihapus, halaman publik menampilkan nomor contoh.
- **Kesalahan yang sering terjadi:** mengetik huruf atau tanda selain `+ - ( )` (pesan validasi tampil di isian); mengira melepas "Tampilkan" menyembunyikan nomor di semua tempat (T-PENGATURAN-02); mengubah daftar kanal di Manajemen Kanal dengan harapan beranda berubah (dijelaskan di F-KANAL-01 langkah 7).
- **Hasil yang terlihat:** "Latihan: isian valid, tidak disimpan.", pratinjau tiga tempat dengan nomor contoh.

### L-KANAL-01 · Mencatat akun media sosial resmi baru

- **Situasi:** Kementerian membuka akun TikTok resmi baru yang juga menerima aduan lewat pesan langsung. Petugas dengan akses Kelola mencatatnya.
- **Pemeran:** Admin Kawasan dengan `kanal` Kelola, atau Super Admin.
- **Alur nyata di sistem:** "Tambah kanal" > jenis "Media sosial" > "Platform" TikTok > "Nama akun / username" > "Tautan akun" > "Simpan kanal" (`POST /admin/kanal`). Log `channel.created`, flash "Kanal berhasil ditambahkan.". Baris baru tampil di "Kanal terdaftar" dengan jenis "Media Sosial" dan status "Aktif". Tidak mengubah beranda; untuk menampilkan akun di beranda, tambahkan juga di Pengaturan > "Kanal resmi publik" > "Tambah akun".
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `kanal.tambah` (kanal.tsx:175) | Tambah kanal | Klik "Tambah kanal". | Dialog terbuka |
| 2 | `kanal.jenis` (kanal.tsx:196) | Jenis kanal | Pilih "Media sosial". | Jenis sosmed terpilih |
| 3 | `kanal.form-platform` (kanal.tsx:230) | Platform | Pilih "TikTok". | Platform TikTok terpilih |
| 4 | `kanal.form-nama` (kanal.tsx:245) | Nama akun | Isi nama akun contoh yang disiapkan, diawali @. | Isian terisi |
| 5 | `kanal.form-url` (kanal.tsx:262) | Tautan akun | Isi tautan lengkap yang diawali https://. | Tautan valid terisi |
| 6 | `kanal.simpan` (kanal.tsx:269) | Simpan kanal | Tekan "Simpan kanal". Untuk latihan, data tidak disimpan. | Respons uji kering diterima |
| 7 | `kanal.tabel` (kanal.tsx:277) | Tercatat | Akun tampil di daftar dengan label "Latihan". Agar terlihat oleh warga, tambahkan juga di Pengaturan, tab "Kanal resmi publik". | Klik "Selesai" |

- **Data latihan:** `@kementrans.contoh`, `https://www.tiktok.com/@kementrans.contoh`. Yang TIDAK boleh terjadi: baris masuk tabel `channels` (akan tampil di API publik katalog kanal).
- **Kesalahan yang sering terjadi:** tautan tanpa `https://` (validasi `url:http,https`); mengira akun langsung tampil di beranda (langkah 7).
- **Hasil yang terlihat:** baris latihan di tabel kanal.

### L-AI-01 · Asisten AI lambat atau galat: membaca Kesehatan AI

- **Situasi:** petugas Pesan Masuk melapor banyak warga tiba-tiba diteruskan ke petugas dan jawaban AI terasa lambat. Super Admin memeriksa Kesehatan AI.
- **Pemeran:** Super Admin, atau admin dengan `kesehatan_ai` Lihat.
- **Alur nyata di sistem:** halaman membaca `ai_calls` 14 hari terakhir, status sirkuit dan anggaran dari cache, ukuran antrean `ai`, dan `failed_jobs` 24 jam (AiHealth.php:35-96). Tidak ada aksi yang mengubah sistem; tindak lanjut berupa menyiagakan petugas, memperbaiki Basis Pengetahuan, atau melapor ke tim teknis (tabel di bagian 2.5).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `kesehatan-ai.muat-ulang` (kesehatan-ai.tsx:147) | Angka terbaru | Tekan "Muat ulang" agar Anda membaca keadaan saat ini. | Pengguna mengklik "Muat ulang" |
| 2 | `kesehatan-ai.status` (kesehatan-ai.tsx:160) | Baca status | Contoh ini menunjukkan "Sirkuit terbuka": penyedia gagal berulang, jadi warga diteruskan ke petugas sampai jam yang tertulis. | Klik "Lanjut" |
| 3 | `menu.chat` (admin-layout.tsx:181) | Siagakan petugas | Selama status bukan "Normal", pastikan petugas Pesan Masuk siaga menjawab warga. | Klik "Lanjut" |
| 4 | `kesehatan-ai.galat` (kesehatan-ai.tsx:333) | Cari penyebab | Baca kode galat terbaru. Kode "http_429" berarti kuota penyedia habis, "http_401" berarti kunci API ditolak. | Klik "Lanjut" |
| 5 | `kesehatan-ai.ketahanan` (kesehatan-ai.tsx:227) | Sirkuit dan antrean | Sirkuit terbuka setelah kegagalan mencapai ambang dalam 2 menit. Job gagal di atas 0 juga perlu dilaporkan. | Klik "Lanjut" |
| 6 | `kesehatan-ai.angka` (kesehatan-ai.tsx:192) | Lambat atau gagal | Bila status "Normal" tetapi P95 di atas 12 detik, masalahnya kelambatan, bukan kegagalan. | Klik "Lanjut" |
| 7 | `kesehatan-ai.per-tugas` (kesehatan-ai.tsx:249) | Tugas yang terdampak | Periksa apakah galat ada di "Jawab warga" atau tugas lain. Sebutkan ini saat melapor. | Klik "Lanjut" |
| 8 | `kesehatan-ai.anggaran` (kesehatan-ai.tsx:226) | Periksa anggaran | Bila status "Anggaran habis", asisten AI berhenti sampai tengah malam WIB. Keputusan menaikkan batas ada di tim teknis. | Klik "Lanjut" |
| 9 | `kesehatan-ai.galat` (kesehatan-ai.tsx:333) | Laporkan | Kirim ke tim teknis: status, jam "Sampai", kode galat, dan tugas yang terdampak. | Klik "Selesai" |

- **Data latihan:** tidak ada data yang dibuat. Bila status sungguhan "Normal", langkah 2 sampai 5 memakai lapisan contoh di sisi klien: status "Sirkuit terbuka" dengan "Sampai" = sekarang + 5 menit, "Kegagalan penyedia (2 menit terakhir)" 5 dari 5, tiga baris galat contoh `http_429`, `timeout`, `http_503`, semua berlabel "Contoh". Bila status sungguhan memang bermasalah, lapisan contoh tidak dipakai dan teks langkah 2 diganti "Ini keadaan sungguhan saat ini. Ikuti langkah berikutnya untuk menindaklanjutinya." Yang TIDAK boleh terjadi: panggilan AI dibuat untuk "menguji"; notifikasi anggaran terkirim.
- **Kesalahan yang sering terjadi:** mengira halaman ini bisa menyalakan ulang AI (tidak ada tombol; dijelaskan di langkah 8 dan 9); menyamakan "Ditolak pengaman" dengan kerusakan (dijelaskan di tabel sinyal; bisa ditambah sebagai T bila naik).
- **Hasil yang terlihat:** pengguna tahu urutan membaca dan isi laporan ke tim teknis.

### L-LOG-01 · Mengaudit siapa mengubah status tiket

- **Situasi:** warga mengeluh tiketnya berstatus Selesai padahal belum ada jawaban. Super Admin mencari siapa yang mengubah status dan kapan.
- **Pemeran:** Super Admin, atau admin dengan `log_aktivitas` Lihat.
- **Alur nyata di sistem:**
  1. Perubahan status lewat panel tercatat `ticket.status_changed` dengan keterangan "Status tiket {nomor} diubah." (lewat API: "... diubah (API)."), kolom pengguna = NIP petugas, IP, waktu (AdminController.php:282, AuditService.php:31-41).
  2. Filter "Semua aksi" > "Ubah status tiket", lalu cari nomor tiket di "Cari pengguna atau keterangan...".
  3. Status asal dan tujuan tidak tampil di log. Buka detail tiket, panel "Riwayat status" (tiket-detail.tsx:342), yang memuat dari, ke, catatan, oleh, dan waktu.
  4. Cocokkan NIP di Daftar Admin (cari "Cari nama atau NIP…") untuk mengetahui nama dan unit petugas.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `log.filter-aksi` (data-table.tsx:219) | Saring aksi | Pilih "Ubah status tiket" pada pilihan aksi. | Filter `ticket.status_changed` aktif |
| 2 | `log.cari` (data-table.tsx:195) | Cari nomor tiket | Ketik nomor tiket latihan yang tertera di popover ini, lalu tekan Enter. | Pencarian berisi nomor tiket latihan |
| 3 | `log.tabel` (log-aktivitas.tsx:134) | Baca baris | Kolom "Pengguna" berisi NIP petugas, lengkap dengan waktu dan alamat IP. | Klik "Lanjut" |
| 4 | `log.kolom-keterangan` (log-aktivitas.tsx:115) | Status tujuan | Keterangan tidak menyebut status tujuan. Buka detail tiket untuk melihatnya. | Klik "Lanjut" |
| 5 | `tiket.riwayat-status` (tiket-detail.tsx:342) | Riwayat status | Panel ini menunjukkan status asal, status tujuan, catatan, dan siapa yang mengubah. | Pengguna membuka detail tiket latihan |
| 6 | `menu.petugas` (admin-layout.tsx:181) | Kenali petugas | Cari NIP tadi di Daftar Admin untuk mengetahui nama dan unit kerjanya. | Klik "Selesai" |

- **Data latihan:** satu tiket latihan (dari data latihan bagian tiket) yang statusnya diubah ke "Selesai" oleh admin latihan "Dedi Kurniawan (Latihan)" saat latihan disiapkan, sehingga ada baris log `ticket.status_changed` bertanda latihan dan entri riwayat status. Baris log latihan hanya terlihat oleh pengguna yang berlatih dan diberi pil "Latihan". Langkah 6 untuk admin tanpa akses Daftar Admin diganti "Minta Super Admin mencocokkan NIP ini dengan nama petugas." Yang TIDAK boleh terjadi: baris log palsu dimasukkan ke log sungguhan tanpa tanda; tiket latihan masuk statistik.
- **Kesalahan yang sering terjadi:** mencari dengan nama petugas (log menyimpan NIP): langkah 3; mengira keterangan memuat status tujuan: langkah 4.
- **Hasil yang terlihat:** satu baris log terpilih dan riwayat status tiket latihan.

---

## 7. Anchor yang perlu ditambah

Tidak ada atribut `data-tour` di kode saat ini. Komponen `DataTable` dan `AccessSheet` dipakai banyak halaman, jadi perlu prop baru (`tourId`) yang menurunkan anchor ke elemen di dalamnya. Anchor `tur.*` milik komponen tur, bukan halaman.

| `data-tour` | File:baris | Elemen |
|---|---|---|
| `menu.<fitur>` (mis. `menu.kanal`, `menu.pengaturan`, `menu.petugas`, `menu.rujukan`, `menu.chat`) | resources/js/layouts/admin-layout.tsx:181 (render `NavLink`, definisi :404) | Item menu samping; nilai dari `fitur` atau path |
| `menu.buka` | resources/js/layouts/admin-layout.tsx:307 | Tombol "Buka menu" di layar HP |
| `menu.akun-pengaturan` | resources/js/layouts/admin-layout.tsx:353 | "Pengaturan akun" di menu akun |
| `<tourId>.cari` | resources/js/components/sigap/data-table.tsx:195 dan :210 | Input pencarian (server dan klien) |
| `<tourId>.filter-<columnId>` | resources/js/components/sigap/data-table.tsx:219 | Dropdown filter |
| `kanal.tambah` | resources/js/pages/admin/kanal.tsx:175 | Tombol "Tambah kanal" |
| `kanal.info-lihat` | resources/js/pages/admin/kanal.tsx:183 | Kotak info mode Lihat |
| `kanal.dialog` | resources/js/pages/admin/kanal.tsx:190 | Dialog "Tambah kanal" |
| `kanal.jenis` | resources/js/pages/admin/kanal.tsx:196 | Pilihan jenis kanal |
| `kanal.form-platform` | resources/js/pages/admin/kanal.tsx:230 | Isian Platform |
| `kanal.form-nama` | resources/js/pages/admin/kanal.tsx:245 | Isian nama akun / instansi |
| `kanal.form-url` | resources/js/pages/admin/kanal.tsx:262 | Isian tautan |
| `kanal.simpan` | resources/js/pages/admin/kanal.tsx:269 | Tombol "Simpan kanal" |
| `kanal.tabel` | resources/js/pages/admin/kanal.tsx:277 | Pembungkus tabel "Kanal terdaftar" (`tourId="kanal"`) |
| `kanal.integrasi` | resources/js/pages/admin/kanal.tsx:286 | Section "Integrasi kanal nasional" |
| `kanal.integrasi-<key>` | resources/js/pages/admin/kanal.tsx:299 | Kartu per integrasi |
| `kanal.sinkron` | resources/js/pages/admin/kanal.tsx:322 | Tombol "Sinkron sekarang" (pertama) |
| `kanal.riwayat` | resources/js/pages/admin/kanal.tsx:336 | Tabel "Riwayat sinkronisasi" |
| `pengaturan.info-lihat` | resources/js/pages/admin/pengaturan.tsx:132 | Kotak info mode Lihat |
| `pengaturan.tabs` | resources/js/pages/admin/pengaturan.tsx:140 | Navigasi tab |
| `pengaturan.tab-<key>` | resources/js/pages/admin/pengaturan.tsx:145 | Tombol tab (`profil`, `sla`, `kategori`, `notifikasi`, `kanal`) |
| `pengaturan.profil` | resources/js/pages/admin/pengaturan.tsx:168 | Kartu Profil Admin |
| `pengaturan.profil-email` | resources/js/pages/admin/pengaturan.tsx:179 | Isian "Email Notifikasi" |
| `pengaturan.profil-sandi` | resources/js/pages/admin/pengaturan.tsx:192 | Isian "Kata Sandi Saat Ini" |
| `pengaturan.simpan-profil` | resources/js/pages/admin/pengaturan.tsx:220 | Tombol "Simpan Profil" |
| `pengaturan.sla` | resources/js/pages/admin/pengaturan.tsx:230 | Kartu "Konfigurasi SLA & EWS" |
| `pengaturan.sla-menit` | resources/js/pages/admin/pengaturan.tsx:239 | Isian menit respons |
| `pengaturan.ews` | resources/js/pages/admin/pengaturan.tsx:246 | Toggle EWS |
| `pengaturan.auto-disposisi` | resources/js/pages/admin/pengaturan.tsx:252 | Toggle otomatisasi disposisi |
| `pengaturan.simpan-sla` | resources/js/pages/admin/pengaturan.tsx:260 | Tombol "Simpan Sistem" |
| `pengaturan.kategori-input` | resources/js/pages/admin/pengaturan.tsx:279 | Isian kategori baru |
| `pengaturan.kategori-tambah` | resources/js/pages/admin/pengaturan.tsx:285 | Tombol "+" |
| `pengaturan.kategori-daftar` | resources/js/pages/admin/pengaturan.tsx:291 | Daftar kategori |
| `pengaturan.kategori-hapus` | resources/js/pages/admin/pengaturan.tsx:299 | Ikon hapus (baris pertama) |
| `pengaturan.notifikasi` | resources/js/pages/admin/pengaturan.tsx:315 | Kartu "Notifikasi Tiket Internal" |
| `pengaturan.notif-email` | resources/js/pages/admin/pengaturan.tsx:327 | Isian email PIC |
| `pengaturan.notif-wa` | resources/js/pages/admin/pengaturan.tsx:338 | Isian WhatsApp PIC |
| `pengaturan.notif-wa-otomatis` | resources/js/pages/admin/pengaturan.tsx:348 | Kotak WhatsApp otomatis nonaktif |
| `pengaturan.simpan-notif` | resources/js/pages/admin/pengaturan.tsx:359 | Tombol "Simpan Notifikasi" |
| `pengaturan.kanal-publik` | resources/js/components/sigap/kanal-publik-form.tsx:48 | Kartu "Kanal Resmi di Beranda & Katalog" |
| `pengaturan.kanal-sosmed` | resources/js/components/sigap/kanal-publik-form.tsx:62 | Section Social Media |
| `pengaturan.kanal-wa` | resources/js/components/sigap/kanal-publik-form.tsx:81 | Isian "Hotline WhatsApp" |
| `pengaturan.kanal-akun` | resources/js/components/sigap/kanal-publik-form.tsx:92 | Daftar akun media sosial |
| `pengaturan.kanal-kantor` | resources/js/components/sigap/kanal-publik-form.tsx:160 | Section Kantor |
| `pengaturan.kanal-tautan` | resources/js/components/sigap/kanal-publik-form.tsx:210 | Blok "Tautan langsung" |
| `pengaturan.simpan-kanal` | resources/js/components/sigap/kanal-publik-form.tsx:233 | Tombol "Simpan Kanal" |
| `petugas.tambah` | resources/js/pages/admin/admins.tsx:262 | Tombol "Tambah admin" |
| `petugas.dialog` | resources/js/pages/admin/admins.tsx:268 | Dialog "Tambah admin" |
| `petugas.form-nama` | resources/js/pages/admin/admins.tsx:274 | Isian nama (dan NIP di :277) |
| `petugas.form-email` | resources/js/pages/admin/admins.tsx:281 | Isian email notifikasi |
| `petugas.form-peran` | resources/js/pages/admin/admins.tsx:295 | Pilihan peran |
| `petugas.form-unit` | resources/js/pages/admin/admins.tsx:310 | Pilihan unit kerja |
| `petugas.form-sandi` | resources/js/pages/admin/admins.tsx:314 | Isian kata sandi awal |
| `petugas.simpan` | resources/js/pages/admin/admins.tsx:326 | Tombol "Simpan admin" |
| `petugas.tabel` | resources/js/pages/admin/admins.tsx:334 | Tabel petugas (`tourId="petugas"`) |
| `petugas.kolom-status` | resources/js/pages/admin/admins.tsx:143 | Pil status |
| `petugas.kolom-akses` | resources/js/pages/admin/admins.tsx:155 | Tombol hak akses di tabel |
| `petugas.aksi` | resources/js/pages/admin/admins.tsx:178 | Tombol menu tindakan |
| `petugas.menu-akses` | resources/js/pages/admin/admins.tsx:183 | Item "Atur hak akses" |
| `petugas.menu-status` | resources/js/pages/admin/admins.tsx:190 | Item nonaktifkan/aktifkan |
| `petugas.menu-hapus` | resources/js/pages/admin/admins.tsx:194 | Item "Hapus akun" |
| `petugas.dialog-status` | resources/js/pages/admin/admins.tsx:378 | Dialog nonaktif/aktif |
| `petugas.konfirmasi-nonaktif` | resources/js/pages/admin/admins.tsx:393 | Tombol "Nonaktifkan"/"Aktifkan" |
| `petugas.dialog-hapus` | resources/js/pages/admin/admins.tsx:401 | Dialog hapus |
| `petugas.nonaktifkan-saja` | resources/js/pages/admin/admins.tsx:416 | Tombol "Nonaktifkan saja" |
| `petugas.hapus-permanen` | resources/js/pages/admin/admins.tsx:427 | Tombol "Hapus permanen" |
| `petugas.kolom-unit` | resources/js/pages/admin/admins.tsx:480 | Pembungkus `UnitCell` |
| `petugas.kolom-email` | resources/js/pages/admin/admins.tsx:536 | Pembungkus `EmailCell` (tombol pensil :545) |
| `akses.judul` | resources/js/components/sigap/feature-access.tsx:251 | Header panel |
| `akses.sumber` | resources/js/components/sigap/feature-access.tsx:263 | Fieldset "Sumber hak akses" |
| `akses.cakupan` | resources/js/components/sigap/feature-access.tsx:293 | Fieldset "Cakupan tiket" |
| `akses.samakan` | resources/js/components/sigap/feature-access.tsx:336 | Tombol "Samakan dengan ..." (tombol "Kosongkan" :345 = `akses.kosongkan`) |
| `akses.checklist` | resources/js/components/sigap/feature-access.tsx:351 | `FeatureChecklist` |
| `akses.fitur-<key>` | resources/js/components/sigap/feature-access.tsx:80 | Baris per fitur (mis. `akses.fitur-pengetahuan`, `akses.fitur-terbitkan`, `akses.fitur-tiket`) |
| `akses.simpan` | resources/js/components/sigap/feature-access.tsx:363 | Tombol "Simpan hak akses" |
| `unit.baru` | resources/js/pages/admin/unit-kerja.tsx:170 | Tombol "Unit baru" |
| `unit.statistik` | resources/js/pages/admin/unit-kerja.tsx:175 | Kartu angka |
| `unit.cari` | resources/js/pages/admin/unit-kerja.tsx:188 | Isian cari unit |
| `unit.tampilkan-nonaktif` | resources/js/pages/admin/unit-kerja.tsx:196 | Centang unit nonaktif |
| `unit.pohon` | resources/js/pages/admin/unit-kerja.tsx:207 | Pembungkus pohon |
| `unit.akar` | resources/js/pages/admin/unit-kerja.tsx:209 | Kartu unit akar |
| `unit.baris` | resources/js/pages/admin/unit-kerja.tsx:381 | Baris unit (`UnitRow`), dengan `data-tour-id` = id unit |
| `unit.sub-unit` | resources/js/pages/admin/unit-kerja.tsx:418 | Tombol "Sub-unit" |
| `unit.fitur-bawaan` | resources/js/pages/admin/unit-kerja.tsx:428 | Tombol fitur bawaan |
| `unit.ubah` | resources/js/pages/admin/unit-kerja.tsx:443 | Tombol ubah |
| `unit.konfirmasi-hapus` | resources/js/pages/admin/unit-kerja.tsx:454 | Konfirmasi di baris |
| `unit.hapus` | resources/js/pages/admin/unit-kerja.tsx:471 | Tombol hapus |
| `unit.dialog` | resources/js/pages/admin/unit-kerja.tsx:243 | Dialog unit |
| `unit.form-nama` | resources/js/pages/admin/unit-kerja.tsx:255 | Isian "Nama resmi" |
| `unit.form-kode` | resources/js/pages/admin/unit-kerja.tsx:267 | Isian "Kode" |
| `unit.form-induk` | resources/js/pages/admin/unit-kerja.tsx:277 | Pilihan "Induk" |
| `unit.form-aktif` | resources/js/pages/admin/unit-kerja.tsx:334 | Centang "Aktif" |
| `unit.simpan` | resources/js/pages/admin/unit-kerja.tsx:352 | Tombol "Tambah unit"/"Simpan perubahan" |
| `kesehatan-ai.muat-ulang` | resources/js/pages/admin/kesehatan-ai.tsx:147 | Tombol "Muat ulang" |
| `kesehatan-ai.status` | resources/js/pages/admin/kesehatan-ai.tsx:160 | Section status penyedia |
| `kesehatan-ai.angka` | resources/js/pages/admin/kesehatan-ai.tsx:192 | Grid empat angka |
| `kesehatan-ai.anggaran` | resources/js/pages/admin/kesehatan-ai.tsx:226 (definisi kartu :424) | Kartu anggaran |
| `kesehatan-ai.ketahanan` | resources/js/pages/admin/kesehatan-ai.tsx:227 | Kartu antrean dan sirkuit |
| `kesehatan-ai.per-tugas` | resources/js/pages/admin/kesehatan-ai.tsx:249 | Kartu per tugas |
| `kesehatan-ai.tren` | resources/js/pages/admin/kesehatan-ai.tsx:309 | Kartu tren |
| `kesehatan-ai.uji` | resources/js/pages/admin/kesehatan-ai.tsx:331 (definisi kartu :473) | Kartu uji kualitas |
| `kesehatan-ai.galat` | resources/js/pages/admin/kesehatan-ai.tsx:333 | Kartu galat terakhir |
| `log.tabel` | resources/js/pages/admin/log-aktivitas.tsx:134 | Tabel log (`tourId="log"`, menurunkan `log.cari` dan `log.filter-aksi`) |
| `log.kolom-aksi` | resources/js/pages/admin/log-aktivitas.tsx:109 | Header/sel kolom Aksi |
| `log.kolom-keterangan` | resources/js/pages/admin/log-aktivitas.tsx:115 | Kolom Keterangan |
| `tiket.riwayat-status` | resources/js/pages/admin/tiket-detail.tsx:342 | Panel "Riwayat status" |
| `tur.pratinjau-petugas` | komponen tur baru | Pratinjau menu petugas |
| `tur.pratinjau-tenggat` | komponen tur baru | Kalkulator tenggat |
| `tur.pratinjau-kanal` | komponen tur baru | Pratinjau beranda, katalog, chat |
| `tur.pratinjau-formulir` | komponen tur baru | Pratinjau pilihan kategori di formulir warga |

---

## 8. Temuan

1. **"Batas Waktu Respon Awal (Menit)" tidak berpengaruh.** `sla_response_minutes` hanya dibaca untuk ditampilkan (AdminController.php:1176, Api/V1/Admin/MasterController.php:177). Tenggat dan target respons diambil dari `TicketImpact`. Target respons per dampak (`responseHours`) juga tidak ditegakkan karena `SlaCalculator::respondAt()` tidak dipanggil di mana pun. Isian di layar memberi kesan bisa mempercepat respons.
2. **"Otomatisasi Disposisi Tiket" tidak berpengaruh.** `auto_disposition` disimpan tetapi tidak dibaca di luar controller pengaturan.
3. **Notifikasi internal PIC tidak dipakai.** `notification.pic_email` dan `pic_phone` tersimpan, tetapi `NotificationService::settings()` tidak pernah dipanggil; kabar tiket internal dikirim ke admin ber-fitur Tiket Internal (NotificationService.php:76-90). Keterangan di layar "Tujuan notifikasi saat pegawai mengirim laporan ..." tidak sesuai perilaku.
4. **SLA per dampak tidak bisa diatur dari panel**, dan `categories.sla_days` (dipakai sebagai batas lebih ketat) tidak punya isian di layar. Kategori baru selalu `sla_days` 14 sehingga tidak berpengaruh. Use case "mengubah SLA dampak Tinggi" dalam plan ini terpaksa menjadi latihan pemahaman.
5. **Kategori**: validasi `max:120` sementara kolom `name` dan `slug` `varchar(100)` dan `unique` (migrasi master baris 14-15); tidak ada aturan `unique` di validasi, jadi nama atau slug ganda menghasilkan galat server, bukan pesan isian. Hapus kategori tanpa konfirmasi dan tanpa pemeriksaan pemakaian; tiket kehilangan kategori (`nullOnDelete`). Tidak ada cara menonaktifkan kategori dari layar walau kolom `is_active` ada.
6. **Manajemen Kanal**: di layar Platform, Tautan akun (sosmed), dan PIC (kantor) bertanda wajib, tetapi server menerima kosong (AdminController.php:1117-1123). Server menerima jenis `nasional` dan `internal` yang tidak ditawarkan dialog. Tidak ada ubah atau hapus kanal. Daftar kanal tidak terhubung ke tiket di alur web (`channel_id` tidak pernah diisi) dan tidak tampil di halaman publik web; hanya di API publik `/api/v1/katalog/kanal`. Hal ini mudah disalahpahami sebagai pengatur beranda.
7. **Integrasi kanal nasional stub**: "Sinkron sekarang" dan jadwal 06.00 menulis log "berhasil" dengan angka tetap 950 dan 30, ditampilkan sebagai "{n} tiket" di kolom "Data ditarik", padahal tidak ada tiket yang ditarik. Pencocokan `last_synced_at` memakai `name LIKE '%SP4N%'`/`'%Whistle%'`. Label "Uji coba" dan keterangan sudah jujur, tetapi angka "tiket" tetap menyesatkan; riwayat sungguhan terus bertambah setiap hari.
8. **Kanal resmi publik**: tombol "Hotline WA" di halaman chat muncul selama nomor terisi walau Social Media tidak dicentang "Tampilkan" (public/chat.tsx:130); WhatsApp Kantor Pusat di direktori juga diambil dari Social Media tanpa melihat "Tampilkan" (PublicChannels.php:130). Label tombol tautan pertama di chat ditulis tetap di kode (public/chat.tsx:129), tidak mengikuti "Label tombol".
9. **Penamaan `superOnly` di tab Pengaturan** (pengaturan.tsx:33-39) tidak sesuai perilaku: tab itu mengikuti fitur `pengaturan`, bukan peran Super Admin. Berisiko salah baca saat memasang tur.
10. **Daftar Admin tidak bisa mengubah nama, NIP, atau peran admin lain, dan tidak bisa mengatur ulang kata sandi admin lain.** Petugas lupa kata sandi bergantung pada email "lupa sandi"; petugas tanpa email tidak punya jalan pemulihan di layar.
11. **Menonaktifkan admin tidak memindahkan pekerjaan terbuka** (chat yang sedang ditangani, rujukan, tiket yang ia pegang). Tidak ada peringatan di dialog.
12. **Kolom unit untuk petugas di unit nonaktif tampil kosong**, karena pilihan hanya berisi unit aktif (`Unit::activeTree`), sehingga Super Admin tidak melihat unit lamanya di tabel.
13. **Mengganti unit petugas "Diatur khusus" tidak memberi tanda bahwa fiturnya tidak ikut berubah.** Plan ini menambah T-PETUGAS-03; sebaiknya juga ada keterangan di layar.
14. **Hitungan petugas unit vs penghalang hapus tidak konsisten**: kartu dan baris unit menghitung hanya akun aktif (UnitController.php:33), sementara penghalang hapus menghitung semua akun termasuk nonaktif (UnitController.php:154). Unit bisa tertulis "Belum ada petugas" tetapi ditolak dengan "masih ada petugas di unit ini".
15. **Menonaktifkan unit tidak memengaruhi petugasnya**: `FeatureAccess` tetap memakai `fitur` dan `cakupan_tiket` unit nonaktif, dan petugas tetap terhubung. Keterangan dialog hanya menyebut "tidak bisa dipilih untuk petugas atau disposisi baru".
16. **Log Aktivitas**: banyak kode aksi belum punya label di `ACTION_LABEL` (log-aktivitas.tsx:30-84) sehingga tampil mentah: `admin.unit_updated`, `admin.access_updated`, `admin.activated`, `admin.deactivated`, `admin.deleted`, semua `unit.*`, `ticket.disposed`, `ticket.redirected`, `ticket.disposition_accepted`, `ticket.disposition_returned`, `ticket.withdrawn`, `ticket.review_requested`, `ticket.reviewed`. Status tujuan perubahan status tidak ditampilkan (hanya di `properties`). Tidak ada filter tanggal. Pencarian tidak mencakup nama lengkap pengguna.
17. **Log Aktivitas dan Kesehatan AI bisa dicentang untuk Admin Kawasan**, padahal komentar kode menyebut "super admin saja" (AdminController.php:943, AiHealthController.php:12). Bila diberikan, petugas bisa melihat IP semua admin. Kabar anggaran AI tetap hanya ke Super Admin.
18. **Teks Kesehatan AI memakai nama asisten** di beberapa label (kesehatan-ai.tsx:67, 106, 132, 145). Popover tur di plan ini memakai "asisten AI".
19. **Tidak ada atribut `data-tour` di kode**, dan `DataTable`/`AccessSheet` tidak meneruskan atribut ke elemen dalam (bagian 7).
20. **Catatan di bawah checklist hak akses menyebut "Panduan Layanan terbuka untuk semua petugas"** dan menu "Panduan Layanan" menuju `/panduan` (admin-layout.tsx:105), halaman yang isinya tidak lagi sesuai. Saat Pusat Panduan tur hadir, tautan ini perlu diarahkan ulang.
21. **Mode latihan butuh perubahan server di halaman ini**: penanda latihan pada `users` dan `units`, penolakan login akun latihan, pengecualian baris latihan di Daftar Admin, `Unit::activeTree`, `deleteBlockers`, `AdminFootprint`, `NotificationService::recipientsFor`, dan jalur uji kering untuk endpoint Kelas A (bagian 3). Tanpa itu, latihan kasus di file ini tidak bisa dijalankan dengan aman.
