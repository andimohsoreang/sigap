# 06 · Panel admin: Manajemen Tiket, Detail Tiket, Disposisi, Input Manual, Tiket Internal

Bagian ini merancang tur fitur (`F-`), tips sekali tampil (`T-`), dan latihan kasus (`L-`) untuk alur kerja tiket di panel admin Contact Center Kementerian Transmigrasi. Semua isi diambil dari kode di `sigap/` (rujukan `file:baris` relatif terhadap `sigap/`). Format, kode, dan nada mengikuti `00-aturan-penulisan.md`.

Halaman yang dicakup:

| Halaman | Rute | Komponen | Controller |
|---|---|---|---|
| Manajemen Tiket | `/admin/tiket` | `resources/js/pages/admin/tiket.tsx` | `AdminController::tickets` (`app/Http/Controllers/Web/AdminController.php:146`) + `app/Support/TicketFilters.php` |
| Detail tiket | `/admin/tiket/{nomor}` | `resources/js/pages/admin/tiket-detail.tsx` | `AdminController::showTicket` (:199), `updateStatus` (:271), `reply` (:289), `markReviewed` (:251), `attachment` (:306); `DispositionController` (`app/Http/Controllers/Web/DispositionController.php`) |
| Input Manual | `/admin/input-manual` | `resources/js/pages/admin/input-manual.tsx` | `AdminController::inputManualForm` (:391), `storeManual` (:416) |
| Tiket Internal | `/admin/tiket-internal` (alias lama `/admin/internal`, 301) | `resources/js/pages/admin/internal.tsx` | `AdminController::internal` (:321) |

---

## 1. Peta aturan yang harus dipahami penulis tur

### 1.1 Peran, hak akses, dan cakupan tiket

Semua rute di atas berada di grup `auth` + `role:admin_kawasan,super_admin` (`routes/web.php:133`). Di dalamnya, akses ditentukan per fitur dan tingkat (`app/Modules/Access/Feature.php`, `FeatureAccess.php`):

| Fitur (kunci) | Lihat | Kelola |
|---|---|---|
| `tiket` "Manajemen Tiket" | "Daftar, detail, dan lampiran tiket publik" | "Balas warga, ubah status, tinjau ulang" |
| `disposisi` "Disposisi Tiket" | tidak ada | "Disposisi, tarik, atau alihkan tiket ke unit kerja" |
| `tiket_internal` "Tiket Internal" | "Daftar dan detail tiket internal pegawai" | "Balas dan ubah status tiket internal" |
| `input_manual` "Input Manual" | tidak ada | "Catat tiket dari kanal lain" |

Bawaan Admin Kawasan tanpa pengaturan khusus (`FeatureAccess::ADMIN_KAWASAN_DEFAULT`, `FeatureAccess.php:25`): `tiket` Kelola, `input_manual` Kelola, tanpa `disposisi` dan tanpa `tiket_internal`. Super Admin selalu punya semua fitur pada tingkat tertinggi.

**Cakupan tiket** (`FeatureAccess::ticketScope`, `FeatureAccess.php:71`):

- `semua`: melihat semua tiket publik (dan internal bila punya `tiket_internal`). Super Admin selalu `semua`.
- `unit`: hanya tiket yang `unit_id`-nya unit kerja admin itu atau sub-unitnya (`ticketUnitIds`, :88; `Ticket::scopeVisibleTo`, `app/Models/Ticket.php:366`). Tiket yang belum didisposisi tidak terlihat sama sekali. Admin bercakupan unit tanpa unit kerja tidak melihat tiket apa pun.

Istilah yang dipakai di dokumen ini (sesuai komentar kode `tiket.tsx:47`):

- **Pemilah**: admin bercakupan `semua` yang punya `disposisi` Kelola (biasanya Super Admin atau petugas Contact Center pusat).
- **Petugas unit** (petugas bidang): admin bercakupan `unit`.
- **Petugas umum**: admin bercakupan `semua` tanpa `disposisi` (misalnya Admin Kawasan bawaan).

### 1.2 Status tiket dan transisi yang diizinkan

`app/Enums/TicketStatus.php:13-50`. Label di layar berbeda dari nilai:

| Nilai | Label di layar | Masih berjalan (SLA berlaku) | Boleh pindah ke |
|---|---|---|---|
| `baru` | "Menunggu" | ya | "Diverifikasi", "Diproses", "Ditolak" |
| `verifikasi` | "Diverifikasi" | ya | "Diproses", "Selesai", "Ditolak" |
| `diproses` | "Diproses" | ya | "Diverifikasi", "Selesai", "Ditolak" |
| `selesai` | "Selesai" | tidak | "Diproses" (dibuka kembali) |
| `ditolak` | "Ditolak" | tidak | "Diverifikasi" (ditinjau ulang) |

Catatan penting untuk tur: dari "Menunggu" tidak bisa langsung ke "Selesai". Daftar pilihan "Status Baru" hanya berisi transisi yang sah (`AdminController.php:1418`, `tiket-detail.tsx:395`); server menolak transisi lain dengan pesan "Perubahan status dari "X" ke "Y" tidak diizinkan." (`TicketService.php:104-106`).

Efek samping `TicketService::changeStatus` (`app/Services/TicketService.php:90-173`):

1. Baris tiket dikunci; perubahan ke status yang sama diabaikan tanpa riwayat.
2. `responded_at` diisi saat status pertama kali keluar dari "Menunggu".
3. Ke "Selesai": `resolved_at` diisi. Keluar dari "Selesai": `resolved_at` dikosongkan, dan bila tiket sedang menunggu tinjau ulang, tinjau ulang otomatis ditandai selesai (`reviewed_at`, `reviewed_by`).
4. Tiket yang dibuka kembali (dari "Selesai"/"Ditolak" ke status berjalan): `ews_notified_at` direset sehingga peringatan SLA bisa dikirim lagi.
5. **Penetapan Petugas**: bila tiket belum punya petugas dan belum didisposisikan (`assignee_id` dan `unit_id` kosong), pengubah status pertama otomatis menjadi "Petugas" (:135-137).
6. Ke "Selesai"/"Ditolak": disposisi aktif ikut ditutup berstatus "Selesai" (`DispositionService::closeActive`, `DispositionService.php:216`). `unit_id` tetap tercatat.
7. Riwayat status (`TicketHistory`) dibuat dengan catatan dan pelaku.
8. Siaran real-time + notifikasi lonceng dan surel ke semua admin yang berwenang atas tiket (`broadcastTicket`, :269). Isi notifikasi memuat **catatan status** (`message`).
9. Surel ke pelapor berisi status baru saja, tanpa catatan (`ReporterNotifier::statusChanged`, `ReporterNotifier.php:35`). Untuk "Selesai", surel memuat tombol "Isi survei kepuasan".
10. Untuk "Selesai": ajakan survei dikirim ke percakapan chat yang tertaut tiket (`ChatService::inviteSurvey`, `app/Modules/ContactCenter/ChatService.php:197`), kecuali tiket internal atau survei sudah ada.
11. Log aktivitas `ticket.status_changed` (`AdminController.php:282`).

### 1.3 Dampak dan SLA

`app/Enums/TicketImpact.php`, `app/Services/SlaCalculator.php`:

| Dampak | Prioritas | Respons awal | Selesai (hari kerja) |
|---|---|---|---|
| Kritis | Darurat | 24 jam | 3 |
| Tinggi | Prioritas | 72 jam | 7 |
| Sedang | Umum | 120 jam | 14 |
| Rendah | Umum | 120 jam | 14 |

Tenggat SLA (`sla_due_at`) dihitung saat tiket dibuat: N hari kerja (Sabtu-Minggu dilewati, libur nasional belum), memakai nilai yang lebih ketat antara dampak dan `sla_days` kategori (`SlaCalculator::resolveDays`, :39). Tenggat tidak dihitung ulang saat status berubah. Tampilan sisa waktu (`slaDeadline`, `resources/js/lib/admin-format.ts:23`): "Lewat N hari/jam" (merah), "Sisa N ..." kuning bila kurang dari 2 hari, abu bila status sudah tidak berjalan ("—").

Peringatan dini (EWS): `sigap:ews-check` setiap hari pukul 07.00 (`bootstrap/app.php:30`, `app/Console/Commands/EwsCheckCommand.php`) mengirim **satu ringkasan per admin** berisi tiket berjalan yang lewat tenggat, sekali per pelanggaran.

### 1.4 Siapa menerima apa (notifikasi dan surel)

| Kejadian | Pelapor (surel) | Admin (lonceng + surel) | Lainnya |
|---|---|---|---|
| Tiket dibuat (formulir, Input Manual) | "[Contact Center] Tiket X diterima" + kode akses, bila ada surel (`ReporterNotifier.php:25`) | Semua admin berwenang (`created`) | Input Manual dari chat: pesan sistem nomor tiket ke chat, chat ditutup "tiket" |
| Status berubah | Status baru, tanpa catatan | Semua admin berwenang, isi = catatan status | "Selesai": ajakan survei ke chat tertaut |
| "Balas ke pelapor" | "Ada tanggapan baru dari petugas" + isi balasan | Tidak ada | Tampil di halaman Lacak dan portal warga |
| "Catatan internal" | Tidak ada | Tidak ada | Hanya tampil di detail tiket admin |
| Disposisikan / Alihkan | Tidak ada | Hanya petugas bercakupan unit di unit tujuan: "Tiket didisposisikan ke ... Terima atau kembalikan bila bukan kewenangan unit Anda." (`DispositionService.php:83-88`) | |
| Terima | Tidak ada | Tidak ada | |
| Kembalikan | Tidak ada | Admin ber-`disposisi` Kelola: "Dikembalikan oleh ...: alasan. Disposisikan ulang ke unit yang tepat." (`DispositionService.php:161-166`) | |
| Tarik | Tidak ada | Tidak ada | |
| Survei minta tinjau ulang | Tidak ada | Semua admin berwenang, event `tinjau_ulang` (`SurveyService.php:101`) | |
| "Tandai sudah ditinjau" | Tidak ada | Tidak ada | Catatan opsional disimpan sebagai catatan internal |
| EWS harian | Tidak ada | Ringkasan per admin | |
| Pengingat survei (09.00, sekali, tiket selesai 3 hari lalu) | "Bagaimana penanganan tiket X?" | Tidak ada | |

"Admin berwenang" = admin aktif yang punya fitur `tiket` (atau `tiket_internal` untuk tiket internal) dan cakupannya meliputi tiket itu (`NotificationService::recipientsFor`, `NotificationService.php:75`). Surel pelapor dikirim ke surel akun warga yang terverifikasi, atau surel di formulir; tanpa surel tidak ada yang dikirim (`ReporterNotifier::emailFor`, :91). Surel pelapor bisa dimatikan global lewat `NOTIFY_REPORTER_EMAIL` (`config/notifications.php`).

### 1.5 Log aktivitas yang tercatat

`ticket.status_changed`, `ticket.replied`, `ticket.reviewed`, `ticket.attachment_downloaded`, `ticket.created_manual` (AdminController); `ticket.disposed`, `ticket.redirected`, `ticket.withdrawn`, `ticket.disposition_accepted`, `ticket.disposition_returned` (DispositionService); `ticket.review_requested` (SurveyService).

---

## 2. Manajemen Tiket `/admin/tiket`

### 2.1 Isi halaman menurut kode

- Butuh `tiket` Lihat (`AdminController.php:148`). Hanya tiket publik (`->public()`), dibatasi cakupan (`scopedTickets`, :1308).
- Judul "Manajemen Tiket". Subjudul berbeda menurut cakupan (`tiket.tsx:180-184`):
  - Petugas unit: "Tiket yang didisposisikan ke unit Anda. Mulai dari tab Perlu diterima, lalu Lewat SLA."
  - Lainnya: "Pengaduan masyarakat dari seluruh kanal. Mulai dari tab Lewat SLA dan Belum ditugaskan."
- Tombol "Input manual" di kanan atas hanya bila `input_manual` Kelola (`tiket.tsx:186-192`).

**Tab** (`tiket.tsx:48-58`, angka dari `ticketTabCounts`, `AdminController.php:181-196`). "Berjalan" = status Menunggu, Diverifikasi, atau Diproses (`TicketFilters::openStatuses`).

| Tab | Muncul untuk | Isi (kondisi server) |
|---|---|---|
| "Perlu diterima" | Hanya cakupan unit | Berjalan + ada disposisi berstatus "Menunggu diterima" (`scopeAwaitingAcceptance`, `Ticket.php:359`) |
| "Aktif" | Semua | Berjalan |
| "Lewat SLA" | Semua | Berjalan + `sla_due_at` sudah lewat. Angka berwarna merah bila lebih dari 0 (`tiket.tsx:218-219`) |
| "Belum didisposisi" | Hanya `disposisi` Kelola | Berjalan + `unit_id` kosong |
| "Dikembalikan unit" | Hanya `disposisi` Kelola, dan hanya bila jumlahnya lebih dari 0 atau sedang dibuka (`tiket.tsx:70`) | Berjalan + `unit_id` kosong + disposisi terakhir berstatus "dikembalikan" (`scopeReturnedByUnit`, `Ticket.php:350`) |
| "Belum ditugaskan" | Hanya cakupan `semua` | Berjalan + `assignee_id` kosong |
| "Perlu tinjau ulang" | Semua | `review_requested_at` terisi dan `reviewed_at` kosong (`scopeNeedsReview`, `Ticket.php:307`), status apa pun |
| "Selesai" | Semua | Status Selesai |
| "Semua" | Semua | Tanpa saringan tab |

Angka tab dihitung dalam cakupan peran tanpa saringan lain; tab aktif ditentukan dari kecocokan parameter `status`, `ews`, `petugas`, `unit`, `tinjau` (`tiket.tsx:59`, :80-82). Saringan lain (dampak, provinsi, pencarian, periode) dipertahankan saat pindah tab (`tabUrl`, :78).

**Chip saringan** "Disaring:" (`tiket.tsx:230-250`, `TicketFilters::chips`): muncul untuk saringan tanpa kontrol di halaman, terutama saat datang dari klik sel Matriks Rekapitulasi (periode, kawasan, provinsi, kategori, dampak, kanal, petugas, unit, Lewat tenggat SLA, Perlu tinjau ulang). Klik chip menghapus satu saringan; "Hapus semua" menghapus semuanya.

**Tabel** (`DataTable`, `tiket.tsx:252-276`), server-side:

- Pencarian "Cari nomor atau judul…" (kolom `title`, `ticket_no`).
- Saringan dropdown "Semua dampak" dan "Semua provinsi".
- Kolom: "Tiket" (nomor tautan, judul, nama pelapor atau "Tanpa nama"), "Kategori & wilayah", "Dampak", "Tenggat SLA", "Status", "Petugas" (nama atau "Belum ada" kuning, plus nama unit penangan di bawahnya).
- Urutan bawaan: terbaru (`defaultOrder`). Kolom yang bisa diurutkan: Tiket, Kategori & wilayah, Dampak, Tenggat SLA (Status dan Petugas tidak).
- Baris lewat SLA berlatar merah muda (`rowClassName`, :258).
- Pesan kosong: "Tidak ada tiket di tampilan ini."
- Jumlah per halaman 15 (maks. 100).

