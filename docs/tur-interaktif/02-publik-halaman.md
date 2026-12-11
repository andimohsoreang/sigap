# 02 · Halaman publik: Beranda, Formulir Pengaduan, Lacak, Survei, Katalog, Peta

Bagian plan tur interaktif untuk pengunjung **tanpa login (tamu)** dan **warga** di halaman publik Contact Center Kementerian Transmigrasi. Semua isi diambil dari kode di `sigap/` (rujukan `file:baris` relatif terhadap `sigap/`). Format, kode, dan nada mengikuti `00-aturan-penulisan.md`.

Cakupan:

| Halaman | Rute | Berkas halaman | Server |
|---|---|---|---|
| Beranda | `/` | `resources/js/pages/public/beranda-transi.tsx` | `PublicController::home` (`app/Http/Controllers/Web/PublicController.php:38`) |
| Formulir Pengaduan | `/pengaduan/baru` (GET/POST) | `resources/js/pages/public/formulir-pengaduan.tsx` | `PengaduanFormController::create/store` (`app/Http/Controllers/Web/PengaduanFormController.php:23,30`), `StorePengaduanRequest`, `TicketService::create` |
| Lacak Tiket | `/lacak`, `/lacak/{no}` | `resources/js/pages/public/lacak.tsx` | `PublicController::track` (`PublicController.php:107`), `TicketService::findForPublicLookup` (`app/Services/TicketService.php:183`) |
| Survei Kepuasan | `/lacak/{no}/survei` (GET), `/lacak/survei` (POST) | `resources/js/pages/public/survei.tsx` | `PublicController::survey/storeSurvey` (`PublicController.php:145,178`), `SurveyService`, `app/Support/SurveyQuestionnaire.php` |
| Katalog Pengaduan | `/katalog` | `resources/js/pages/public/katalog.tsx` | `PublicController::catalog` |
| Peta Wilayah | `/peta` | `resources/js/pages/public/peta.tsx` | `PublicController::map` |
| Pedoman, Syarat, Privasi, Tentang Kami | `/pedoman-layanan`, `/syarat-ketentuan`, `/kebijakan-privasi`, `/tentang-kami` | `pedoman-layanan.tsx`, `syarat-ketentuan.tsx`, `kebijakan-privasi.tsx`, `tentang-kami.tsx` | halaman statis |

Halaman `/panduan` dan `/chat` tidak dibahas di sini (chat ada di bagian lain). Halaman `/panduan` sudah tidak dipakai sebagai sumber.

---

## 1. Fakta dari kode yang dipakai tur

### 1.1 Bingkai halaman publik

- **Header** `components/sigap/transi-header.tsx`
  - Menu utama (layar `lg` ke atas) `transi-header.tsx:74`: "Beranda", "Lacak Tiket", "Katalog Pengaduan", "Peta Wilayah", "Panduan" (`:12-18`). Menu aktif diberi garis emas pendek.
  - Tombol tema bulan/matahari `ThemeToggle` (`:94`), hanya tampil mulai layar `sm`. Label aksesibel "Mode gelap", judul "Ganti ke mode gelap"/"Ganti ke mode terang" (`accessibility.tsx:31-33`).
  - Tombol "Chat TARA" (`:95-101`), hanya layar `lg`.
  - Tombol akun (`:102-107`): "Masuk" untuk tamu, "Portal Saya" untuk warga, "Panel Admin" untuk admin (`:44-46`).
  - Tombol menu ponsel (`:108-117`), label "Buka menu"/"Tutup menu", mengendalikan `#menu-ponsel` (`:121-152`). Isi menu ponsel: lima tautan menu, baris "Mode gelap" (`ThemeMenuRow`), baris "Aksesibilitas" (`AccessibilityMenuRow`, memanggil `openAccessibilityMenu()`), dan tombol "Chat dengan TARA".
- **Widget aksesibilitas** `components/sigap/accessibility.tsx`
  - Tombol melayang (`:166-188`): di ponsel bulat di kiri bawah, di layar lebar berupa tab di tepi kiri (sekitar 38% dari atas). Lencana emas menunjukkan jumlah pengaturan aktif. Di halaman `/chat` versi ponsel tombol disembunyikan; dibuka lewat menu (`:128`, `:176`).
  - `openAccessibilityMenu()` (`:79`) mengirim event `cc-open-a11y`; panel mendengarkan event itu (`:134-138`). Tur dapat memakai fungsi ini untuk membuka panel tanpa klik.
  - Panel "Aksesibilitas" (`:191-320`): "Ukuran teks" (A, A+, A++ = normal, 115%, 130%), "Tema" ("Terang", "Gelap", "Ikuti sistem"), enam sakelar: "Kontras tinggi", "Sorot tautan & tombol", "Huruf mudah dibaca", "Hentikan animasi", "Penanda fokus tebal", "Mode abu-abu" (`:99-106`), dan tombol "Atur ulang semua" (`:309-318`). Panel tertutup dengan Escape atau klik di luar.
  - Pengaturan disimpan di `localStorage` kunci `cc-theme` dan `cc-a11y` (`lib/preferences.ts:23-24`), tanpa akun.
- **Tombol TARA melayang** `TaraLauncher` (`components/sigap/tara-shell.tsx:77-96`): wajah TARA di kanan bawah, label "Chat dengan TARA", ditambah gelembung "Ada yang bisa dibantu?" (mulai layar `sm`). Membuka `/chat` lewat `goToChat`.
- **Footer** `TaraFooter` (`tara-shell.tsx:98-165`): kolom "Layanan" ("Chat TARA", "Lacak Tiket", "Katalog Pengaduan", "Portal Warga") dan "Informasi & Kebijakan" ("Panduan Layanan", "Pedoman Layanan", "Syarat dan Ketentuan", "Kebijakan Privasi", "Tentang Kami").
- **Pesan flash** `FlashNotice` (`tara-form.tsx:277-290`) tampil di atas konten (`tara-shell.tsx:306`, beranda `beranda-transi.tsx:248`), `role="status"` untuk sukses dan `role="alert"` untuk galat.
- Tautan lompat "Langsung ke konten utama" (`tara-shell.tsx:236-241`, `beranda-transi.tsx:239-244`).

### 1.2 Beranda (`/`)

Urutan bagian (`beranda-transi.tsx:247-258`):

1. **Hero** (`:268-339`): lencana "Contact Center Kementerian Transmigrasi · Online 24 jam" (bila asisten aktif), judul "Semua urusan transmigrasi, cukup mulai dari chat.", tombol "Mulai chat dengan TARA" (`:299-305`) dan "Lacak tiket" (`:306-311`), tiga poin: "Jawaban dari sumber resmi", "Petugas Sen–Jum 08.00–16.00 WIB", "Data pribadi dilindungi".
2. **Kotak tanya** `JustType` (`:403-506`): judul "Cukup ketik seperti bicara dengan petugas.", kolom ketik (`#tanya-transi`), tombol kirim berlabel "Tanya TARA", dan empat contoh pertanyaan ("Sertifikat lahan saya belum keluar", "Cek tiket TKT-261012-7KQ4MZ", "Cara daftar transmigrasi", "Saya lupa kata sandi", `:54-59`). Mengirim membuka `/chat` dengan pertanyaan terisi.
3. **Satu percakapan** `Journey` (`:524`): empat langkah dari chat sampai akun.
4. **Program 5T** `components/sigap/program-5t.tsx:103`: lima kartu (Trans Tuntas, Transmigrasi Lokal, Transmigrasi Patriot, Trans Karya Nusantara, Trans Gotong Royong). Kartu membuka dialog berisi penjelasan, tombol "Tanya TARA" (membuka chat dengan pertanyaan "Jelaskan program ...", `:209-213`), tautan "Situs resmi", dan panah sebelumnya/berikutnya.
5. **Maklumat Pelayanan** `components/sigap/maklumat-pelayanan.tsx:98`: gambar naskah maklumat yang bisa diperbesar ("Lihat ukuran penuh", `:101-121`), judul "Maklumat Pelayanan dan Penilaian", tiga poin penilaian (`:19-35`), dan **kotak IKM baru** `HasilIkm` (`:49-92`): "Indeks Kepuasan Masyarakat {tahun}", nilai dua desimal, "Mutu {huruf}, {keterangan}", "Dari {n} responden, skala 0 sampai 100.", baris tahun lalu bila ada. Bila belum ada survei: "Belum ada survei yang masuk tahun ini." Data dari `SurveyQuestionnaire::publicSummary()` (`app/Support/SurveyQuestionnaire.php:201`): hanya survei versi 3 pada tiket non-internal, tahun berjalan dan tahun lalu.
6. **Kepercayaan** `Trust` (`:604`): "TARA menjawab cepat. Petugas memastikan tuntas."
7. **Berita** (`:670-820`): dimuat tertunda (`Inertia::defer`), tombol "Berita sebelumnya"/"Berita berikutnya".
8. **Kanal pengaduan resmi** `components/sigap/kanal-resmi.tsx:151`: judul "Sampaikan aduan lewat kanal pilihan Anda", penghitung "{n} kanal resmi selain chat", kartu: Social Media ("Lihat akun", membuka dialog), Kantor ("Lihat alamat", membuka direktori kantor), SP4N-LAPOR! ("Buka LAPOR!"), Whistleblowing KPK ("Buka KWS KPK"), Pengaduan internal pegawai ("Ajukan aduan"). Kartu tampil hanya bila kanal aktif di pengaturan (`kanal-resmi.tsx:85-93`, `:113-146`).
9. **FAQ** (`:821-950`): "Yang sering ditanyakan warga", enam pertanyaan, tautan ke `/pedoman-layanan` (`:942`).

Catatan penting: **beranda dan katalog tidak menautkan ke `/pengaduan/baru`**. Formulir publik hanya bisa dicapai dari tombol "Form Pengaduan Masyarakat" di halaman chat (`pages/public/chat.tsx:134`), dari Portal Warga (`pages/warga/portal.tsx:85,160`), dari formulir internal (`formulir-internal.tsx:105`), atau dengan mengetik alamatnya. Lihat Temuan.

### 1.3 Formulir Pengaduan (`/pengaduan/baru`)

Halaman: judul "Silakan lengkapi formulir aduan", eyebrow "Pengaduan Masyarakat", jejak "Beranda › Katalog Pengaduan › Formulir Pengaduan" (`formulir-pengaduan.tsx:149-160`). Tanpa login.

| Bagian | Isian (label di layar) | Aturan klien | Aturan server (`app/Http/Requests/StorePengaduanRequest.php`) |
|---|---|---|---|
| 1 "Data pelapor" | "NIK (KTP)" wajib, petunjuk "16 digit angka sesuai KTP." (`:168`) | hanya angka, maks 16 | `required`, `digits:16`; pesan "NIK wajib diisi." / "NIK harus 16 digit angka." (`:50`, `:75-77`) |
| | "Nama Lengkap" wajib (`:182`) | maks 150 | `required`, `max:150`; "Nama lengkap wajib diisi." |
| | "Email" opsional, "Untuk menerima nomor tiket dan kabar perkembangan." (`:194`) | type email | `nullable|email|max:150` |
| | "No. Telepon / WA" opsional, "Petugas dapat menghubungi Anda bila perlu." (`:207`) | maks 30 | `nullable|string|max:30` |
| 2 "Isi laporan" | "Judul Laporan" wajib (`:231`) | maks 255 | `required|max:255`; "Judul laporan wajib diisi." |
| | "Uraian Laporan" wajib, penghitung "Minimal 10 karakter · n karakter" (`:243-260`) | | `required|min:10`; "Uraian aduan minimal 10 karakter." |
| | "Kategori" opsional, "Kosongkan bila ragu; petugas akan menyesuaikan." (`:262-280`) | daftar kategori aktif | `nullable|exists:categories,id` |
| | "Tingkat Dampak" wajib (`:281-300`) | petunjuk berganti sesuai pilihan (`:38-43`) | `required`, enum `rendah|sedang|tinggi|kritis`; "Tingkat dampak wajib dipilih." |
| 3 "Lokasi kejadian" | "Provinsi" wajib (`:306`) | dicek di klien: "Pilih provinsi asal pengaduan." (`:100-104`) | `nullable` + `in:Provinces::ALL`; "Pilih provinsi dari daftar." (tidak wajib di server, lihat Temuan) |
| | "Kabupaten / Kawasan / Desa" opsional (`:320`) | maks 150 | `nullable|max:150` |
| | "Titik Koordinat (GPS)" opsional, format "lintang,bujur" (`:333-364`) + tombol "Pakai lokasi saya" | `navigator.geolocation`, akurasi tinggi, batas 15 detik | `Coordinates::rule()` |
| 4 "Privasi & bukti" | "Privasi laporan": "Publik", "Anonim", "Rahasia" (`:45-49`, `:368-392`), bawaan "Publik" | | `nullable`, enum; kosong dianggap `publik` (`PengaduanFormController.php:39`) |
| | "Lampiran bukti (opsional)" "Pilih foto atau dokumen", "JPG, PNG, atau PDF · maks. 5 MB" (`:394-404`, `tara-form.tsx:181,232-237`) | ditolak di klien bila > 5 MB: "Ukuran berkas melebihi 5 MB. Pilih berkas yang lebih kecil." | `file|mimes:jpg,jpeg,png,pdf|max:5120` |
| Pernyataan | kotak centang "Saya menyatakan informasi ini benar dan menyetujui Syarat & Ketentuan serta Kebijakan Privasi Contact Center." (`:408-433`) | tombol "Kirim Pengaduan" nonaktif sampai dicentang, teks "Centang pernyataan di atas untuk mengirim." (`:438-441`) | **tidak divalidasi server** (lihat Temuan) |
| reCAPTCHA | catatan "Situs ini dilindungi oleh reCAPTCHA ..." (`recaptcha-notice.tsx`) | token v3 aksi `pengaduan` diambil saat kirim (`:106-112`) | `VerifiesRecaptcha` (`app/Http/Requests/Concerns/VerifiesRecaptcha.php:19-37`): dicek setelah isian lain lolos; gagal: "Verifikasi reCAPTCHA gagal. Silakan muat ulang halaman dan coba lagi." Tanpa kunci rahasia, hanya lingkungan local/testing yang dilewati (`RecaptchaService.php:35-56`) |

Galat tampil per isian dan di ringkasan galat `#ringkasan-galat` yang menerima fokus (`:110`, urutan `FIELD_ORDER` `:58-72`).

Panel samping (`:446-493`): "Setelah Anda mengirim" (tiga langkah: "Nomor tiket langsung terbit", "Petugas memverifikasi", "Anda menerima kabar"), kotak "Bingung mengisi?" dengan tombol "Tanya TARA", dan tautan "Pegawai Kementerian? Gunakan formulir internal".

**Tingkat dampak → prioritas dan SLA** (`app/Enums/TicketImpact.php`, `app/Services/SlaCalculator.php`):

| Pilihan | Teks petunjuk di formulir | Prioritas | Respons awal (`responseHours`) | Target selesai (`resolveDays`) |
|---|---|---|---|---|
| Rendah | "Ditanggapi paling lambat 5 hari, selesai 14 hari kerja." | Umum | 120 jam | 14 hari kerja |
| Sedang | sama dengan Rendah | Umum | 120 jam | 14 hari kerja |
| Tinggi | "Ditanggapi paling lambat 3×24 jam, selesai 7 hari kerja." | Prioritas | 72 jam | 7 hari kerja |
| Kritis | "Mengancam keselamatan: ditanggapi paling lambat 1×24 jam, selesai 3 hari kerja." | Darurat | 24 jam | 3 hari kerja |

Tenggat `sla_due_at` = waktu kirim + N hari kerja (Sabtu dan Minggu dilewati, libur nasional belum, `SlaCalculator.php:87-100`). Bila kategori punya `sla_days`, dipakai nilai yang lebih ketat (`SlaCalculator.php:39-48`, `TicketService.php:317-319,365`).

**Privasi: yang benar-benar berubah di kode**

| | Publik | Anonim | Rahasia |
|---|---|---|---|
| Nama pelapor di Lacak (publik) | disamarkan, mis. "B*** S***" (`TicketResource.php:49`, `Ticket::maskName`) | "Anonim" | tiket tidak tampil sama sekali bagi tamu |
| Judul, uraian, status, riwayat, tanggapan publik di Lacak | tampil bagi siapa saja yang tahu nomornya | tampil | hanya bagi warga pemilik yang login atau admin berwenang (`TicketService.php:201-205`) |
| NIK di Lacak | tidak pernah (`TicketResource.php:50`) | tidak pernah | tidak pernah |
| Lokasi bebas di Lacak | hanya pelapor pemilik akun dan admin; tamu hanya melihat provinsi (`TicketResource.php:43,73-78`) | sama | sama |
| Halaman survei | bisa dibuka | bisa dibuka | tamu dialihkan ke `/lacak` dengan "Tiket tidak ditemukan atau bukan tiket publik." (`PublicController.php:150-152`) |
| Peta Wilayah | dihitung (agregat per provinsi) | dihitung | **tetap dihitung**; peta hanya angka, tanpa koordinat atau lokasi bebas (`PublicController.php:83-100`) |
| IKM beranda | dihitung | dihitung | dihitung |
| Tampilan admin | identitas lengkap, label "Visibilitas" (`TicketAdminDetailResource.php:29-38`, `pages/admin/tiket-detail.tsx:436`) | identitas lengkap | identitas lengkap bagi semua admin dengan akses tiket itu |
| Surel ke pelapor | dikirim bila ada alamat | dikirim | dikirim |

**Setelah "Kirim Pengaduan"** (`PengaduanFormController::store`, `TicketService::create`):

1. Validasi (termasuk reCAPTCHA). Batas laju `throttle:pengaduan`: 10 kiriman per 10 menit per IP (`AppServiceProvider.php:66`).
2. Lampiran disimpan lebih dulu; bila penyimpanan tiket gagal, berkas dihapus lagi (`TicketService.php:52-70`).
3. Nomor tiket `TKT-YYMMDD-XXXXXX` (tanggal WIB + 6 karakter acak dari alfabet tanpa 0/O/1/I/L), dicoba ulang bila bentrok (`TicketService.php:387-424`).
4. Tiket tersimpan: status `baru` (label "Menunggu"), prioritas dan `sla_due_at` dari dampak, provinsi, koordinat, `visibility`, NIK terenkripsi + hash (`Ticket.php:131-135`), `reporter_id` diisi bila yang mengirim adalah warga yang login (`StorePengaduanRequest.php:31-34`). Kode akses 8 karakter `lookup_token` dibuat otomatis (`Ticket.php:126-130`).
5. Riwayat awal "Tiket dibuat oleh pelapor." (`TicketService.php:372-378`).
6. Real-time dan notifikasi admin: event `TicketChanged` + notifikasi lonceng ke admin aktif yang punya fitur Tiket dan cakupan unitnya mencakup tiket (`TicketService.php:269-298`, `NotificationService.php:75-91`). Kegagalan tidak membatalkan tiket.
7. Surel ke pelapor `ReporterNotifier::ticketCreated` (`app/Services/ReporterNotifier.php:25-33`): subjek "[Contact Center] Tiket {no} diterima", berisi nomor, judul, status, **"Kode akses"**, "Target selesai", tombol "Lacak tiket". Dikirim ke surel akun warga yang terverifikasi, atau surel di formulir; tanpa surel tidak ada yang dikirim. Kegagalan SMTP hanya dicatat di log.
8. Dialihkan ke `/lacak/{no}` dengan flash "Tiket {no} berhasil dibuat. Simpan nomor ini untuk melacak status." (`PengaduanFormController.php:55-57`).

### 1.4 Lacak Tiket (`/lacak`, `/lacak/{no}`)

- Hero berisi kolom "Nomor tiket" (placeholder "TKT-YYMMDD-XXXXXX") dan tombol "Cari" (`lacak.tsx:87-109`). Petunjuk awal: "Masukkan nomor tiket lalu tekan Cari untuk melihat status laporan Anda."
- Format diterima (`Ticket.php:28,35`, `lib/sigap.ts:64-81`): baru `TKT-YYMMDD-XXXXXX`, lama `TKT-<1–10 digit>`. Huruf kecil dinormalisasi. Format salah: "Format nomor tiket tidak dikenali. Contoh: TKT-261012-7KQ4MZ (atau format lama TKT-123)."
- **Nomor format lama**: kolom "Kode akses" muncul otomatis saat yang diketik cocok pola lama (`lacak.tsx:110-129`), placeholder "8 karakter, mis. 7KQ4MZ2P", petunjuk "Nomor format lama memerlukan kode akses. Lihat di portal warga (jika laporan dibuat dengan akun) atau minta ke petugas." Tanpa kode: "Nomor tiket format lama memerlukan kode akses. Kode tersedia di portal warga atau dapat diminta ke petugas." Kode dikirim sebagai `?kode=` dan dicocokkan constant-time, tidak peka huruf besar/kecil (`Ticket.php:195-200`). Pemilik akun dan admin berwenang tidak perlu kode. Kode salah hasilnya sama dengan "tidak ditemukan" (anti-enumerasi, `TicketService.php:207-211`). Kode akses juga dibuat untuk nomor baru, tetapi tidak diminta.
- Batas laju `throttle:lookup`: 30 per menit per IP (`AppServiceProvider.php:83`).
- **Tidak ditemukan** (`lacak.tsx:158-197`): lencana "Tidak ditemukan", judul "Tiket Tidak Ditemukan", teks "Nomor ... tidak ditemukan atau merupakan tiket internal yang tidak dapat diakses publik.", tambahan untuk nomor lama "Untuk nomor format lama, pastikan kode akses yang Anda masukkan benar.", tombol "Tanya TARA" dan "Periksa ulang nomor". Tiket internal, tiket Rahasia (bagi tamu), dan kode akses salah semuanya berakhir di sini.
- **Kartu status** `StatusCard` (`lacak.tsx:225-336`): "Status Laporan Anda", "#{nomor}", pil status; tahapan "Menunggu → Diverifikasi → Diproses → Selesai" (`STEPS :46`), bila ditolak langkah terakhir menjadi "Ditolak" bertanda silang; judul dan uraian; data "Kategori", "Wilayah", "Diajukan", "Tenggat SLA", "Pelapor" (tersamar/"Anonim"), "Ditangani oleh" (nama Unit Kerja, bukan nama petugas).
- **Tombol survei** (`lacak.tsx:311-333`), hanya bila status `selesai`: teks "Laporan Anda sudah selesai ditangani." / "Bantu kami menilai mutu layanan kami." lalu salah satu:
  - "Survei sudah Anda kirim" (centang hijau) bila `sudah_disurvei`;
  - "Masuk untuk mengisi survei" bila tiket milik akun warga dan yang melihat bukan pemiliknya (`boleh_survei === false`, `SurveyService::canFill` `:34-37`);
  - "Isi Survei Kepuasan" selain itu. Tautan membawa `?kode=` bila ada.
- **Riwayat Penanganan** `History` (`lacak.tsx:339-386`): status dan tanggapan publik petugas digabung, terbaru di atas. Status memakai label ("Menunggu", "Diverifikasi", ...); tanggapan berjudul "Tanggapan Petugas Contact Center" atau "Tanggapan Pelapor" (`TicketResource.php:80-86`). Catatan internal dan catatan perubahan status tidak tampil.
- Kartu "Ada pertanyaan soal tiket ini?" + "Tanya TARA" (`lacak.tsx:204-216`).

Surel yang terkait (bukan dari halaman lacak, tetapi menjelaskan riwayat yang dibaca warga): perubahan status (`ReporterNotifier::statusChanged`, `:35-54`), tanggapan publik (`:75-88`). Status Selesai menyertakan tombol "Isi survei kepuasan". Satu kali pengingat survei dikirim oleh perintah terjadwal `SurveyReminderCommand` (`ReporterNotifier.php:57-67`).

### 1.5 Survei Kepuasan (`/lacak/{no}/survei`)

Pintu masuk (`PublicController::survey`, `:145-175`; `survei.tsx:90-110`):

| Kondisi | Yang tampil |
|---|---|
| Tiket tidak ditemukan / internal / Rahasia bagi tamu / nomor lama tanpa kode benar | dialihkan ke `/lacak`, flash galat "Tiket tidak ditemukan atau bukan tiket publik." |
| Status belum `selesai` | kartu "Survei belum dibuka": "Survei kepuasan dibuka setelah pengaduan Anda dinyatakan selesai. ..." + "Kembali ke Lacak Tiket" |
| Sudah ada survei | "Survei sudah Anda kirim": "... Satu tiket hanya dapat dinilai satu kali." |
| Tiket milik akun warga, yang membuka bukan pemiliknya | "Masuk untuk mengisi survei" + tombol "Masuk dengan NIK" ke `/masuk`; URL survei disimpan di `url.intended` sehingga pengguna kembali ke sini setelah masuk (`PublicController.php:155-157`) |
| Selain itu | formulir survei |

Panel samping: "Pengaduan yang dinilai" (Nomor tiket, Judul, Kategori, Unit penanggung jawab, Tanggal masuk, Tanggal selesai) dan catatan "Pengisian kurang dari 2 menit. ..." (`survei.tsx:113-134`).

Isi formulir (`SurveyQuestionnaire.php`, `survei.tsx:200-337`):

- **Bagian 1 "Penilaian penanganan pengaduan"**: 9 unsur SKM Permenpan RB 14/2017, skala 1–4, wajib semua (`SurveyQuestionnaire.php:26-81`):

| No | Kode | Unsur | Pilihan (1 → 4) |
|---|---|---|---|
| 1 | U1 | Persyaratan | Tidak sesuai, Kurang sesuai, Sesuai, Sangat sesuai |
| 2 | U2 | Sistem, mekanisme, dan prosedur | Tidak mudah ... Sangat mudah |
| 3 | U3 | Waktu penyelesaian | Tidak cepat ... Sangat cepat |
| 4 | U4 | Biaya/tarif | Sangat mahal, Cukup mahal, Murah, Gratis |
| 5 | U5 | Produk spesifikasi jenis pelayanan | Tidak sesuai ... Sangat sesuai |
| 6 | U6 | Kompetensi pelaksana | Tidak kompeten ... Sangat kompeten |
| 7 | U7 | Perilaku pelaksana | Tidak sopan dan ramah ... Sangat sopan dan ramah |
| 8 | U8 | Penanganan pengaduan, saran, dan masukan | Tidak ada, Ada tetapi tidak berfungsi, Berfungsi kurang maksimal, Dikelola dengan baik |
| 9 | U9 | Sarana dan prasarana | Buruk, Cukup, Baik, Sangat baik |