**Layar HP**: tabel berubah menjadi kartu. Kolom "Tiket" menjadi judul kartu (`mobile: 'title'`), kolom lain di badan, tombol "Buka" di ujung (`mobile: 'end'`, :165-173). Tab bisa digeser mendatar (`overflow-x-auto`, :195).

### F-TIKET-01 · Mengenal antrean tiket

- **Untuk:** semua admin dengan `tiket` Lihat. Langkah berbeda menurut cakupan (lihat Varian).
- **Halaman:** /admin/tiket
- **Muncul:** ditawarkan saat pertama membuka halaman; bisa diulang dari Pusat Panduan.
- **Tujuan:** pengguna tahu tab mana yang dikerjakan lebih dulu dan cara membuka tiket.
- **Butuh data:** minimal satu baris tiket. Bila tabel kosong, langkah 5 dan 6 menyorot wadah tabel dengan teks "Belum ada tiket di tampilan ini. Coba tab "Semua"." Bila tab tertentu tidak muncul (misalnya "Dikembalikan unit" bernilai 0), langkah itu dilewati.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `tiket.tabs` (tiket.tsx:195) | Tampilan antrean | Setiap tab adalah antrean siap pakai. Angka di samping nama tab adalah jumlah tiket di cakupan Anda. | Klik "Lanjut" |
| 2 | `tiket.tab-ews` (tiket.tsx:200) | Lewat SLA | Tiket di tab ini sudah melewati tenggat dan belum selesai. Kerjakan tab ini lebih dulu. | Klik "Lanjut" |
| 3 | `tiket.tab-belum` (tiket.tsx:200) | Belum ditugaskan | Tiket berjalan yang belum punya petugas. Orang pertama yang mengubah status tiket akan tercatat sebagai petugasnya. | Klik "Lanjut" |
| 4 | `tiket.tab-tinjau` (tiket.tsx:200) | Perlu tinjau ulang | Tiket selesai yang dinilai kurang memuaskan oleh pelapor lewat survei. Buka tiket untuk memutuskan tindak lanjutnya. | Klik "Lanjut" |
| 5 | `tiket.tabel` (tiket.tsx:252) | Cari dan saring | Cari dengan nomor atau judul, lalu saring dampak dan provinsi. Baris merah muda berarti tenggat SLA sudah lewat. | Klik "Lanjut" |
| 6 | `tiket.kolom-tenggat` (tiket.tsx:118) | Tenggat SLA | Kolom ini menunjukkan sisa waktu atau keterlambatan. Kuning berarti tersisa kurang dari 2 hari. | Klik "Lanjut" |
| 7 | `tiket.kolom-petugas` (tiket.tsx:147) | Petugas dan unit | Nama petugas penanggung jawab, dan unit kerja bila tiket sudah didisposisikan. "Belum ada" berarti belum ada yang menangani. | Klik "Lanjut" |
| 8 | `tiket.kolom-tiket` (tiket.tsx:86) | Buka tiket | Klik nomor tiket untuk melihat detail, menanggapi pelapor, dan mengubah status. | Pengguna mengklik salah satu nomor tiket, atau "Selesai" |

- **Varian:**
  - Pemilah (`disposisi` Kelola): sisipkan setelah langkah 2: `tiket.tab-belum-disposisi` "Belum didisposisi": "Tiket berjalan yang belum diteruskan ke unit kerja. Buka tiketnya, lalu pilih unit di panel "Disposisi unit"." Bila `tiket.tab-dikembalikan` ada, tambahkan: "Tiket yang dikembalikan unit beserta alasannya. Disposisikan ulang ke unit yang tepat."
  - Petugas unit: ganti langkah 1-3 dengan `tiket.tab-perlu-diterima`: "Tiket yang didisposisikan ke unit Anda dan belum diterima. Buka tiket lalu tekan "Terima" agar Anda bisa menanggapi." Tab "Belum ditugaskan" tidak ada untuk cakupan unit, jadi langkah 3 dilewati.
  - Punya `input_manual` Kelola: langkah tambahan di akhir `tiket.input-manual` (tiket.tsx:187): "Laporan dari telepon, surat, tatap muka, atau media sosial dicatat lewat tombol ini."
  - Datang dari Matriks dengan chip saringan: langkah tambahan `tiket.chips` (tiket.tsx:230): "Daftar ini sedang disaring dari Matriks. Klik chip untuk menghapus saringan itu."
  - Layar HP: langkah 5-7 menyorot kartu pertama (`tiket.kartu`, lihat Anchor) karena kolom tidak terlihat; langkah 8 menyorot tombol "Buka" pada kartu.
- **Selesai kalau:** pengguna mencapai langkah terakhir atau membuka sebuah tiket dari langkah 8.

### T-TIKET-01 · Tab "Dikembalikan unit" pertama kali muncul

- **Untuk:** pemilah. **Muncul:** pertama kali `tab_counts.dikembalikan > 0`.
- **Sorot:** `tiket.tab-dikembalikan`.
- **Teks:** "Ada tiket yang dikembalikan unit kerja. Buka tiketnya untuk membaca alasan, lalu disposisikan ke unit yang tepat."

### T-TIKET-02 · Tab "Lewat SLA" berisi

- **Untuk:** semua. **Muncul:** pertama kali `tab_counts.ews > 0` pada sesi itu.
- **Sorot:** `tiket.tab-ews`.
- **Teks:** "Ada tiket yang melewati tenggat SLA. Buka tab ini dan tangani yang paling lama terlambat lebih dulu."

### T-TIKET-03 · Tiket baru masuk "Perlu diterima"

- **Untuk:** petugas unit. **Muncul:** pertama kali `tab_counts.perlu_diterima > 0`.
- **Sorot:** `tiket.tab-perlu-diterima`.
- **Teks:** "Ada tiket baru untuk unit Anda. Terima tiket yang sesuai kewenangan, atau kembalikan dengan alasan bila tidak."

### T-TIKET-04 · Tab "Perlu tinjau ulang" berisi

- **Untuk:** admin dengan `tiket` Kelola bercakupan `semua`. **Muncul:** pertama kali `tab_counts.tinjau > 0`.
- **Sorot:** `tiket.tab-tinjau`.
- **Teks:** "Pelapor menilai penanganan belum tuntas. Buka tiket, lalu buka kembali atau tutup tinjauan dengan catatan."

---

## 3. Detail tiket `/admin/tiket/{nomor}`

### 3.1 Isi halaman menurut kode

Otorisasi `view` (`TicketPolicy.php:34`): fitur `tiket` (atau `tiket_internal` untuk tiket internal) dan cakupan meliputi tiket. Judul "Tiket #NOMOR", subjudul judul laporan, tombol "Semua tiket" ke `/admin/tiket` (`tiket-detail.tsx:161-169`).

Hak yang dikirim server (`AdminController.php:205-249`):

- `boleh_kelola` = policy `update` (`TicketPolicy.php:46`): fitur Kelola, dan bila cakupan unit, harus ada disposisi aktif yang **sudah diterima**.
- `disposisi.boleh_ubah` = `disposisi` Kelola.
- `disposisi.boleh_terima` = ada disposisi aktif "Menunggu diterima" dan policy `respondDisposition` (Super Admin, atau petugas unit dengan fitur Kelola dan cakupan meliputi tiket).
- `disposisi.boleh_kembalikan` = ada disposisi aktif (menunggu atau diterima) dan `respondDisposition`.
- `disposisi.perlu_terima` = bukan pemilah, cakupan unit, dan disposisi aktif masih menunggu.

**Ringkasan** (`tiket-detail.tsx:172-204`): empat kotak "Status", "Dampak", "Tenggat SLA" (sisa/lewat + tanggal; "Tidak berlaku" bila tiket sudah ditutup), "Petugas" (nama atau "Belum ditugaskan" kuning, plus unit penangan).

**Spanduk tinjau ulang** (`TinjauBanner`, :744-799) bila tiket menunggu tinjau ulang: "Perlu tinjau ulang · <alasan>" dengan alasan "Pelapor mengajukan tinjau ulang" atau "Skor survei rendah / belum teratasi" (`Ticket::REVIEW_REASONS`), keterangan "Ditandai ... dari survei kepuasan. Buka kembali tiket lewat Tindak lanjut → Diproses, atau tutup tinjauan bila penanganan sudah tepat." Tombol "Tandai sudah ditinjau" (hanya `boleh_kelola`) membuka isian "Catatan internal (opsional)" dan tombol "Batal" / "Tutup tinjauan". Server: `markReviewed` mengisi `reviewed_at`/`reviewed_by`, menyimpan catatan sebagai **catatan internal** (tidak dikirim ke pelapor), log `ticket.reviewed`, pesan "Tinjau ulang ditandai selesai." Status tiket tetap.

**Kolom kiri:**

- Panel "Laporan" (:211-248): uraian, tombol "Unduh lampiran" (tercatat di log `ticket.attachment_downloaded`), lalu "Kategori", "Wilayah asal", "Kanal", "Sumber laporan" (label `SOURCE_LABEL`: "Datang langsung", "Telepon call center", "Surat / pos", "Live chat Contact Center", "Instagram", "X / Twitter", "Facebook", "TikTok"), "Tanggal masuk", "Diterima oleh" (admin penginput manual), "Tautan sumber".
- Panel "Tanggapan" (:250-341): daftar tanggapan, label "Ke pelapor" (latar abu) atau "Catatan internal" (latar kuning, ikon gembok). Bila kosong: "Belum ada tanggapan. Pelapor menunggu kabar dari petugas." Formulir hanya bila `boleh_kelola`:
  - Pilihan "Balas ke pelapor" / "Catatan internal" (`aria-pressed`, :288-314). Bawaan "Balas ke pelapor".
  - Placeholder "Tulis tanggapan untuk pelapor…" atau "Catatan untuk sesama petugas…".
  - Keterangan: "Pelapor menerima tanggapan ini lewat email bila alamatnya tersedia." atau "Hanya terlihat oleh petugas. Tidak dikirim ke pelapor."
  - Tombol "Kirim tanggapan" atau "Simpan catatan"; nonaktif bila isian kosong. Maks. 5.000 karakter. Pesan sukses "Tanggapan terkirim." (untuk keduanya).
  - Balasan publik tampil di halaman Lacak/portal warga (`TicketResource.php:59-67` hanya `is_public`) dan dikirim lewat surel. Catatan internal tidak dikirim ke siapa pun, termasuk admin lain.
- Panel "Riwayat status" (:342-364): baris "Dari → Ke", catatan status, pelaku ("Sistem" bila kosong), waktu. Catatan status **tidak** tampil ke pelapor (`TicketResource.php:54-58`).
- Panel "Survei kepuasan" (:801-893) bila sudah diisi: IKM 9 unsur SKM (25-100) dan mutu, "Kepuasan keseluruhan", "Masalah teratasi", "Menggunakan kembali", tabel unsur U1-U9 (nilai 2 atau kurang berwarna merah), "Yang sudah baik", "Yang perlu diperbaiki", profil responden, dan "Tinjau ulang ditutup ... oleh ..." bila sudah ditutup. Survei format lama diberi keterangan tidak dihitung dalam IKM.

**Kolom kanan** (menempel saat digulir di layar lebar, :369):

1. Panel "Disposisi unit" (`DisposisiPanel`, :465-741), lihat 3.2.
2. Panel "Tindak lanjut" (:377-427):
   - Tanpa `boleh_kelola`: "Terima disposisi di atas dulu. Setelah diterima, Anda bisa menanggapi pelapor dan mengubah status." (bila `perlu_terima`), selain itu "Anda hanya dapat melihat tiket ini. Menanggapi dan mengubah status butuh akses Kelola dari Super Admin."
   - Tanpa transisi: "Tidak ada perubahan status yang diizinkan dari status saat ini."
   - Formulir: "Status Baru" (placeholder "Pilih status tujuan"), "Catatan (opsional)" (placeholder "Jelaskan alasan penolakan" bila memilih Ditolak), tombol "Simpan Status". Pesan sukses "Status tiket diperbarui."
3. Panel "Pelapor" (:429-443): "Nama" ("Tanpa nama" bila kosong), "NIK" tersamar (4 digit awal + 8 bintang + 4 digit akhir, `Nik::mask`), "NIP" dan "Unit kerja" (tiket internal), "Kontak" (telepon · surel), "Visibilitas" ("Publik", "Anonim", "Rahasia"), "Kode akses lacak" dengan tombol "Salin" → "Tersalin".

**Privasi yang perlu dijelaskan tur:**

- NIK selalu tersamar di panel admin; nilai asli disimpan terenkripsi dan tidak pernah dikirim ke peramban admin.
- Visibilitas "Anonim"/"Rahasia" menyembunyikan identitas di halaman publik, tetapi petugas tetap melihat nama dan kontak lengkap. Tur harus mengingatkan agar identitas tidak dikutip di balasan atau catatan yang bisa diteruskan.
- Tiket "Rahasia" tidak bisa dilacak publik kecuali oleh pemilik yang masuk (`TicketService::findForPublicLookup`, :203).
- Kode akses lacak dibutuhkan tamu untuk nomor format lama `TKT-<angka>` (:209) dan sudah dikirim di surel "Tiket diterima". Berikan hanya kepada pelapor yang terverifikasi, misalnya saat menelepon balik.
- Surel ke pelapor tidak memuat NIK maupun catatan internal (`ReporterNotifier.php:19-21`).

### 3.2 Panel "Disposisi unit"

Aturan layanan (`app/Services/DispositionService.php`): paling banyak satu disposisi aktif per tiket; `tickets.unit_id` selalu mengikuti unit disposisi aktif; tiket "Selesai"/"Ditolak" tidak bisa didisposisikan. Status disposisi (`TicketDisposition::LABELS`): "Menunggu diterima", "Diproses unit", "Dikembalikan", "Ditarik", "Selesai".

| Keadaan | Yang dilihat pemilah (`disposisi` Kelola) | Yang dilihat petugas unit | Yang dilihat admin lain |
|---|---|---|---|
| Belum didisposisi, tiket berjalan | Formulir: "Unit kerja" ("Pilih unit", daftar pohon unit aktif), "Tenggat" (datetime, terisi tenggat SLA bila belum lewat), "Instruksi untuk unit (opsional)", tombol "Disposisikan" | Tidak melihat tiket sama sekali | "Belum didisposisikan ke unit kerja." |
| Dikembalikan unit, tiket berjalan | Kotak kuning "Dikembalikan <unit>" + alasan + pelaku/waktu, lalu formulir "Disposisikan" | Tidak melihat tiket lagi | Kotak kuning + "Belum didisposisikan ke unit kerja." |
| Aktif, "Menunggu diterima" | Nama unit, status, tenggat, instruksi, "Oleh ... · waktu", tombol "Alihkan" dan "Tarik" | Sama, plus tombol "Terima" dan "Kembalikan" | Ringkasan saja |
| Aktif, "Diproses unit" | Sama + "diterima <nama>", tombol "Alihkan" dan "Tarik" | Tombol "Kembalikan" saja | Ringkasan saja |
| Tiket ditutup | "Tiket tidak didisposisikan ke unit kerja." bila tak pernah; tombol tidak ada | Ringkasan, tanpa tombol | Sama |

- **Disposisikan** (`DispositionController::store`, :25): validasi unit wajib dan aktif ("Pilih unit kerja.", "Unit kerja tidak ditemukan atau sudah nonaktif."), tenggat harus setelah saat ini ("Tenggat harus setelah saat ini."), instruksi maks. 2.000 karakter. Membuat disposisi "Menunggu diterima", mengisi `unit_id` dan `disposed_at`, log `ticket.disposed`, notifikasi ke petugas bercakupan unit di unit tujuan. Pesan "Tiket didisposisikan ke <unit>." Tenggat disposisi **tidak** mengubah tenggat SLA tiket; ia hanya informasi untuk unit.
- **Alihkan** (form yang sama, label "Alihkan ke unit"): disposisi lama ditutup "Ditarik", disposisi baru dibuat. Unit yang sama ditolak: "Tiket sudah didisposisikan ke unit ini." Log `ticket.redirected`. Pesan "Disposisi dialihkan ke <unit>."
- **Tarik** (`destroy`, :56): "Alasan menarik (opsional)", tombol "Tarik disposisi". Disposisi ditutup "Ditarik", `unit_id` dikosongkan. Log `ticket.withdrawn`. Pesan "Disposisi ditarik. Tiket kembali ke antrean belum didisposisi." Tidak ada notifikasi.
- **Terima** (`accept`, :67): disposisi menjadi "Diproses unit", **penerima menjadi Petugas tiket** (`assignee_id`). Bila sudah diterima orang lain: "Disposisi ini sudah diterima oleh <nama>." Log `ticket.disposition_accepted`. Pesan "Tiket diterima. Anda kini penanggung jawabnya; silakan tanggapi pelapor."
- **Kembalikan** (`giveBack`, :77): "Alasan mengembalikan" wajib, minimal 5 karakter ("Tulis alasan pengembalian agar pemilah bisa meneruskan ke unit yang tepat.", "Alasan terlalu singkat."). Keterangan "Tiket kembali ke antrean pemilah untuk didisposisikan ulang." Disposisi ditutup "Dikembalikan", `unit_id` dikosongkan, petugas dari unit itu dilepas. Notifikasi ke pemilah. Petugas unit yang tidak lagi bisa melihat tiket diarahkan ke `/admin/tiket` dengan pesan "Tiket <nomor> dikembalikan ke antrean pemilah."
- **"Riwayat disposisi (N)"** (:721-738): daftar disposisi yang sudah ditutup, dengan waktu, pelaku, dan alasan.

**Gerbang "Terima disposisi di atas dulu"**: petugas unit tidak bisa menanggapi pelapor atau mengubah status sebelum menekan "Terima" (`TicketPolicy::update`, :56-57). Formulir Tanggapan tidak muncul dan panel Tindak lanjut berisi kalimat gerbang tersebut.

**Bagaimana "Petugas" terisi** (rangkuman):

1. Disposisi diterima → penerima menjadi Petugas (`DispositionService.php:111`).
2. Tiket yang tidak pernah didisposisikan → admin pertama yang mengubah status menjadi Petugas (`TicketService.php:135-137`).
3. Unit mengembalikan → Petugas dari unit itu dilepas (`DispositionService.php:147-149`).
4. Menanggapi saja tidak mengubah Petugas. Tidak ada tombol untuk memilih petugas secara manual.

### F-TIKET-02 · Membaca detail tiket

- **Untuk:** semua admin dengan `tiket` Lihat yang bisa membuka tiket.
- **Halaman:** /admin/tiket/{nomor}
- **Muncul:** ditawarkan saat pertama membuka detail tiket mana pun; bisa diulang dari Pusat Panduan.
- **Tujuan:** pengguna tahu letak ringkasan, isi laporan, tanggapan, riwayat, dan data pelapor.
- **Butuh data:** satu tiket. Langkah lampiran, survei, dan tinjau ulang dilewati bila datanya tidak ada.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `tiket-detail.ringkasan` (tiket-detail.tsx:172) | Ringkasan tiket | Status, dampak, tenggat SLA, dan petugas ada di sini. Periksa tenggat sebelum mulai bekerja. | Klik "Lanjut" |
| 2 | `tiket-detail.laporan` (tiket-detail.tsx:211) | Isi laporan | Uraian pelapor, lampiran, kategori, wilayah, dan kanal masuk. Unduhan lampiran tercatat di Log Aktivitas. | Klik "Lanjut" |
| 3 | `tiket-detail.tanggapan` (tiket-detail.tsx:250) | Tanggapan | Label "Ke pelapor" berarti terkirim ke pelapor. Label "Catatan internal" hanya terlihat oleh petugas. | Klik "Lanjut" |
| 4 | `tiket-detail.riwayat` (tiket-detail.tsx:342) | Riwayat status | Setiap perubahan status tercatat dengan pelaku dan catatannya. Catatan status tidak terlihat oleh pelapor. | Klik "Lanjut" |
| 5 | `tiket-detail.disposisi` (tiket-detail.tsx:524) | Disposisi unit | Panel ini menunjukkan unit kerja yang menangani tiket dan riwayat penerusannya. | Klik "Lanjut" |
| 6 | `tiket-detail.tindak-lanjut` (tiket-detail.tsx:377) | Tindak lanjut | Ubah status tiket di sini. Pilihan hanya berisi status yang boleh dituju dari status sekarang. | Klik "Lanjut" |
| 7 | `tiket-detail.pelapor` (tiket-detail.tsx:429) | Data pelapor | NIK ditampilkan tersamar. Jangan kutip identitas pelapor anonim atau rahasia di balasan. | Klik "Lanjut" |
| 8 | `tiket-detail.kode-akses` (tiket-detail.tsx:437) | Kode akses lacak | Pelapor memakai kode ini untuk melacak tiket. Berikan hanya kepada pelapor yang sudah Anda pastikan. | Klik "Selesai" |

- **Varian:**
  - Akses Lihat saja: langkah 6 berbunyi "Anda hanya dapat melihat tiket ini. Minta akses Kelola ke Super Admin bila perlu menanggapi."
  - Petugas unit dengan disposisi menunggu: langkah 5 diganti teks F-TIKET-04 langkah 1, dan langkah 6 menyorot kalimat gerbang.
  - Tiket dengan survei: tambah `tiket-detail.survei` (tiket-detail.tsx:814): "Hasil survei kepuasan pelapor. Nilai unsur 2 atau kurang ditandai merah."
  - Tiket menunggu tinjau ulang: tambah langkah pertama `tiket-detail.tinjau` (tiket-detail.tsx:754), lihat F-TIKET-05.
  - Layar HP: panel kanan berada di bawah kolom kiri; urutan langkah tetap, tur menggulir ke elemen.
- **Selesai kalau:** langkah 8 tercapai.

### F-TIKET-03 · Menanggapi dan mengubah status

- **Untuk:** `tiket` Kelola (`boleh_kelola` true). Petugas unit hanya setelah menerima disposisi.
- **Halaman:** /admin/tiket/{nomor}
- **Muncul:** ditawarkan saat pertama kali `boleh_kelola` true di detail tiket berjalan.
- **Tujuan:** pengguna membedakan balasan ke pelapor dan catatan internal, dan memahami efek perubahan status.
- **Butuh data:** tiket berjalan dengan minimal satu transisi.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `tiket-detail.jenis-tanggapan` (tiket-detail.tsx:288) | Pilih jenis tanggapan | "Balas ke pelapor" dikirim ke surel pelapor dan tampil di halaman Lacak. "Catatan internal" hanya untuk sesama petugas. | Klik "Lanjut" |
| 2 | `tiket-detail.isi-tanggapan` (tiket-detail.tsx:318) | Tulis tanggapan | Tulis dengan bahasa yang mudah dipahami pelapor. Jangan cantumkan NIK atau data pribadi orang lain. | Klik "Lanjut" |
| 3 | `tiket-detail.kirim-tanggapan` (tiket-detail.tsx:335) | Kirim | Tombol berubah menjadi "Simpan catatan" saat Anda memilih "Catatan internal". Periksa labelnya sebelum menekan. | Klik "Lanjut" |
| 4 | `tiket-detail.status-baru` (tiket-detail.tsx:390) | Status baru | Pilih status tujuan. Dari "Menunggu" pilih "Diverifikasi" bila laporan layak ditindaklanjuti. | Klik "Lanjut" |
| 5 | `tiket-detail.catatan-status` (tiket-detail.tsx:410) | Catatan status | Catatan ini hanya untuk petugas dan ikut di notifikasi admin. Pelapor hanya menerima nama status barunya. | Klik "Lanjut" |
| 6 | `tiket-detail.simpan-status` (tiket-detail.tsx:422) | Simpan Status | Pelapor menerima surel status baru. Status "Selesai" juga mengirim ajakan survei kepuasan. | Klik "Selesai" |

- **Varian:** tiket "Selesai" hanya punya pilihan "Diproses" (membuka kembali); tiket "Ditolak" hanya "Diverifikasi". Teks langkah 4 menyesuaikan.
- **Selesai kalau:** langkah 6 tercapai.

### F-TIKET-04 · Disposisi untuk petugas unit (Terima / Kembalikan)

- **Untuk:** petugas bercakupan unit dengan `tiket` Kelola.
- **Halaman:** /admin/tiket/{nomor}
- **Muncul:** otomatis ditawarkan saat pertama kali membuka tiket dengan `disposisi.boleh_terima` true.
- **Tujuan:** pengguna tahu harus menerima dulu sebelum bisa menanggapi, atau mengembalikan dengan alasan.
- **Butuh data:** tiket dengan disposisi aktif "Menunggu diterima" ke unit pengguna.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `tiket-detail.disposisi` (tiket-detail.tsx:524) | Tiket untuk unit Anda | Pemilah meneruskan tiket ini ke unit Anda. Baca instruksi dan tenggatnya lebih dulu. | Klik "Lanjut" |
| 2 | `tiket-detail.tindak-lanjut` (tiket-detail.tsx:377) | Belum bisa menanggapi | Formulir tanggapan dan status baru terbuka setelah Anda menerima disposisi. | Klik "Lanjut" |
| 3 | `tiket-detail.disposisi-terima` (tiket-detail.tsx:549) | Terima | Tekan "Terima" bila tiket ini kewenangan unit Anda. Anda akan tercatat sebagai petugas penanggung jawab. | Klik "Lanjut" |
| 4 | `tiket-detail.disposisi-kembalikan` (tiket-detail.tsx:559) | Kembalikan | Bila bukan kewenangan unit Anda, tekan "Kembalikan" dan tulis alasannya. Tiket kembali ke pemilah. | Klik "Selesai" |

- **Varian:** setelah diterima, hanya tombol "Kembalikan" yang tersisa; tur tidak ditawarkan lagi. Petugas unit dengan `tiket` Lihat saja tidak punya tombol, sehingga tur tidak ditawarkan (lihat Temuan 3).
- **Selesai kalau:** langkah 4 tercapai.

### F-TIKET-05 · Disposisi untuk pemilah (Disposisikan / Alihkan / Tarik)

- **Untuk:** `disposisi` Kelola, cakupan `semua`.
- **Halaman:** /admin/tiket/{nomor}
- **Muncul:** ditawarkan saat pertama membuka tiket berjalan yang belum didisposisi.
- **Tujuan:** pengguna bisa meneruskan tiket ke unit dengan tenggat dan instruksi, serta tahu cara mengalihkan dan menarik.
- **Butuh data:** tiket berjalan tanpa disposisi aktif dan minimal satu unit kerja aktif. Bila tidak ada unit, panel menampilkan "Belum ada unit kerja aktif." dan tautan "Tambah unit"; tur menyorot tautan itu dan berhenti.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `tiket-detail.disposisi-unit` (tiket-detail.tsx:657) | Pilih unit | Pilih unit kerja yang berwenang menangani laporan ini. Sub-unit ditampilkan menjorok. | Klik "Lanjut" |
| 2 | `tiket-detail.disposisi-tenggat` (tiket-detail.tsx:676) | Tenggat untuk unit | Terisi tenggat SLA tiket. Tenggat ini hanya pengingat untuk unit dan tidak mengubah SLA tiket. | Klik "Lanjut" |
| 3 | `tiket-detail.disposisi-instruksi` (tiket-detail.tsx:698) | Instruksi | Tulis apa yang perlu dicek atau dikerjakan unit. Instruksi terlihat oleh semua petugas yang membuka tiket. | Klik "Lanjut" |
| 4 | `tiket-detail.disposisi-kirim` (tiket-detail.tsx:712) | Disposisikan | Petugas unit tujuan menerima notifikasi dan harus menerima tiket sebelum menanggapi. | Klik "Lanjut" |
| 5 | `tiket-detail.disposisi-alihkan` (tiket-detail.tsx:566) | Alihkan dan Tarik | "Alihkan" memindahkan tiket ke unit lain. "Tarik" mengembalikan tiket ke antrean "Belum didisposisi". | Klik "Selesai" |

- **Varian:** langkah 5 hanya tampil bila sudah ada disposisi aktif (misalnya setelah pengguna benar-benar menekan "Disposisikan"); bila belum, langkah 5 diganti penjelasan teks di popover langkah 4. Super Admin juga melihat tombol "Terima"/"Kembalikan" (lihat Temuan 7); tambahkan catatan di langkah 5: "Tombol "Terima" ditujukan untuk petugas unit. Bila Anda menekannya, Anda tercatat sebagai petugas tiket."
- **Selesai kalau:** langkah 5 tercapai.

### F-TIKET-06 · Tinjau ulang dari survei

- **Untuk:** `tiket` Kelola, cakupan `semua` (petugas unit tidak bisa bertindak, lihat Temuan 4).
- **Halaman:** /admin/tiket/{nomor}
- **Muncul:** ditawarkan saat pertama kali membuka tiket dengan spanduk tinjau ulang.
- **Tujuan:** pengguna memilih antara membuka kembali tiket atau menutup tinjauan dengan catatan.
- **Butuh data:** tiket "Selesai" dengan `review_requested_at` terisi dan `reviewed_at` kosong.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `tiket-detail.tinjau` (tiket-detail.tsx:754) | Permintaan tinjau ulang | Pelapor menilai masalahnya belum tuntas. Alasannya tertulis di baris pertama spanduk ini. | Klik "Lanjut" |
| 2 | `tiket-detail.survei` (tiket-detail.tsx:814) | Baca hasil survei | Lihat unsur bernilai merah dan isian "Yang perlu diperbaiki" sebelum memutuskan. | Klik "Lanjut" |
| 3 | `tiket-detail.status-baru` (tiket-detail.tsx:390) | Buka kembali | Pilih "Diproses" bila memang perlu ditangani lagi. Tinjauan otomatis dianggap selesai dan pelapor menerima surel status. | Klik "Lanjut" |
| 4 | `tiket-detail.tandai-ditinjau` (tiket-detail.tsx:770) | Tutup tinjauan | Bila penanganan sudah tepat, tekan "Tandai sudah ditinjau" dan tulis catatan. Catatan ini tidak dikirim ke pelapor. | Klik "Selesai" |