- **Bagian 2 "Penilaian keseluruhan"**: 10. kepuasan keseluruhan (Sangat tidak puas ... Sangat puas), 11. "Apakah masalah Anda benar-benar teratasi?" ("Belum teratasi", "Sebagian teratasi", "Teratasi sepenuhnya"), 12. kemungkinan memakai lagi. Semua wajib (`StoreSurveyRequest.php:55-57`).
- **Kotak "Ajukan tinjau ulang pengaduan"** muncul hanya bila jawaban 11 "Belum teratasi" atau "Sebagian teratasi" (`survei.tsx:249-274`). Teks: "Tiket akan ditandai untuk ditinjau kembali oleh petugas penanggung jawab. Anda menerima kabar lewat surel bila pengaduan dibuka kembali." Bila jawaban 11 diganti ke "Teratasi sepenuhnya", nilai centang diabaikan saat kirim (`survei.tsx:188`).
- **Bagian 3 "Masukan terbuka"** (opsional, maks 1000 karakter): 13 "Apa yang sudah baik ...", 14 "Apa yang perlu kami perbaiki?".
- **Bagian 4 "Tentang Anda"** (opsional): "Jenis kelamin", "Kelompok usia", "Pendidikan terakhir", "Pekerjaan" (`SurveyQuestionnaire.php:130-156`).
- reCAPTCHA aksi `survei`, tombol "Kirim Penilaian". Batas laju `lookup` dan `pengaduan` (`routes/web.php:58`).

Yang terjadi saat kirim (`SurveyService::submit`, `app/Services/SurveyService.php:45-105`):

1. Ditolak bila bukan pemilik (galat di isian `ticket`: "Survei hanya dapat diisi oleh pelapor tiket ini. Silakan masuk terlebih dahulu."), status bukan Selesai ("Survei hanya untuk tiket yang telah selesai."), atau sudah ada survei ("Survei untuk tiket ini sudah pernah diisi.").
2. Survei disimpan dengan versi 3 dan `skm_index` = rata-rata 9 unsur × 25 (rentang 25–100, `SurveyQuestionnaire.php:171-176`).
3. Penanda tinjau ulang (`SurveyService.php:64-68`):
   - `diminta_pelapor` ("Pelapor mengajukan tinjau ulang") bila jawaban 11 belum/sebagian **dan** kotak dicentang;
   - `skor_rendah` ("Skor survei rendah / belum teratasi") bila jawaban 11 "Belum teratasi" atau kepuasan keseluruhan 1–2, walau kotak tidak dicentang;
   - selain itu tidak ada penanda.
4. Bila ada penanda: `review_requested_at` dan `review_reason` diisi, log audit `ticket.review_requested`, notifikasi `tinjau_ulang` ke admin yang berwenang atas tiket. **Status tiket tetap Selesai**; petugas yang memutuskan membuka kembali (Selesai → Diproses), dan perubahan status itu yang mengirim surel ke pelapor.
5. Dialihkan ke `/lacak/{no}` (dengan `kode` untuk nomor lama) dan flash: "Terima kasih! Penilaian Anda kami terima dan permintaan tinjau ulang sudah diteruskan ke petugas." (bila `diminta_pelapor`) atau "Terima kasih! Penilaian Anda telah kami terima."
6. Survei masuk IKM beranda tahun berjalan (bila tiket non-internal).

### 1.6 Katalog Pengaduan (`/katalog`)

- Judul "Kantor Kementerian Transmigrasi & Balai Transmigrasi" (`kantor-direktori.tsx:34`), eyebrow "Kantor & Balai Layanan", angka "Kantor pusat" dan "Balai daerah" (`katalog.tsx:101-106`).
- "Kanal resmi" (`katalog.tsx:110-181`): Social Media (akun, surel, Hotline WhatsApp), "Kanal Nasional" (SP4N-LAPOR!, KWS KPK), "Kanal Aduan Pegawai Kementerian Transmigrasi" ("Hanya untuk pegawai kementerian.", "Ajukan aduan" ke `/pengaduan/internal`), "Layanan Publik dan Informasi" (JDIH, PPID), "Pengadaan" (LPSE).
- "Datang langsung ke kantor terdekat" (`katalog.tsx:184-216`): akordeon `KantorAccordion` (`kantor-direktori.tsx:286`), kantor pertama terbuka. Lima kantor (`app/Services/PublicChannels.php:35-170`): Kantor Pusat (Jakarta Selatan, DKI Jakarta), BBPPMT Yogyakarta (Sleman, DI Yogyakarta), BPPMT Denpasar (Badung, Bali), BPPMT Pekanbaru (Kampar, Riau), BPPMT Banjarmasin (Barito Kuala, Kalimantan Selatan). Detail: alamat, telepon (`tel:`), WhatsApp, surel, situs, media sosial, jam, peta, tombol "Buka di Google Maps" (`kantor-direktori.tsx:116-205`). Kartu samping "Tidak perlu datang langsung?" + "Tanya TARA".
- Tidak ada pencarian atau pengurutan berdasarkan jarak. "Terdekat" dipilih manual dari nama lokasi.

### 1.7 Peta Wilayah (`/peta`)

- Judul "Peta Sebaran Pengaduan", ringkasan "{n} Pengaduan" dan "{n} Provinsi asal" (`peta.tsx:37-52`).
- Pemilih "Provinsi" ("Semua Provinsi" + 38 provinsi, `peta.tsx:54-75`).
- Peta provinsi (`ProvinceMap`, `peta.tsx:99-115`): klik provinsi untuk rincian, klik lagi untuk kembali; tooltip "Total pengaduan", "Sedang ditangani", "Selesai" atau "Belum ada pengaduan dari provinsi ini."; tombol "Nasional" untuk kembali.
- Daftar "Provinsi asal pengaduan" / "Rincian {provinsi}" (`peta.tsx:123-170`).
- Data: hanya tiket publik non-internal yang punya provinsi, dikelompokkan per provinsi (`PublicController.php:83-100`). Koordinat GPS dan lokasi bebas tidak dipakai.

### 1.8 Halaman informasi

- **Pedoman Layanan** `/pedoman-layanan`: "Alur Penanganan Pengaduan" (Ajukan, Verifikasi, Disposisi, Ditindaklanjuti, Selesai), "Kanal Pengaduan Resmi", tabel "Standar Waktu Layanan (SLA)" (Darurat / Keselamatan, Prioritas, Umum) (`pedoman-layanan.tsx:7-21,31-90`).
- **Syarat dan Ketentuan** `/syarat-ketentuan`: 7 bagian ("1. Ketentuan Umum" sampai "7. Hukum yang Berlaku").
- **Kebijakan Privasi** `/kebijakan-privasi`: 7 bagian, termasuk "4. Klasifikasi Privasi Laporan" (`kebijakan-privasi.tsx:38-44`, isinya tidak sesuai kode, lihat Temuan).
- **Tentang Kami** `/tentang-kami`: "Sekilas Contact Center" (Visi, Misi), "Unit Pengelola", "Kontak Resmi".

---

## 2. Prinsip tur di halaman publik

1. **Tidak membuat data.** Tidak ada tiket, survei, unggahan, permintaan reCAPTCHA, surel, atau notifikasi admin yang terjadi karena tur. Caranya per jenis langkah:
   - **Kirim formulir pengaduan**: selama tur, tombol "Kirim Pengaduan" dicegat di sisi klien (handler `submit` tidak memanggil `recaptcha.withToken` dan `post`). Sebagai gantinya tampil panel hasil contoh berlabel "Contoh" dengan nomor tiket contoh dan penjelasan langkah sesudah kirim.
   - **Lacak**: tur memakai **tiket contoh di klien** (data tetap di berkas tur), dirender dengan komponen `StatusCard` dan `History` yang sama, berlabel "Contoh". Nomor contoh `TKT-000000-CONTOH` sengaja memakai 0 dan O yang tidak ada di alfabet nomor tiket, sehingga tidak mungkin sama dengan tiket sungguhan. Pencarian tidak dikirim ke server.
   - **Nomor lama dan kode akses**: nomor contoh `TKT-0000000000` tidak dikirim; kode contoh `LATIHAN1` memakai L, I, dan 1 yang tidak ada di alfabet kode, sehingga tidak pernah cocok dengan kode asli.
   - **Survei**: formulir survei dirender dengan properti contoh (`tiket`, `kuesioner` dari `SurveyQuestionnaire::forPage()`), tombol "Kirim Penilaian" dicegat. Rancangan rute/komponen mode contoh mengikuti `09-arsitektur-teknis.md`; usulan praktis: halaman survei menerima prop `latihan: true` yang mematikan `form.post`.
   - **Pakai lokasi saya**: boleh dicoba sungguhan karena koordinat hanya disimpan di state formulir, tidak dikirim. Bila izin lokasi ditolak, tur tetap lanjut.
   - **Lampiran**: pemilihan berkas boleh dicoba; berkas tetap di peramban dan dibuang saat tur selesai. Tur menyarankan tidak memilih dokumen pribadi.
   - **Tautan keluar** (SP4N-LAPOR!, KPK, Google Maps, situs resmi) tidak diklik otomatis; tur hanya menyorot.
2. **Status tur disimpan di `localStorage`** (seperti preferensi aksesibilitas), mis. kunci `cc-tur-publik`: daftar tur selesai dan tips yang sudah tampil. Tamu tidak punya akun, jadi tidak ada penyimpanan di server. Warga yang login dapat disimpan di server sesuai `09-arsitektur-teknis.md`.
3. **Aksesibilitas tur**: popover dapat dibaca pembaca layar (`role="dialog"`, judul dan teks terhubung), bisa ditutup dengan Escape, fokus kembali ke elemen semula, tombol "Lanjut"/"Kembali"/"Lewati" bisa dicapai dengan keyboard. Bila pengaturan "Hentikan animasi" aktif, sorotan tanpa animasi. Ukuran teks A+/A++ dan "Kontras tinggi" harus tetap terbaca di popover.
4. **Layar HP**: langkah yang menyorot menu utama diganti dengan tombol "Buka menu" dan isi `#menu-ponsel`; tombol tema di header tidak tampil di bawah `sm`, sehingga langkah tema menyorot baris "Mode gelap" di menu ponsel.
5. **Tidak menutupi formulir**: popover di formulir diletakkan di samping isian (desktop) atau di bawahnya (HP), tidak menutupi kolom yang sedang diisi.

---

## 3. Tur sambutan

### S-PUBLIK-01 · Kenalan dengan Contact Center

- **Untuk:** tamu (belum login) dan warga yang belum pernah menyelesaikan tur ini di peramban tersebut. Tidak untuk admin.
- **Halaman:** `/`
- **Muncul:** otomatis sekali saat kunjungan pertama ke `/` (tidak ada catatan `cc-tur-publik.sambutan` di `localStorage`), setelah hero selesai tampil. Tidak muncul bila halaman dibuka dengan pesan flash (mis. setelah keluar akun), supaya flash tidak tertutup. Bisa diulang dari Pusat Panduan dan dari tautan kecil "Ulangi tur" di footer.
- **Tujuan:** pengunjung tahu cara bertanya, melapor, melacak, dan mengatur tampilan.
- **Butuh data:** tidak ada. Kotak IKM bisa berisi "Belum ada survei yang masuk tahun ini."; langkah 7 tetap jalan dengan teks yang sama.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `beranda.hero` (beranda-transi.tsx:270) | Contact Center Kementerian Transmigrasi | Di sini Anda bisa bertanya, melapor, dan memantau laporan. Tur ini hanya lima menit dan bisa dilewati kapan saja. | Klik "Lanjut" |
| 2 | `beranda.mulai-chat` (beranda-transi.tsx:299) | Mulai dari chat | Tekan "Mulai chat dengan TARA" untuk bertanya atau menyampaikan keluhan. Bila perlu, petugas ikut membantu di percakapan yang sama. | Klik "Lanjut" |
| 3 | `beranda.lacak` (beranda-transi.tsx:306) | Sudah punya nomor tiket? | Tekan "Lacak tiket" lalu masukkan nomor seperti TKT-261012-7KQ4MZ untuk melihat status laporan. | Klik "Lanjut" |
| 4 | `publik.nav` (transi-header.tsx:74) · HP: `publik.menu-tombol` (transi-header.tsx:108) | Menu utama | Menu ini membuka Lacak Tiket, Katalog Pengaduan, Peta Wilayah, dan Panduan. Di HP, menu ada di tombol tiga garis. | Klik "Lanjut" |
| 5 | `publik.aksesibilitas` (accessibility.tsx:166) | Atur tampilan sesuai kebutuhan | Tombol ini mengatur ukuran teks, kontras, huruf mudah dibaca, dan animasi. Pengaturan tersimpan di peramban ini. | Klik "Lanjut" (atau pengguna membuka panel; tur menunggu panel ditutup) |
| 6 | `publik.tema` (transi-header.tsx:94) · HP: `publik.menu-tema` (accessibility.tsx:52) | Mode terang atau gelap | Tekan tombol ini untuk beralih ke mode gelap. Pilihan "Ikuti sistem" ada di panel Aksesibilitas. | Klik "Lanjut" |
| 7 | `publik.tara-launcher` (tara-shell.tsx:79) | TARA selalu di pojok kanan bawah | Tekan wajah TARA dari halaman mana pun untuk membuka chat. Selesai, silakan jelajahi halaman ini. | Klik "Selesai" |

- **Varian:**
  - HP (< 1024 px): langkah 4 menyorot tombol "Buka menu"; bila pengguna membukanya, sorot `#menu-ponsel`. Langkah 6 menyorot baris "Mode gelap" di menu ponsel (`ThemeMenuRow`), jadi tur membuka menu lebih dulu lalu menutupnya di akhir langkah.
  - Warga yang login: teks langkah 3 ditambah tidak perlu; tombol header menjadi "Portal Saya" dan tidak disorot.
  - Bila asisten AI nonaktif (`assistant.enabled` false), lencana "Online 24 jam" tidak tampil; teks langkah 2 tetap berlaku karena chat tetap membuka antrean petugas.
- **Selesai kalau:** langkah 7 ditutup dengan "Selesai" atau pengguna menekan "Lewati" (dicatat sebagai dilewati, tidak ditawarkan otomatis lagi).

---

## 4. Tur fitur

### F-BERANDA-01 · Isi beranda

- **Untuk:** tamu dan warga
- **Halaman:** `/`
- **Muncul:** ditawarkan lewat chip kecil "Lihat isi beranda" setelah S-PUBLIK-01 selesai; tersedia di Pusat Panduan.
- **Tujuan:** pengunjung mengenal bagian-bagian beranda, termasuk Maklumat Pelayanan dan hasil IKM.
- **Butuh data:** kanal aktif dari pengaturan (`PublicChannels::get()`). Bila kartu kanal tertentu nonaktif, langkah 8 menyesuaikan jumlah kartu. Bila IKM kosong, langkah 6 memakai teks varian.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `beranda.tanya` (beranda-transi.tsx:430) | Ketik seperti bicara | Tulis pertanyaan atau keluhan di kotak ini lalu tekan tombol kirim. Chat terbuka dengan pertanyaan Anda. | Klik "Lanjut" |
| 2 | `beranda.contoh-tanya` (beranda-transi.tsx:488) | Contoh pertanyaan | Belum tahu harus menulis apa? Tekan salah satu contoh ini. | Klik "Lanjut" |
| 3 | `beranda.alur` (beranda-transi.tsx:526) | Dari bertanya sampai tuntas | Bagian ini menjelaskan alurnya: TARA menjawab, petugas menindaklanjuti, tiket terbit di chat. | Klik "Lanjut" |
| 4 | `beranda.program-5t` (program-5t.tsx:121) | Program 5T | Tekan kartu program untuk membaca penjelasannya. Di dalamnya ada tombol "Tanya TARA" bila masih ada pertanyaan. | Klik "Lanjut" |
| 5 | `beranda.maklumat` (maklumat-pelayanan.tsx:101) | Maklumat Pelayanan | Ini janji layanan Contact Center. Tekan gambar untuk melihat ukuran penuh. | Klik "Lanjut" |
| 6 | `beranda.ikm` (maklumat-pelayanan.tsx:54) | Hasil penilaian warga | Angka ini Indeks Kepuasan Masyarakat dari survei setelah pengaduan selesai, beserta jumlah responden. | Klik "Lanjut" |
| 7 | `beranda.berita` (beranda-transi.tsx:702) | Berita resmi | Berita terbaru dari situs Kementerian Transmigrasi. Geser dengan tombol panah. | Klik "Lanjut" |
| 8 | `beranda.kanal-resmi` (kanal-resmi.tsx:151) | Kanal lain selain chat | Anda juga bisa melapor lewat media sosial resmi, kantor, SP4N-LAPOR!, atau KPK. Tekan kartu untuk melihat caranya. | Klik "Lanjut" |
| 9 | `beranda.faq` (beranda-transi.tsx:838) | Pertanyaan umum | Jawaban singkat untuk pertanyaan yang sering diajukan warga. Tekan pertanyaan untuk membukanya. | Klik "Selesai" |

- **Varian:** langkah 6 bila `indeks` null: "Belum ada survei yang masuk tahun ini. Angka akan muncul setelah warga mengisi survei." Langkah 7 dilewati bila berita gagal dimuat (bagian tidak tampil). Langkah 8 dilewati bila `cards.length === 0`.
- **Selesai kalau:** langkah 9 ditutup.

### F-AKSES-01 · Panel aksesibilitas

- **Untuk:** semua pengunjung
- **Halaman:** semua halaman publik bertema TARA
- **Muncul:** ditawarkan saat pengguna pertama kali membuka panel "Aksesibilitas" (chip "Lihat penjelasan" di kepala panel); Pusat Panduan.
- **Tujuan:** pengguna tahu fungsi tiap pengaturan dan cara mengembalikannya.
- **Butuh data:** tidak ada. Tur membuka panel dengan `openAccessibilityMenu()` bila belum terbuka.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `akses.ukuran-teks` (accessibility.tsx:217) | Ukuran teks | Pilih "A+" atau "A++" untuk memperbesar teks di semua halaman. | Pengguna menekan salah satu ukuran, atau "Lanjut" |
| 2 | `akses.tema` (accessibility.tsx:243) | Tema | Pilih "Terang", "Gelap", atau "Ikuti sistem" agar mengikuti pengaturan perangkat. | Klik "Lanjut" |
| 3 | `akses.sakelar` (accessibility.tsx:266) | Bantuan membaca | Nyalakan "Kontras tinggi", "Huruf mudah dibaca", atau "Penanda fokus tebal" sesuai kebutuhan. "Hentikan animasi" mematikan gerakan. | Klik "Lanjut" |
| 4 | `akses.tombol` (accessibility.tsx:166) | Angka di tombol | Angka kecil di tombol menunjukkan berapa pengaturan yang sedang aktif. | Klik "Lanjut" |
| 5 | `akses.atur-ulang` (accessibility.tsx:309) | Kembali ke tampilan awal | Tekan "Atur ulang semua" untuk mematikan semua pengaturan. Pengaturan disimpan di peramban ini saja. | Klik "Selesai" |

- **Varian:** di halaman `/chat` versi HP tombol melayang tidak ada; langkah 4 dilewati dan teks langkah 1 diawali dari menu ponsel.
- **Selesai kalau:** langkah 5 ditutup.

### F-FORMULIR-01 · Mengisi Formulir Pengaduan

- **Untuk:** tamu dan warga
- **Halaman:** `/pengaduan/baru`
- **Muncul:** ditawarkan sekali saat halaman pertama kali dibuka (chip "Tunjukkan cara mengisi" di atas `RequiredNote`); Pusat Panduan. Tidak ditawarkan bila halaman dimuat ulang dengan galat validasi.
- **Tujuan:** pelapor mengisi formulir dengan benar dan paham akibat pilihan dampak dan privasi.
- **Butuh data:** daftar kategori aktif (boleh kosong; langkah 5 tetap jalan).

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `formulir.data-pelapor` (formulir-pengaduan.tsx:166) | Data pelapor | Isi NIK 16 digit dan nama sesuai KTP. NIK hanya untuk verifikasi dan tidak pernah tampil ke publik. | Klik "Lanjut" |
| 2 | `formulir.email` (formulir-pengaduan.tsx:194) | Email untuk kabar | Isi email agar nomor tiket, kode akses, dan perubahan status dikirim ke Anda. Tanpa email, simpan nomor tiket sendiri. | Klik "Lanjut" |
| 3 | `formulir.judul` (formulir-pengaduan.tsx:231) | Judul singkat | Tulis inti masalah dalam satu kalimat, mis. "Jalan poros kawasan rusak setelah banjir". | Klik "Lanjut" |
| 4 | `formulir.uraian` (formulir-pengaduan.tsx:243) | Ceritakan kejadiannya | Jelaskan apa, kapan, di mana, dan siapa yang terdampak. Minimal 10 karakter. | Klik "Lanjut" |
| 5 | `formulir.kategori` (formulir-pengaduan.tsx:262) | Kategori boleh kosong | Pilih kategori bila tahu. Bila ragu, kosongkan, petugas akan menyesuaikan. | Klik "Lanjut" |
| 6 | `formulir.dampak` (formulir-pengaduan.tsx:281) | Tingkat dampak menentukan tenggat | "Kritis" untuk yang mengancam keselamatan, selesai 3 hari kerja. "Rendah" dan "Sedang" selesai 14 hari kerja. | Klik "Lanjut" |
| 7 | `formulir.provinsi` (formulir-pengaduan.tsx:306) | Provinsi wajib dipilih | Pilih provinsi tempat kejadian. Isi kabupaten, kawasan, atau desa di kolom sebelahnya. | Klik "Lanjut" |
| 8 | `formulir.gps` (formulir-pengaduan.tsx:350) | Titik lokasi (opsional) | Tekan "Pakai lokasi saya" bila Anda berada di lokasi kejadian. Koordinat tidak ditampilkan ke publik. | Klik "Lanjut" |
| 9 | `formulir.privasi` (formulir-pengaduan.tsx:368) | Siapa yang boleh melihat | "Anonim" menyembunyikan nama Anda di Lacak Tiket. "Rahasia" menyembunyikan seluruh laporan dari publik, termasuk dari halaman Lacak bila Anda tidak masuk akun. | Klik "Lanjut" |
| 10 | `formulir.lampiran` (formulir-pengaduan.tsx:394) | Lampirkan bukti | Foto atau dokumen JPG, PNG, atau PDF, maksimal 5 MB. Satu berkas per laporan. | Klik "Lanjut" |
| 11 | `formulir.pernyataan` (formulir-pengaduan.tsx:408) | Pernyataan | Centang setelah membaca Syarat & Ketentuan dan Kebijakan Privasi. Tombol kirim aktif setelah dicentang. | Klik "Lanjut" |
| 12 | `formulir.kirim` (formulir-pengaduan.tsx:438) | Kirim dan simpan nomornya | Setelah "Kirim Pengaduan", Anda dibawa ke halaman Lacak dengan nomor tiket. Selama tur, tombol ini tidak mengirim apa pun. | Klik "Lanjut" |
| 13 | `formulir.setelah-kirim` (formulir-pengaduan.tsx:447) | Yang terjadi sesudahnya | Petugas memeriksa laporan, lalu setiap perubahan status dikirim ke email Anda. Butuh bantuan mengisi? Tekan "Tanya TARA". | Klik "Selesai" |

- **Varian:**
  - Warga yang login: tambahkan catatan di langkah 1 "Laporan ini otomatis tercatat di Portal Saya." (kode: `reporter_id` diisi bila peran warga).
  - HP: panel samping ada di bawah formulir; langkah 13 menggulir ke bawah.
  - Bila reCAPTCHA aktif, langkah 12 menyebut bahwa pemeriksaan reCAPTCHA berjalan otomatis saat kirim.
- **Selesai kalau:** langkah 13 ditutup. Isian yang diketik selama tur tidak dihapus (pengguna boleh lanjut mengirim sungguhan setelah tur ditutup), kecuali pengguna memilih "Kosongkan formulir" di popover terakhir.

### F-LACAK-01 · Membaca hasil Lacak Tiket

- **Untuk:** tamu dan warga
- **Halaman:** `/lacak`, `/lacak/{no}`
- **Muncul:** ditawarkan saat pertama kali hasil tiket tampil (bukan saat halaman kosong); Pusat Panduan (memakai tiket contoh).
- **Tujuan:** pengguna bisa membaca tahapan, tenggat, riwayat, dan tahu kapan survei dibuka.
- **Butuh data:** tiket yang ditemukan. Dari Pusat Panduan dipakai tiket contoh klien `TKT-000000-CONTOH` (status Diproses, dua riwayat, satu tanggapan petugas).

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `lacak.cari` (lacak.tsx:87) | Cari dengan nomor tiket | Ketik nomor dari email atau layar konfirmasi, lalu tekan "Cari". Huruf kecil juga diterima. | Klik "Lanjut" |
| 2 | `lacak.status` (lacak.tsx:245) | Status saat ini | Label ini menunjukkan posisi laporan: Menunggu, Diverifikasi, Diproses, Selesai, atau Ditolak. | Klik "Lanjut" |
| 3 | `lacak.tahapan` (lacak.tsx:251) | Tahapan penanganan | Lingkaran hijau sudah lewat, lingkaran emas sedang berjalan. | Klik "Lanjut" |
| 4 | `lacak.rincian` (lacak.tsx:302) | Rincian dan tenggat | "Tenggat SLA" adalah target selesai. "Ditangani oleh" menunjukkan unit kerja yang menangani. | Klik "Lanjut" |
| 5 | `lacak.riwayat` (lacak.tsx:349) | Riwayat dan tanggapan | Perubahan status dan tanggapan petugas tercatat di sini, yang terbaru paling atas. | Klik "Lanjut" |
| 6 | `lacak.tanya-tara` (lacak.tsx:204) | Masih ada pertanyaan? | Tekan "Tanya TARA" dan sebutkan nomor tiket Anda. | Klik "Selesai" |

- **Varian:**
  - Status `selesai`: sisipkan langkah sebelum 5 yang menyorot `lacak.survei` (lacak.tsx:311): "Laporan sudah selesai. Tekan "Isi Survei Kepuasan" untuk menilai layanan, cukup kurang dari 2 menit."
  - Status `ditolak`: teks langkah 3 "Laporan tidak dapat diproses. Baca tanggapan petugas di Riwayat untuk alasannya."
  - Nomor format lama: sisipkan langkah `lacak.kode-akses` (lacak.tsx:110) sebelum langkah 2 (lihat L-PUBLIK-05).
- **Selesai kalau:** langkah terakhir ditutup.

### F-SURVEI-01 · Mengisi Survei Kepuasan