- **Selesai kalau:** langkah 4 tercapai.

### T-TIKET-05 · Pilihan "Catatan internal" aktif

- **Muncul:** pertama kali pengguna menekan "Catatan internal" (`tiket-detail.tsx:303`).
- **Sorot:** `tiket-detail.jenis-tanggapan`.
- **Teks:** "Catatan internal tidak dikirim ke pelapor dan tidak memicu notifikasi ke petugas lain. Beri tahu rekan Anda bila perlu."

### T-TIKET-06 · Memilih status "Ditolak"

- **Muncul:** pertama kali `statusForm.data.status === 'ditolak'`.
- **Sorot:** `tiket-detail.catatan-status`.
- **Teks:** "Catatan status tidak terlihat oleh pelapor. Kirim juga alasan penolakan lewat "Balas ke pelapor"."

### T-TIKET-07 · Memilih status "Selesai"

- **Muncul:** pertama kali memilih "Selesai".
- **Sorot:** `tiket-detail.simpan-status`.
- **Teks:** "Pelapor akan menerima surel dan ajakan survei kepuasan. Pastikan sudah ada balasan yang menjelaskan hasil penanganan."

### T-TIKET-08 · Kotak "Dikembalikan <unit>" pertama kali terlihat

- **Untuk:** pemilah. **Sorot:** kotak kuning (`tiket-detail.disposisi-dikembalikan`, tiket-detail.tsx:578).
- **Teks:** "Unit mengembalikan tiket ini dengan alasan di atas. Pilih unit yang tepat lalu tekan "Disposisikan"."

---

## 4. Input Manual `/admin/input-manual`

### 4.1 Isi halaman menurut kode

- Butuh `input_manual` Kelola (`TicketPolicy::create`, :29). Menu samping "Input Manual" (`admin-layout.tsx:87`), tombol "Input manual" di Manajemen Tiket, tautan di Matriks (`matriks.tsx:1675`), dan tombol "Terbitkan tiket" di Pesan Masuk (`chat.tsx:611`, formulir ringkas di `chat.tsx:782` dengan tautan "Perlu lampiran atau NIK? Buka formulir lengkap", :912).
- Judul "Input Manual", subjudul "Catat pengaduan yang masuk lewat telepon, surat, tatap muka, atau media sosial menjadi tiket."
- **Langkah 1 "Sumber laporan"** (`input-manual.tsx:139`): kelompok "Langsung" ("Tatap muka", "Telepon", "Surat / pos", "Live chat") dan "Media sosial" ("Instagram", "X / Twitter", "Facebook", "TikTok"). Wajib.
- **Langkah 2 "Pelapor"** (:175): "Nama lengkap" (wajib; menjadi "Nama / username akun" dengan placeholder "@username" untuk media sosial), "NIK" (opsional, 16 digit, hanya angka), "No. telepon / WhatsApp" (opsional), "Tautan unggahan" (hanya media sosial, URL http/https). **Tidak ada isian surel.**
- **Langkah 3 "Laporan"** (:209): "Judul keluhan" (wajib, maks. 255), "Uraian / kronologi" (wajib, minimal 10 karakter), "Provinsi asal pengaduan" (wajib), "Kabupaten / kawasan / desa" (opsional, maks. 150), "Kategori masalah" (wajib), "Tingkat dampak" (wajib, kartu dengan "Respons ... · selesai N hari kerja"), "Lampiran bukti" (opsional, JPG/PNG/PDF, maks. 5 MB, progres "Mengunggah… N%").
- **Rel "Kelengkapan"** (:331-379): tujuh butir centang (Sumber laporan, Nama pelapor, Judul keluhan, Uraian, Provinsi asal, Kategori, Tingkat dampak), "Diterima oleh" (nama admin yang masuk), "Target penyelesaian" ("N hari kerja", "Bisa lebih ketat bila kategori punya SLA khusus."), tombol "Terbitkan tiket", keterangan "N isian wajib belum diisi" / "Semua isian wajib lengkap". Tombol tidak dinonaktifkan saat isian kurang; validasi server yang menolak.
- **Prefill dari chat** (`?percakapan=ID`, `AdminController::ticketPrefill`, :473): hanya percakapan yang belum jadi tiket. Spanduk "Tiket dari percakapan live chat (REF). Isian diambil dari ringkasan asisten; periksa dan lengkapi sebelum diterbitkan. Nomor tiket dikirim otomatis ke percakapan warga." Sumber otomatis "Live chat"; nama, telepon (bila kontak berupa angka), provinsi, lokasi, judul (kalimat pertama ringkasan AI, maks. 120) dan uraian ("Ringkasan asisten: ..." + maks. 10 pesan warga) terisi. Kategori dan dampak tetap harus dipilih.

### 4.2 Apa yang dibuat saat "Terbitkan tiket"

`AdminController::storeManual` (:416) → `StoreInputManualRequest::ticketData` (`app/Http/Requests/StoreInputManualRequest.php:69`) → `TicketService::create`:

- Tiket publik berstatus "Menunggu", nomor `TKT-YYMMDD-XXXXXX`, kode akses lacak acak 8 karakter, prioritas dan tenggat SLA dari dampak/kategori, `source` = sumber laporan, `received_by` = nama admin yang masuk (nilai kiriman klien diabaikan), `region_id` dipaksa ke kawasan admin bila perannya Admin Kawasan, NIK disimpan terenkripsi + blind index.
- Riwayat awal "Menunggu" dengan pelaku admin penginput (catatannya tertulis "Tiket dibuat oleh pelapor.", lihat Temuan 9).
- Notifikasi `created` ke semua admin berwenang. Surel "Tiket diterima" ke pelapor hanya bila ada surel (biasanya tidak ada untuk input manual, kecuali tiket dari chat yang tertaut akun warga).
- Log `ticket.created_manual`.
- Tanpa chat: diarahkan ke `/admin/matriks` dengan "Tiket <nomor> berhasil diterbitkan dari input manual."
- Dari chat: percakapan dikunci agar tidak ada tiket ganda; akun warga dari percakapan ditautkan sebagai pelapor; pesan sistem "Tiket <nomor> telah diterbitkan untuk laporan Anda. Perkembangannya dapat dipantau di halaman Lacak Tiket." dikirim ke chat; percakapan ditutup "tiket"; diarahkan kembali ke Pesan Masuk dengan "Tiket <nomor> diterbitkan dan dikirim ke percakapan." Bila sudah jadi tiket: "Percakapan ini sudah jadi tiket <nomor>; tiket tidak diterbitkan dua kali."
- Kanal di Matriks: "Telepon"/"Tatap muka"/"Surat" masuk kanal masing-masing, media sosial masuk "Media sosial (IG, X, FB, TikTok)", "Live chat" masuk "Chat TARA → petugas" (`TicketIntake::kanalSql`).

### F-INPUT-01 · Mencatat laporan dari kanal lain

- **Untuk:** `input_manual` Kelola.
- **Halaman:** /admin/input-manual
- **Muncul:** ditawarkan saat pertama membuka halaman; bisa diulang dari Pusat Panduan.
- **Tujuan:** pengguna bisa menerbitkan tiket lengkap dan tahu apa yang tidak dikirim otomatis ke pelapor.
- **Butuh data:** minimal satu kategori aktif (`formOptions`, :1367). Bila kategori kosong, langkah 6 menjelaskan "Belum ada kategori aktif. Minta Super Admin menambah kategori di Pengaturan."

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `input-manual.sumber` (input-manual.tsx:139) | Sumber laporan | Pilih dari mana laporan diterima. Pilihan ini menentukan kanal tiket di Matriks. | Klik "Lanjut" |
| 2 | `input-manual.pelapor` (input-manual.tsx:175) | Data pelapor | Nama wajib diisi. NIK dan telepon boleh kosong; NIK disimpan terenkripsi dan tampil tersamar. | Klik "Lanjut" |
| 3 | `input-manual.telepon` (input-manual.tsx:193) | Kontak pelapor | Formulir ini tidak punya isian surel, jadi pelapor tidak menerima surel otomatis. Catat telepon agar bisa dikabari. | Klik "Lanjut" |
| 4 | `input-manual.laporan` (input-manual.tsx:209) | Isi laporan | Tulis judul singkat dan uraian minimal 10 karakter: apa yang terjadi, sejak kapan, siapa terdampak. | Klik "Lanjut" |
| 5 | `input-manual.provinsi` (input-manual.tsx:226) | Wilayah asal | Pilih provinsi asal pengaduan, lalu isi kabupaten, kawasan, atau desa bila diketahui. | Klik "Lanjut" |
| 6 | `input-manual.kategori` (input-manual.tsx:248) | Kategori | Kategori menentukan pengelompokan di Matriks dan bisa memperketat tenggat SLA. | Klik "Lanjut" |
| 7 | `input-manual.dampak` (input-manual.tsx:264) | Tingkat dampak | Dampak menentukan tenggat SLA. Kritis harus selesai dalam 3 hari kerja. | Klik "Lanjut" |
| 8 | `input-manual.kelengkapan` (input-manual.tsx:331) | Kelengkapan | Daftar ini menandai isian wajib yang sudah terisi. Nama Anda tercatat sebagai penerima laporan. | Klik "Lanjut" |
| 9 | `input-manual.terbitkan` (input-manual.tsx:368) | Terbitkan tiket | Setelah terbit, salin kode akses lacak dari detail tiket dan sampaikan ke pelapor bersama nomornya. | Klik "Selesai" |

- **Varian:**
  - Sumber media sosial: setelah langkah 2 tambah `input-manual.tautan` (input-manual.tsx:196): "Tempel tautan unggahan atau komentar warga agar petugas lain bisa memeriksa sumbernya."
  - Dengan prefill chat: langkah pertama menyorot `input-manual.prefill` (input-manual.tsx:127): "Isian diambil dari ringkasan asisten. Periksa ulang, lalu pilih kategori dan dampak." Langkah 3 diganti: "Nomor tiket akan dikirim otomatis ke percakapan warga."
  - Admin Kawasan: tambahkan pada langkah 5 "Tiket tetap tercatat di kawasan tugas Anda."
  - Layar HP: rel Kelengkapan berada di bawah formulir; langkah 8-9 menggulir ke bawah.
- **Selesai kalau:** langkah 9 tercapai.

### T-INPUT-01 · Mengirim dengan isian kurang

- **Muncul:** pertama kali server mengembalikan galat validasi.
- **Sorot:** `input-manual.kelengkapan`.
- **Teks:** "Masih ada isian wajib yang kosong. Butir tanpa centang di daftar ini menunjukkan isian yang perlu dilengkapi."

---

## 5. Tiket Internal `/admin/tiket-internal`

### 5.1 Isi halaman menurut kode

- Butuh `tiket_internal` (Lihat cukup untuk daftar dan detail; Kelola untuk membalas dan mengubah status) (`TicketPolicy::viewInternal`, :82; `update`, :48). Bawaan Admin Kawasan tidak punya fitur ini; Super Admin punya.
- Tiket internal dibuat pegawai lewat formulir `/pengaduan/internal` (`PengaduanFormController::storeInternal`, :69): judul otomatis "Pengaduan internal (<urgensi>) — <kategori>", kategori formulir "Internet / Jaringan", "Listrik", "Perangkat / Hardware", "Aplikasi / Software", "Fasilitas Kantor", "Lainnya", data NIP, unit kerja, lokasi, kontak. Tanpa wilayah/provinsi. Riwayat awal "Laporan internal dibuat."
- Halaman (`internal.tsx`): judul "Tiket Internal", subjudul "Laporan gangguan sarana & TIK kantor dari pegawai. Hanya terlihat oleh petugas yang diberi akses Tiket Internal."
- Empat kartu statistik (:146-170): "Sedang berjalan", "Lewat SLA" (merah + "Segera tindak lanjuti" bila lebih dari 0), "Masuk bulan ini" ("N hari ini" / "Belum ada hari ini"), "Rata-rata penyelesaian" (jam di bawah 2 hari, selebihnya hari; "Kategori terbanyak: ...").
- Tabel (:172-191): pencarian "Cari nomor, judul, pegawai, atau unit…", saringan "Semua status", kolom "Tiket" (nomor, judul, kategori · tanggal), "Pegawai" (nama, unit · lokasi, NIP), "Dampak", "Tenggat SLA", "Status", "Petugas". Kosong: "Belum ada tiket internal." Catatan kaki "Pegawai melapor lewat formulir internal; tiket ini tidak tampil di halaman publik."
- **Perbedaan dengan tiket publik:**
  - Tidak ada tab antrean; hanya saringan status dan pencarian.
  - Tidak masuk Manajemen Tiket (`->public()`), tidak bisa dilacak publik, tidak ada ajakan survei (`inviteSurvey` dilewati) dan tidak ada pengingat survei (hanya tiket publik).
  - Notifikasi hanya ke admin yang punya `tiket_internal` (`recipientsFor`). EWS ikut memantau tiket internal.
  - SLA tetap berlaku (D-06, `TicketService.php:358-360`).
  - Detail memakai halaman yang sama `/admin/tiket/{nomor}`, dengan panel Pelapor menampilkan "NIP" dan "Unit kerja"; "Wilayah asal" kosong; panel disposisi tetap tersedia.
  - Surel pelapor hanya bila kontak berisi surel di kolom surel; formulir internal hanya menyimpan `reporter_phone` (kontak), jadi pegawai praktis tidak menerima surel otomatis.

### F-INTERNAL-01 · Mengelola tiket internal

- **Untuk:** `tiket_internal` Lihat (langkah 5 hanya untuk Kelola).
- **Halaman:** /admin/tiket-internal
- **Muncul:** ditawarkan saat pertama membuka halaman.
- **Tujuan:** pengguna tahu bedanya dengan tiket publik dan cara memprioritaskan.
- **Butuh data:** boleh kosong; bila kosong langkah 3-4 menyorot wadah tabel kosong.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `tiket-internal.statistik` (internal.tsx:146) | Ringkasan | Jumlah tiket berjalan, lewat SLA, masuk bulan ini, dan rata-rata waktu penyelesaian. | Klik "Lanjut" |
| 2 | `tiket-internal.lewat-sla` (internal.tsx:148) | Lewat SLA | Bila angka ini merah, saring tabel dan tangani tiket yang terlambat lebih dulu. | Klik "Lanjut" |
| 3 | `tiket-internal.tabel` (internal.tsx:172) | Daftar laporan pegawai | Cari dengan nomor, judul, nama pegawai, atau unit. Saring dengan status. | Klik "Lanjut" |
| 4 | `tiket-internal.kolom-pegawai` (internal.tsx:67) | Pegawai pelapor | Nama, unit, lokasi, dan NIP pegawai. Hubungi lewat kontak di detail tiket. | Klik "Lanjut" |
| 5 | `tiket-internal.catatan` (internal.tsx:192) | Tidak tampil ke publik | Tiket internal tidak muncul di Manajemen Tiket, tidak bisa dilacak publik, dan tidak mendapat survei kepuasan. | Klik "Selesai" |

- **Varian:** layar HP menampilkan kartu; langkah 4 menyorot kartu pertama.
- **Selesai kalau:** langkah 5 tercapai.

---

## 6. Latihan kasus

Semua latihan memakai mode latihan (`00-aturan-penulisan.md`). Daftar "efek yang harus ditekan" di bawah merujuk ke titik kode yang harus diberi saklar latihan oleh rancangan `09-arsitektur-teknis.md`:

| Kode efek | Titik kode | Perlakuan saat latihan |
|---|---|---|
| E1 surel pelapor | `ReporterNotifier::send` (`ReporterNotifier.php:115`) | Tidak dikirim. Tampilkan pratinjau "Surel yang akan diterima pelapor" di popover. |
| E2 notifikasi admin | `NotificationService::notify` (lonceng + surel), `TicketChanged::dispatch` (`TicketService.php:280`) | Tidak dikirim ke siapa pun; lonceng pengguna latihan boleh menampilkan notifikasi tiruan berlabel "Latihan". |
| E3 notifikasi disposisi | `DispositionService::notifyWhere` (:170) | Tidak dikirim ke petugas unit sungguhan. |
| E4 chat warga | `ChatService::inviteSurvey`, `ChatService::send`/`close` di `storeManual` | Tidak dikirim; percakapan latihan tiruan. |
| E5 statistik | Matriks (`MatrixService`), `StatsService`, Sebaran Wilayah, IKM, tab counts milik pengguna lain, EWS (`EwsCheckCommand`), pengingat survei (`SurveyReminderCommand`) | Tiket latihan dikecualikan. |
| E6 cakupan | `Ticket::scopeVisibleTo`, `NotificationService::recipientsFor` | Tiket latihan hanya terlihat oleh pembuatnya, termasuk saat "didisposisikan" ke unit nyata. |
| E7 log | `AuditService::safe` | Tetap tercatat dengan tanda latihan. |
| E8 AI | `TicketSuggester`, ringkasan AI percakapan | Diganti teks contoh. |

Nomor tiket latihan memakai format yang sama (`TKT-YYMMDD-XXXXXX`) dengan label "Latihan" di ringkasan dan di daftar. Contoh nomor di bawah hanya ilustrasi.

### L-TIKET-01 · Pemilah memverifikasi tiket baru dari formulir dan mendisposisikannya

- **Situasi:** Bu Sari, warga transmigran di Kab. Merauke, mengisi formulir web: jalan poros SP 3 rusak berat sehingga hasil panen tidak bisa diangkut. Dampak "Tinggi", kategori Infrastruktur. Tiket masuk berstatus "Menunggu".
- **Pemeran:** pemilah (`tiket` Kelola + `disposisi` Kelola, cakupan `semua`).
- **Alur nyata di sistem:**
  1. Tiket dibuat dari formulir publik; tenggat SLA 7 hari kerja; pelapor menerima surel "Tiket ... diterima" berisi kode akses; semua admin berwenang menerima notifikasi `created`.
  2. Pemilah membuka tab "Belum didisposisi", membuka tiket.
  3. Pemilah mengubah status ke "Diverifikasi" dengan catatan "Lokasi dan foto sesuai." → `responded_at` terisi, pemilah otomatis menjadi "Petugas" karena tiket belum punya petugas dan belum didisposisi (`TicketService.php:135`), riwayat dicatat, pelapor menerima surel "Laporan Anda sudah diperiksa petugas dan dinyatakan dapat ditindaklanjuti.", admin menerima notifikasi berisi catatan, log `ticket.status_changed`.
  4. Pemilah mengirim "Balas ke pelapor": "Laporan Ibu sudah kami verifikasi dan kami teruskan ke unit terkait." → surel tanggapan, tampil di Lacak, log `ticket.replied`.
  5. Pemilah memilih unit "Direktorat Pembangunan Kawasan" (contoh), tenggat 5 hari ke depan, instruksi "Mohon cek kondisi jalan poros SP 3 dan jadwal perbaikan." → disposisi "Menunggu diterima", `unit_id` terisi, petugas unit menerima notifikasi, log `ticket.disposed`.
  6. Urutan yang disarankan: verifikasi dulu, lalu disposisi. Catatan: karena pemilah mengubah status sebelum disposisi, pemilah tercatat sebagai Petugas sampai petugas unit menerima (penerima lalu menimpa Petugas).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `tiket.tab-belum-disposisi` | Antrean pemilah | Tiket baru yang belum diteruskan ke unit ada di sini. Buka tab ini. | Pengguna mengklik tab "Belum didisposisi" |
| 2 | `tiket.kolom-tiket` (baris latihan) | Buka tiket latihan | Klik nomor tiket berlabel "Latihan" milik Bu Sari. | Pengguna membuka detail tiket latihan |
| 3 | `tiket-detail.laporan` | Periksa laporan | Baca uraian dan lampiran. Pastikan laporan jelas dan masuk kewenangan kementerian. | Klik "Lanjut" |
| 4 | `tiket-detail.status-baru` | Verifikasi | Pilih "Diverifikasi" karena laporan layak ditindaklanjuti. | Pengguna memilih "Diverifikasi" |
| 5 | `tiket-detail.catatan-status` | Catatan untuk petugas | Tulis catatan singkat hasil pemeriksaan. Pelapor tidak melihat catatan ini. | Isian catatan tidak kosong |
| 6 | `tiket-detail.simpan-status` | Simpan | Tekan "Simpan Status". Dalam latihan, surel ke pelapor hanya ditampilkan sebagai pratinjau. | Status tiket latihan menjadi "Diverifikasi" |
| 7 | `tiket-detail.jenis-tanggapan` | Kabari pelapor | Pastikan "Balas ke pelapor" terpilih, lalu tulis bahwa laporan sudah diverifikasi. | Tanggapan publik tersimpan |
| 8 | `tiket-detail.disposisi-unit` | Pilih unit | Pilih unit yang menangani jalan kawasan. | `unit_id` dipilih |
| 9 | `tiket-detail.disposisi-tenggat` | Tenggat unit | Isi tenggat yang lebih awal dari tenggat SLA agar ada waktu memeriksa hasil unit. | Nilai tenggat terisi dan di masa depan |
| 10 | `tiket-detail.disposisi-instruksi` | Instruksi | Tulis hal yang harus dicek unit. | Isian instruksi tidak kosong |
| 11 | `tiket-detail.disposisi-kirim` | Disposisikan | Tekan "Disposisikan". Unit harus menerima tiket sebelum bisa menanggapi. | Panel menampilkan unit dengan status "Menunggu diterima" |

- **Data latihan:** satu tiket publik "Menunggu" (judul "Jalan poros SP 3 rusak berat", pelapor fiktif "Sari Wulandari", surel fiktif `sari.latihan@contoh.invalid`, provinsi Papua Selatan, lokasi "Kab. Merauke, SP 3", dampak Tinggi, satu lampiran foto contoh), dibuat 1 hari lalu. Minimal satu unit kerja aktif (pakai unit nyata untuk pilihan, tetapi disposisi latihan tidak terlihat oleh unit itu). Tekan: E1, E2, E3, E5, E6. Tetap: E7.
- **Kesalahan yang sering terjadi:** menulis alasan di "Catatan (opsional)" dan mengira pelapor membacanya (langkah 5 dan 7 menegaskan bedanya); memilih "Diproses" padahal belum ada unit (langkah 4 hanya lanjut bila "Diverifikasi"); mengosongkan tenggat atau mengisi tanggal lampau (server menolak "Tenggat harus setelah saat ini.", tur menunggu nilai sah).
- **Hasil yang terlihat:** status "Diverifikasi", tanggapan "Ke pelapor" di panel Tanggapan, riwayat "Menunggu → Diverifikasi", panel Disposisi menampilkan unit "Menunggu diterima" dengan tenggat dan instruksi, Petugas = nama pengguna.

### L-TIKET-02 · Petugas unit menerima disposisi, menanggapi, memproses, dan menyelesaikan

- **Situasi:** tiket jalan poros SP 3 sudah didisposisikan ke unit pengguna. Unit sudah menjadwalkan perbaikan dan pekerjaan selesai.
- **Pemeran:** petugas unit (`tiket` Kelola, cakupan `unit`).
- **Alur nyata di sistem:**
  1. Petugas menerima notifikasi disposisi; tiket muncul di tab "Perlu diterima".
  2. Saat dibuka, Tanggapan tidak punya formulir dan Tindak lanjut menampilkan "Terima disposisi di atas dulu...".
  3. "Terima" → disposisi "Diproses unit", petugas menjadi Petugas tiket, log `ticket.disposition_accepted`. Tidak ada notifikasi.
  4. "Balas ke pelapor" → surel ke pelapor, tampil di Lacak.
  5. Status "Diverifikasi" → "Diproses" → surel "Laporan Anda sedang ditindaklanjuti petugas.", notifikasi admin.
  6. "Balas ke pelapor" berisi hasil, lalu status "Selesai" → `resolved_at`, disposisi ditutup "Selesai", surel dengan tombol "Isi survei kepuasan", ajakan survei ke chat bila tiket berasal dari chat, pengingat survei 3 hari kemudian bila belum diisi. Setelah ini petugas unit tidak bisa lagi mengubah tiket (Temuan 4).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `tiket.tab-perlu-diterima` | Tiket untuk unit Anda | Tiket yang diteruskan pemilah ke unit Anda menunggu di sini. | Pengguna mengklik tab |
| 2 | `tiket.kolom-tiket` (baris latihan) | Buka tiket | Buka tiket latihan "Jalan poros SP 3 rusak berat". | Detail terbuka |
| 3 | `tiket-detail.disposisi` | Baca instruksi | Instruksi dan tenggat dari pemilah ada di sini. | Klik "Lanjut" |
| 4 | `tiket-detail.tindak-lanjut` | Terima dulu | Formulir tanggapan dan status belum muncul karena disposisi belum Anda terima. | Klik "Lanjut" |
| 5 | `tiket-detail.disposisi-terima` | Terima | Tekan "Terima". Anda menjadi petugas penanggung jawab tiket ini. | Disposisi latihan berstatus "Diproses unit" |
| 6 | `tiket-detail.isi-tanggapan` | Kabari pelapor | Pilih "Balas ke pelapor" dan sampaikan bahwa unit sudah menerima laporan dan jadwal pemeriksaannya. | Tanggapan publik tersimpan |
| 7 | `tiket-detail.status-baru` | Sedang dikerjakan | Pilih "Diproses" lalu tekan "Simpan Status". | Status menjadi "Diproses" |
| 8 | `tiket-detail.isi-tanggapan` | Laporkan hasil | Tulis hasil penanganan untuk pelapor sebelum menutup tiket. | Tanggapan publik kedua tersimpan |
| 9 | `tiket-detail.status-baru` | Selesaikan | Pilih "Selesai" lalu simpan. Pelapor akan diminta mengisi survei kepuasan. | Status menjadi "Selesai" |
| 10 | `tiket-detail.riwayat` | Jejak penanganan | Semua perubahan tercatat di sini dan di Log Aktivitas. | Klik "Selesai" |

- **Data latihan:** tiket latihan seperti L-TIKET-01 dengan status "Diverifikasi", disposisi aktif "Menunggu diterima" ke unit kerja pengguna, `assigned_by` pemilah fiktif "Pemilah Latihan", instruksi contoh, tenggat 3 hari lagi. Tekan: E1, E2, E4 (ajakan survei), E5 (termasuk pengingat survei dan IKM), E6. Tetap: E7.
- **Kesalahan yang sering terjadi:** mencari formulir tanggapan sebelum menerima (langkah 4); menekan "Selesai" tanpa memberi kabar hasil (langkah 8 mendahului 9, dan T-TIKET-07); mencoba langsung "Selesai" dari "Menunggu" (tidak ada di pilihan).
- **Hasil yang terlihat:** status "Selesai", Petugas = nama pengguna, disposisi masuk "Riwayat disposisi" berstatus "Selesai", dua tanggapan "Ke pelapor", tenggat SLA "Tidak berlaku".

### L-TIKET-03 · Unit mengembalikan disposisi karena bukan kewenangannya, pemilah meneruskan ke unit yang tepat

- **Situasi:** Pak Yohanes melaporkan sertifikat lahan transmigrasi belum terbit. Pemilah keliru mendisposisikan ke unit pembangunan kawasan. Unit itu mengembalikan.
- **Pemeran:** bagian A petugas unit (`tiket` Kelola, cakupan `unit`); bagian B pemilah. Latihan dapat dijalankan per bagian sesuai peran pengguna.
- **Alur nyata di sistem:**
  1. A: petugas unit membuka tiket, menekan "Kembalikan", mengisi alasan minimal 5 karakter, menekan "Kembalikan" → disposisi "Dikembalikan" dengan alasan, `unit_id` kosong, Petugas dari unit itu dilepas (bila sudah diterima), log `ticket.disposition_returned`, notifikasi ke pemilah "Dikembalikan oleh ...: alasan. Disposisikan ulang ke unit yang tepat." Petugas unit diarahkan ke daftar tiket dengan "Tiket ... dikembalikan ke antrean pemilah." karena tiket keluar dari cakupannya.
  2. B: tab "Dikembalikan unit" muncul di daftar pemilah. Detail menampilkan kotak kuning "Dikembalikan <unit>" dan alasan, lalu formulir "Disposisikan" (bukan "Alihkan", karena tidak ada disposisi aktif).
  3. B: pemilah memilih unit pertanahan, tenggat, instruksi → disposisi baru "Menunggu diterima", log `ticket.disposed`, notifikasi ke unit baru. Riwayat disposisi menampilkan pengembalian.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| A1 | `tiket-detail.disposisi` | Periksa kewenangan | Baca laporan dan instruksi. Bila bukan tugas unit Anda, jangan diterima. | Klik "Lanjut" |
| A2 | `tiket-detail.disposisi-kembalikan` | Kembalikan | Tekan "Kembalikan" untuk mengembalikan tiket ke pemilah. | Formulir alasan terbuka |
| A3 | `tiket-detail.alasan-kembali` (tiket-detail.tsx:600) | Tulis alasan | Sebut alasannya dan unit yang menurut Anda tepat. Pemilah membaca alasan ini. | Alasan minimal 5 karakter |
| A4 | `tiket-detail.kirim-kembali` (tiket-detail.tsx:618) | Kirim | Tekan "Kembalikan". Tiket keluar dari daftar unit Anda. | Pengguna diarahkan ke /admin/tiket |
| B1 | `tiket.tab-dikembalikan` | Tiket dikembalikan | Tiket yang dikembalikan unit ada di tab ini. | Pengguna mengklik tab |
| B2 | `tiket-detail.disposisi-dikembalikan` | Baca alasan | Unit menjelaskan mengapa tiket bukan kewenangannya. | Klik "Lanjut" |
| B3 | `tiket-detail.disposisi-unit` | Pilih unit yang tepat | Pilih unit yang disebut dalam alasan, bila sesuai. | Unit berbeda dari unit sebelumnya dipilih |
| B4 | `tiket-detail.disposisi-instruksi` | Instruksi baru | Tambahkan konteks bahwa tiket sudah pernah dikembalikan. | Isian tidak kosong |
| B5 | `tiket-detail.disposisi-kirim` | Disposisikan | Tekan "Disposisikan". Riwayat pengembalian tetap tersimpan. | Disposisi aktif ke unit baru |