- **Untuk:** pelapor tiket Selesai (tamu untuk tiket tanpa akun, warga pemilik untuk tiket berakun)
- **Halaman:** `/lacak/{no}/survei`
- **Muncul:** ditawarkan saat formulir survei pertama kali tampil; Pusat Panduan (mode contoh).
- **Tujuan:** pelapor menjawab semua pertanyaan wajib dan memahami pilihan tinjau ulang.
- **Butuh data:** tiket Selesai yang belum disurvei dan boleh diisi. Bila yang tampil kartu "Survei belum dibuka", "Survei sudah Anda kirim", atau "Masuk untuk mengisi survei", tur tidak ditawarkan; yang muncul tips T-PUBLIK-07.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `survei.tiket` (survei.tsx:114) | Pengaduan yang dinilai | Pastikan nomor dan judul ini memang laporan Anda. | Klik "Lanjut" |
| 2 | `survei.unsur` (survei.tsx:209) | Sembilan pertanyaan wajib | Pilih satu jawaban untuk setiap pertanyaan, dari yang paling kurang sampai paling baik. | Klik "Lanjut" |
| 3 | `survei.teratasi` (survei.tsx:239) | Apakah masalahnya teratasi? | Jawab jujur. Bila belum atau sebagian, Anda bisa meminta petugas meninjau ulang. | Klik "Lanjut" |
| 4 | `survei.tinjau-ulang` (survei.tsx:250) | Ajukan tinjau ulang | Centang bila ingin laporan ditinjau kembali. Status tetap Selesai sampai petugas memutuskan membukanya lagi. | Klik "Lanjut" (langkah dilewati bila kotak tidak tampil) |
| 5 | `survei.masukan` (survei.tsx:286) | Masukan terbuka | Opsional. Tulis yang sudah baik dan yang perlu diperbaiki. | Klik "Lanjut" |
| 6 | `survei.profil` (survei.tsx:304) | Tentang Anda | Opsional dan boleh dikosongkan. Dipakai untuk analisis survei. | Klik "Lanjut" |
| 7 | `survei.kirim` (survei.tsx:329) | Kirim sekali saja | Satu tiket hanya bisa dinilai satu kali. Periksa lagi jawaban Anda sebelum menekan "Kirim Penilaian". | Klik "Selesai" |

- **Varian:** langkah 4 hanya muncul bila jawaban 11 "Belum teratasi" atau "Sebagian teratasi"; bila belum dijawab, tur menunggu dengan teks "Pilih jawaban nomor 11 dulu." HP: pilihan jawaban tersusun dua kolom; tidak ada perbedaan langkah.
- **Selesai kalau:** langkah 7 ditutup.

### F-KATALOG-01 · Katalog Pengaduan

- **Untuk:** tamu dan warga
- **Halaman:** `/katalog`
- **Muncul:** ditawarkan saat pertama membuka; Pusat Panduan.
- **Tujuan:** pengunjung tahu kanal resmi lain dan cara menemukan kantor.
- **Butuh data:** kanal aktif dan daftar kantor (`PublicChannels::offices()`).

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `katalog.kanal-resmi` (katalog.tsx:110) | Kanal resmi | Daftar akun media sosial, email, dan Hotline WhatsApp resmi Kementerian Transmigrasi. | Klik "Lanjut" |
| 2 | `katalog.kanal-nasional` (katalog.tsx:128) | Kanal nasional | SP4N-LAPOR! untuk masalah lintas instansi, KWS KPK untuk dugaan korupsi. Keduanya dibuka di tab baru. | Klik "Lanjut" |
| 3 | `katalog.kanal-pegawai` (katalog.tsx:149) | Khusus pegawai | Kanal ini hanya untuk pegawai kementerian. Warga memakai chat atau formulir pengaduan. | Klik "Lanjut" |
| 4 | `katalog.layanan-informasi` (katalog.tsx:164) | Informasi resmi | JDIH untuk peraturan, PPID untuk permohonan informasi publik, LPSE untuk pengadaan. | Klik "Lanjut" |
| 5 | `katalog.kantor` (katalog.tsx:194) | Kantor dan balai | Pilih kantor dari daftar untuk melihat alamat, telepon, jam layanan, dan peta. | Pengguna memilih satu kantor, atau "Lanjut" |
| 6 | `katalog.kantor-maps` (kantor-direktori.tsx:199) | Petunjuk arah | Tekan "Buka di Google Maps" untuk rute ke kantor tersebut. | Klik "Selesai" |

- **Varian:** kartu yang nonaktif dilewati. HP: daftar kantor menjadi akordeon; langkah 5 menunggu satu kantor dibuka.
- **Selesai kalau:** langkah 6 ditutup.

### F-PETA-01 · Peta Wilayah

- **Untuk:** tamu dan warga
- **Halaman:** `/peta`
- **Muncul:** ditawarkan saat pertama membuka; Pusat Panduan.
- **Tujuan:** pengunjung bisa membaca sebaran pengaduan per provinsi.
- **Butuh data:** minimal satu tiket publik berprovinsi. Bila kosong, langkah 2 dan 4 memakai teks varian.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `peta.ringkasan` (peta.tsx:43) | Ringkasan nasional | Jumlah seluruh pengaduan dan jumlah provinsi asal pengaduan. | Klik "Lanjut" |
| 2 | `peta.peta` (peta.tsx:99) | Klik provinsi | Arahkan atau klik provinsi untuk melihat total, yang sedang ditangani, dan yang selesai. | Pengguna mengklik satu provinsi, atau "Lanjut" |
| 3 | `peta.pilih-provinsi` (peta.tsx:54) | Pilih dari daftar | Bisa juga memilih provinsi dari daftar ini. Pilih "Semua Provinsi" untuk kembali. | Klik "Lanjut" |
| 4 | `peta.daftar` (peta.tsx:123) | Peringkat provinsi | Provinsi diurutkan dari pengaduan terbanyak. Data pribadi dan lokasi rinci tidak ditampilkan. | Klik "Selesai" |

- **Varian:** bila belum ada data, langkah 2: "Belum ada pengaduan yang tercatat. Peta akan terisi setelah ada laporan."
- **Selesai kalau:** langkah 4 ditutup.

### F-INFO-01 · Halaman informasi (singkat)

- **Untuk:** tamu dan warga
- **Halaman:** `/pedoman-layanan` (tur utama); `/syarat-ketentuan`, `/kebijakan-privasi`, `/tentang-kami` hanya tips satu langkah
- **Muncul:** Pusat Panduan saja (tidak ditawarkan otomatis).
- **Tujuan:** pengunjung tahu standar waktu layanan dan letak dokumen kebijakan.
- **Butuh data:** tidak ada.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `info.alur` (pedoman-layanan.tsx:31) | Alur penanganan | Urutan penanganan dari laporan masuk sampai selesai. | Klik "Lanjut" |
| 2 | `info.sla` (pedoman-layanan.tsx:61) | Standar waktu layanan | Target waktu respons dan penyelesaian sesuai tingkat dampak yang dipilih di formulir. | Klik "Lanjut" |
| 3 | `publik.footer-informasi` (tara-shell.tsx:128) | Dokumen kebijakan | Syarat dan Ketentuan, Kebijakan Privasi, dan Tentang Kami selalu ada di bagian bawah halaman. | Klik "Selesai" |

- **Selesai kalau:** langkah 3 ditutup.

---

## 5. Tips sekali tampil

| Kode | Kondisi pertama kali | Sorot (`data-tour`) | Teks popover |
|---|---|---|---|
| T-PUBLIK-01 | Halaman lacak tampil dengan flash "Tiket ... berhasil dibuat" | `lacak.nomor` (lacak.tsx:243) | Catat atau foto nomor tiket ini. Anda membutuhkannya untuk melacak dan mengisi survei. |
| T-PUBLIK-02 | Pengguna memilih "Rahasia" di formulir | `formulir.privasi` (formulir-pengaduan.tsx:368) | Laporan Rahasia tidak bisa dibuka di Lacak Tiket tanpa masuk akun. Bila tidak punya akun, simpan email dari kami dan hubungi petugas lewat chat. |
| T-PUBLIK-03 | Pengguna memilih "Kritis" | `formulir.dampak` (formulir-pengaduan.tsx:281) | Pilih "Kritis" hanya untuk yang mengancam keselamatan. Laporan ini ditanggapi paling lambat 1×24 jam. |
| T-PUBLIK-04 | Galat GPS "Lokasi tidak dapat diambil ..." muncul | `formulir.koordinat` (formulir-pengaduan.tsx:340) | Koordinat boleh dikosongkan. Isi provinsi dan nama desa atau kawasan sudah cukup. |
| T-PUBLIK-05 | Kolom "Kode akses" pertama kali muncul di lacak | `lacak.kode-akses` (lacak.tsx:111) | Nomor format lama butuh kode akses 8 karakter. Kode ada di email tanda terima, Portal Warga, atau bisa diminta ke petugas. |
| T-PUBLIK-06 | Kartu "Tiket Tidak Ditemukan" pertama kali tampil | `lacak.tidak-ditemukan` (lacak.tsx:159) | Periksa lagi huruf dan angkanya, termasuk tanda hubung. Tiket Rahasia dan tiket internal juga tidak tampil di sini. |
| T-PUBLIK-07 | Halaman survei menampilkan "Masuk untuk mengisi survei" | `survei.pemberitahuan` (survei.tsx:91) | Laporan ini dibuat dengan akun warga. Masuk dengan akun yang sama, lalu Anda kembali ke halaman ini. |
| T-PUBLIK-08 | Kotak "Ajukan tinjau ulang pengaduan" pertama kali muncul | `survei.tinjau-ulang` (survei.tsx:250) | Centang bila masalah belum beres. Petugas akan meninjau dan memberi kabar lewat email bila laporan dibuka kembali. |
| T-PUBLIK-09 | Lencana jumlah pengaturan aksesibilitas pertama kali muncul | `akses.tombol` (accessibility.tsx:182) | Pengaturan Anda tersimpan di peramban ini dan berlaku di semua halaman. |
| T-PUBLIK-10 | Ringkasan galat formulir pertama kali muncul | `formulir.ringkasan-galat` (formulir-pengaduan.tsx:164) | Tekan nama isian di daftar ini untuk langsung menuju kolom yang perlu diperbaiki. |

---

## 6. Latihan kasus

Semua latihan di bawah berjalan **tanpa membuat data** (lihat bagian 2). Pemeran: tamu (tanpa login) kecuali disebut lain. Tidak ada hak akses fitur yang dibutuhkan.

### L-PUBLIK-01 · Pertama kali melapor lewat formulir tanpa akun

- **Situasi:** Ibu Sari, warga transmigran di Kab. Merauke, melihat jalan poros kawasan putus setelah banjir. Ia tidak punya akun dan ingin melapor lewat formulir web.
- **Pemeran:** tamu
- **Alur nyata di sistem:**
  1. Membuka formulir dari chat ("Form Pengaduan Masyarakat", `chat.tsx:134`) atau langsung `/pengaduan/baru`.
  2. Mengisi NIK, nama, email, judul, uraian, dampak, provinsi Papua Selatan, lokasi "Kab. Merauke, SP 1 Kurik", mencentang pernyataan.
  3. "Kirim Pengaduan": token reCAPTCHA aksi `pengaduan` diambil, POST `/pengaduan/baru` (multipart).
  4. Server: validasi `StorePengaduanRequest`, lalu `TicketService::create`: lampiran disimpan, nomor `TKT-YYMMDD-XXXXXX` dibuat, status `baru`, prioritas dan `sla_due_at` dari dampak (mis. Tinggi → Prioritas, 7 hari kerja), kode akses dibuat, riwayat "Tiket dibuat oleh pelapor.".
  5. Admin dengan fitur Tiket dan cakupan yang sesuai menerima notifikasi lonceng dan pembaruan real-time.
  6. Surel "[Contact Center] Tiket {no} diterima" dikirim ke email yang diisi, berisi kode akses dan target selesai.
  7. Dialihkan ke `/lacak/{no}` dengan flash sukses; kartu status menunjukkan "Menunggu".
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `formulir.data-pelapor` (formulir-pengaduan.tsx:166) | Isi data pelapor | Ketik NIK contoh 3201010101010001 dan nama Anda. Data ini tidak dikirim selama latihan. | NIK berisi 16 digit dan nama terisi |
| 2 | `formulir.email` (formulir-pengaduan.tsx:194) | Email | Ketik email contoh, mis. sari@contoh.id. Di laporan sungguhan, nomor tiket dan kode akses dikirim ke sini. | Isian email valid atau pengguna menekan "Lewati isian ini" |
| 3 | `formulir.judul` (formulir-pengaduan.tsx:231) | Judul laporan | Ketik judul singkat, mis. "Jalan poros SP 1 putus setelah banjir". | Judul terisi |
| 4 | `formulir.uraian` (formulir-pengaduan.tsx:243) | Uraian | Ceritakan kapan kejadiannya dan siapa yang terdampak. Penghitung menunjukkan minimal 10 karakter. | Uraian ≥ 10 karakter |
| 5 | `formulir.dampak` (formulir-pengaduan.tsx:281) | Pilih dampak | Pilih "Tinggi". Perhatikan petunjuk di bawahnya berubah menjadi target 7 hari kerja. | `impact` = `tinggi` |
| 6 | `formulir.provinsi` (formulir-pengaduan.tsx:306) | Provinsi | Pilih "Papua Selatan", lalu isi kolom kabupaten atau kawasan. | `provinsi` terisi |
| 7 | `formulir.pernyataan` (formulir-pengaduan.tsx:408) | Centang pernyataan | Centang kotak ini. Tombol "Kirim Pengaduan" menjadi aktif. | `agree` = true |
| 8 | `formulir.kirim` (formulir-pengaduan.tsx:438) | Kirim (latihan) | Tekan "Kirim Pengaduan". Dalam latihan, laporan tidak dikirim dan Anda melihat contoh hasilnya. | Pengguna menekan tombol (dicegat) |
| 9 | `latihan.hasil-kirim` (panel contoh baru) | Ini yang Anda lihat setelah kirim | Halaman Lacak terbuka dengan nomor seperti TKT-000000-CONTOH dan status "Menunggu". Simpan nomornya. | Klik "Lanjut" |
| 10 | `latihan.hasil-email` (panel contoh baru) | Email tanda terima | Bila email diisi, Anda menerima nomor tiket, kode akses, dan target selesai. Tanpa email, hanya nomor di layar. | Klik "Selesai" |