- **Data latihan:** tiket latihan "Sertifikat lahan belum terbit" (pelapor fiktif "Yohanes Kambu", Kalimantan Barat, dampak Sedang, status "Diverifikasi"). Bagian A: disposisi aktif "Menunggu diterima" ke unit pengguna. Bagian B: disposisi terakhir "dikembalikan" dari unit fiktif "Unit Latihan Pembangunan Kawasan" dengan alasan contoh "Bukan kewenangan unit kami; seharusnya ke unit pertanahan." Tekan: E2, E3, E5, E6. Tetap: E7.
- **Kesalahan yang sering terjadi:** menerima dulu lalu mengembalikan (diperbolehkan, tetapi tur menyarankan memeriksa sebelum menerima); alasan terlalu pendek (server menolak "Alasan terlalu singkat."); pemilah mencari tombol "Alihkan" (tidak ada karena disposisi sudah tidak aktif, popover B3 menjelaskan formulir "Disposisikan").
- **Hasil yang terlihat:** A: tiket hilang dari daftar unit, pesan sukses. B: panel Disposisi menampilkan unit baru "Menunggu diterima", "Riwayat disposisi (1)" berisi status "Dikembalikan" dan alasan; tab "Dikembalikan unit" hilang bila kosong.

### L-TIKET-04 · Pemilah mengalihkan dan menarik disposisi yang salah sasaran

- **Situasi:** pemilah baru sadar telah mendisposisikan laporan air bersih ke unit yang salah, sebelum unit menerimanya. Pada tiket kedua, laporan ternyata cukup dijawab langsung oleh Contact Center sehingga disposisi ditarik.
- **Pemeran:** pemilah.
- **Alur nyata di sistem:**
  1. "Alihkan" → pilih unit lain → disposisi lama "Ditarik", disposisi baru "Menunggu diterima", log `ticket.redirected`, notifikasi ke unit baru saja, pesan "Disposisi dialihkan ke ...". Memilih unit yang sama ditolak.
  2. "Tarik" → alasan opsional → "Tarik disposisi" → disposisi "Ditarik", `unit_id` kosong, tiket kembali ke "Belum didisposisi", log `ticket.withdrawn`, tidak ada notifikasi ke unit.
  3. Bila disposisi sudah diterima, Petugas tetap orang unit lama setelah Alihkan/Tarik (Temuan 5); tur menyarankan memberi tahu unit lewat "Catatan internal".
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `tiket-detail.disposisi-alihkan` | Alihkan | Tekan "Alihkan" untuk memindahkan tiket ke unit lain tanpa menunggu pengembalian. | Formulir "Alihkan ke unit" terbuka |
| 2 | `tiket-detail.disposisi-unit` | Unit baru | Pilih unit yang benar. Unit yang sama dengan sekarang akan ditolak. | Unit berbeda dipilih |
| 3 | `tiket-detail.disposisi-kirim` | Simpan pengalihan | Tekan "Alihkan". Disposisi lama tercatat "Ditarik". | Disposisi aktif berganti unit |
| 4 | `tiket-detail.riwayat-disposisi` (tiket-detail.tsx:722) | Riwayat disposisi | Buka untuk melihat disposisi lama dan waktunya. | Pengguna membuka `<details>` |
| 5 | `tiket-detail.disposisi-tarik` (tiket-detail.tsx:569) | Tarik (tiket kedua) | Buka tiket latihan kedua, lalu tekan "Tarik" bila tiket tidak perlu ditangani unit. | Formulir tarik terbuka |
| 6 | `tiket-detail.alasan-tarik` (tiket-detail.tsx:631) | Alasan | Alasan boleh kosong, tetapi sebaiknya diisi agar riwayat jelas. | Klik "Lanjut" |
| 7 | `tiket-detail.kirim-tarik` (tiket-detail.tsx:637) | Tarik disposisi | Tekan "Tarik disposisi". Unit tidak menerima pemberitahuan, jadi kabari mereka bila perlu. | Panel menampilkan "Belum didisposisikan ke unit kerja." |

- **Data latihan:** dua tiket latihan berjalan dengan disposisi aktif "Menunggu diterima" ke unit fiktif latihan. Tekan: E2, E3, E5, E6. Tetap: E7.
- **Kesalahan yang sering terjadi:** menarik lalu mendisposisikan ulang padahal cukup "Alihkan" (popover 1); lupa bahwa Tarik tidak memberi tahu unit (popover 7).
- **Hasil yang terlihat:** tiket pertama aktif di unit baru dengan riwayat "Ditarik"; tiket kedua kembali ke tab "Belum didisposisi".

### L-TIKET-05 · Menangani tiket yang lewat SLA lebih dulu

- **Situasi:** pagi hari, ringkasan EWS menyebut beberapa tiket lewat tenggat. Salah satunya laporan bantuan sarana produksi berdampak Kritis yang terlambat 2 hari.
- **Pemeran:** petugas umum atau pemilah (`tiket` Kelola, cakupan `semua`). Varian untuk petugas unit: tiket sudah diterima unitnya.
- **Alur nyata di sistem:**
  1. EWS harian 07.00 mengirim ringkasan per admin, sekali per pelanggaran.
  2. Tab "Lewat SLA" (angka merah) memuat tiket berjalan yang tenggatnya lewat; baris berlatar merah muda; kolom Tenggat "Lewat N hari".
  3. Pengguna mengurutkan kolom "Tenggat SLA" naik agar yang paling lama terlambat di atas (urutan bawaan adalah terbaru).
  4. Di detail, ringkasan "Tenggat SLA" merah dengan ikon peringatan. Pengguna mengirim "Balas ke pelapor" yang menjelaskan perkembangan, lalu mengubah status ke "Diproses". Tenggat tidak bergeser; tiket tetap di "Lewat SLA" sampai "Selesai" atau "Ditolak". Di Matriks, tiket yang diselesaikan setelah tenggat dihitung "terlambat" (`SlaCalculator::status`).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `tiket.tab-ews` | Lewat SLA | Buka tab ini setiap pagi sebelum tab lain. | Pengguna mengklik tab |
| 2 | `tiket.kolom-tenggat` | Urutkan keterlambatan | Klik judul kolom "Tenggat SLA" agar tiket paling lama terlambat ada di atas. | Parameter `sort=tenggat_sla:asc` aktif |
| 3 | `tiket.kolom-tiket` (baris pertama) | Mulai dari atas | Buka tiket paling atas. | Detail tiket latihan Kritis terbuka |
| 4 | `tiket-detail.ringkasan` | Seberapa terlambat | Tenggat merah menunjukkan lamanya keterlambatan. Tenggat tidak berubah walau status diubah. | Klik "Lanjut" |
| 5 | `tiket-detail.isi-tanggapan` | Kabari pelapor | Sampaikan perkembangan dan perkiraan waktu penyelesaian lewat "Balas ke pelapor". | Tanggapan publik tersimpan |
| 6 | `tiket-detail.status-baru` | Tindak lanjuti | Ubah ke "Diproses" bila penanganan sedang berjalan. | Status tersimpan |
| 7 | `tiket.tab-ews` | Kembali ke antrean | Tiket tetap di tab ini sampai selesai atau ditolak. Lanjutkan ke tiket berikutnya. | Klik "Selesai" |

- **Data latihan:** tiga tiket latihan berjalan dengan `sla_due_at` di masa lalu (lewat 2 hari Kritis, lewat 5 jam Tinggi, lewat 1 hari Sedang) dan satu tiket "Sisa 1 hari" (kuning) sebagai pembanding. Tekan: E1, E2, E5 (termasuk EWS: tiket latihan tidak boleh masuk ringkasan EWS sungguhan), E6. Tetap: E7.
- **Kesalahan yang sering terjadi:** mengerjakan dari tab "Aktif" yang diurutkan terbaru (langkah 1-2); mengira mengubah status menghapus keterlambatan (langkah 4 dan 7).
- **Hasil yang terlihat:** tiket teratas berstatus "Diproses" dengan tanggapan baru; tab "Lewat SLA" masih menghitungnya.

### L-TIKET-06 · Pelapor mengajukan tinjau ulang lewat survei

- **Situasi:** tiket bantuan bibit sudah "Selesai". Pelapor mengisi survei: "Masalah teratasi" = "Sebagian teratasi" dan mencentang "Ajukan tinjau ulang pengaduan". Kasus kedua: pelapor lain memberi kepuasan keseluruhan 2 dari 4 tanpa mengajukan tinjau ulang.
- **Pemeran:** petugas umum atau pemilah (`tiket` Kelola, cakupan `semua`).
- **Alur nyata di sistem:**
  1. `SurveyService::submit` menandai `review_requested_at` dengan alasan "Pelapor mengajukan tinjau ulang" (sebagian/belum teratasi + centang) atau "Skor survei rendah / belum teratasi" (belum teratasi, atau kepuasan 1-2). Status tetap "Selesai". Log `ticket.review_requested`, notifikasi `tinjau_ulang` ke admin berwenang.
  2. Tiket muncul di tab "Perlu tinjau ulang"; detail menampilkan spanduk dan panel survei.
  3. Pilihan A, buka kembali: "Status Baru" = "Diproses" → `resolved_at` dikosongkan, tinjau ulang otomatis ditandai selesai oleh pengguna, EWS direset, surel status ke pelapor, notifikasi admin. Tiket kembali berjalan, tetapi disposisi lama sudah ditutup sehingga unit perlu didisposisikan ulang bila harus ikut menangani.
  4. Pilihan B, tutup tinjauan: "Tandai sudah ditinjau" → catatan opsional disimpan sebagai catatan internal, `reviewed_at` terisi, log `ticket.reviewed`, pesan "Tinjau ulang ditandai selesai.", tidak ada surel ke pelapor.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `tiket.tab-tinjau` | Perlu tinjau ulang | Tiket yang dinilai kurang memuaskan oleh pelapor ada di sini. | Pengguna mengklik tab |
| 2 | `tiket.kolom-tiket` (tiket A) | Buka tiket pertama | Buka tiket latihan bibit yang diajukan tinjau ulang. | Detail terbuka |
| 3 | `tiket-detail.tinjau` | Alasan tinjau ulang | Pelapor sendiri yang meminta tinjau ulang karena masalahnya baru sebagian teratasi. | Klik "Lanjut" |
| 4 | `tiket-detail.survei` | Isi survei | Baca isian "Yang perlu diperbaiki" untuk tahu bagian yang belum tuntas. | Klik "Lanjut" |
| 5 | `tiket-detail.status-baru` | Buka kembali | Pilih "Diproses" dan simpan. Spanduk tinjau ulang akan hilang dengan sendirinya. | Status menjadi "Diproses" |
| 6 | `tiket-detail.isi-tanggapan` | Kabari pelapor | Jelaskan bahwa laporan dibuka kembali dan apa yang akan dikerjakan. | Tanggapan publik tersimpan |
| 7 | `tiket.kolom-tiket` (tiket B) | Tiket kedua | Buka tiket latihan kedua dengan skor survei rendah. | Detail tiket B terbuka |
| 8 | `tiket-detail.tandai-ditinjau` | Tutup tinjauan | Penanganan sudah tepat dan pelapor sudah dihubungi. Tekan "Tandai sudah ditinjau". | Formulir catatan terbuka |
| 9 | `tiket-detail.catatan-tinjau` (tiket-detail.tsx:781) | Catatan internal | Tulis hasil pengecekan Anda. Catatan ini tidak dikirim ke pelapor. | Klik "Tutup tinjauan" dan spanduk hilang |

- **Data latihan:** tiket A "Selesai" dengan survei versi 3 (teratasi "sebagian", `tinjau_ulang` true, U3 Waktu bernilai 2, isian perbaikan contoh) dan `review_reason = diminta_pelapor`; tiket B "Selesai" dengan kepuasan 2/4 dan `review_reason = skor_rendah`. Tekan: E1, E2, E5 (survei latihan tidak masuk IKM, tiket latihan tidak masuk Matriks), E6. Tetap: E7.
- **Kesalahan yang sering terjadi:** menekan "Tandai sudah ditinjau" padahal masalah belum tuntas (langkah 3-4 membaca alasan dulu); membuka kembali tanpa mengabari pelapor (langkah 6); berharap catatan tinjauan terkirim ke pelapor (langkah 9).
- **Hasil yang terlihat:** tiket A "Diproses", tidak lagi di tab tinjau; tiket B tetap "Selesai", panel survei menampilkan "Tinjau ulang ditutup ... oleh <nama>", catatan internal baru di Tanggapan.

### L-TIKET-07 · Catatan internal untuk sesama petugas

- **Situasi:** petugas sudah menelepon pelapor dan mendapat info tambahan nomor kavling yang tidak boleh ditampilkan ke publik. Ia ingin rekan yang melanjutkan tiket tahu.
- **Pemeran:** admin dengan `tiket` Kelola (petugas unit setelah menerima disposisi).
- **Alur nyata di sistem:** "Catatan internal" menyimpan `TicketReply` dengan `is_public = false` (`TicketService::reply`, :217). Tidak ada surel ke pelapor (`ReporterNotifier::replied`, :77), tidak tampil di Lacak, dan tidak ada notifikasi ke admin lain. Log `ticket.replied`. Catatan tampil berlatar kuning dengan label "Catatan internal".
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `tiket-detail.jenis-tanggapan` | Pilih catatan internal | Tekan "Catatan internal". Isi catatan hanya terlihat oleh petugas. | `is_public` = false |
| 2 | `tiket-detail.isi-tanggapan` | Tulis catatan | Tulis hasil telepon dan hal yang perlu dicek rekan Anda. | Isian tidak kosong |
| 3 | `tiket-detail.kirim-tanggapan` | Simpan catatan | Pastikan tombol bertuliskan "Simpan catatan", lalu tekan. | Catatan tersimpan |
| 4 | `tiket-detail.tanggapan` | Cek labelnya | Catatan berlatar kuning dengan ikon gembok tidak dikirim ke pelapor. Rekan tidak diberi tahu otomatis. | Klik "Selesai" |

- **Data latihan:** satu tiket latihan "Diproses" dengan satu tanggapan publik sebelumnya sebagai pembanding. Tekan: E1 (seandainya pengguna keliru memilih "Balas ke pelapor"), E2, E5, E6. Tetap: E7.
- **Kesalahan yang sering terjadi:** lupa beralih dari "Balas ke pelapor" (bawaan) sehingga info pribadi terkirim ke pelapor. Tur menahan langkah 2 sampai "Catatan internal" aktif, dan bila pengguna kembali memilih "Balas ke pelapor", popover memperingatkan "Pilihan berubah ke "Balas ke pelapor". Isi ini akan dikirim ke pelapor."
- **Hasil yang terlihat:** catatan kuning "Catatan internal" di daftar Tanggapan; jumlah di judul panel bertambah.