- **Data latihan:** NIK contoh dan isian contoh di sisi klien. Yang TIDAK boleh terjadi: permintaan token reCAPTCHA, POST ke `/pengaduan/baru`, unggahan berkas, tiket baru, surel, notifikasi admin, angka di Peta Wilayah atau Matriks.
- **Kesalahan yang sering terjadi:** lupa memilih provinsi (formulir berhenti dengan "Pilih provinsi asal pengaduan."); uraian kurang dari 10 karakter; tombol kirim tidak bisa ditekan karena pernyataan belum dicentang; tidak mengisi email lalu kehilangan nomor tiket. Tur mencegahnya dengan menunggu tiap isian valid sebelum lanjut dan menekankan menyimpan nomor di langkah 9.
- **Hasil yang terlihat:** panel contoh hasil kirim berlabel "Contoh" dan formulir yang masih terisi. Di akhir, popover menawarkan "Kosongkan formulir" atau "Kirim laporan sungguhan" (menutup mode latihan; pengguna masih harus menekan tombol kirim sendiri).

### L-PUBLIK-02 · Memilih privasi Rahasia (dan membandingkan dengan Anonim)

- **Situasi:** Pak Darto ingin melaporkan dugaan pungutan saat pengurusan surat. Ia khawatir identitas dan laporannya terlihat orang lain.
- **Pemeran:** tamu; varian warga yang login
- **Alur nyata di sistem:**
  1. Pilihan "Privasi laporan" dikirim sebagai `visibility` (`publik`/`anonim`/`rahasia`).
  2. **Anonim**: di Lacak, "Pelapor" tampil "Anonim"; judul, uraian, status, dan riwayat tetap bisa dibuka siapa saja yang tahu nomornya.
  3. **Rahasia**: `findForPublicLookup` mengembalikan null kecuali yang melihat adalah warga pemilik yang login atau admin berwenang. Tamu, termasuk pelapor sendiri bila tidak login, melihat "Tiket Tidak Ditemukan" dan tidak bisa membuka halaman survei.
  4. Untuk ketiganya: NIK tidak pernah tampil ke publik, admin tetap melihat identitas lengkap, tiket tetap dihitung di Peta Wilayah (angka per provinsi), dan surel tetap dikirim ke pelapor.
  5. Untuk dugaan pelanggaran oleh pegawai, kanal yang dirujuk sistem adalah PPID/Inspektorat Jenderal atau Whistleblowing KPK (`ContactCenterController.php:74`, kartu "Whistleblowing KPK" di beranda dan katalog).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `formulir.privasi` (formulir-pengaduan.tsx:368) | Tiga pilihan privasi | "Publik" menampilkan nama tersamar, "Anonim" menyembunyikan nama, "Rahasia" menyembunyikan seluruh laporan dari publik. | Klik "Lanjut" |
| 2 | `formulir.privasi` | Coba pilih Anonim | Pilih "Anonim", lalu lihat contoh tampilan Lacak di sebelahnya. | `visibility` = `anonim` |
| 3 | `latihan.pratinjau-lacak` (panel contoh baru) | Tampilan Anonim | Orang yang tahu nomor tiket melihat judul dan isi laporan, tetapi pelapor tertulis "Anonim". | Klik "Lanjut" |
| 4 | `formulir.privasi` | Sekarang pilih Rahasia | Pilih "Rahasia". | `visibility` = `rahasia` |
| 5 | `latihan.pratinjau-lacak` | Tampilan Rahasia | Bagi orang lain, laporan ini tidak ditemukan. Bagi Anda pun begitu, kecuali Anda masuk dengan akun warga. | Klik "Lanjut" |
| 6 | `publik.akun` (transi-header.tsx:102) | Ingin tetap bisa melacak? | Buat atau masuk akun warga sebelum mengirim laporan Rahasia. Laporan akan tercatat di Portal Saya. | Klik "Lanjut" |
| 7 | `beranda.kanal-resmi` atau `katalog.kanal-nasional` (katalog.tsx:128) | Dugaan pelanggaran pegawai | Untuk dugaan korupsi, gunakan Whistleblowing KPK yang menjaga kerahasiaan pelapor. | Klik "Selesai" |

- **Data latihan:** pratinjau Lacak dirender di klien dari isian formulir saat itu, berlabel "Contoh". Tidak ada pencarian ke server.
- **Kesalahan yang sering terjadi:** mengira "Anonim" menyembunyikan isi laporan (padahal uraian tetap tampil di Lacak); memilih "Rahasia" sebagai tamu lalu tidak bisa melacak dan tidak bisa mengisi survei. Tur menunjukkan kedua pratinjau berdampingan dan menyarankan akun warga.
- **Hasil yang terlihat:** pengguna memahami perbedaan tampilan Lacak untuk tiap pilihan; formulir berisi pilihan terakhir yang dipilih.

### L-PUBLIK-03 · Melacak tiket dan membaca riwayat

- **Situasi:** Pak Yusuf melapor dua minggu lalu dan menerima email berisi nomor tiket. Ia ingin tahu sampai di mana laporannya.
- **Pemeran:** tamu
- **Alur nyata di sistem:**
  1. Ketik nomor di `/lacak`, tekan "Cari": validasi format di klien, lalu GET `/lacak/{no}` (limiter 30/menit/IP).
  2. Server memuat tiket non-internal beserta kategori, wilayah, kanal, riwayat, dan tanggapan; `TicketResource` menyamarkan nama, mengosongkan NIK dan nama petugas, menampilkan provinsi saja bagi tamu.
  3. Halaman menampilkan status, tahapan, rincian (termasuk "Tenggat SLA" dan "Ditangani oleh"), serta Riwayat Penanganan (status + tanggapan publik, terbaru di atas).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `lacak.cari` (lacak.tsx:87) | Masukkan nomor | Ketik nomor contoh TKT-000000-CONTOH lalu tekan "Cari". | Pengguna menekan "Cari" dengan nomor contoh (dicegat, tiket contoh tampil) |
| 2 | `lacak.status` (lacak.tsx:245) | Status sekarang | Laporan contoh berstatus "Diproses": petugas sedang menindaklanjuti. | Klik "Lanjut" |
| 3 | `lacak.tahapan` (lacak.tsx:251) | Tahapan | Menunggu dan Diverifikasi sudah lewat. Lingkaran emas menandai tahap yang sedang berjalan. | Klik "Lanjut" |
| 4 | `lacak.rincian` (lacak.tsx:302) | Target selesai | Lihat "Tenggat SLA". Bila sudah lewat dan belum ada kabar, tanyakan lewat chat. | Klik "Lanjut" |
| 5 | `lacak.riwayat` (lacak.tsx:349) | Baca dari atas | Yang paling atas adalah kejadian terbaru. Kotak berwarna krem adalah tanggapan petugas. | Pengguna menggulir ke riwayat, atau "Lanjut" |
| 6 | `lacak.tanya-tara` (lacak.tsx:204) | Ada yang belum jelas? | Tekan "Tanya TARA" dan sebutkan nomor tiket. Dalam latihan, chat tidak dibuka. | Klik "Selesai" |

- **Data latihan:** tiket contoh klien: nomor `TKT-000000-CONTOH`, judul "Jalan poros SP 1 putus setelah banjir", status `diproses`, kategori contoh, wilayah "Papua Selatan", pelapor "S*** R***", unit penangan contoh, riwayat Menunggu → Diverifikasi → Diproses, satu tanggapan "Tanggapan Petugas Contact Center". Yang TIDAK boleh terjadi: permintaan GET ke `/lacak/...` (agar tidak memakan kuota limiter dan tidak menyentuh tiket asli), pembukaan chat sungguhan.
- **Kesalahan yang sering terjadi:** salah ketik huruf yang mirip angka (0/O, 1/I); nomor tanpa tanda hubung; mengira tanggapan petugas tidak ada karena tidak menggulir. Tur memberi contoh format dan menunggu pengguna sampai di riwayat.
- **Hasil yang terlihat:** kartu status dan riwayat tiket contoh berlabel "Contoh".

### L-PUBLIK-04 · Mengisi survei dan mengajukan tinjau ulang

- **Situasi:** Laporan Ibu Rina tentang air bersih dinyatakan Selesai, tetapi pompa masih sering mati. Ia membuka tautan survei dari email.
- **Pemeran:** tamu (tiket tanpa akun)
- **Alur nyata di sistem:**
  1. Tombol "Isi Survei Kepuasan" di Lacak atau tombol di email membuka `/lacak/{no}/survei`.
  2. Server memeriksa tiket (publik, tidak Rahasia bagi tamu, kode akses untuk nomor lama), status Selesai, belum disurvei, boleh diisi.
  3. Ibu Rina menjawab 9 unsur, kepuasan keseluruhan "Tidak puas" (2), "Sebagian teratasi", mencentang "Ajukan tinjau ulang pengaduan", lalu "Kirim Penilaian".
  4. `SurveyService::submit` menyimpan survei (indeks = rata-rata × 25), menandai tiket `diminta_pelapor`, mencatat audit `ticket.review_requested`, mengirim notifikasi `tinjau_ulang` ke admin berwenang. Status tetap Selesai.
  5. Dialihkan ke Lacak dengan "Terima kasih! Penilaian Anda kami terima dan permintaan tinjau ulang sudah diteruskan ke petugas."; tombol survei berganti "Survei sudah Anda kirim".
  6. Bila petugas membuka kembali (Selesai → Diproses), Ibu Rina menerima surel perubahan status.
  7. Catatan: jika ia memilih "Belum teratasi" atau kepuasan 1–2 tanpa mencentang, tiket tetap ditandai `skor_rendah` untuk ditinjau petugas, dengan pesan sukses biasa.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `lacak.survei` (lacak.tsx:311) | Survei dibuka | Laporan contoh sudah Selesai. Tekan "Isi Survei Kepuasan". | Pengguna menekan tombol (halaman survei contoh terbuka) |
| 2 | `survei.tiket` (survei.tsx:114) | Periksa tiketnya | Pastikan nomor dan judul sesuai laporan Anda. | Klik "Lanjut" |
| 3 | `survei.unsur` (survei.tsx:209) | Jawab sembilan pertanyaan | Pilih satu jawaban di setiap pertanyaan. Semua wajib diisi. | Kesembilan unsur terjawab |
| 4 | `survei.teratasi` (survei.tsx:239) | Masalahnya teratasi? | Untuk latihan ini, pilih "Sebagian teratasi". | `teratasi` = `sebagian` |
| 5 | `survei.tinjau-ulang` (survei.tsx:250) | Minta ditinjau ulang | Centang kotak ini agar petugas meninjau kembali laporan Anda. | `tinjau_ulang` = true |
| 6 | `survei.kembali` (survei.tsx:275) | Satu lagi yang wajib | Jawab apakah Anda akan memakai Contact Center lagi. | `kembali` terisi dan `keseluruhan` terisi |
| 7 | `survei.kirim` (survei.tsx:329) | Kirim (latihan) | Tekan "Kirim Penilaian". Dalam latihan, jawaban tidak disimpan. | Pengguna menekan tombol (dicegat) |
| 8 | `latihan.hasil-survei` (panel contoh baru) | Sesudah dikirim | Anda kembali ke Lacak dengan pesan terima kasih. Status tetap Selesai sampai petugas memutuskan membuka kembali, dan kabarnya dikirim lewat email. | Klik "Selesai" |

- **Data latihan:** tiket contoh berstatus `selesai`, belum disurvei, `boleh_isi` true; kuesioner dari `SurveyQuestionnaire::forPage()`. Yang TIDAK boleh terjadi: token reCAPTCHA aksi `survei`, POST `/lacak/survei`, baris survei baru, perubahan IKM beranda, penanda tinjau ulang, log audit, notifikasi admin.
- **Kesalahan yang sering terjadi:** mengira tinjau ulang langsung mengubah status menjadi Diproses; tidak menemukan kotak tinjau ulang karena memilih "Teratasi sepenuhnya"; mengirim dengan pertanyaan kosong (ringkasan galat "Pilih satu jawaban untuk pertanyaan ini."). Tur menunggu setiap pertanyaan wajib terjawab dan menjelaskan status di langkah 8.
- **Hasil yang terlihat:** panel contoh hasil kirim dan pratinjau Lacak dengan "Survei sudah Anda kirim" berlabel "Contoh".

### L-PUBLIK-05 · Nomor tiket lama dengan kode akses