### L-TIKET-08 · Laporan telepon dicatat lewat Input Manual

- **Situasi:** Pak Darmin menelepon call center: pompa air bersih di UPT Bahari rusak sejak seminggu, 120 KK terdampak. Ia tidak punya surel.
- **Pemeran:** admin dengan `input_manual` Kelola.
- **Alur nyata di sistem:** lihat 4.2. Tiket "Menunggu", sumber "Telepon call center", "Diterima oleh" = pengguna, tenggat SLA sesuai dampak; tidak ada surel ke pelapor karena tanpa surel; notifikasi `created` ke admin; log `ticket.created_manual`; diarahkan ke Matriks dengan pesan sukses. Pengguna kemudian membuka tiket untuk menyalin nomor dan "Kode akses lacak" lalu menyampaikannya lewat telepon.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `input-manual.sumber` | Sumber | Pilih "Telepon". | `sumber_laporan = call_center` |
| 2 | `input-manual.pelapor` | Pelapor | Isi nama sesuai yang disebut penelepon. NIK boleh kosong bila tidak disebutkan. | Nama terisi |
| 3 | `input-manual.telepon` | Nomor penelepon | Catat nomor telepon. Pelapor tidak menerima surel otomatis, jadi nomor ini dipakai untuk mengabari. | Telepon terisi |
| 4 | `input-manual.laporan` | Judul dan uraian | Tulis judul singkat dan kronologi: sejak kapan, berapa yang terdampak. | Judul terisi dan uraian minimal 10 karakter |
| 5 | `input-manual.provinsi` | Wilayah | Pilih provinsi dan isi lokasi UPT. | Provinsi terisi |
| 6 | `input-manual.kategori` | Kategori | Pilih kategori yang paling dekat dengan masalah air bersih. | Kategori terisi |
| 7 | `input-manual.dampak` | Dampak | Banyak keluarga kehilangan air bersih. Pertimbangkan "Tinggi" atau "Kritis". | Dampak terisi |
| 8 | `input-manual.kelengkapan` | Periksa kelengkapan | Semua butir sudah bercentang. Nama Anda tercatat sebagai penerima. | Keterangan "Semua isian wajib lengkap" |
| 9 | `input-manual.terbitkan` | Terbitkan | Tekan "Terbitkan tiket". | Tiket latihan dibuat |
| 10 | `tiket-detail.kode-akses` | Sampaikan ke pelapor | Bacakan nomor tiket dan kode akses lacak kepada penelepon agar ia bisa memantau. | Pengguna menekan "Salin" atau "Selesai" |

- **Data latihan:** tidak ada data awal; tiket latihan dibuat dari isian. Contoh isian ditampilkan di popover: nama "Darmin (latihan)", telepon `0800-0000-0000`, Sulawesi Tengah, "UPT Bahari". Setelah tombol "Terbitkan tiket", tur latihan mengarahkan ke detail tiket latihan (bukan ke Matriks) agar langkah 10 dapat dijalankan. Tekan: E1, E2, E5 (tiket latihan tidak menambah kanal "Call center" di Matriks), E6. Tetap: E7.
- **Kesalahan yang sering terjadi:** mengisi NIK yang belum dikonfirmasi (popover 2); memilih dampak terlalu rendah sehingga SLA longgar (popover 7); tidak menyampaikan kode akses karena tidak ada surel (langkah 10).
- **Hasil yang terlihat:** tiket latihan "Menunggu" dengan "Sumber laporan: Telepon call center" dan "Diterima oleh: <nama pengguna>".

### L-TIKET-09 · Menerbitkan tiket dari percakapan live chat

- **Situasi:** warga di Pesan Masuk melaporkan bantuan jaminan hidup belum cair. Petugas memutuskan menerbitkan tiket dengan formulir lengkap karena warga mengirim foto bukti.
- **Pemeran:** admin dengan `pesan_masuk` Kelola dan `input_manual` Kelola.
- **Alur nyata di sistem:** "Perlu lampiran atau NIK? Buka formulir lengkap" atau "Terbitkan tiket" membuka `/admin/input-manual?percakapan=ID` dengan prefill. Saat terbit: percakapan dikunci, akun warga ditautkan bila ada (sehingga surel "Tiket diterima" terkirim bila surel akun terverifikasi), pesan sistem nomor tiket ke chat, percakapan ditutup "tiket", kembali ke Pesan Masuk. Saat tiket kelak "Selesai", ajakan survei masuk ke chat yang sama.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `input-manual.prefill` | Dari percakapan | Isian diambil dari ringkasan asisten. Periksa ulang sebelum menerbitkan. | Klik "Lanjut" |
| 2 | `input-manual.laporan` | Rapikan isi | Sunting judul dan uraian bila ringkasan kurang tepat. | Klik "Lanjut" |
| 3 | `input-manual.kategori` | Kategori dan dampak | Dua isian ini belum terisi dari chat. Pilih keduanya. | Kategori dan dampak terisi |
| 4 | `input-manual.lampiran` (input-manual.tsx:302) | Lampiran | Unggah foto bukti yang dikirim warga, bila ada. | Klik "Lanjut" |
| 5 | `input-manual.terbitkan` | Terbitkan | Nomor tiket akan dikirim ke percakapan warga dan percakapan ditutup. | Tiket latihan dibuat, kembali ke Pesan Masuk latihan |

- **Data latihan:** percakapan latihan berisi 4 pesan warga fiktif dan ringkasan contoh (pengganti AI, E8), kontak `0800-0000-0001`, provinsi Kalimantan Utara. Tekan: E1, E2, E4 (pesan "Tiket ... telah diterbitkan" hanya muncul di percakapan latihan), E5, E6, E8. Tetap: E7.
- **Kesalahan yang sering terjadi:** menerbitkan dua kali dari dua tab (server menolak "Percakapan ini sudah jadi tiket ..."; tur menyebutkan ini di popover 5); membiarkan judul hasil AI yang tidak akurat (popover 2).
- **Hasil yang terlihat:** pesan sukses "Tiket ... diterbitkan dan dikirim ke percakapan.", percakapan latihan berstatus selesai "tiket", tiket latihan bersumber "Live chat Contact Center".

### L-TIKET-10 · Tiket internal gangguan TIK

- **Situasi:** pegawai di Biro Umum melapor lewat formulir internal: jaringan internet lantai 3 mati sejak pagi, urgensi tinggi.
- **Pemeran:** admin dengan `tiket_internal` Kelola (biasanya Super Admin atau petugas TIK).
- **Alur nyata di sistem:** tiket internal "Menunggu" dengan judul "Pengaduan internal (...) — Internet / Jaringan", NIP, unit, lokasi, kontak; notifikasi ke admin ber-`tiket_internal`; tidak tampil di Manajemen Tiket maupun Lacak. Admin membuka dari `/admin/tiket-internal`, menulis "Catatan internal" penugasan teknisi, mengubah status "Diproses" (menjadi Petugas bila belum ada), lalu "Selesai". Tidak ada survei. Surel ke pegawai praktis tidak ada (kontak berupa telepon), sehingga kabar disampaikan lewat telepon.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `tiket-internal.statistik` | Tiket internal | Laporan sarana dan TIK dari pegawai dikumpulkan di halaman ini, terpisah dari pengaduan masyarakat. | Klik "Lanjut" |
| 2 | `tiket-internal.tabel` | Cari laporan | Ketik nama unit "Biro Umum" di kotak pencarian. | Parameter `q` terisi dan baris latihan tampil |
| 3 | `tiket-internal.kolom-tiket` (internal.tsx:51) | Buka tiket | Buka tiket latihan gangguan jaringan. | Detail terbuka |
| 4 | `tiket-detail.pelapor` | Pegawai pelapor | NIP, unit kerja, dan kontak pegawai ada di sini. Hubungi lewat telepon untuk memastikan lokasi. | Klik "Lanjut" |
| 5 | `tiket-detail.status-baru` | Proses | Pilih "Diproses" dan simpan. Anda tercatat sebagai petugas. | Status "Diproses" |
| 6 | `tiket-detail.isi-tanggapan` | Catat penanganan | Tulis tindakan teknisi. Gunakan "Balas ke pelapor" bila pegawai perlu membaca kabarnya di surel. | Tanggapan tersimpan |
| 7 | `tiket-detail.status-baru` | Selesai | Pilih "Selesai" setelah jaringan pulih. Tiket internal tidak mendapat survei kepuasan. | Status "Selesai" |

- **Data latihan:** satu tiket internal latihan (pegawai fiktif "Rina Latihan", NIP contoh 18 digit diawali `000`, unit "Biro Umum", lokasi "Lantai 3", kategori Internet / Jaringan, dampak Tinggi). Tekan: E1, E2 (penerima `tiket_internal`), E5 (statistik Tiket Internal, EWS), E6. Tetap: E7.
- **Kesalahan yang sering terjadi:** mencari tiket internal di Manajemen Tiket (popover 1); menekan "Semua tiket" di detail dan tiba di Manajemen Tiket (Temuan 12; tur menambahkan popover "Kembali lewat menu "Tiket Internal"" setelah langkah 7).
- **Hasil yang terlihat:** tiket internal "Selesai", statistik "Sedang berjalan" berkurang pada tampilan latihan.

### L-TIKET-11 · Menolak laporan yang tidak relevan dengan alasan yang jelas

- **Situasi:** masuk laporan tentang tagihan listrik rumah di kota yang tidak terkait program transmigrasi.
- **Pemeran:** petugas umum atau pemilah (`tiket` Kelola).
- **Alur nyata di sistem:** "Status Baru" = "Ditolak" (boleh dari "Menunggu", "Diverifikasi", atau "Diproses") → disposisi aktif (bila ada) ditutup, surel ke pelapor "Laporan Anda tidak dapat diproses. Lihat tanggapan petugas di halaman lacak tiket untuk keterangannya." Catatan status tidak terlihat oleh pelapor, sehingga alasan **harus** dikirim lewat "Balas ke pelapor" (sebaiknya sebelum menolak, agar surel tanggapan datang lebih dulu). Tiket "Ditolak" bisa dibuka lagi ke "Diverifikasi" bila ternyata keliru. Tidak ada survei untuk tiket ditolak.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `tiket-detail.laporan` | Periksa relevansi | Pastikan laporan memang di luar layanan kementerian sebelum menolak. | Klik "Lanjut" |
| 2 | `tiket-detail.jenis-tanggapan` | Jelaskan ke pelapor | Pilih "Balas ke pelapor". Pelapor hanya bisa membaca alasan lewat tanggapan ini. | `is_public` = true |
| 3 | `tiket-detail.isi-tanggapan` | Tulis alasan | Jelaskan alasannya dengan sopan dan sebut instansi yang tepat bila Anda tahu. | Tanggapan publik tersimpan |
| 4 | `tiket-detail.status-baru` | Tolak | Pilih "Ditolak". | Pilihan "Ditolak" |
| 5 | `tiket-detail.catatan-status` | Catatan untuk petugas | Catatan ini untuk petugas saja. Alasan untuk pelapor sudah Anda kirim di langkah sebelumnya. | Klik "Lanjut" |
| 6 | `tiket-detail.simpan-status` | Simpan | Tekan "Simpan Status". Tiket masih bisa dibuka lagi ke "Diverifikasi" bila keputusan ini keliru. | Status "Ditolak" |

- **Data latihan:** satu tiket latihan "Menunggu" berjudul "Tagihan listrik rumah naik", pelapor fiktif dengan surel `latihan@contoh.invalid`. Tekan: E1 (tampilkan pratinjau dua surel: tanggapan dan status), E2, E5, E6. Tetap: E7.
- **Kesalahan yang sering terjadi:** menulis alasan hanya di "Catatan (opsional)" karena placeholder "Jelaskan alasan penolakan" (Temuan 1). Tur mewajibkan tanggapan publik sebelum langkah 4 dan menampilkan T-TIKET-06.
- **Hasil yang terlihat:** status "Ditolak", tanggapan "Ke pelapor" berisi alasan, riwayat "Menunggu → Ditolak", disposisi "Belum didisposisikan" / "Tiket tidak didisposisikan ke unit kerja."

### L-TIKET-12 · Laporan dari unggahan Instagram

- **Situasi:** akun warga mengunggah foto rumah transmigran yang atapnya rusak dan menandai akun kementerian.
- **Pemeran:** admin dengan `input_manual` Kelola.
- **Alur nyata di sistem:** sama dengan L-TIKET-08, sumber "Instagram"; isian nama berubah menjadi "Nama / username akun", NIK opsional, muncul "Tautan unggahan" (harus URL http/https). Di detail tiket, "Tautan sumber" bisa diklik (tab baru). Kanal Matriks "Media sosial (IG, X, FB, TikTok)". Balasan ke warga dilakukan di media sosial di luar sistem, karena tidak ada surel.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `input-manual.sumber` | Sumber media sosial | Pilih "Instagram". Isian pelapor akan menyesuaikan. | `sumber_laporan = instagram` |
| 2 | `input-manual.pelapor` | Akun pelapor | Isi username akun, misalnya @namaakun. | Nama terisi |
| 3 | `input-manual.tautan` | Tautan unggahan | Tempel tautan unggahan agar petugas lain dapat memeriksa sumbernya. | URL sah terisi |
| 4 | `input-manual.laporan` | Isi laporan | Tuliskan apa yang terlihat di unggahan dan komentar warga. | Judul dan uraian sah |
| 5 | `input-manual.terbitkan` | Terbitkan | Lengkapi provinsi, kategori, dan dampak, lalu terbitkan. | Tiket latihan dibuat |
| 6 | `tiket-detail.laporan` | Tautan sumber | Tautan unggahan tampil di detail tiket dan terbuka di tab baru. | Klik "Selesai" |

- **Data latihan:** tanpa data awal; contoh tautan `https://instagram.com/p/contoh-latihan`. Tekan: E1, E2, E5, E6. Tetap: E7.
- **Kesalahan yang sering terjadi:** menempel tautan tanpa `https://` (server menolak); mengira warga akan dikabari otomatis (popover 5 versi panjang: "Kabari warga lewat media sosial; sistem tidak mengirim pesan ke akun itu.").
- **Hasil yang terlihat:** tiket latihan dengan "Sumber laporan: Instagram" dan "Tautan sumber".

---

## Anchor yang perlu ditambah

Semua berkas di `sigap/resources/js/`. Baris menunjuk elemen yang diberi atribut.