- **Situasi:** Pak Hasan punya nomor tiket lama `TKT-1234` dari tahun lalu. Saat dicari, halaman meminta kode akses.
- **Pemeran:** tamu; varian warga pemilik yang login
- **Alur nyata di sistem:**
  1. Saat yang diketik cocok `TKT-<angka>`, kolom "Kode akses" muncul (`lacak.tsx:110`).
  2. Tanpa kode, pencarian dihentikan di klien dengan pesan "Nomor tiket format lama memerlukan kode akses. ...".
  3. Dengan kode, GET `/lacak/TKT-1234?kode=XXXXXXXX`. Server mencocokkan `lookup_token` (8 karakter, tidak peka huruf besar/kecil). Salah kode: "Tiket Tidak Ditemukan" ditambah "Untuk nomor format lama, pastikan kode akses yang Anda masukkan benar."
  4. Kode akses bisa didapat dari email tanda terima (bila email diisi), Portal Warga (laporan berakun), atau petugas (admin melihat "kode_akses" di detail tiket, `TicketAdminDetailResource.php:23`).
  5. Warga pemilik yang login dan admin berwenang tidak perlu kode. Tautan survei untuk nomor lama otomatis membawa `?kode=` (`Ticket::surveyUrl`, `Ticket.php:168-173`).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `lacak.cari` (lacak.tsx:87) | Ketik nomor lama | Ketik nomor contoh TKT-0000000000. Kolom kode akses akan muncul. | Kolom kode akses tampil |
| 2 | `lacak.kode-akses` (lacak.tsx:111) | Kode akses | Nomor lama butuh kode 8 karakter. Ketik kode contoh LATIHAN1. | Kode terisi |
| 3 | `lacak.cari` | Cari | Tekan "Cari". Dalam latihan, tiket contoh langsung tampil. | Pengguna menekan "Cari" (dicegat) |
| 4 | `lacak.status` (lacak.tsx:245) | Ditemukan | Kode yang benar membuka tiket. Kode salah akan tampil sebagai "Tiket Tidak Ditemukan". | Klik "Lanjut" |
| 5 | `latihan.sumber-kode` (panel contoh baru) | Lupa kodenya? | Cari di email tanda terima atau di Portal Warga. Bila tidak ada, tanyakan ke petugas lewat chat. | Klik "Selesai" |

- **Data latihan:** nomor contoh `TKT-0000000000` dan kode `LATIHAN1` (L, I, dan 1 tidak ada di alfabet kode, sehingga tidak pernah cocok dengan kode asli). Pencarian dicegat di klien. Yang TIDAK boleh terjadi: GET ke `/lacak/...` dengan nomor atau kode contoh (bisa memakan kuota limiter pengguna).
- **Kesalahan yang sering terjadi:** mengetik kode dengan spasi (server memotong spasi depan-belakang); mengira kode salah berarti tiket dihapus. Tur menjelaskan bahwa hasil "tidak ditemukan" juga berarti kode salah.
- **Hasil yang terlihat:** tiket contoh tampil; popover terakhir menunjukkan tiga sumber kode akses.

### L-PUBLIK-06 · Mencari kantor balai terdekat

- **Situasi:** Ibu Made tinggal di Kabupaten Tabanan, Bali, dan ingin datang langsung untuk berkonsultasi.
- **Pemeran:** tamu
- **Alur nyata di sistem:**
  1. Dari beranda: kartu "Kantor" → "Lihat alamat" membuka dialog direktori kantor (`kanal-resmi.tsx:126-136`, `KantorDirectoryDialog`). Dari menu: "Katalog Pengaduan" → bagian "Datang langsung ke kantor terdekat".
  2. Pengguna memilih kantor dari daftar berdasarkan lokasi yang tertulis (tidak ada pengurutan jarak). Untuk Bali: "BPPMT Denpasar" (Badung, Bali).
  3. Detail menampilkan alamat, telepon, WhatsApp, surel, jam, peta, dan "Buka di Google Maps".
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `publik.nav` (transi-header.tsx:74) | Buka Katalog Pengaduan | Tekan "Katalog Pengaduan" di menu. | Halaman `/katalog` terbuka |
| 2 | `katalog.kantor` (katalog.tsx:194) | Daftar kantor | Kantor pusat dan balai daerah tercantum bersama kabupaten dan provinsinya. | Klik "Lanjut" |
| 3 | `katalog.kantor-daftar` (kantor-direktori.tsx:62) | Pilih yang paling dekat | Untuk Bali, pilih "BPPMT Denpasar". | Kantor `denpasar` terpilih/terbuka |
| 4 | `katalog.kantor-detail` (kantor-direktori.tsx:116) | Alamat dan kontak | Periksa jam layanan dan hubungi lewat telepon atau WhatsApp sebelum datang. | Klik "Lanjut" |
| 5 | `katalog.kantor-maps` (kantor-direktori.tsx:199) | Petunjuk arah | "Buka di Google Maps" membuka rute di tab baru. Dalam latihan, tautan hanya disorot. | Klik "Lanjut" |
| 6 | `katalog.tanya-tara` (katalog.tsx:204) | Tidak perlu datang? | Banyak urusan bisa selesai lewat chat, dan TARA meneruskan ke balai yang tepat. | Klik "Selesai" |

- **Data latihan:** tidak perlu; data kantor publik dan hanya dibaca. Yang TIDAK boleh terjadi: membuka tautan telepon, WhatsApp, surel, atau Google Maps secara otomatis.
- **Kesalahan yang sering terjadi:** memilih kantor pusat padahal ada balai di wilayahnya; datang di luar jam layanan. Tur mengarahkan ke kantor yang lokasinya cocok dan menyorot jam layanan.
- **Hasil yang terlihat:** detail BPPMT Denpasar terbuka di halaman Katalog.

### L-PUBLIK-07 · Pengunjung dengan kebutuhan aksesibilitas

- **Situasi:** Pak Amir (62 tahun) kesulitan membaca teks kecil dan memakai keyboard karena tangannya gemetar saat memakai tetikus.
- **Pemeran:** tamu
- **Alur nyata di sistem:**
  1. Tombol "Aksesibilitas" (tepi kiri / kiri bawah) atau menu ponsel "Aksesibilitas" membuka panel; Escape menutup dan mengembalikan fokus ke tombol.
  2. Ukuran teks A++ (130%), "Kontras tinggi", "Penanda fokus tebal", "Hentikan animasi". Nilai tersimpan di `localStorage` `cc-a11y`, berlaku di semua halaman publik pada peramban itu.
  3. Tautan "Langsung ke konten utama" muncul saat Tab pertama.
  4. Formulir memakai label, `aria-invalid`, dan ringkasan galat yang menerima fokus.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `publik.lompat-konten` (tara-shell.tsx:236 / beranda-transi.tsx:239) | Mulai dengan keyboard | Tekan tombol Tab. Tautan "Langsung ke konten utama" muncul untuk melewati menu. | Pengguna menekan Tab, atau "Lanjut" |
| 2 | `publik.aksesibilitas` (accessibility.tsx:166) | Buka pengaturan | Tekan tombol Aksesibilitas, atau tekan Enter saat tombol ini terpilih. | Panel terbuka |
| 3 | `akses.ukuran-teks` (accessibility.tsx:217) | Perbesar teks | Pilih "A++" untuk teks 130%. | `a11y.text` = 2 |
| 4 | `akses.sakelar` (accessibility.tsx:266) | Kontras dan fokus | Nyalakan "Kontras tinggi" dan "Penanda fokus tebal". | Kedua sakelar aktif |
| 5 | `akses.sakelar` | Kurangi gerakan | Nyalakan "Hentikan animasi" bila gerakan di layar mengganggu. | Klik "Lanjut" |
| 6 | `akses.tombol` (accessibility.tsx:166) | Tersimpan | Tekan Escape untuk menutup panel. Pengaturan tetap berlaku saat Anda pindah halaman. | Panel tertutup |
| 7 | `akses.atur-ulang` (accessibility.tsx:309) | Kembalikan bila perlu | Buka panel lagi dan tekan "Atur ulang semua" untuk kembali ke tampilan awal. | Klik "Selesai" |

- **Data latihan:** tidak ada; perubahan pengaturan sungguhan dan memang diinginkan. Di akhir, tur bertanya "Pertahankan pengaturan ini?" dengan pilihan "Pertahankan" dan "Kembalikan seperti semula" (mengembalikan nilai sebelum latihan, bukan sekadar "Atur ulang semua").
- **Kesalahan yang sering terjadi:** panel tertutup karena klik di luar; tidak tahu pengaturan hanya untuk peramban itu. Tur menunggu panel terbuka di setiap langkah panel dan menjelaskan penyimpanan di langkah 6.
- **Hasil yang terlihat:** teks besar, kontras tinggi, penanda fokus tebal, lencana angka di tombol Aksesibilitas.

### L-PUBLIK-08 · Survei untuk laporan yang dibuat dengan akun

- **Situasi:** Ibu Lina melapor saat masuk akun warga. Belakangan ia membuka tautan survei dari email di HP yang tidak sedang login.
- **Pemeran:** tamu yang ternyata pemilik akun warga
- **Alur nyata di sistem:**
  1. Lacak menampilkan "Masuk untuk mengisi survei" (`boleh_survei` false).
  2. Halaman survei menampilkan kartu "Masuk untuk mengisi survei" dan tombol "Masuk dengan NIK"; URL survei disimpan di `url.intended`.
  3. Setelah masuk dengan akun pemilik, pengguna kembali ke halaman survei dan formulir tampil.
  4. Bila yang masuk akun lain, formulir tetap terkunci; bila tetap mengirim lewat cara lain, server menolak dengan "Survei hanya dapat diisi oleh pelapor tiket ini. Silakan masuk terlebih dahulu."
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `lacak.survei` (lacak.tsx:311) | Laporan berakun | Tombolnya bertuliskan "Masuk untuk mengisi survei" karena laporan dibuat dengan akun warga. | Klik "Lanjut" |
| 2 | `survei.pemberitahuan` (survei.tsx:99) | Masuk dulu | Penilaian harus dari pelapor sendiri. Masuk dengan akun yang dipakai saat melapor. | Klik "Lanjut" |
| 3 | `survei.masuk` (survei.tsx:423) | Kembali otomatis | Setelah masuk, Anda langsung dikembalikan ke halaman survei ini. Dalam latihan, halaman Masuk tidak dibuka. | Klik "Selesai" |

- **Data latihan:** tiket contoh `selesai` dengan `boleh_isi` false. Yang TIDAK boleh terjadi: membuka `/masuk` atau menyimpan `url.intended` di sesi.
- **Kesalahan yang sering terjadi:** mencoba masuk dengan akun keluarga; mengira tautan email rusak. Tur menjelaskan alasan pembatasan.
- **Hasil yang terlihat:** pengguna tahu harus masuk dengan akun pelapor.

---

## 7. Anchor yang perlu ditambah

Semua berkas relatif terhadap `sigap/resources/js/`. Baris menunjuk elemen tempat atribut dipasang.

| `data-tour` | Berkas:baris | Elemen |
|---|---|---|
| `publik.nav` | components/sigap/transi-header.tsx:74 | `<nav aria-label="Navigasi utama">` |
| `publik.tema` | components/sigap/transi-header.tsx:94 | `<ThemeToggle>` (teruskan prop ke tombol di accessibility.tsx:28) |
| `publik.chat-header` | components/sigap/transi-header.tsx:95 | tombol "Chat TARA" |
| `publik.akun` | components/sigap/transi-header.tsx:102 | tautan "Masuk"/"Portal Saya" |
| `publik.menu-tombol` | components/sigap/transi-header.tsx:108 | tombol "Buka menu" |
| `publik.menu-ponsel` | components/sigap/transi-header.tsx:121 | `#menu-ponsel` |
| `publik.menu-tema` | components/sigap/accessibility.tsx:52 | tombol `ThemeMenuRow` |
| `publik.menu-akses` | components/sigap/accessibility.tsx:86 | tombol `AccessibilityMenuRow` |
| `publik.aksesibilitas` / `akses.tombol` | components/sigap/accessibility.tsx:166 | tombol melayang Aksesibilitas |
| `akses.panel` | components/sigap/accessibility.tsx:191 | `#panel-aksesibilitas` |
| `akses.ukuran-teks` | components/sigap/accessibility.tsx:217 | fieldset "Ukuran teks" |
| `akses.tema` | components/sigap/accessibility.tsx:243 | fieldset "Tema" |
| `akses.sakelar` | components/sigap/accessibility.tsx:266 | daftar sakelar |
| `akses.atur-ulang` | components/sigap/accessibility.tsx:309 | tombol "Atur ulang semua" |
| `publik.tara-launcher` | components/sigap/tara-shell.tsx:79 | pembungkus `TaraLauncher` |
| `publik.lompat-konten` | components/sigap/tara-shell.tsx:236; pages/public/beranda-transi.tsx:239 | tautan "Langsung ke konten utama" |
| `publik.footer-informasi` | components/sigap/tara-shell.tsx:128 | grid kolom footer |
| `publik.flash` | components/sigap/tara-form.tsx:290 | `FlashNotice` |
| `beranda.hero` | pages/public/beranda-transi.tsx:270 | `<section>` Hero |
| `beranda.mulai-chat` | pages/public/beranda-transi.tsx:299 | tombol "Mulai chat dengan TARA" |
| `beranda.lacak` | pages/public/beranda-transi.tsx:306 | tautan "Lacak tiket" |
| `beranda.tanya` | pages/public/beranda-transi.tsx:430 | `<form>` JustType |
| `beranda.contoh-tanya` | pages/public/beranda-transi.tsx:488 | pembungkus contoh pertanyaan |
| `beranda.alur` | pages/public/beranda-transi.tsx:526 | `<section>` Journey |
| `beranda.program-5t` | components/sigap/program-5t.tsx:121 | `<ul>` kartu program |
| `beranda.maklumat` | components/sigap/maklumat-pelayanan.tsx:101 | tombol gambar maklumat |
| `beranda.ikm` | components/sigap/maklumat-pelayanan.tsx:54 | `<div role="group">` HasilIkm |
| `beranda.kepercayaan` | pages/public/beranda-transi.tsx:606 | `<section>` Trust |
| `beranda.berita` | pages/public/beranda-transi.tsx:702 | `<section>` berita |
| `beranda.kanal-resmi` | components/sigap/kanal-resmi.tsx:151 | `<section aria-labelledby="kanal-pengaduan">` |
| `beranda.faq` | pages/public/beranda-transi.tsx:838 | `<section>` FAQ |
| `formulir.ringkasan-galat` | pages/public/formulir-pengaduan.tsx:164 | `<ErrorSummary>` |
| `formulir.data-pelapor` | pages/public/formulir-pengaduan.tsx:166 | Section 1 |
| `formulir.email` | pages/public/formulir-pengaduan.tsx:194 | Field "Email" |
| `formulir.judul` | pages/public/formulir-pengaduan.tsx:231 | Field "Judul Laporan" |
| `formulir.uraian` | pages/public/formulir-pengaduan.tsx:243 | Field "Uraian Laporan" |
| `formulir.kategori` | pages/public/formulir-pengaduan.tsx:262 | Field "Kategori" |
| `formulir.dampak` | pages/public/formulir-pengaduan.tsx:281 | Field "Tingkat Dampak" |
| `formulir.provinsi` | pages/public/formulir-pengaduan.tsx:306 | Field "Provinsi" |
| `formulir.lokasi` | pages/public/formulir-pengaduan.tsx:320 | Field "Kabupaten / Kawasan / Desa" |
| `formulir.koordinat` | pages/public/formulir-pengaduan.tsx:340 | input koordinat |
| `formulir.gps` | pages/public/formulir-pengaduan.tsx:350 | tombol "Pakai lokasi saya" |
| `formulir.privasi` | pages/public/formulir-pengaduan.tsx:368 | fieldset `#visibility` |
| `formulir.lampiran` | pages/public/formulir-pengaduan.tsx:394 | `<AttachmentPicker>` (teruskan ke pembungkus di tara-form.tsx:196) |
| `formulir.pernyataan` | pages/public/formulir-pengaduan.tsx:408 | label kotak centang |
| `formulir.kirim` | pages/public/formulir-pengaduan.tsx:438 | `<SubmitButton>` |
| `formulir.setelah-kirim` | pages/public/formulir-pengaduan.tsx:447 | kartu "Setelah Anda mengirim" |
| `formulir.tanya-tara` | pages/public/formulir-pengaduan.tsx:464 | kartu "Bingung mengisi?" |
| `lacak.cari` | pages/public/lacak.tsx:87 | `<form>` pencarian |
| `lacak.kode-akses` | pages/public/lacak.tsx:111 | blok "Kode akses" |
| `lacak.tidak-ditemukan` | pages/public/lacak.tsx:159 | kartu "Tiket Tidak Ditemukan" |
| `lacak.nomor` | pages/public/lacak.tsx:243 | `<h2>` nomor tiket |
| `lacak.status` | pages/public/lacak.tsx:245 | pil status |
| `lacak.tahapan` | pages/public/lacak.tsx:251 | `<ol aria-label="Tahapan penanganan">` |
| `lacak.rincian` | pages/public/lacak.tsx:302 | `<dl>` rincian |
| `lacak.survei` | pages/public/lacak.tsx:312 | kotak survei (status selesai) |
| `lacak.riwayat` | pages/public/lacak.tsx:349 | `<section>` Riwayat Penanganan |
| `lacak.tanya-tara` | pages/public/lacak.tsx:204 | tombol "Ada pertanyaan soal tiket ini?" |
| `survei.pemberitahuan` | pages/public/survei.tsx:415 | `<section>` di komponen `Notice` (dipakai di :91, :95, :99) |
| `survei.masuk` | pages/public/survei.tsx:423 | tautan "Masuk dengan NIK" |
| `survei.tiket` | pages/public/survei.tsx:114 | kartu "Pengaduan yang dinilai" |
| `survei.unsur` | pages/public/survei.tsx:209 | Section 1 |
| `survei.keseluruhan` | pages/public/survei.tsx:230 | Choices `keseluruhan` |
| `survei.teratasi` | pages/public/survei.tsx:239 | Choices `teratasi` |
| `survei.tinjau-ulang` | pages/public/survei.tsx:250 | label kotak tinjau ulang |
| `survei.kembali` | pages/public/survei.tsx:275 | Choices `kembali` |
| `survei.masukan` | pages/public/survei.tsx:286 | Section 3 |
| `survei.profil` | pages/public/survei.tsx:304 | Section 4 |
| `survei.kirim` | pages/public/survei.tsx:329 | section tombol "Kirim Penilaian" |
| `katalog.kanal-resmi` | pages/public/katalog.tsx:110 | `<section aria-labelledby="kanal-resmi">` |
| `katalog.kanal-nasional` | pages/public/katalog.tsx:128 | article "Kanal Nasional" |
| `katalog.kanal-pegawai` | pages/public/katalog.tsx:149 | article kanal pegawai |
| `katalog.layanan-informasi` | pages/public/katalog.tsx:164 | article "Layanan Publik dan Informasi" |
| `katalog.kantor` | pages/public/katalog.tsx:194 | `<KantorAccordion>` |
| `katalog.kantor-daftar` | components/sigap/kantor-direktori.tsx:62 | `KantorList` |
| `katalog.kantor-detail` | components/sigap/kantor-direktori.tsx:116 | `KantorDetail` |
| `katalog.kantor-maps` | components/sigap/kantor-direktori.tsx:199 | tautan "Buka di Google Maps" |
| `katalog.tanya-tara` | pages/public/katalog.tsx:204 | tombol "Tanya TARA" di kartu samping |
| `peta.ringkasan` | pages/public/peta.tsx:44 | `<span>` ringkasan di subtitle |
| `peta.pilih-provinsi` | pages/public/peta.tsx:54 | pembungkus pemilih "Provinsi" |
| `peta.peta` | pages/public/peta.tsx:99 | `<ProvinceMap>` (pembungkus `<section>` :79) |
| `peta.daftar` | pages/public/peta.tsx:123 | `<section aria-labelledby="judul-peringkat">` |
| `info.alur` | pages/public/pedoman-layanan.tsx:31 | Section "Alur Penanganan Pengaduan" |
| `info.sla` | pages/public/pedoman-layanan.tsx:61 | Section "Standar Waktu Layanan (SLA)" |
| `latihan.hasil-kirim`, `latihan.hasil-email`, `latihan.pratinjau-lacak`, `latihan.hasil-survei`, `latihan.sumber-kode` | komponen baru mode latihan (lihat `09-arsitektur-teknis.md`) | panel contoh berlabel "Contoh" |

Saat ini belum ada satu pun atribut `data-tour` di `resources/js`.

---

## 8. Temuan

1. **Formulir pengaduan publik tidak ditautkan dari beranda maupun katalog.** `/pengaduan/baru` hanya ditautkan dari chat ("Form Pengaduan Masyarakat", `chat.tsx:134`), Portal Warga, dan formulir internal. Padahal jejak halaman formulir berbunyi "Beranda › Katalog Pengaduan › Formulir Pengaduan" (`formulir-pengaduan.tsx:153`) dan Katalog tidak punya kartu ke formulir. Tur S-PUBLIK-01 karena itu mengarahkan ke chat. Perlu keputusan: tambah kartu formulir di Katalog/beranda, atau ubah jejak halaman.
2. **Pelapor tamu dengan privasi Rahasia tidak bisa melihat laporannya sendiri.** Setelah kirim, ia dialihkan ke `/lacak/{no}` dan melihat flash sukses sekaligus kartu "Tiket Tidak Ditemukan" (`PengaduanFormController.php:55-57` + `TicketService.php:203-205`). Ia juga tidak bisa membuka survei, padahal surel Selesai berisi tombol "Isi survei kepuasan" (`ReporterNotifier.php:52`). Kode akses tidak membuka tiket Rahasia. Perlu: izinkan tiket Rahasia dibuka dengan kode akses yang benar, atau tampilkan peringatan sebelum kirim (T-PUBLIK-02 hanya menambal di sisi tur).
3. **Deskripsi pilihan privasi kurang lengkap.** "Anonim: Nama Anda disembunyikan." tidak menyebut bahwa judul dan uraian tetap terbuka bagi siapa pun yang tahu nomornya (`TicketResource.php:36-37`). "Publik: Nama Anda tidak disembunyikan." padahal nama tetap disamarkan "B*** S***".
4. **Kebijakan Privasi tidak sesuai kode.** Bagian "4. Klasifikasi Privasi Laporan" menyebut dua pilihan "Publik (Anonim)" dan "Privat (Rahasia)", dan bahwa laporan Rahasia hanya dibuka "Agen Verifikator yang memegang kasus" (`kebijakan-privasi.tsx:38-44`). Di kode ada tiga pilihan, dan semua admin yang punya akses fitur Tiket dengan cakupan yang mencakup tiket melihat identitas lengkap (`TicketPolicy.php:34-39`, `TicketAdminDetailResource.php`).
5. **Persetujuan Syarat & Kebijakan Privasi tidak divalidasi server.** `agree` hanya menonaktifkan tombol di klien (`formulir-pengaduan.tsx:438`); `StorePengaduanRequest` tidak punya aturan `accepted`, dan nilai itu tidak disimpan. Klien API atau formulir yang dimanipulasi bisa mengirim tanpa persetujuan dan tidak ada jejak persetujuan.
6. **Provinsi wajib hanya di klien.** Server `nullable` (`StorePengaduanRequest.php:61`), sehingga kiriman tanpa provinsi tetap diterima dan tidak masuk Peta Wilayah.
7. **Teks Maklumat Pelayanan tidak sesuai kuesioner versi 3.** "Nilai 9 aspek layanan: Mulai dari kemudahan melapor, kecepatan tanggapan, sampai kejelasan informasi" (`maklumat-pelayanan.tsx:28`) memakai aspek versi 2; versi 3 adalah unsur U1–U9 (persyaratan, prosedur, waktu, biaya, ...). "indeks 0–100" padahal rentang indeks 25–100 (`SurveyQuestionnaire.php:167-176`). Poin pertama juga menjanjikan tautan survei dikirim, padahal hanya bila ada alamat surel dan surel aktif.
8. **Gambar maklumat masih berkas contoh** (`maklumat-pelayanan.tsx:11-17`). Langkah tur yang menyorot naskah sebaiknya menunggu pindaian resmi.
9. **Subjudul halaman survei selalu menyebut "telah selesai ditangani"** (`survei.tsx:79-81`), juga saat kartu "Survei belum dibuka" tampil untuk tiket yang belum selesai.
10. **Tahapan untuk tiket Ditolak menyesatkan.** `current` dipaksa 2 (`lacak.tsx:227`), sehingga "Diverifikasi" tampil sudah lewat dan "Diproses" tampil sedang berjalan, walau tiket ditolak langsung dari Menunggu.
11. **Respons awal "5 hari" tidak konsisten.** Formulir: "Ditanggapi paling lambat 5 hari"; Pedoman Layanan: "Maks. 5 hari kerja" (`pedoman-layanan.tsx:18`); kode: 120 jam kalender (`TicketImpact.php:37-44`). Target respons juga tidak disimpan atau ditampilkan di Lacak; yang tampil hanya "Tenggat SLA" (penyelesaian).
12. **Petunjuk kode akses di Lacak tidak menyebut email.** "Lihat di portal warga ... atau minta ke petugas" (`lacak.tsx:126`, `:75`), padahal surel tanda terima memuat "Kode akses" (`ReporterNotifier.php:150-152`).
13. **Teks Peta Wilayah menyebut data dari chat.** "Dihitung dari provinsi asal yang diisi warga saat bertanya ke TARA atau mengirim pengaduan" (`peta.tsx:82`), sedangkan server hanya menghitung tiket (`PublicController.php:88`). Percakapan tanpa tiket tidak dihitung.
14. **"Atur ulang semua" memaksa tema Terang**, bukan "Ikuti sistem" (`accessibility.tsx:313`). Pengguna yang sebelumnya mengikuti sistem gelap akan berpindah ke terang.
15. **Halaman `/panduan` masih tertaut di menu utama dan footer** ("Panduan", "Panduan Layanan", `transi-header.tsx:17`, `tara-shell.tsx:111`), padahal isinya dinyatakan usang. Bila Pusat Panduan menggantikannya, tautan ini perlu diarahkan ulang.
16. **Survei untuk tiket berakun: tombol "Masuk dengan NIK"** mengarah ke `/masuk` tanpa menjelaskan bahwa akun yang dipakai harus akun yang sama saat melapor; bila masuk dengan akun lain, kartu yang sama tampil lagi tanpa pesan berbeda (`survei.tsx:98-102`).
17. **Notifikasi admin dan surel bergantung konfigurasi.** Surel pelapor dilewati diam-diam bila `notifications.reporter_email` mati atau SMTP gagal (`ReporterNotifier.php:115-138`), sementara panel "Setelah Anda mengirim" menjanjikan kabar lewat email. Tur menulis "bila email diisi" agar tidak menjanjikan berlebihan.