| `data-tour` | File:baris | Catatan |
|---|---|---|
| `tiket.tabs` | pages/admin/tiket.tsx:195 | `<nav aria-label="Tampilan tiket">` |
| `tiket.tab-<kunci>` | pages/admin/tiket.tsx:200 | Pada `<Link>` tab, nilai `` `tiket.tab-${t.key.replace(/_/g, '-')}` ``: `tab-perlu-diterima`, `tab-aktif`, `tab-ews`, `tab-belum-disposisi`, `tab-dikembalikan`, `tab-belum`, `tab-tinjau`, `tab-selesai`, `tab-semua` |
| `tiket.input-manual` | pages/admin/tiket.tsx:187 | Tombol "Input manual" |
| `tiket.chips` | pages/admin/tiket.tsx:231 | Wadah chip "Disaring:" |
| `tiket.tabel` | pages/admin/tiket.tsx:252 | Perlu prop `tourId` di `DataTable` (components/sigap/data-table.tsx) yang diteruskan ke wadah terluar |
| `tiket.kolom-tiket` | pages/admin/tiket.tsx:90 | Pada `<Link>` sel; atau `DataTable` menambah `data-tour` per kolom dari `meta.tour` |
| `tiket.kolom-tenggat` | pages/admin/tiket.tsx:118 | Lewat `meta.tour` pada header kolom |
| `tiket.kolom-petugas` | pages/admin/tiket.tsx:147 | Lewat `meta.tour` |
| `tiket.kartu` | components/sigap/data-table.tsx:293 | Kartu ponsel pertama (render kartu mobile) |
| `tiket-detail.ringkasan` | pages/admin/tiket-detail.tsx:172 | `<dl>` ringkasan |
| `tiket-detail.tinjau` | pages/admin/tiket-detail.tsx:754 | `<section role="status">` TinjauBanner |
| `tiket-detail.tandai-ditinjau` | pages/admin/tiket-detail.tsx:770 | Tombol "Tandai sudah ditinjau" |
| `tiket-detail.catatan-tinjau` | pages/admin/tiket-detail.tsx:780 | Textarea catatan tinjau |
| `tiket-detail.laporan` | pages/admin/tiket-detail.tsx:211 | Komponen `Panel` (:895) perlu prop `tour` yang dipasang di `<section>` |
| `tiket-detail.tanggapan` | pages/admin/tiket-detail.tsx:250 | Lewat prop `tour` Panel |
| `tiket-detail.jenis-tanggapan` | pages/admin/tiket-detail.tsx:288 | `role="group"` |
| `tiket-detail.isi-tanggapan` | pages/admin/tiket-detail.tsx:318 | Textarea |
| `tiket-detail.kirim-tanggapan` | pages/admin/tiket-detail.tsx:335 | Tombol kirim |
| `tiket-detail.riwayat` | pages/admin/tiket-detail.tsx:342 | Lewat prop `tour` Panel |
| `tiket-detail.survei` | pages/admin/tiket-detail.tsx:804 dan :814 | Kedua varian `Panel` survei |
| `tiket-detail.disposisi` | pages/admin/tiket-detail.tsx:524 | Lewat prop `tour` Panel |
| `tiket-detail.disposisi-terima` | pages/admin/tiket-detail.tsx:549 | Tombol "Terima" |
| `tiket-detail.disposisi-kembalikan` | pages/admin/tiket-detail.tsx:559 | Tombol "Kembalikan" (pembuka form) |
| `tiket-detail.disposisi-alihkan` | pages/admin/tiket-detail.tsx:566 | Tombol "Alihkan" |
| `tiket-detail.disposisi-tarik` | pages/admin/tiket-detail.tsx:569 | Tombol "Tarik" |
| `tiket-detail.disposisi-dikembalikan` | pages/admin/tiket-detail.tsx:578 | Kotak kuning "Dikembalikan ..." |
| `tiket-detail.alasan-kembali` | pages/admin/tiket-detail.tsx:600 | Textarea alasan |
| `tiket-detail.kirim-kembali` | pages/admin/tiket-detail.tsx:618 | Tombol submit "Kembalikan" |
| `tiket-detail.alasan-tarik` | pages/admin/tiket-detail.tsx:631 | Textarea alasan tarik |
| `tiket-detail.kirim-tarik` | pages/admin/tiket-detail.tsx:637 | Tombol "Tarik disposisi" |
| `tiket-detail.disposisi-unit` | pages/admin/tiket-detail.tsx:657 | Select unit (pasang di `SelectTrigger`) |
| `tiket-detail.disposisi-tenggat` | pages/admin/tiket-detail.tsx:676 | Input tenggat |
| `tiket-detail.disposisi-instruksi` | pages/admin/tiket-detail.tsx:698 | Textarea instruksi |
| `tiket-detail.disposisi-kirim` | pages/admin/tiket-detail.tsx:712 | Tombol "Disposisikan"/"Alihkan" |
| `tiket-detail.riwayat-disposisi` | pages/admin/tiket-detail.tsx:722 | `<details>` |
| `tiket-detail.tindak-lanjut` | pages/admin/tiket-detail.tsx:377 | Lewat prop `tour` Panel |
| `tiket-detail.status-baru` | pages/admin/tiket-detail.tsx:391 | `SelectTrigger` "Status Baru" |
| `tiket-detail.catatan-status` | pages/admin/tiket-detail.tsx:410 | Textarea catatan status |
| `tiket-detail.simpan-status` | pages/admin/tiket-detail.tsx:422 | Tombol "Simpan Status" |
| `tiket-detail.pelapor` | pages/admin/tiket-detail.tsx:429 | Lewat prop `tour` Panel |
| `tiket-detail.kode-akses` | pages/admin/tiket-detail.tsx:438 | `Item` "Kode akses lacak" (perlu prop `tour` di `Item`, :920) |
| `input-manual.prefill` | pages/admin/input-manual.tsx:128 | Spanduk prefill |
| `input-manual.sumber` | pages/admin/input-manual.tsx:139 | `Step` (:385) perlu prop `tour` |
| `input-manual.pelapor` | pages/admin/input-manual.tsx:175 | Lewat prop `tour` Step |
| `input-manual.telepon` | pages/admin/input-manual.tsx:193 | `Field` (:402) perlu prop `tour` |
| `input-manual.tautan` | pages/admin/input-manual.tsx:197 | Lewat prop `tour` Field |
| `input-manual.laporan` | pages/admin/input-manual.tsx:209 | Lewat prop `tour` Step |
| `input-manual.provinsi` | pages/admin/input-manual.tsx:226 | Lewat prop `tour` Field |
| `input-manual.kategori` | pages/admin/input-manual.tsx:248 | Lewat prop `tour` Field |
| `input-manual.dampak` | pages/admin/input-manual.tsx:264 | `<fieldset>` |
| `input-manual.lampiran` | pages/admin/input-manual.tsx:302 | Wadah lampiran |
| `input-manual.kelengkapan` | pages/admin/input-manual.tsx:331 | `<aside>` |
| `input-manual.terbitkan` | pages/admin/input-manual.tsx:368 | Tombol "Terbitkan tiket" |
| `tiket-internal.statistik` | pages/admin/internal.tsx:146 | Grid kartu statistik |
| `tiket-internal.lewat-sla` | pages/admin/internal.tsx:148 | `AdminStat` perlu meneruskan prop `data-tour` (layouts/admin-layout.tsx) |
| `tiket-internal.tabel` | pages/admin/internal.tsx:172 | Lewat prop `tourId` DataTable |
| `tiket-internal.kolom-tiket` | pages/admin/internal.tsx:55 | `<Link>` sel nomor |
| `tiket-internal.kolom-pegawai` | pages/admin/internal.tsx:67 | Lewat `meta.tour` |
| `tiket-internal.catatan` | pages/admin/internal.tsx:192 | Paragraf catatan kaki |

Komponen bersama yang perlu diubah sekali agar anchor di atas bisa dipasang: `Panel`, `Item` (tiket-detail.tsx:895, :920), `Step`, `Field` (input-manual.tsx:385, :402), `DataTable` (prop `tourId` + `meta.tour` per kolom + penanda kartu ponsel), `AdminStat`.

---

## Temuan

1. **Alasan penolakan tidak sampai ke pelapor bila hanya ditulis di catatan status.** Placeholder catatan "Jelaskan alasan penolakan" (`tiket-detail.tsx:416`) mengarahkan petugas menulis alasan di catatan status, padahal catatan status tidak pernah dikirim ke pelapor (`TicketService.php:160-161`, `ReporterNotifier.php:19-21`, `TicketResource.php:54-58`). Surel "Ditolak" justru menyuruh pelapor "Lihat tanggapan petugas di halaman lacak tiket" (`ReporterNotifier.php:43`). Bila petugas tidak mengirim "Balas ke pelapor", pelapor tidak mendapat alasan apa pun.
2. **Catatan status yang disebut internal ikut dikirim di notifikasi admin.** `broadcastTicket($ticket, 'status', $note)` (`TicketService.php:159`) menaruh catatan di `body` notifikasi lonceng dan surel ke semua admin berwenang. Isinya tidak sampai ke pelapor, tetapi tersebar lewat surel ke banyak admin; tur F-TIKET-03 langkah 5 sudah menyebutkannya.
3. **Kalimat gerbang tanpa tombol.** `perlu_terima` (`AdminController.php:213-214`) tidak memeriksa tingkat Kelola, sedangkan `boleh_terima` butuh Kelola (`TicketPolicy.php:72`). Petugas unit dengan `tiket` Lihat melihat "Terima disposisi di atas dulu..." tetapi tidak ada tombol "Terima".
4. **Petugas unit kehilangan hak setelah tiket ditutup.** Saat "Selesai"/"Ditolak", disposisi ditutup (`DispositionService::closeActive`), sedangkan `TicketPolicy::update` untuk cakupan unit mensyaratkan disposisi aktif yang diterima (`TicketPolicy.php:56-57`). Akibatnya petugas unit tidak bisa membuka kembali, membalas, atau menandai tinjau ulang pada tiket unitnya, padahal tiket tetap terlihat dan notifikasi `tinjau_ulang` tetap dikirim kepadanya (`recipientsFor` memakai `unit_id`). Pesan yang tampil, "Menanggapi dan mengubah status butuh akses Kelola dari Super Admin." (`tiket-detail.tsx:382`), menyesatkan. Setelah dibuka kembali oleh pemilah, panel menampilkan "Belum didisposisikan ke unit kerja." walau ringkasan Petugas masih menyebut unit lama.
5. **Alihkan dan Tarik tidak melepas Petugas.** `dispose` (pengalihan) dan `withdraw` tidak mengosongkan `assignee_id` (`DispositionService.php:56`, :200), berbeda dengan `giveBack` (:147-149). Petugas unit lama tetap tercatat sebagai "Petugas" padahal mungkin tidak bisa lagi membuka tiketnya, dan tiket tidak muncul di tab "Belum ditugaskan".
6. **Beberapa langkah disposisi tanpa pemberitahuan.** Terima, Tarik, dan unit lama saat Alihkan tidak menerima notifikasi apa pun. Unit lama bisa terus menunggu tiket yang sudah dipindah.
7. **Super Admin melihat tombol dua peran.** `respondDisposition` selalu true untuk Super Admin (`TicketPolicy.php:66-68`), sehingga ia melihat "Terima"/"Kembalikan" sekaligus "Alihkan"/"Tarik" (`tiket-detail.tsx:546-573`). Menekan "Terima" membuat Super Admin menjadi Petugas tiket. Komentar kode juga belum konsisten: `DispositionController.php:17` dan `tiket-detail.tsx:462` menyebut "Super Admin saja", padahal fitur `disposisi` Kelola bisa diberikan ke admin lain.
8. **Pemilah yang mengubah status sebelum disposisi menjadi Petugas sementara.** Karena aturan `TicketService.php:135-137`, verifikasi sebelum disposisi menjadikan pemilah Petugas sampai unit menerima. Tidak salah, tetapi perlu dijelaskan di tur (L-TIKET-01) agar tidak membingungkan.
9. **Riwayat awal Input Manual keliru.** Tiket non-internal selalu mendapat catatan "Tiket dibuat oleh pelapor." (`TicketService.php:372`), padahal pada Input Manual pelakunya admin penginput (`actor_id`). Riwayat di detail menjadi "Menunggu · Tiket dibuat oleh pelapor. · <nama petugas>".
10. **Pelapor Input Manual tidak mendapat surel apa pun.** Formulir Input Manual tidak punya isian surel (`input-manual.tsx:175-207`, `StoreInputManualRequest.php:38-58`), sehingga surel tiket diterima, status, tanggapan, dan survei tidak terkirim (kecuali tiket dari chat yang tertaut akun warga). Petunjuk telepon "Untuk mengabari perkembangan tiket" bisa disalahpahami sebagai pemberitahuan otomatis, padahal WhatsApp tidak punya driver (`NotificationService.php:27`). Pelapor juga tidak tahu kode akses lacak kecuali disampaikan petugas.
11. **Setelah Input Manual biasa, pengguna dibawa ke Matriks, bukan ke tiket.** `storeManual` mengarahkan ke `admin.matriks` (`AdminController.php:425-427`). Admin tanpa fitur Matriks diarahkan lagi ke halaman pertamanya (`AdminController.php:82-87`) sehingga pesan sukses berisi nomor tiket kemungkinan hilang pada pengalihan kedua. Petugas harus mencari tiket baru untuk menyalin kode akses.
12. **Tombol "Semua tiket" di detail tiket internal salah tujuan.** Tombol selalu ke `/admin/tiket` (`tiket-detail.tsx:165`), padahal tiket internal hanya ada di `/admin/tiket-internal`.
13. **Komentar Tiket Internal usang.** `AdminController.php:320` menulis "super admin saja (A-05)", padahal aksesnya mengikuti fitur `tiket_internal` (`TicketPolicy::viewInternal`). Formulir internal pegawai `/pengaduan/internal` juga terbuka tanpa masuk akun (`routes/web.php:65-66`), hanya dibatasi throttle; perlu dipastikan memang disengaja.
14. **Tombol "Terbitkan tiket" Input Manual tidak menahan isian kurang.** Rel Kelengkapan menghitung isian kosong, tetapi tombol tetap aktif (`input-manual.tsx:368`); kesalahan baru diketahui dari validasi server. Tidak salah, tetapi T-INPUT-01 diperlukan.
15. **Tenggat disposisi tidak terkait SLA dan tidak dipantau.** `due_at` disposisi hanya ditampilkan; tidak ada antrean, peringatan, atau tab untuk disposisi yang lewat tenggat unit. EWS hanya memakai `sla_due_at` tiket.
16. **Identitas pelapor anonim/rahasia terlihat penuh di panel admin.** Hanya NIK yang disamarkan; nama, telepon, dan surel tampil apa adanya untuk semua admin dengan `tiket` Lihat (`AdminController.php:1400-1410`). Sesuai kebutuhan kerja, tetapi tur perlu mengingatkan, dan "Kode akses lacak" juga terlihat oleh semua admin dengan akses Lihat.
17. **Belum ada mode latihan di kode.** Tidak ada penanda data latihan pada model atau layanan. Setiap titik E1-E8 di bagian 6 perlu saklar sesuai rancangan `09-arsitektur-teknis.md`; perintah `app/Console/Commands/DataContohCommand.php` bisa menjadi acuan pembuatan data contoh (sudah membuat tiket dengan tinjau ulang, :111), tetapi data contohnya ikut terhitung statistik.
