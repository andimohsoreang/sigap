# 03 · Akun Warga dan Pegawai

Bagian ini merencanakan tur interaktif untuk siklus akun warga (daftar, verifikasi email, masuk, lupa kata sandi, aktivasi akun dari petugas), Portal Warga, dan jalur pegawai lewat Formulir Pengaduan Internal. Semua aturan di bawah diambil dari kode di `sigap/` (path di bawah relatif terhadap `sigap/`). Format, kode tur, dan nada mengikuti `00-aturan-penulisan.md`.

Ringkasan keputusan:

- Tur warga dibagi menjadi tur sambutan `S-WARGA` (sekali, saat pertama kali membuka Portal Warga), tur fitur `F-AKUN-*` (halaman akun publik) dan `F-PORTAL-*` (Portal Warga), tips `T-AKUN-*` / `T-PORTAL-*`, dan latihan kasus `L-AKUN-*` / `L-PORTAL-*`.
- **Tur pegawai dirancang sebagai alur tamu.** Peran `pegawai` ada di enum tetapi tidak pernah diberikan ke akun mana pun dan tidak punya halaman (lihat bagian 3.1). Pegawai memakai `/pengaduan/internal` tanpa masuk. Kode tur pegawai: `F-INTERNAL-01`, `L-INTERNAL-01`.
- Semua halaman di bagian ini adalah halaman publik atau halaman warga. Sesuai aturan mode latihan, **latihan tidak membuat data**: tombol yang mengirim data dinonaktifkan selama tur, dan halaman yang butuh data (tautan aktivasi, tiket di portal, halaman survei) memakai contoh yang dirender di sisi browser saja. Rinciannya di bagian 8.

---

## 1. Siklus akun warga menurut kode

### 1.1 Daftar mandiri (`/daftar`)

- Rute: `GET /daftar` dan `POST /daftar` di dalam grup `guest` (`routes/web.php:86-87`). Pengguna yang sudah masuk dialihkan ke Beranda (`bootstrap/app.php:80`, `redirectUsersTo`). POST dibatasi limiter `akun`.
- Halaman `resources/js/pages/public/daftar.tsx`. Judul "Daftar Akun Warga", tombol kirim "Daftar" (`daftar.tsx:188-195`). Tombol nonaktif sampai kotak persetujuan dicentang (`disabled={busy || !data.setuju}`, `daftar.tsx:188`).
- Kolom dan aturan (`app/Http/Requests/RegisterWargaRequest.php:40-58`):

| Kolom di layar | Nama field | Aturan server | Pesan galat |
|---|---|---|---|
| "NIK (KTP)" * | `nik` | wajib, 16 digit, belum terdaftar (dicek lewat `User::findByNik`) | "NIK harus 16 digit angka." / "NIK ini sudah terdaftar. Silakan masuk, atau gunakan Lupa kata sandi." |
| "Nama Lengkap" * | `nama` | wajib, 2 sampai 150 karakter | "Nama lengkap wajib diisi." |
| "Email" * | `email` | wajib, format email, unik | "Email wajib diisi untuk verifikasi akun dan atur ulang kata sandi." / "Email sudah dipakai akun lain." |
| "No. Telepon / WA" | `telepon` | opsional, harus diawali 08 atau 62 | "Nomor telepon harus diawali 08 atau 62." |
| "Kata Sandi" * dan "Ulangi Kata Sandi" * | `password`, `password_confirmation` | minimal 8, berisi huruf dan angka, harus sama | "Konfirmasi kata sandi tidak cocok." |
| Kotak "Saya menyetujui Syarat & Ketentuan serta Kebijakan Privasi Contact Center." | `setuju` | wajib dicentang | "Anda harus menyetujui Syarat & Ketentuan serta Kebijakan Privasi." |
| reCAPTCHA v3 (tidak terlihat) | `recaptcha_token` | aksi `daftar` | ditampilkan oleh `RecaptchaNotice` |

- Kolom NIK di browser hanya menerima angka dan maksimal 16 karakter (`daftar.tsx:78-80`). Email dikecilkan hurufnya di server (`RegisterWargaRequest.php:31-37`).
- Yang terjadi di belakang (`app/Services/AccountService.php:28-46`): akun dibuat dengan peran `warga`, aktif; NIK disimpan terenkripsi dan dicari lewat `nik_hash` (`app/Models/User.php:69`, `:75-86`); warga **langsung masuk**; Log Aktivitas `account.registered`; email verifikasi dikirim lewat antrean. Kegagalan SMTP tidak menggagalkan pendaftaran, hanya dicatat di log (`AccountService.php:58-65`).
- Setelah itu pengguna dialihkan ke `/verifikasi-email` (`app/Http/Controllers/Web/DaftarController.php:26-32`).

### 1.2 Verifikasi email

- Rute di grup `auth` (`routes/web.php:97-104`):
  - `GET /verifikasi-email` (halaman tunggu),
  - `GET /verifikasi-email/{id}/{hash}` (tautan dari email, middleware `signed` dan `throttle:6,1`),
  - `POST /verifikasi-email/kirim-ulang` (limiter `akun`),
  - `POST /verifikasi-email/ganti` (limiter `akun`).
- Email: `app/Notifications/VerifikasiEmail.php`, subjek "[Contact Center] Verifikasi email akun Anda", tombol "Verifikasi email", isi menyebut tautan **berlaku 60 menit** (`VerifikasiEmail.php:25-31`). Dikirim lewat antrean (`ShouldQueue`), setelah transaksi selesai.
- Halaman `resources/js/pages/public/verifikasi-email.tsx`, judul "Periksa email Anda". Email ditampilkan tersamar, misalnya `bu***@gmail.com` (`User::maskedEmail`, `User.php:99-108`).
  - Tombol "Kirim ulang tautan" (`verifikasi-email.tsx:64-75`). Pesan sukses: "Tautan verifikasi baru sudah dikirim. Periksa juga folder Spam." (`VerifikasiEmailController.php:70`).
  - Tautan "Ganti email" membuka kolom "Email yang benar" dan tombol "Simpan & kirim tautan" (`verifikasi-email.tsx:77-104`). Server mewajibkan email unik selain akun sendiri, lalu mengosongkan `email_verified_at` dan mengirim tautan baru (`AccountService.php:49-55`). Pesan sukses: "Email diperbarui. Tautan verifikasi sudah dikirim ke alamat baru." (`VerifikasiEmailController.php:93`).
  - Bila akun tidak punya email (akun dari petugas tanpa email), halaman langsung menampilkan kolom "Email" (`hasEmail` false, `verifikasi-email.tsx:25`, `:53-55`).
  - Kaki halaman: "Tidak menerima email? Periksa folder Spam atau Promosi." dan tombol "Keluar" (`verifikasi-email.tsx:106-113`).
- Saat tautan diklik (`VerifikasiEmailController.php:46-58`): akun ditandai terverifikasi, Log Aktivitas `account.email_verified`, lalu dialihkan ke `/portal-warga` dengan pesan "Email Anda terverifikasi. Selamat datang di Portal Warga."
- Hal yang perlu dijelaskan di tur, karena sering membingungkan:
  - Tautan butuh sesi masuk (grup `auth`). Bila dibuka di peramban lain yang belum masuk, pengguna diarahkan ke `/masuk` dulu, lalu kembali ke tautan setelah masuk.
  - Tautan hanya sah untuk akun yang sedang masuk (`EmailVerificationRequest` mencocokkan id dan hash email). Setelah "Ganti email", tautan lama tidak berlaku karena hash email berubah.
  - Halaman tunggu mengalihkan admin ke `/admin` dan akun yang sudah boleh membuka portal ke `/portal-warga` (`VerifikasiEmailController.php:27-44`).

### 1.3 Masuk (`/masuk`)

- Rute `GET/POST /masuk` di grup `guest` (`routes/web.php:82-84`), POST memakai limiter `login`.
- Halaman `resources/js/pages/public/masuk.tsx`. Judul "Masuk", subjudul "Warga dengan NIK, petugas dan admin dengan username." (`masuk.tsx:80-83`). Kolom "NIK / Username" (placeholder "16 digit NIK atau username"), "Kata Sandi" dengan tombol "Tampilkan sandi", tautan "Lupa kata sandi?", kotak "Ingat saya", tombol "Masuk" (`masuk.tsx:94-190`). Kaki halaman: "Daftar di sini", "Chat dengan TARA", "ajukan pengaduan tanpa masuk" (`masuk.tsx:192-214`).
- Aturan (`app/Services/AuthService.php:30-59`):
  - Isian tepat 16 digit angka diperlakukan sebagai NIK (`app/Support/Nik.php:51-54`), selain itu sebagai username.
  - Akun tidak ada, sandi salah, atau akun nonaktif semuanya menghasilkan pesan yang sama: "NIK/username atau kata sandi salah." Log Aktivitas `auth.login_failed` dengan alasan (NIK disamarkan).
  - "Ingat saya" diteruskan ke `Auth::login($user, $remember)` sehingga sesi bertahan setelah peramban ditutup.
- Tujuan setelah masuk (`MasukController.php:44-46`): halaman yang tadi diminta (`redirect()->intended`), atau `/admin` untuk admin, atau `/portal-warga` untuk selain admin. Akun daftar mandiri yang belum verifikasi akan dibelokkan lagi oleh `portal.verified` ke `/verifikasi-email`.
- Batas percobaan (`app/Providers/AppServiceProvider.php:41-50`): 5 kali per menit per NIK/username + IP, 20 kali per menit per IP, 30 kali per jam per NIK/username dari IP mana pun. Saat batas terlampaui, formulir menampilkan "Terlalu banyak percobaan. Silakan coba lagi dalam N detik." di bawah kolom NIK / Username (`bootstrap/app.php:93-107`).
- Keluar: `POST /keluar` (`routes/web.php:94`), Log Aktivitas `auth.logout`, kembali ke Beranda.

### 1.4 Lupa kata sandi lewat email (`/lupa-sandi`)

- Rute di grup `guest` (`routes/web.php:89-92`), POST memakai limiter `akun`.
- Halaman `resources/js/pages/public/lupa-sandi.tsx`: kolom "NIK atau Email", tombol "Kirim tautan", kotak bantuan "Tidak punya email, atau emailnya sudah tidak aktif?" dengan tombol "Minta bantuan petugas lewat chat" yang membuka chat dengan pertanyaan "Saya lupa kata sandi dan tidak punya email" (`lupa-sandi.tsx:76-85`), dan catatan "Petugas yang lupa kata sandi: hubungi Super Admin." (`:86`).
- Aturan (`AccountService.php:72-95`): hanya akun **warga aktif yang punya email** yang dikirimi tautan. Pesan di layar selalu sama, ada atau tidak akunnya: "Bila NIK atau email tersebut terdaftar sebagai akun warga, tautan atur ulang kata sandi sudah dikirim ke email akun. Tautan berlaku 60 menit." (`LupaSandiController.php:25`). Ada reCAPTCHA aksi `lupa_sandi`.
- Email `app/Notifications/AturUlangSandi.php`: subjek "[Contact Center] Atur ulang kata sandi", tombol "Atur ulang kata sandi", berlaku 60 menit dan sekali pakai (`config/auth.php:99`). Broker juga menahan permintaan berulang untuk akun yang sama selama 60 detik (`config/auth.php:100`).
- Halaman `resources/js/pages/public/atur-ulang-sandi.tsx`: judul "Buat Kata Sandi Baru", keterangan "Setelah disimpan, semua perangkat lain yang masuk dengan akun ini akan dikeluarkan.", kolom "Email akun" (hanya baca), "Kata Sandi Baru", "Ulangi Kata Sandi Baru", tombol "Simpan kata sandi", tautan "Minta tautan baru".
- Setelah disimpan (`AccountService.php:103-122`): sandi diganti, email sekaligus ditandai terverifikasi (tautan dari email membuktikan kepemilikan), sesi lain dan token API dicabut, Log Aktivitas `account.password_reset`. Pengguna diarahkan ke `/masuk` dengan pesan "Kata sandi berhasil diubah. Silakan masuk dengan kata sandi baru." Tautan kedaluwarsa menghasilkan "Tautan atur ulang tidak valid atau sudah kedaluwarsa. Silakan minta tautan baru." (`LupaSandiController.php:80-84`).

### 1.5 Akun yang dibuatkan petugas lewat chat, dan aktivasinya

Alur ini dimulai di sisi petugas (tur petugasnya ada di bagian Kotak Masuk). Yang perlu diketahui untuk tur warga:

- Warga bisa meminta lewat chip "Buatkan akun" di halaman chat (`resources/js/pages/public/chat.tsx:122`), yang mengirim "Saya mau dibuatkan akun Contact Center".
- Petugas dengan fitur Kotak Masuk tingkat Kelola memakai `POST /admin/chat/{conversation}/akun` (`app/Http/Controllers/Web/ContactCenterController.php:153-193`). Data: NIK, nama sesuai KTP, nomor HP dan email opsional, dan centang konfirmasi identitas sudah dicek.
- Di belakang (`app/Services/StaffRegistrationService.php:46-84`):
  - akun warga dibuat dengan kata sandi acak yang tidak diketahui siapa pun, `registered_by` = petugas;
  - nama tamu di percakapan diganti nama resmi;
  - tiket yang sudah terbit dari percakapan itu dikaitkan ke akun (`linkTicket`, `:198-210`);
  - bila ada email, email verifikasi ikut dikirim;
  - tautan sekali pakai dikirim **ke chat yang sama**, berlaku **72 jam** (`VALID_HOURS`, `:32`). Isi pesan: "Petugas sudah membuatkan akun Contact Center atas nama ... Tautan berlaku sampai ... WIB dan hanya bisa dipakai sekali. Jangan bagikan tautan ini kepada siapa pun." (`:234-250`). Di widget chat pesan ini punya tombol "Buat kata sandi" (`resources/js/components/sigap/live-chat-widget.tsx:534-544`). Bila tautan sudah tidak berlaku, tombol diganti "Tautan ini sudah tidak berlaku. Minta tautan baru ke petugas."
  - Hanya satu tautan yang berlaku pada satu waktu; kirim ulang membatalkan tautan lama (`:217-222`).
- Halaman `/aktivasi/{token}` (`routes/web.php:78-79`, di luar grup `guest`), `resources/js/pages/public/aktivasi-akun.tsx`:
  - Tautan sah: judul "Buat Kata Sandi", teks "Akun atas nama **nama** (NIK tersamar) sudah dibuat petugas. Tinggal buat kata sandi Anda.", kolom "Kata sandi" (petunjuk "Paling sedikit 8 huruf, dan harus ada angkanya.") dan "Ketik ulang kata sandi", tombol "Simpan dan masuk", catatan "Catat kata sandi ini di tempat aman. ... Petugas tidak akan pernah menanyakan kata sandi Anda." (`aktivasi-akun.tsx:63-138`).
  - Tautan tidak sah (sudah dipakai, kedaluwarsa, atau salah): judul "Tautan tidak berlaku" dan ajakan meminta tautan baru lewat chat, plus "Masuk di sini" (`aktivasi-akun.tsx:50-62`). Server menentukannya lewat `AccountActivation::findUsable` (belum dipakai dan `expires_at` belum lewat, `app/Models/AccountActivation.php:44-52`).
  - Jenis `pemulihan` (lupa sandi lewat chat) memakai halaman yang sama dengan judul "Buat Kata Sandi Baru".
- Setelah "Simpan dan masuk" (`AktivasiAkunController.php:41-71`, `StaffRegistrationService.php:146-185`): sandi disimpan, `activated_at` diisi, semua tautan lain milik akun dibatalkan, akun lain yang sedang masuk di perangkat itu dikeluarkan, warga langsung masuk, riwayat chat tamu (di perangkat ini dan asal tautan) digabung ke akunnya, Log Aktivitas `account.activated`. Tujuan: `/portal-warga` dengan pesan "Akun Anda sudah aktif. Lain kali, masuk dengan NIK dan kata sandi yang baru Anda buat."
- Akun dari petugas **tidak perlu verifikasi email** untuk membuka Portal Warga (`User::isVerifiedForPortal`, `User.php:120-123`).
- Lupa sandi lewat chat (`ContactCenterController.php:200-265`): petugas mencocokkan NIK dan nomor HP terdaftar (atau menulis catatan cara pencocokan bila akun tidak punya HP). Salah nomor dibatasi per akun. Tautan "Buat kata sandi baru" dikirim ke chat; setelah dipakai, sesi lain dicabut.

### 1.6 Penjaga akses dan pengalihan

| Kondisi | Penjaga | Hasil di layar |
|---|---|---|
| Tamu membuka `/portal-warga` | `auth` | Ke `/masuk` (`bootstrap/app.php:79`) |
| Warga daftar mandiri belum verifikasi membuka `/portal-warga` | `portal.verified` (`app/Http/Middleware/EnsurePortalVerified.php:17-28`) | Ke `/verifikasi-email` |
| Warga dari petugas (punya `registered_by`) | `portal.verified` | Lolos tanpa verifikasi email |
| Admin membuka `/portal-warga` | `role:warga` (`app/Http/Middleware/EnsureRole.php:106-112`) | Ke `/admin` |
| Warga membuka `/admin/...` | `role:admin_kawasan,super_admin` (`EnsureRole.php:114-120`) | Ke `/portal-warga` |
| Peran lain (`pegawai`) | `EnsureRole.php:122-123` | 403 "Akses khusus petugas" |
| Akun dinonaktifkan saat sedang masuk | `EnsureRole.php:62-90` | Keluar paksa, ke `/masuk` dengan flash error "Akun Anda dinonaktifkan. Hubungi admin Contact Center." (lihat Temuan 1) |
| Pengguna sudah masuk membuka `/masuk`, `/daftar`, `/lupa-sandi` | `guest` | Ke Beranda (`bootstrap/app.php:80`) |

Tautan akun di header publik: "Portal Saya" untuk warga dan "Panel Admin" untuk admin (`resources/js/components/sigap/transi-header.tsx:44-45`, dirender di `:103-106`).

### 1.7 Batas percobaan yang relevan

| Limiter | Dipakai di | Batas (`AppServiceProvider.php`) |
|---|---|---|
| `login` | `POST /masuk` | 5/menit per identitas+IP, 20/menit per IP, 30/jam per identitas (`:41-50`) |
| `akun` | daftar, lupa sandi, atur ulang, kirim ulang dan ganti email verifikasi, aktivasi | 5 per 10 menit per path+IP, 30/jam per IP (`:76-79`) |
| `throttle:6,1` | tautan verifikasi email | 6/menit |
| `lookup` | `GET /aktivasi/{token}`, lacak, survei | 30/menit per IP (`:83`) |
| `pengaduan` | `POST /pengaduan/internal`, `POST /pengaduan/baru` | 10 per 10 menit per IP (`:66`) |

Catatan untuk tur: limiter `akun` cukup ketat. Tur tidak boleh mendorong pengguna menekan "Kirim ulang tautan" berkali-kali; tips `T-AKUN-02` menjelaskan untuk menunggu dan memeriksa folder Spam dulu.

---

## 2. Portal Warga (`/portal-warga`)

Rute (`routes/web.php:253-258`): middleware `auth`, `role:warga`, `portal.verified`.

### 2.1 Isi halaman (`resources/js/pages/warga/portal.tsx`)

- **Hero**: nama warga sebagai judul, "NIK:" tersamar, nomor telepon atau "Belum diisi" (`portal.tsx:70-81`). Tombol "Buat pengaduan" ke `/pengaduan/baru` dan "Keluar" (`:82-94`).
- **Pesan flash** (`:100`): misalnya pesan sesudah verifikasi, aktivasi, hapus tiket, simpan profil.
- **"Riwayat Tiket Pengaduan"** (`:107-242`): kolom cari "Cari nomor tiket, judul, atau status..." (pencarian di browser, `:52-62`); tabel kolom "Tiket", "Judul Laporan", "Status", "Aksi". Tiap baris: nomor tiket (tautan ke `/lacak/{nomor}`), tanggal, "Kode akses" bila ada, judul, kategori (atau "Umum"), wilayah, jenis "Publik"/"Internal", label status berwarna. Kolom Aksi: ikon "Lacak tiket", ikon "Unduh lampiran", dan ikon "Hapus tiket" hanya untuk status `baru` (`:208-228`). Kaki: "Menampilkan X dari Y tiket" dan "Halaman ini menampilkan seluruh riwayat Anda." Bila kosong: "Belum ada riwayat tiket." dengan tautan "Buat pengaduan pertama Anda."
- **"Pengaturan Akun"** (`:249-354`): "NIK" (tersamar, nonaktif, petunjuk "NIK tidak dapat diubah."), "Alamat Email", "No. Telp / WhatsApp", bagian "Ganti kata sandi" ("Kata Sandi Saat Ini", "Kata Sandi Baru", "Konfirmasi Kata Sandi"), tombol "Simpan Perubahan".
- Tata letak HP: elemen memakai `flex-col-reverse` (`:102`), jadi di layar sempit "Riwayat Tiket Pengaduan" tampil **di atas** "Pengaturan Akun". Tabel bisa digeser ke samping (`overflow-x-auto`, `min-w-[560px]`), sehingga kolom Aksi bisa tersembunyi di kanan.

Data dari server (`app/Http/Controllers/Web/WargaPortalController.php:32-70`): hanya tiket dengan `reporter_id` = akun ini, terbaru dulu, tanpa paginasi. NIK lengkap tidak pernah dikirim ke browser.

### 2.2 Bagaimana tiket terhubung ke akun

Portal hanya menampilkan tiket yang `reporter_id`-nya akun ini. Jalur yang mengisi `reporter_id`:

| Jalur | Kapan terhubung | Rujukan |
|---|---|---|
| Formulir "Formulir Contact Center" `/pengaduan/baru` saat **sedang masuk sebagai warga** | Langsung saat tiket dibuat | `PengaduanFormController.php:51-52`, `StorePengaduanRequest.php:31-34` |
| API `POST /api/v1/pengaduan` dengan token warga | Langsung | `Api/V1/PengaduanController.php:45` |
| Tiket diterbitkan petugas dari chat, penanya **sedang masuk** (percakapan milik akun) | Saat petugas menekan terbitkan tiket | `AdminController.php:443-447`, `StaffRegistrationService::accountFor` (`:188-195`) |
| Tiket diterbitkan dari chat, akun **dibuatkan petugas** dari percakapan itu (sebelum atau sesudah tiket terbit) | Saat akun dibuat, atau saat tiket terbit | `StaffRegistrationService.php:65-68`, `AdminController.php:445-447` |

Yang **tidak** menghubungkan tiket:

- Tiket yang dikirim sebagai tamu lewat formulir, walaupun NIK-nya sama dengan NIK akun. Tidak ada pencocokan NIK ke akun (tidak ada kode yang mengisi `reporter_id` dari `reporter_nik`).
- Tiket dari percakapan tamu yang kemudian digabung ke akun lewat masuk biasa. `ChatService::adoptGuestConversation` (`app/Modules/ContactCenter/ChatService.php:417-441`) hanya memindahkan pesan, tidak mengubah `reporter_id` tiket yang sudah terbit. Lihat Temuan 4.
- Tiket internal pegawai (tidak pernah punya `reporter_id`, `PengaduanFormController.php:74-85`).
- Formulir publik saat masuk tidak mengisi otomatis NIK dan nama dari akun (`formulir-pengaduan.tsx:77`); NIK yang diketik boleh berbeda dari NIK akun, tetapi tiket tetap terhubung ke akun yang sedang masuk. Lihat Temuan 5.

Tur harus menyampaikan ini dengan jujur: "Tiket yang Anda kirim saat sudah masuk akan tampil di sini. Tiket yang dikirim tanpa masuk tetap bisa dilacak dengan nomor tiketnya."

### 2.3 Hapus tiket

- Tombol ikon "Hapus tiket" hanya tampil bila status `baru` (`portal.tsx:226`). Klik pertama memunculkan pilihan "Hapus" dan "Batal" di baris yang sama (`:356-391`).
- Server (`WargaPortalController.php:103-113`): 403 bila bukan pemilik, 422 bila status bukan `baru`. Penghapusan bersifat lunak (nomor tiket tidak dipakai ulang), riwayat "Tiket dihapus oleh pelapor." ditambahkan, berkas lampiran dihapus dari disk (`TicketService.php:241-260`), Log Aktivitas `ticket.deleted_by_reporter`. Pesan: "Tiket NOMOR berhasil dihapus."
- Begitu petugas mengubah status ke Verifikasi atau lebih, tombol hilang. Tur perlu menyebut bahwa setelah itu warga harus menghubungi petugas lewat chat.

### 2.4 Unduh lampiran

- Ikon "Unduh lampiran" mengarah ke `/portal-warga/tiket/{nomor}/lampiran` (`portal.tsx:218-225`). Server memeriksa pemilik, mengirim berkas, dan mencatat `ticket.attachment_downloaded` (`WargaPortalController.php:85-95`).
- Ikon tampil di **semua** baris, termasuk tiket tanpa lampiran, yang berujung halaman 404 (Temuan 2). Tur tidak boleh menyorot ikon ini pada baris tanpa lampiran.

### 2.5 Profil dan kata sandi

- `PATCH /portal-warga/profil` (`WargaPortalController.php:73-82`), aturan di `app/Http/Requests/UpdateWargaProfileRequest.php:26-48`:
  - Email opsional, unik ("Email sudah dipakai akun lain."). Kolom yang dikosongkan tidak menghapus data lama (`AccountService.php:135-149`).
  - Ganti kata sandi wajib mengisi "Kata Sandi Saat Ini" ("Masukkan kata sandi saat ini untuk mengganti kata sandi." / "Kata sandi saat ini tidak sesuai."), sandi baru minimal 8 berisi huruf dan angka, konfirmasi harus cocok.
  - NIK tidak bisa diubah (kolom nonaktif dan tidak ada di aturan server).
- Di belakang (`AccountService.php:130-174`): ganti email pada akun warga mengosongkan status verifikasi dan mengirim email verifikasi baru; ganti sandi mencabut sesi lain dan token API lain, Log Aktivitas `account.password_changed`; perubahan email/telepon dicatat `account.profile_updated`.
- Pesan sukses selalu "Profil dan kata sandi berhasil diperbarui.", juga saat hanya nomor telepon yang diubah (Temuan 6).
- Akibat penting: warga **daftar mandiri** yang mengganti email langsung terkunci dari portal sampai email baru diverifikasi (Temuan 3). Tur `F-PORTAL-02` wajib memperingatkan ini sebelum pengguna menekan "Simpan Perubahan".

### 2.6 Survei untuk tiket milik akun

- Survei hanya boleh diisi pemilik bila tiket punya `reporter_id` (`app/Services/SurveyService.php:34-37`). Tamu atau akun lain melihat kotak "Masuk untuk mengisi survei" dengan tombol "Masuk dengan NIK" (`resources/js/pages/public/survei.tsx:98-102`).
- Server menyimpan alamat survei sebagai tujuan setelah masuk (`PublicController.php:154-157`), jadi setelah masuk warga kembali ke halaman survei.
- Survei hanya untuk status Selesai dan satu kali per tiket.

### 2.7 Email yang diterima warga

`app/Services/ReporterNotifier.php`: email saat tiket diterima, status berubah, tanggapan publik petugas, dan satu kali pengingat survei. Alamat tujuan: email akun yang **sudah terverifikasi**, atau email yang diisi di formulir (`:91-109`). Akun dari petugas tanpa email tidak menerima email apa pun; kabarnya lewat chat dan portal.

---

## 3. Pegawai

### 3.1 Peran `pegawai`: ada di enum, tidak pernah dipakai

- `app/Enums/UserRole.php:8`, label "Pegawai Internal".
- Tidak ada kode yang membuat akun berperan `pegawai`:
  - daftar mandiri dan akun dari chat selalu `warga` (`AccountService.php:35`, `StaffRegistrationService.php:54`);
  - formulir Daftar Admin hanya menerima `admin_kawasan` dan `super_admin` (`AdminController.php:921`, juga API `Admin/MasterController.php`);
  - seeder tidak membuat akun pegawai.
- Tidak ada rute atau halaman untuk peran ini. Bila akun seperti itu ada, `MasukController` akan mengarahkannya ke `/portal-warga` (`MasukController.php:45`), lalu `EnsureRole` menjawab 403 "Akses khusus petugas" (`EnsureRole.php:122-123`). API melaporkan perannya sebagai `warga` (`Api/V1/AuthController.php:40`).

**Rekomendasi:** perlakukan pegawai sebagai tamu, dan putuskan nasib enum terpisah dari tur:

1. Pilihan yang disarankan: hapus `case Pegawai` dari `UserRole` setelah memastikan tidak ada baris `users.role = 'pegawai'` di basis data produksi (cast enum akan gagal bila ada data lama). Ini menghapus area mati yang membingungkan.
2. Bila ke depan pegawai memang perlu akun (misalnya untuk melihat status laporan internalnya), rancang areanya dulu (rute, halaman, `MasukController`), baru tambahkan tur berbasis peran. Sampai saat itu, jangan membuat tur `S-PEGAWAI`.

Keputusan ini perlu persetujuan pengguna karena menyentuh enum peran.

### 3.2 Formulir Pengaduan Internal (`/pengaduan/internal`)

- Rute publik tanpa login (`routes/web.php:65-66`), POST memakai limiter `pengaduan`.
- Halaman `resources/js/pages/public/formulir-internal.tsx`: judul "Pengaduan Internal Pegawai", label "Khusus Pegawai Kementerian", kotak peringatan "Gunakan formulir ini hanya untuk kendala teknis internal kantor ... Untuk pengaduan masyarakat, gunakan Formulir Contact Center." (`:100-110`).
- Langkah 1 "Data pegawai" dan langkah 2 "Detail gangguan" (`StorePengaduanInternalRequest.php:25-39`):

| Kolom di layar | Field | Aturan server |
|---|---|---|
| "NIP / ID Pegawai" * | `nip` | wajib, maks. 30 karakter (tidak dicek formatnya) |
| "Nama Lengkap" * | `nama` | wajib |
| "Unit / Bagian" * | `unit` | wajib; pilihan dari master Unit Kerja aktif + "Lainnya" (`PengaduanFormController.php:64`), tetapi server menerima teks apa pun |
| "No. Telp / Ekstensi" * | `kontak` | wajib, maks. 30 |
| "Kategori Gangguan" * | `kategori` | wajib; pilihan "Internet / Jaringan", "Listrik", "Perangkat / Hardware", "Aplikasi / Software", "Fasilitas Kantor", "Lainnya" (`:65`), server menerima teks apa pun |
| "Tingkat Urgensi" * | `urgensi` | Rendah, Sedang, Tinggi, Kritis |
| "Lokasi / Ruangan" * | `lokasi` | wajib |
| "Deskripsi Masalah" * | `deskripsi` | minimal 10 karakter ("Deskripsi masalah minimal 10 karakter.") |
| "Lampiran (opsional)" | `attachment` | JPG, PNG, PDF, maks. 5 MB |

- Tombol "Kirim Laporan" dan "Batal" (`formulir-internal.tsx:246-251`). Kartu samping: "Siapa yang menangani?", "Pelanggaran atau etik?" (Itjen), "Bukan gangguan kantor?" dengan tombol "Tanya TARA".
- Di belakang (`PengaduanFormController.php:69-90`, `TicketService.php:313-375`):
  - Tiket dibuat dengan `is_internal = true`, judul otomatis "Pengaduan internal (URGENSI) — KATEGORI", dampak = urgensi (Kritis menjadi prioritas Darurat, Tinggi menjadi Prioritas, Sedang/Rendah menjadi Umum, `app/Enums/TicketImpact.php:17-24`), SLA tetap berlaku.
  - Tidak ada wilayah/provinsi. NIP, unit (dicocokkan ke master Unit Kerja bila namanya sama), kontak, dan lokasi disimpan.
  - Tidak ada `reporter_id` dan tidak ada email pelapor, jadi pegawai **tidak menerima email** dan tiket **tidak tampil di portal mana pun**.
  - Admin dengan fitur "Tiket Internal" menerima notifikasi seperti tiket baru lainnya; tiket tampil di `/admin/tiket-internal`.
  - Pengguna dikembalikan ke Beranda dengan pesan "Laporan internal NOMOR terkirim. Petugas Contact Center akan menindaklanjutinya." (ditampilkan oleh `FlashNotice` di `beranda-transi.tsx:248`).
- Pegawai **tidak bisa melacak** tiket internal: `/lacak` hanya mencari tiket publik (`Ticket::scopePublic`, `app/Models/Ticket.php:332-335`, dipakai `TicketService::findForPublicLookup`, `:191-192`). Tur harus mengatakan dengan jelas bahwa petugas akan menghubungi lewat nomor di "No. Telp / Ekstensi". Lihat Temuan 7.

### 3.3 Semua pintu masuk ke formulir internal

| Pintu | Lokasi kode | Label di layar | Ikut pengaturan `kanal_publik.internal`? |
|---|---|---|---|
| Kartu di Katalog Pengaduan | `resources/js/pages/public/katalog.tsx:150-158` | Judul "Kanal Aduan Pegawai Kementerian Transmigrasi", tombol "Ajukan aduan" | Ya (`activeLinks`, aktif dan punya URL) |
| Kartu kanal di Beranda | `resources/js/components/sigap/kanal-resmi.tsx:138-145`, dirender di `:199` | "Pengaduan internal pegawai", tombol "Ajukan aduan" | Ya |
| Chip di halaman chat | `resources/js/pages/public/chat.tsx:131-133`, dirender di `:822-830` | "Form Pengaduan Internal Pegawai" | Ya |
| Kartu di formulir publik | `resources/js/pages/public/formulir-pengaduan.tsx:481-492` | "Pegawai Kementerian? Gunakan formulir internal" | **Tidak**, selalu tampil dan selalu ke `/pengaduan/internal` |
| Pengaturan URL | `app/Services/PublicChannels.php:184-189` (bawaan `/pengaduan/internal`, label "Pengaduan internal pegawai"), diubah di Admin → Pengaturan (`kanal-publik-form.tsx:26`) | | |
| Akses langsung | `routes/web.php:65` | | **Tidak**, rute tetap terbuka walaupun kanal dinonaktifkan |

Bila admin mengganti URL kanal internal ke alamat lain (misalnya aplikasi helpdesk eksternal), tiga pintu pertama ikut berganti, tetapi kartu di formulir publik dan rute `/pengaduan/internal` tidak. Lihat Temuan 8.

### 3.4 Rancangan tur pegawai

Tur pegawai adalah **alur tamu**: tidak ada tur sambutan, tidak ada status "pertama kali masuk". `F-INTERNAL-01` ditawarkan saat pertama kali membuka `/pengaduan/internal` (disimpan di `localStorage` peramban karena tidak ada akun), dan bisa diulang dari Pusat Panduan bagian "Untuk pegawai".

---

## 4. Tur sambutan warga

### S-WARGA · Kenalan dengan Portal Warga

- **Untuk:** warga (peran `warga`) yang lolos `portal.verified`: akun daftar mandiri yang emailnya terverifikasi, atau akun dari petugas yang sudah diaktifkan.
- **Halaman:** /portal-warga
- **Muncul:** otomatis, sekali, pada kunjungan pertama ke Portal Warga. Kunjungan pertama ini biasanya datang dari tiga jalan: setelah klik tautan verifikasi email, setelah "Simpan dan masuk" di halaman aktivasi, atau setelah masuk biasa. Status "sudah dilihat" disimpan per akun (rancangan penyimpanan di `09-arsitektur-teknis.md`), bukan per peramban, agar tidak muncul lagi di HP. Tombol "Lewati" selalu ada.
- **Tujuan:** warga tahu di mana tiketnya, cara membuat pengaduan, cara menjaga akun, dan cara keluar.
- **Butuh data:** tidak wajib. Bila riwayat kosong, langkah 3 menyorot baris kosong "Belum ada riwayat tiket." dan langkah 4 dilewati.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `portal.hero` (portal.tsx:65-98) | Portal Warga Anda | Halaman ini khusus untuk akun Anda. Semua pengaduan yang Anda kirim saat sudah masuk tersimpan di sini. | Klik "Lanjut" |
| 2 | `portal.buat-pengaduan` (portal.tsx:84) | Buat pengaduan | Tekan "Buat pengaduan" untuk melapor. Selama Anda masuk, laporan otomatis tercatat atas nama akun ini. | Klik "Lanjut" |
| 3 | `portal.riwayat` (portal.tsx:107) | Riwayat tiket | Semua tiket Anda ada di tabel ini, yang terbaru di atas. Ketik nomor tiket atau judul di kolom cari untuk menyaring. | Klik "Lanjut" |
| 4 | `portal.tiket-aksi` (portal.tsx:209, baris pertama) | Lihat perkembangan | Ikon dokumen membuka halaman lacak berisi status dan tanggapan petugas. Tiket berstatus "Baru" masih bisa Anda hapus bila salah kirim. | Klik "Lanjut" (dilewati bila tidak ada tiket) |
| 5 | `portal.akun` (portal.tsx:268) | Pengaturan akun | Perbarui email dan nomor WhatsApp di sini agar kabar laporan sampai ke Anda. NIK tidak dapat diubah. | Klik "Lanjut" |
| 6 | `portal.keluar` (portal.tsx:90) | Keluar setelah selesai | Tekan "Keluar" bila memakai perangkat bersama. Masuk lagi kapan saja dengan NIK dan kata sandi Anda. | Klik "Selesai" |

- **Varian:**
  - Akun dari petugas tanpa email (kolom "Alamat Email" kosong): langkah 5 berganti teks "Akun Anda belum punya email. Isi email agar kabar laporan juga dikirim ke sana." dan tidak menyebut verifikasi.
  - Layar HP: karena `flex-col-reverse`, urutan sorot tetap 1, 2, 3, 4, lalu tur menggulir ke bawah untuk langkah 5. Langkah 4 menggulir tabel ke kanan (`portal.tabel`, portal.tsx:134) agar kolom Aksi terlihat.
- **Selesai kalau:** langkah 6 ditutup dengan "Selesai" atau pengguna menekan "Lewati". Keduanya menandai `S-WARGA` sudah dilihat.

---

## 5. Tur fitur

### F-AKUN-01 · Mengisi formulir Daftar Akun Warga

- **Untuk:** tamu (belum masuk).
- **Halaman:** /daftar
- **Muncul:** ditawarkan (popover kecil "Lihat cara mengisi?") saat pertama kali membuka /daftar di peramban ini; bisa diulang dari Pusat Panduan.
- **Tujuan:** pengguna mengisi formulir dengan benar sekali jalan dan paham bahwa email harus diverifikasi.
- **Butuh data:** tidak ada.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `daftar.nik` (daftar.tsx:68) | NIK sesuai KTP | Isi 16 digit NIK. NIK ini nanti dipakai untuk masuk dan disimpan terenkripsi. | Klik "Lanjut" |
| 2 | `daftar.email` (daftar.tsx:101) | Email aktif | Pakai email yang bisa Anda buka sekarang. Tautan verifikasi dikirim ke sini dan berlaku 60 menit. | Klik "Lanjut" |
| 3 | `daftar.telepon` (daftar.tsx:115) | Nomor WhatsApp | Boleh dikosongkan. Bila diisi, awali dengan 08 atau 62 agar petugas bisa membantu lewat chat. | Klik "Lanjut" |
| 4 | `daftar.sandi` (daftar.tsx:129) | Kata sandi | Minimal 8 karakter berisi huruf dan angka. Ketik ulang di kolom sebelahnya. | Klik "Lanjut" |
| 5 | `daftar.setuju` (daftar.tsx:159) | Persetujuan | Baca Syarat & Ketentuan serta Kebijakan Privasi, lalu centang kotak ini. Tombol "Daftar" baru aktif setelah dicentang. | Klik "Lanjut" |
| 6 | `daftar.kirim` (daftar.tsx:188) | Kirim pendaftaran | Setelah menekan "Daftar", Anda langsung masuk dan diminta memeriksa email. Portal Warga terbuka setelah tautan di email diklik. | Klik "Selesai" |

- **Varian:** layar HP: kolom email/telepon dan sandi menjadi satu kolom; sorot tetap per kolom. Bila NIK sudah terdaftar, tips `T-AKUN-01` muncul.
- **Selesai kalau:** langkah 6 ditutup. Tur fitur ini tidak mengirim formulir; pengguna sendiri yang menekan "Daftar" bila memang mau mendaftar.

### F-AKUN-02 · Halaman verifikasi email

- **Untuk:** warga daftar mandiri yang belum verifikasi.
- **Halaman:** /verifikasi-email
- **Muncul:** otomatis sekali setelah pendaftaran pertama (halaman ini hanya dibuka oleh orang yang baru daftar atau terkunci karena email belum diverifikasi), disimpan per akun.
- **Tujuan:** warga tahu harus membuka email, dan apa yang dilakukan bila email tidak datang atau salah ketik.
- **Butuh data:** akun belum terverifikasi (sudah dijamin oleh halaman).

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `verifikasi.judul` (verifikasi-email.tsx:47) | Buka email Anda | Kami mengirim tautan ke alamat yang tertulis di sini. Klik tautan itu dalam 60 menit untuk membuka Portal Warga. | Klik "Lanjut" |
| 2 | `verifikasi.kirim-ulang` (verifikasi-email.tsx:66) | Belum datang? | Periksa folder Spam atau Promosi dulu. Bila tetap tidak ada setelah beberapa menit, tekan "Kirim ulang tautan" satu kali. | Klik "Lanjut" |
| 3 | `verifikasi.ganti-email` (verifikasi-email.tsx:100) | Salah menulis email? | Tekan "Ganti email", isi alamat yang benar, lalu "Simpan & kirim tautan". Tautan lama otomatis tidak berlaku. | Klik "Lanjut" |
| 4 | `verifikasi.keluar` (verifikasi-email.tsx:109) | Buka di perangkat lain | Bila membuka email di HP lain, Anda akan diminta masuk dulu dengan NIK dan kata sandi. Setelah itu verifikasi berjalan sendiri. | Klik "Selesai" |

- **Varian:** akun tanpa email (`hasEmail` false): langkah 1 dan 2 diganti satu langkah yang menyorot `verifikasi.form-email` (verifikasi-email.tsx:78) dengan teks "Akun Anda belum punya email. Isi email lalu tekan "Simpan & kirim tautan"."
- **Selesai kalau:** langkah terakhir ditutup.

### F-AKUN-03 · Masuk dengan NIK

- **Untuk:** tamu.
- **Halaman:** /masuk
- **Muncul:** ditawarkan sekali per peramban; bisa diulang dari Pusat Panduan.
- **Tujuan:** warga tahu masuk memakai NIK, kapan memakai "Ingat saya", dan jalan keluar bila lupa sandi.
- **Butuh data:** tidak ada.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `masuk.identitas` (masuk.tsx:95) | NIK atau username | Warga mengisi 16 digit NIK tanpa spasi. Petugas dan admin mengisi username. | Klik "Lanjut" |
| 2 | `masuk.sandi` (masuk.tsx:120) | Kata sandi | Tekan ikon mata untuk memeriksa ketikan. Setelah 5 kali salah dalam semenit, Anda perlu menunggu sebentar. | Klik "Lanjut" |
| 3 | `masuk.ingat` (masuk.tsx:164) | Ingat saya | Centang hanya di perangkat pribadi. Di perangkat bersama, biarkan kosong dan tekan "Keluar" setelah selesai. | Klik "Lanjut" |
| 4 | `masuk.lupa` (masuk.tsx:126) | Lupa kata sandi? | Tekan tautan ini untuk menerima tautan atur ulang lewat email. Tanpa email, minta bantuan petugas lewat chat. | Klik "Lanjut" |
| 5 | `masuk.daftar` (masuk.tsx:193) | Belum punya akun | Daftar sendiri di sini, atau minta petugas membuatkan akun lewat chat. Melapor tanpa akun juga bisa. | Klik "Selesai" |

- **Varian:** layar HP: panel sapaan tampil di atas formulir; tur menggulir ke formulir sebelum langkah 1.
- **Selesai kalau:** langkah 5 ditutup.

### F-AKUN-04 · Lupa kata sandi

- **Untuk:** tamu.
- **Halaman:** /lupa-sandi lalu /atur-ulang-sandi/{token}
- **Muncul:** ditawarkan saat pertama kali membuka /lupa-sandi.
- **Tujuan:** warga memilih jalur yang tepat (email atau chat) dan tahu tautan berlaku 60 menit.
- **Butuh data:** tidak ada.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `lupa.identitas` (lupa-sandi.tsx:45) | NIK atau email | Isi NIK atau email akun warga. Tautan selalu dikirim ke email yang terdaftar di akun. | Klik "Lanjut" |
| 2 | `lupa.kirim` (lupa-sandi.tsx:59) | Kirim tautan | Pesan yang muncul sama untuk semua isian, demi keamanan akun. Periksa email Anda, tautan berlaku 60 menit. | Klik "Lanjut" |
| 3 | `lupa.bantuan-chat` (lupa-sandi.tsx:76) | Tidak punya email? | Tekan "Minta bantuan petugas lewat chat". Petugas mencocokkan NIK dan nomor HP Anda, lalu mengirim tautan ke chat. | Klik "Selesai" |

- **Varian:** di halaman atur ulang (`/atur-ulang-sandi/...`), tips `T-AKUN-03` menyorot `atur-ulang.kirim` (atur-ulang-sandi.tsx:65): "Setelah disimpan, perangkat lain yang masuk dengan akun ini akan dikeluarkan. Masuk lagi dengan kata sandi baru."
- **Selesai kalau:** langkah 3 ditutup.

### F-AKUN-05 · Mengaktifkan akun dari petugas

- **Untuk:** warga yang menerima tautan "Buat kata sandi" di chat.
- **Halaman:** /aktivasi/{token}
- **Muncul:** otomatis bila tautan sah (`token` dan `akun` ada). Halaman ini dibuka satu kali per tautan, jadi tur cukup langsung tampil tanpa ditawarkan. Tidak muncul pada tampilan "Tautan tidak berlaku".
- **Tujuan:** warga membuat kata sandi dan tahu cara masuk berikutnya.
- **Butuh data:** tautan sah.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `aktivasi.akun` (aktivasi-akun.tsx:65) | Periksa nama Anda | Pastikan nama dan NIK ini milik Anda. Bila bukan, jangan lanjutkan dan beri tahu petugas di chat. | Klik "Lanjut" |
| 2 | `aktivasi.sandi` (aktivasi-akun.tsx:79) | Buat kata sandi | Minimal 8 karakter dan harus ada angkanya. Tekan ikon mata untuk melihat ketikan Anda. | Klik "Lanjut" |
| 3 | `aktivasi.kirim` (aktivasi-akun.tsx:122) | Simpan dan masuk | Setelah menekan tombol ini Anda langsung masuk ke Portal Warga. Tautan ini tidak bisa dipakai lagi. | Klik "Lanjut" |
| 4 | `aktivasi.catatan` (aktivasi-akun.tsx:133) | Simpan kata sandi | Lain kali masuk dengan NIK dan kata sandi ini. Petugas tidak akan pernah menanyakan kata sandi Anda. | Klik "Selesai" |

- **Varian:** jenis `pemulihan`: langkah 1 berteks "Identitas Anda sudah dicocokkan petugas. Kata sandi lama tidak berlaku setelah yang baru disimpan." Tulisan besar (`large`) dipertahankan; popover memakai ukuran huruf yang sama besar.
- **Selesai kalau:** langkah 4 ditutup. `S-WARGA` tetap tampil di Portal Warga sesudahnya.

### F-PORTAL-01 · Riwayat tiket di Portal Warga

- **Untuk:** warga yang lolos `portal.verified`.
- **Halaman:** /portal-warga
- **Muncul:** Pusat Panduan (isi utamanya sudah ada di `S-WARGA`). Juga ditawarkan sekali saat tiket pertama muncul di riwayat (lihat `T-PORTAL-01`).
- **Tujuan:** warga bisa mencari, melacak, mengunduh lampiran, dan menghapus tiket yang salah kirim.
- **Butuh data:** minimal satu tiket. Bila kosong, tur hanya menyorot `portal.riwayat` dengan teks "Belum ada tiket di akun ini. Tiket yang Anda kirim saat sudah masuk akan tampil di sini." lalu selesai.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `portal.cari` (portal.tsx:123) | Cari tiket | Ketik nomor tiket, judul, atau status. Daftar tersaring langsung tanpa memuat ulang halaman. | Klik "Lanjut" |
| 2 | `portal.tiket-nomor` (portal.tsx:175, baris pertama) | Nomor tiket | Simpan nomor ini bila menghubungi petugas. Kode akses di bawahnya diperlukan bila melacak tanpa masuk. | Klik "Lanjut" |
| 3 | `portal.tiket-status` (portal.tsx:198, baris pertama) | Status tiket | "Baru" berarti belum diperiksa petugas. Status berubah sampai "Selesai" atau "Ditolak", dan kabarnya dikirim ke email terverifikasi. | Klik "Lanjut" |
| 4 | `portal.tiket-lacak` (portal.tsx:210, baris pertama) | Lacak tiket | Buka halaman lacak untuk melihat riwayat status dan tanggapan petugas. | Klik "Lanjut" |
| 5 | `portal.tiket-lampiran` (portal.tsx:218, baris yang punya lampiran) | Unduh lampiran | Unduh kembali berkas yang Anda lampirkan. Berkas hanya bisa diunduh oleh pemilik akun. | Klik "Lanjut" (dilewati bila tidak ada baris berlampiran, lihat Temuan 2) |
| 6 | `portal.tiket-hapus` (portal.tsx:226, baris berstatus Baru) | Hapus bila salah kirim | Tiket berstatus "Baru" bisa dihapus beserta lampirannya. Setelah diperiksa petugas, tombol ini hilang. | Klik "Selesai" (dilewati bila tidak ada tiket Baru) |

- **Varian:** layar HP: tur menggulir tabel ke kanan sebelum langkah 4 sampai 6. Kolom "Jenis" bisa bertuliskan "Internal" hanya secara teori; dalam kode tiket internal tidak pernah terhubung ke akun warga.
- **Selesai kalau:** langkah terakhir yang relevan ditutup.

### F-PORTAL-02 · Pengaturan Akun

- **Untuk:** warga.
- **Halaman:** /portal-warga, kartu "Pengaturan Akun"
- **Muncul:** Pusat Panduan, dan ditawarkan saat pengguna pertama kali memberi fokus ke kolom "Alamat Email" atau "Kata Sandi Baru".
- **Tujuan:** warga mengubah data tanpa terkunci karena email belum diverifikasi.
- **Butuh data:** tidak ada.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `portal.nik` (portal.tsx:273) | NIK tetap | NIK ditampilkan tersamar dan tidak dapat diubah. Bila NIK salah, hubungi petugas lewat chat. | Klik "Lanjut" |
| 2 | `portal.email` (portal.tsx:285) | Ganti email | Email baru harus diverifikasi lagi. Sampai tautan di email baru diklik, Portal Warga terkunci untuk akun yang didaftarkan sendiri. | Klik "Lanjut" |
| 3 | `portal.telepon` (portal.tsx:296) | Nomor WhatsApp | Nomor ini dipakai petugas untuk mencocokkan identitas bila Anda lupa kata sandi. Pastikan tetap aktif. | Klik "Lanjut" |
| 4 | `portal.ganti-sandi` (portal.tsx:308) | Ganti kata sandi | Isi kata sandi saat ini, lalu kata sandi baru dua kali. Perangkat lain yang masuk dengan akun ini akan dikeluarkan. | Klik "Lanjut" |
| 5 | `portal.simpan` (portal.tsx:348) | Simpan perubahan | Kolom kata sandi biarkan kosong bila hanya mengubah email atau nomor. Tekan "Simpan Perubahan" untuk menyimpan. | Klik "Selesai" |

- **Varian:** akun dari petugas: langkah 2 berteks "Isi email agar kabar laporan juga dikirim ke sana. Kami kirim tautan verifikasi ke alamat itu." (portal tidak terkunci karena `registered_by` terisi).
- **Selesai kalau:** langkah 5 ditutup. Tur tidak menekan "Simpan Perubahan".

### F-INTERNAL-01 · Formulir Pengaduan Internal Pegawai

- **Untuk:** pegawai Kementerian sebagai tamu (tanpa akun, tanpa peran).
- **Halaman:** /pengaduan/internal
- **Muncul:** ditawarkan sekali per peramban (`localStorage`); bisa diulang dari Pusat Panduan bagian "Untuk pegawai".
- **Tujuan:** pegawai melapor gangguan kantor dengan data yang cukup untuk dihubungi, dan tahu tiketnya tidak bisa dilacak sendiri.
- **Butuh data:** tidak ada. Daftar "Unit / Bagian" datang dari master Unit Kerja; bila kosong hanya ada "Lainnya".

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `internal.peringatan` (formulir-internal.tsx:100) | Khusus gangguan kantor | Formulir ini untuk internet, listrik, perangkat, aplikasi, dan fasilitas kantor. Pengaduan masyarakat memakai Formulir Contact Center. | Klik "Lanjut" |
| 2 | `internal.data-pegawai` (formulir-internal.tsx:115) | Data pegawai | Isi NIP, nama, unit, dan nomor telepon atau ekstensi. Petugas menghubungi Anda lewat nomor ini. | Klik "Lanjut" |
| 3 | `internal.urgensi` (formulir-internal.tsx:186) | Pilih urgensi | "Kritis" untuk gangguan yang menghentikan layanan. Urgensi menentukan tenggat penanganan. | Klik "Lanjut" |
| 4 | `internal.lokasi` (formulir-internal.tsx:201) | Lokasi yang tepat | Tulis gedung, lantai, dan ruangan agar teknisi langsung menuju tempatnya. | Klik "Lanjut" |
| 5 | `internal.deskripsi` (formulir-internal.tsx:212) | Jelaskan gangguannya | Tulis apa yang rusak dan sejak kapan, minimal 10 karakter. Foto layar atau perangkat bisa dilampirkan di bawahnya. | Klik "Lanjut" |
| 6 | `internal.kirim` (formulir-internal.tsx:246) | Kirim laporan | Setelah terkirim, nomor tiket tampil di Beranda. Catat nomornya, karena laporan internal tidak bisa dilacak di halaman Lacak Tiket. | Klik "Selesai" |

- **Varian:** layar HP: kartu samping ("Siapa yang menangani?") turun ke bawah formulir dan tidak disorot. Bila datang dari chip chat atau kartu Beranda, tur sama.
- **Selesai kalau:** langkah 6 ditutup.

---

## 6. Tips sekali tampil

| Kode | Pemicu | Sorot (`data-tour`) | Teks |
|---|---|---|---|
| `T-AKUN-01` | Galat "NIK ini sudah terdaftar..." muncul di /daftar | `daftar.nik` | NIK ini sudah punya akun. Masuk dengan NIK tersebut, atau pakai "Lupa kata sandi?" di halaman Masuk. |
| `T-AKUN-02` | Pesan "Tautan verifikasi baru sudah dikirim..." muncul untuk kedua kalinya dalam 10 menit | `verifikasi.kirim-ulang` | Tunggu beberapa menit dan periksa folder Spam. Terlalu sering mengirim ulang akan dibatasi sementara. |
| `T-AKUN-03` | Membuka /atur-ulang-sandi/{token} | `atur-ulang.kirim` | Setelah disimpan, perangkat lain yang masuk dengan akun ini akan dikeluarkan. Masuk lagi dengan kata sandi baru. |
| `T-AKUN-04` | Galat "Terlalu banyak percobaan..." di /masuk | `masuk.lupa` | Coba lagi setelah waktu tunggu habis. Bila lupa kata sandi, pakai tautan ini daripada menebak. |
| `T-AKUN-05` | Tampilan "Tautan tidak berlaku" di /aktivasi | `aktivasi.tidak-berlaku` (aktivasi-akun.tsx:52) | Buka chat Contact Center dan tulis bahwa tautan Anda sudah tidak berlaku. Petugas akan mengirim tautan baru. |
| `T-PORTAL-01` | Portal dibuka dan jumlah tiket berubah dari 0 menjadi 1 atau lebih | `portal.riwayat` | Tiket pertama Anda sudah tercatat. Mau lihat cara membaca dan mengelolanya? (tombol "Lihat tur" membuka `F-PORTAL-01`) |
| `T-PORTAL-02` | Pengguna menekan ikon "Hapus tiket" pertama kali | `portal.hapus-konfirmasi` (portal.tsx:374) | Tiket dan lampirannya akan dihapus. Tekan "Hapus" untuk lanjut atau "Batal" bila ragu. |
| `T-PORTAL-03` | Pesan sukses setelah profil disimpan dan kolom email berubah (akun daftar mandiri) | `portal.email` | Buka email baru Anda dan klik tautan verifikasi. Portal Warga terbuka lagi setelah itu. |
| `T-SURVEI-01` | Halaman survei menampilkan "Masuk untuk mengisi survei" | `survei.masuk` (survei.tsx:99) | Tiket ini milik akun warga. Setelah masuk dengan NIK, Anda kembali ke halaman ini untuk mengisi survei. |

---

## 7. Latihan kasus

Semua latihan di bagian ini berada di halaman publik atau halaman warga. Mengikuti aturan bersama: **tidak ada data yang dibuat**, tidak ada email yang dikirim, tidak ada reCAPTCHA yang dipanggil, dan tidak ada notifikasi ke petugas. Teknik yang dipakai dijelaskan di bagian 8.

### L-AKUN-01 · Warga mendaftar sendiri lalu memverifikasi email

- **Situasi:** Bu Rahma, transmigran di Sulawesi Tengah, ingin memantau semua laporannya di satu tempat. Ia membuka situs Contact Center di HP dan mendaftar akun.
- **Pemeran:** tamu.
- **Alur nyata di sistem:**
  1. /daftar, isi NIK, nama, email, nomor WA opsional, kata sandi dua kali, centang persetujuan (`RegisterWargaRequest.php:40-58`).
  2. "Daftar": reCAPTCHA aksi `daftar`, akun warga dibuat, langsung masuk, Log Aktivitas `account.registered`, email "[Contact Center] Verifikasi email akun Anda" masuk antrean (`AccountService.php:28-46`).
  3. Dialihkan ke /verifikasi-email.
  4. Klik "Verifikasi email" di email dalam 60 menit; bila di peramban lain, masuk dulu. Akun terverifikasi, Log Aktivitas `account.email_verified`, dialihkan ke /portal-warga dengan pesan "Email Anda terverifikasi. Selamat datang di Portal Warga." (`VerifikasiEmailController.php:46-58`).
  5. `S-WARGA` tampil.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `daftar.nik` | Mulai dari NIK | Ketik NIK contoh yang sudah disiapkan, atau tekan "Isi contoh". Data latihan tidak disimpan. | Kolom NIK berisi 16 digit |
| 2 | `daftar.email` | Email untuk verifikasi | Pada pendaftaran sungguhan, tautan dikirim ke email ini. Dalam latihan tidak ada email yang dikirim. | Kolom email berformat benar |
| 3 | `daftar.sandi` | Kata sandi | Ketik kata sandi berisi huruf dan angka, lalu ulangi di kolom sebelahnya. | Kedua kolom sama dan lolos aturan |
| 4 | `daftar.setuju` | Centang persetujuan | Centang kotak ini. Tombol "Daftar" baru aktif setelahnya. | Kotak dicentang |
| 5 | `daftar.kirim` | Tombol Daftar | Dalam latihan tombol ini tidak mengirim apa pun. Tekan untuk melihat langkah berikutnya. | Pengguna menekan "Daftar" (dicegat tur) |
| 6 | `verifikasi.judul` (halaman contoh) | Periksa email | Pada pendaftaran sungguhan Anda dibawa ke halaman ini. Buka email dan klik "Verifikasi email" dalam 60 menit. | Klik "Lanjut" |
| 7 | `verifikasi.contoh-email` (gambar email contoh di popover) | Isi email | Email datang dari Contact Center dengan tombol "Verifikasi email". Bila tidak ada, periksa Spam atau Promosi. | Klik "Selesai" |

- **Data latihan:** NIK contoh `3201010101010001` (diberi label "Latihan"), nama "Rahma Contoh", email `rahma@contoh.test`. TIDAK boleh terjadi: akun terbuat, email terkirim, reCAPTCHA dipanggil, hitungan limiter `akun` bertambah, Log Aktivitas `account.registered`.
- **Kesalahan yang sering terjadi:** NIK diketik dengan spasi (kolom sudah membuang selain angka); kata sandi tanpa angka (langkah 3 menunggu sampai aturan terpenuhi, memakai aturan yang sama dengan server); lupa mencentang persetujuan (langkah 4).
- **Hasil yang terlihat:** halaman contoh "Periksa email Anda" dengan email tersamar `ra***@contoh.test` dan pesan penutup "Latihan selesai. Tidak ada akun yang dibuat."

### L-AKUN-02 · Email verifikasi tidak masuk, lalu ganti email

- **Situasi:** Pak Yusuf sudah mendaftar, tetapi setelah 10 menit email verifikasi belum datang. Ternyata ia salah mengetik `gmial.com`.
- **Pemeran:** warga daftar mandiri, belum verifikasi (sedang masuk, berada di /verifikasi-email).
- **Alur nyata di sistem:**
  1. Halaman tunggu menampilkan email tersamar `yu***@gmial.com`.
  2. Periksa Spam. Bila memang tidak ada, "Kirim ulang tautan" (limiter `akun`: 5 kali per 10 menit) mengirim email yang sama ke alamat yang sama.
  3. Karena alamat salah, pakai "Ganti email", isi alamat benar, "Simpan & kirim tautan". Server: email unik, `email_verified_at` dikosongkan, Log Aktivitas `account.profile_updated` (fields email), email verifikasi baru dikirim, pesan "Email diperbarui. Tautan verifikasi sudah dikirim ke alamat baru." (`VerifikasiEmailController.php:73-94`).
  4. Tautan di email lama (bila sempat ada) tidak berlaku lagi karena hash email berubah.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `verifikasi.judul` | Periksa alamatnya | Lihat alamat email yang tertulis di sini. Dalam contoh ini tertulis "gmial.com", jadi emailnya tidak akan pernah sampai. | Klik "Lanjut" |
| 2 | `verifikasi.kirim-ulang` | Kirim ulang tidak membantu | Kirim ulang memakai alamat yang sama. Untuk alamat yang salah, gunakan "Ganti email". | Klik "Lanjut" |
| 3 | `verifikasi.ganti-email` | Ganti email | Tekan "Ganti email" untuk membuka kolom alamat baru. | Pengguna menekan "Ganti email" |
| 4 | `verifikasi.form-email` (verifikasi-email.tsx:78) | Alamat yang benar | Ketik alamat yang benar, misalnya `yusuf@gmail.com`. | Kolom berisi email berformat benar |
| 5 | `verifikasi.simpan-email` (verifikasi-email.tsx:92) | Simpan dan kirim | Pada akun sungguhan, tombol ini mengirim tautan baru dan membatalkan tautan lama. Dalam latihan tidak ada yang dikirim. | Pengguna menekan "Simpan & kirim tautan" (dicegat tur) |

- **Data latihan:** halaman /verifikasi-email contoh dengan props `email: "yu***@gmial.com"`, `hasEmail: true`. TIDAK boleh terjadi: email akun pengguna sungguhan berubah, email terkirim, limiter bertambah.
- **Kesalahan yang sering terjadi:** menekan "Kirim ulang tautan" berkali-kali lalu terkena batas (tur langkah 2 menjelaskan, `T-AKUN-02` sebagai pengaman); mengetik email yang sudah dipakai akun lain (tur menampilkan contoh pesan "Email sudah dipakai akun lain." bila pengguna mengetik alamat contoh yang ditandai terpakai).
- **Hasil yang terlihat:** pesan contoh "Email diperbarui. Tautan verifikasi sudah dikirim ke alamat baru." dan alamat tersamar berganti menjadi `yu***@gmail.com`.

**Catatan:** latihan ini dibuka dari Pusat Panduan oleh tamu atau warga yang sudah terverifikasi. Warga yang sungguh-sungguh sedang di /verifikasi-email diberi `F-AKUN-02`, bukan latihan ini, agar tidak tertukar antara data contoh dan email asli.

### L-AKUN-03 · Akun dibuatkan petugas lewat chat, lalu diaktifkan

- **Situasi:** Pak Ahmad tidak punya email. Ia bertanya di chat soal sertifikat lahan, lalu menekan chip "Buatkan akun". Petugas mengecek identitas dan membuatkan akun. Di chat muncul tombol "Buat kata sandi".
- **Pemeran:** tamu di chat; setelah aktivasi menjadi warga.
- **Alur nyata di sistem:**
  1. Chip "Buatkan akun" mengirim "Saya mau dibuatkan akun Contact Center" (`chat.tsx:122`).
  2. Petugas (Kotak Masuk, Kelola) mengisi NIK, nama, HP, email opsional, centang konfirmasi (`ContactCenterController.php:153-193`). Akun warga dibuat dengan sandi acak, tiket percakapan (bila ada) dikaitkan, Log Aktivitas `account.registered_by_staff`.
  3. Pesan sistem di chat berisi tombol "Buat kata sandi", berlaku 72 jam dan sekali pakai (`StaffRegistrationService.php:212-251`).
  4. Warga membuka /aktivasi/{token}, membuat sandi, "Simpan dan masuk". Akun aktif (`activated_at`), tautan lain dibatalkan, riwayat chat tamu digabung, Log Aktivitas `account.activated`, ke /portal-warga dengan pesan "Akun Anda sudah aktif. ..." (`AktivasiAkunController.php:41-71`).
  5. Tidak perlu verifikasi email untuk membuka portal (`User::isVerifiedForPortal`).
  6. Bila tautan lewat 72 jam: halaman "Tautan tidak berlaku"; petugas memakai "Kirim ulang tautan" di Kotak Masuk.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `chat.topik-buatkan-akun` (chat.tsx:671 / :1074, chip "Buatkan akun") | Minta dibuatkan akun | Tekan "Buatkan akun" bila Anda tidak punya email. Petugas akan menanyakan NIK dan nama sesuai KTP. | Klik "Lanjut" (chip tidak dikirim dalam latihan) |
| 2 | `chat.tautan-aktivasi` (live-chat-widget.tsx:536, pesan contoh) | Tautan dari petugas | Setelah akun dibuat, tombol ini muncul di chat. Tautan berlaku 72 jam dan hanya bisa dipakai sekali. | Pengguna menekan "Buat kata sandi" (membuka halaman contoh) |
| 3 | `aktivasi.akun` | Periksa nama dan NIK | Pastikan nama dan NIK tersamar ini milik Anda. Bila bukan, jangan lanjutkan. | Klik "Lanjut" |
| 4 | `aktivasi.sandi` | Buat kata sandi | Ketik minimal 8 karakter dengan angka, lalu ketik ulang di kolom bawahnya. | Kedua kolom sama dan lolos aturan |
| 5 | `aktivasi.kirim` | Simpan dan masuk | Pada akun sungguhan, Anda langsung masuk ke Portal Warga. Dalam latihan tidak ada yang disimpan. | Pengguna menekan "Simpan dan masuk" (dicegat tur) |
| 6 | `aktivasi.tidak-berlaku` (halaman contoh kedua) | Bila tautan kedaluwarsa | Halaman ini muncul bila tautan sudah dipakai atau lewat 72 jam. Minta tautan baru ke petugas di chat. | Klik "Selesai" |

- **Data latihan:** pesan chat contoh (dirender di widget latihan, bukan percakapan sungguhan) dan halaman aktivasi contoh dengan props `token: "latihan"`, `jenis: "aktivasi"`, `akun: { nama: "Ahmad Contoh", nik: "3201********0001", berlaku_sampai: sekarang + 72 jam }`. TIDAK boleh terjadi: akun terbuat, `AccountActivation` terbuat, pesan terkirim ke Kotak Masuk petugas, AI dipanggil, percakapan tamu dibuat.
- **Kesalahan yang sering terjadi:** membagikan tautan ke orang lain (langkah 2 menyebut sekali pakai; teks pesan asli sudah memperingatkan); menunggu lebih dari 72 jam (langkah 6); mengira perlu verifikasi email (catatan di langkah 5 bila diperlukan: "Akun dari petugas langsung bisa membuka Portal Warga.").
- **Hasil yang terlihat:** halaman contoh "Tautan tidak berlaku" dan pesan penutup "Latihan selesai. Tidak ada akun yang dibuat."

### L-AKUN-04 · Lupa kata sandi

- **Situasi:** Ibu Sari lupa kata sandi. Ia punya email aktif di akunnya. Tetangganya, Pak Darto, juga lupa sandi tetapi tidak punya email.
- **Pemeran:** tamu.
- **Alur nyata di sistem:**
  1. /masuk, "Lupa kata sandi?" ke /lupa-sandi.
  2. Isi NIK atau email, "Kirim tautan". reCAPTCHA aksi `lupa_sandi`. Bila akun warga aktif dan punya email, email "[Contact Center] Atur ulang kata sandi" dikirim (60 menit, sekali pakai). Pesan di layar sama untuk semua isian (`LupaSandiController.php:25`). Log Aktivitas `auth.password_reset_requested`.
  3. Klik tautan, halaman "Buat Kata Sandi Baru", isi sandi dua kali, "Simpan kata sandi". Sandi diganti, email ditandai terverifikasi, sesi lain dicabut, Log Aktivitas `account.password_reset`, ke /masuk dengan pesan "Kata sandi berhasil diubah. ..."
  4. Jalur tanpa email: "Minta bantuan petugas lewat chat". Petugas mencocokkan NIK dan nomor HP terdaftar, lalu mengirim tautan "Buat kata sandi baru" ke chat (`ContactCenterController.php:200-265`); warga memakai halaman /aktivasi jenis pemulihan.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `masuk.lupa` | Mulai dari halaman Masuk | Tekan "Lupa kata sandi?" di atas kolom kata sandi. | Pengguna menekan tautan (pindah ke /lupa-sandi) |
| 2 | `lupa.identitas` | NIK atau email | Ketik NIK contoh yang disiapkan. Tautan selalu dikirim ke email yang terdaftar di akun. | Kolom terisi |
| 3 | `lupa.kirim` | Kirim tautan | Dalam latihan tidak ada email yang dikirim. Tekan tombol untuk melihat pesan yang akan muncul. | Pengguna menekan "Kirim tautan" (dicegat tur, pesan contoh ditampilkan) |
| 4 | `lupa.status` (lupa-sandi.tsx:38) | Pesan yang sama | Pesan ini selalu sama agar NIK orang lain tidak bisa ditebak. Periksa email Anda, tautan berlaku 60 menit. | Klik "Lanjut" |
| 5 | `lupa.bantuan-chat` | Tanpa email | Pak Darto tidak punya email, jadi ia memakai tombol ini. Petugas mencocokkan NIK dan nomor HP lalu mengirim tautan ke chat. | Klik "Lanjut" |
| 6 | `atur-ulang.kirim` (halaman contoh) | Simpan kata sandi baru | Setelah disimpan, perangkat lain dikeluarkan dan Anda diminta masuk lagi dengan kata sandi baru. | Klik "Selesai" |

- **Data latihan:** NIK contoh, halaman /atur-ulang-sandi contoh dengan email `sa***@contoh.test` dan token palsu. TIDAK boleh terjadi: email terkirim, token reset dibuat, reCAPTCHA dipanggil, Log Aktivitas `auth.password_reset_requested`.
- **Kesalahan yang sering terjadi:** mengira pesan "Bila NIK atau email tersebut terdaftar..." berarti gagal (langkah 4); petugas meminta reset lewat formulir ini (catatan "Petugas yang lupa kata sandi: hubungi Super Admin."); tautan lewat 60 menit (tautan "Minta tautan baru" di halaman atur ulang).
- **Hasil yang terlihat:** pesan contoh di /lupa-sandi dan halaman contoh "Buat Kata Sandi Baru".

### L-PORTAL-01 · Melihat semua tiket dan menghapus tiket yang salah kirim

- **Situasi:** Bu Rahma mengirim dua laporan yang sama karena mengira yang pertama gagal. Ia ingin menghapus salah satunya.
- **Pemeran:** warga di Portal Warga.
- **Alur nyata di sistem:**
  1. /portal-warga menampilkan tiket dengan `reporter_id` milik akun (`WargaPortalController.php:37-53`). Tiket yang dulu dikirim tanpa masuk tidak tampil (bagian 2.2).
  2. Cari dengan kolom cari (penyaringan di browser).
  3. Ikon "Hapus tiket" hanya untuk status Baru. "Hapus" mengirim `DELETE /portal-warga/tiket/{nomor}`; server memeriksa pemilik dan status, menghapus lunak, menghapus lampiran dari disk, menulis riwayat dan Log Aktivitas `ticket.deleted_by_reporter`, pesan "Tiket NOMOR berhasil dihapus." (`WargaPortalController.php:103-113`).
  4. Tiket yang sudah Verifikasi atau lebih tidak bisa dihapus warga.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `portal.riwayat` | Dua tiket contoh | Dua baris berlabel "Latihan" ditambahkan sementara di tabel. Keduanya hanya ada di layar Anda. | Klik "Lanjut" |
| 2 | `portal.cari` | Cari yang ganda | Ketik "jalan" untuk menyaring tiket contoh tentang jalan rusak. | Kolom cari berisi "jalan" |
| 3 | `portal.tiket-status` (baris latihan) | Periksa statusnya | Hanya tiket berstatus "Baru" yang bisa dihapus. Pilih yang dikirim paling akhir. | Klik "Lanjut" |
| 4 | `portal.tiket-hapus` (baris latihan) | Hapus tiket | Tekan ikon tempat sampah pada baris kedua. | Pengguna menekan ikon "Hapus tiket" |
| 5 | `portal.hapus-konfirmasi` | Konfirmasi | Tekan "Hapus" untuk menghapus, atau "Batal" bila ragu. Tiket sungguhan yang dihapus tidak bisa dikembalikan dari portal. | Pengguna menekan "Hapus" (baris latihan dihapus dari layar saja) |
| 6 | `portal.riwayat` | Tiket sudah diproses | Bila tiket sudah diperiksa petugas, tombol hapus hilang. Sampaikan lewat chat bila laporan perlu dibatalkan. | Klik "Selesai" |

- **Data latihan:** dua baris tiket contoh yang disisipkan di daftar `tickets` di browser saja (misalnya nomor berawalan `LATIHAN-`, judul "Jalan poros SP 2 rusak", status `baru`), ditandai "Latihan". Aksi "Hapus" pada baris ini ditangani tur (dihapus dari daftar di browser), tidak memanggil server. TIDAK boleh terjadi: tiket sungguhan terhapus, tiket latihan tersimpan di basis data, masuk Matriks/IKM/SLA/Sebaran Wilayah.
- **Kesalahan yang sering terjadi:** menekan "Hapus" pada tiket asli selama latihan (tombol hapus baris asli dinonaktifkan selama latihan berlangsung); mencari tiket lama yang dikirim tanpa masuk (langkah 1 mengingatkan; lihat juga Temuan 4).
- **Hasil yang terlihat:** satu baris latihan hilang, pesan contoh "Tiket LATIHAN-0002 berhasil dihapus.", tiket asli tetap utuh. Baris latihan yang tersisa hilang saat latihan ditutup atau halaman dimuat ulang.

### L-PORTAL-02 · Survei tiket milik akun harus masuk dulu

- **Situasi:** Pak Ahmad menerima email "Laporan Anda telah selesai ditangani" dan menekan "Isi survei kepuasan" di HP istrinya yang belum masuk ke akunnya.
- **Pemeran:** tamu, lalu warga pemilik tiket.
- **Alur nyata di sistem:**
  1. Halaman survei `/lacak/{nomor}/survei`. Karena tiket punya `reporter_id` dan pengunjung belum masuk, `boleh_isi` false; server menyimpan alamat survei sebagai tujuan setelah masuk (`PublicController.php:154-157`).
  2. Kotak "Masuk untuk mengisi survei", tombol "Masuk dengan NIK" (`survei.tsx:98-102`).
  3. Masuk dengan NIK dan sandi; `redirect()->intended` mengembalikan ke halaman survei (`MasukController.php:44`).
  4. Survei hanya untuk status Selesai, sekali per tiket (`SurveyService.php:45-60`).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `survei.masuk` (halaman contoh) | Tiket milik akun | Tiket ini tercatat atas nama akun warga, jadi hanya pemiliknya yang boleh menilai. | Klik "Lanjut" |
| 2 | `survei.masuk-tombol` (survei.tsx:99, tombol "Masuk dengan NIK") | Masuk dulu | Tekan "Masuk dengan NIK". Setelah berhasil masuk, Anda dikembalikan ke halaman survei ini. | Pengguna menekan tombol (membuka /masuk contoh) |
| 3 | `masuk.identitas` | NIK pemilik tiket | Masuk dengan NIK akun yang membuat laporan, bukan akun lain. | Klik "Lanjut" |
| 4 | `masuk.ingat` | Perangkat orang lain | Di HP orang lain, jangan centang "Ingat saya" dan tekan "Keluar" setelah mengisi survei. | Klik "Selesai" |

- **Data latihan:** halaman survei contoh dengan `boleh_isi: false`, `tiket.status: "selesai"`, nomor `LATIHAN-0003`. Halaman /masuk dalam mode latihan: tombol "Masuk" dinonaktifkan. TIDAK boleh terjadi: survei tersimpan, nilai masuk IKM, login sungguhan.
- **Kesalahan yang sering terjadi:** masuk dengan akun anggota keluarga lain (tiket tetap menolak, langkah 3); mengira survei bisa diisi tanpa masuk karena tiket lain milik tamu bisa (langkah 1).
- **Hasil yang terlihat:** pengguna paham urutan: masuk, kembali otomatis, isi survei.

### L-INTERNAL-01 · Pegawai melapor printer atau jaringan rusak

- **Situasi:** Dewi, staf di Biro Umum, mendapati printer ruang layanan lantai 2 tidak bisa mencetak dan Wi-Fi ruangan sering putus. Ia membuka Katalog Pengaduan dari Beranda.
- **Pemeran:** tamu (pegawai tanpa akun).
- **Alur nyata di sistem:**
  1. Pintu masuk: kartu "Kanal Aduan Pegawai Kementerian Transmigrasi" di /katalog, tombol "Ajukan aduan" (`katalog.tsx:150-158`), atau kartu "Pengaduan internal pegawai" di Beranda, chip "Form Pengaduan Internal Pegawai" di chat, atau "Gunakan formulir internal" di formulir publik.
  2. Isi formulir (`StorePengaduanInternalRequest.php:25-39`). Satu laporan per gangguan: printer dan Wi-Fi sebaiknya dua laporan karena kategorinya berbeda.
  3. "Kirim Laporan": reCAPTCHA aksi `pengaduan_internal`, tiket internal dibuat dengan judul "Pengaduan internal (Sedang) — Perangkat / Hardware", SLA sesuai urgensi, notifikasi ke admin yang punya fitur "Tiket Internal", ke Beranda dengan pesan "Laporan internal NOMOR terkirim. ..." (`PengaduanFormController.php:69-90`).
  4. Tidak ada email ke pegawai, tidak bisa dilacak di /lacak. Petugas menghubungi lewat "No. Telp / Ekstensi".
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `katalog.kanal-internal` (katalog.tsx:150) | Kanal pegawai | Laporan gangguan kantor masuk lewat kartu ini. Tekan "Ajukan aduan". | Pengguna menekan "Ajukan aduan" |
| 2 | `internal.peringatan` | Pastikan jenisnya | Printer dan jaringan kantor termasuk gangguan internal. Pengaduan masyarakat tidak memakai formulir ini. | Klik "Lanjut" |
| 3 | `internal.data-pegawai` | Isi data Anda | Isi NIP, nama, pilih unit, dan nomor ekstensi. Tekan "Isi contoh" untuk memakai data latihan. | NIP, nama, unit, kontak terisi |
| 4 | `internal.kategori` (formulir-internal.tsx:172) | Satu gangguan per laporan | Pilih "Perangkat / Hardware" untuk printer. Untuk Wi-Fi, buat laporan terpisah dengan "Internet / Jaringan". | Kategori dipilih |
| 5 | `internal.urgensi` | Urgensi | Printer satu ruangan cukup "Sedang". Pilih "Kritis" hanya bila layanan berhenti total. | Urgensi dipilih |
| 6 | `internal.lokasi` | Lokasi | Ketik gedung, lantai, dan ruangan, misalnya "Gedung A, Lantai 2, Ruang Layanan". | Lokasi terisi |
| 7 | `internal.deskripsi` | Uraian singkat | Tulis gejalanya dan sejak kapan, minimal 10 karakter. Lampiran foto boleh ditambahkan. | Deskripsi minimal 10 karakter |
| 8 | `internal.kirim` | Kirim laporan | Dalam latihan tombol ini tidak mengirim apa pun. Pada laporan sungguhan, catat nomor tiket yang muncul di Beranda. | Pengguna menekan "Kirim Laporan" (dicegat tur) |
| 9 | `internal.siapa` (formulir-internal.tsx:257) | Setelah terkirim | Petugas menghubungi Anda lewat nomor yang diisi. Laporan internal tidak tampil di halaman Lacak Tiket. | Klik "Selesai" |

- **Data latihan:** NIP `198001012005011001` (contoh), nama "Dewi Contoh", unit pertama dari daftar, kontak "ext. 1234", kategori "Perangkat / Hardware", urgensi "Sedang", lokasi "Gedung A, Lantai 2, Ruang Layanan", deskripsi "Printer tidak bisa mencetak sejak pagi, lampu error menyala." TIDAK boleh terjadi: tiket internal terbuat, notifikasi ke admin, reCAPTCHA dipanggil, limiter `pengaduan` bertambah, masuk statistik Tiket Internal atau SLA.
- **Kesalahan yang sering terjadi:** menggabungkan dua gangguan dalam satu laporan (langkah 4); memilih "Kritis" untuk semua (langkah 5); mengira bisa melacak di /lacak (langkah 9); memakai formulir ini untuk aduan masyarakat (langkah 2).
- **Hasil yang terlihat:** formulir terisi lengkap tanpa galat, pesan penutup contoh "Laporan internal LATIHAN-INT-0001 terkirim. ..." dengan label "Latihan", tidak ada tiket asli.

---

## 8. Penanganan langkah berisiko selama tur

| Langkah berisiko | Akibat bila sungguhan | Penanganan di tur |
|---|---|---|
| "Daftar" (`POST /daftar`) | Akun dibuat, email dikirim, reCAPTCHA dan limiter `akun` terpakai | Selama latihan, `submit` dicegat sebelum `recaptcha.withToken` dipanggil (`daftar.tsx:37-43`); tur memindahkan pengguna ke halaman contoh verifikasi |
| "Kirim ulang tautan", "Simpan & kirim tautan" | Email dikirim, email akun berubah | Halaman /verifikasi-email contoh dirender dengan props contoh; `post` dicegat dan diganti pesan contoh |
| "Kirim tautan" lupa sandi | Email reset dikirim, Log Aktivitas | `submit` dicegat sebelum reCAPTCHA; pesan `LupaSandiController::SENT_MESSAGE` ditampilkan sebagai teks contoh |
| "Simpan kata sandi" atur ulang | Sandi berubah, sesi lain dicabut | Halaman contoh dengan token palsu; tombol nonaktif dengan keterangan "Latihan" |
| "Simpan dan masuk" aktivasi | Akun aktif, pengguna masuk, chat digabung | Halaman contoh dengan props contoh; `post` dicegat. Tur tidak pernah memakai token asli |
| Chip "Buatkan akun" di chat | Pesan ke percakapan dan AI | Latihan memakai widget chat contoh; chip disorot, tidak dikirim |
| "Hapus" di portal | Tiket terhapus, lampiran hilang | Hanya baris latihan yang bisa dihapus (penanganan di browser); tombol hapus baris asli dinonaktifkan selama latihan |
| "Simpan Perubahan" profil | Email berubah, portal terkunci, sesi lain dicabut | Tur fitur `F-PORTAL-02` tidak menekan tombol; tidak ada latihan yang mengubah profil |
| "Masuk" | Sesi masuk, Log Aktivitas | Dalam latihan tombol nonaktif. Pada tur fitur `F-AKUN-03` pengguna boleh masuk sungguhan karena itu tindakannya sendiri, bukan bagian latihan |
| "Kirim Laporan" internal | Tiket internal, notifikasi admin, SLA | `submit` dicegat sebelum reCAPTCHA; pesan penutup contoh |
| Halaman survei | Nilai masuk IKM | Halaman contoh; formulir survei tidak ditampilkan dalam latihan ini |

Cara mencegat: komponen tur menyediakan konteks "mode latihan" yang dibaca halaman. Bila aktif, fungsi `submit` halaman tidak memanggil `post`/`patch`/`delete` dan tidak meminta token reCAPTCHA, lalu memberi tahu tur bahwa aksi sudah dilakukan. Halaman contoh (verifikasi, atur ulang, aktivasi, survei) memakai komponen halaman yang sama dengan props contoh, dirender di sisi browser oleh Pusat Panduan. Rancangan teknisnya ditulis di `09-arsitektur-teknis.md`; bagian ini hanya menetapkan aksi mana yang wajib dicegat.

---

## Anchor yang perlu ditambah

Semua path relatif terhadap `sigap/resources/js/`.

| `data-tour` | Tempat (`file:baris`) | Elemen |
|---|---|---|
| `daftar.nik` | `pages/public/daftar.tsx:68` | `AuthField` NIK |
| `daftar.email` | `pages/public/daftar.tsx:101` | `AuthField` Email |
| `daftar.telepon` | `pages/public/daftar.tsx:115` | `AuthField` No. Telepon / WA |
| `daftar.sandi` | `pages/public/daftar.tsx:129` | `div` grid kata sandi |
| `daftar.setuju` | `pages/public/daftar.tsx:159` | `div` kotak persetujuan |
| `daftar.kirim` | `pages/public/daftar.tsx:188` | tombol "Daftar" |
| `verifikasi.judul` | `pages/public/verifikasi-email.tsx:47` | `AuthHeading` "Periksa email Anda" |
| `verifikasi.kirim-ulang` | `pages/public/verifikasi-email.tsx:66` | tombol "Kirim ulang tautan" |
| `verifikasi.ganti-email` | `pages/public/verifikasi-email.tsx:100` | tombol "Ganti email" |
| `verifikasi.form-email` | `pages/public/verifikasi-email.tsx:78` | form ganti email |
| `verifikasi.simpan-email` | `pages/public/verifikasi-email.tsx:92` | tombol "Simpan & kirim tautan" |
| `verifikasi.keluar` | `pages/public/verifikasi-email.tsx:109` | tombol "Keluar" |
| `masuk.identitas` | `pages/public/masuk.tsx:95` | blok kolom NIK / Username |
| `masuk.sandi` | `pages/public/masuk.tsx:120` | blok kolom Kata Sandi |
| `masuk.lupa` | `pages/public/masuk.tsx:126` | tautan "Lupa kata sandi?" |
| `masuk.ingat` | `pages/public/masuk.tsx:164` | label "Ingat saya" |
| `masuk.kirim` | `pages/public/masuk.tsx:178` | tombol "Masuk" |
| `masuk.daftar` | `pages/public/masuk.tsx:193` | paragraf "Daftar di sini" |
| `lupa.status` | `pages/public/lupa-sandi.tsx:38` | pesan status |
| `lupa.identitas` | `pages/public/lupa-sandi.tsx:45` | `AuthField` NIK atau Email |
| `lupa.kirim` | `pages/public/lupa-sandi.tsx:59` | tombol "Kirim tautan" |
| `lupa.bantuan-chat` | `pages/public/lupa-sandi.tsx:76` | kotak bantuan chat |
| `atur-ulang.kirim` | `pages/public/atur-ulang-sandi.tsx:65` | tombol "Simpan kata sandi" |
| `aktivasi.tidak-berlaku` | `pages/public/aktivasi-akun.tsx:52` | `AuthHeading` "Tautan tidak berlaku" |
| `aktivasi.akun` | `pages/public/aktivasi-akun.tsx:65` | `AuthHeading` nama dan NIK |
| `aktivasi.sandi` | `pages/public/aktivasi-akun.tsx:79` | `AuthField` Kata sandi |
| `aktivasi.kirim` | `pages/public/aktivasi-akun.tsx:122` | tombol "Simpan dan masuk" |
| `aktivasi.catatan` | `pages/public/aktivasi-akun.tsx:133` | `AuthNotice` |
| `portal.hero` | `pages/warga/portal.tsx:65` | prop atau pembungkus hero `TaraPage` (perlu dukungan `data-tour` di `components/sigap/tara-shell.tsx`) |
| `portal.buat-pengaduan` | `pages/warga/portal.tsx:84` | tautan "Buat pengaduan" |
| `portal.keluar` | `pages/warga/portal.tsx:90` | tombol "Keluar" |
| `portal.riwayat` | `pages/warga/portal.tsx:107` | `section` Riwayat Tiket |
| `portal.cari` | `pages/warga/portal.tsx:123` | input cari |
| `portal.tabel` | `pages/warga/portal.tsx:134` | pembungkus tabel yang bisa digeser |
| `portal.tiket-nomor` | `pages/warga/portal.tsx:175` | tautan nomor (baris pertama saja, atau semua baris dengan indeks) |
| `portal.tiket-status` | `pages/warga/portal.tsx:198` | label status |
| `portal.tiket-aksi` | `pages/warga/portal.tsx:209` | `div` kolom Aksi |
| `portal.tiket-lacak` | `pages/warga/portal.tsx:210` | ikon "Lacak tiket" |
| `portal.tiket-lampiran` | `pages/warga/portal.tsx:218` | ikon "Unduh lampiran" |
| `portal.tiket-hapus` | `pages/warga/portal.tsx:361` | tombol ikon "Hapus tiket" |
| `portal.hapus-konfirmasi` | `pages/warga/portal.tsx:374` | grup "Hapus" / "Batal" |
| `portal.akun` | `pages/warga/portal.tsx:268` | `section` Pengaturan Akun |
| `portal.nik` | `pages/warga/portal.tsx:273` | `Field` NIK |
| `portal.email` | `pages/warga/portal.tsx:285` | `Field` Alamat Email |
| `portal.telepon` | `pages/warga/portal.tsx:296` | `Field` No. Telp / WhatsApp |
| `portal.ganti-sandi` | `pages/warga/portal.tsx:308` | blok "Ganti kata sandi" |
| `portal.simpan` | `pages/warga/portal.tsx:348` | `SubmitButton` "Simpan Perubahan" |
| `survei.masuk` | `pages/public/survei.tsx:99` | `Notice` "Masuk untuk mengisi survei" |
| `survei.masuk-tombol` | `pages/public/survei.tsx:99` | tombol aksi `Notice` (perlu dukungan `data-tour` di komponen `Notice`) |
| `chat.topik-buatkan-akun` | `pages/public/chat.tsx:671` dan `:1074` | chip topik dengan `t.label === 'Buatkan akun'` |
| `chat.kanal-internal` | `pages/public/chat.tsx:823` | chip kanal dengan `l.key === 'internal'` |
| `chat.tautan-aktivasi` | `components/sigap/live-chat-widget.tsx:536` | tombol "Buat kata sandi" |
| `header.akun` | `components/sigap/transi-header.tsx:103` | tautan "Portal Saya" / "Panel Admin" |
| `katalog.kanal-internal` | `pages/public/katalog.tsx:150` | `article` kanal pegawai |
| `beranda.kanal-internal` | `components/sigap/kanal-resmi.tsx:199` | `li` kartu dengan `c.key === 'internal'` (atribut dibentuk dari `key`: `beranda.kanal-${c.key}`) |
| `formulir.ke-internal` | `pages/public/formulir-pengaduan.tsx:481` | tautan "Gunakan formulir internal" |
| `internal.peringatan` | `pages/public/formulir-internal.tsx:100` | kotak peringatan |
| `internal.data-pegawai` | `pages/public/formulir-internal.tsx:115` | `FormSection` langkah 1 |
| `internal.kategori` | `pages/public/formulir-internal.tsx:172` | `Field` Kategori Gangguan |
| `internal.urgensi` | `pages/public/formulir-internal.tsx:186` | `Field` Tingkat Urgensi |
| `internal.lokasi` | `pages/public/formulir-internal.tsx:201` | `Field` Lokasi / Ruangan |
| `internal.deskripsi` | `pages/public/formulir-internal.tsx:212` | `Field` Deskripsi Masalah |
| `internal.kirim` | `pages/public/formulir-internal.tsx:246` | `SubmitButton` "Kirim Laporan" |
| `internal.siapa` | `pages/public/formulir-internal.tsx:257` | kartu "Siapa yang menangani?" |

Catatan: `AuthField`, `Field`, `FormSection`, `SubmitButton`, `Notice`, dan `TaraPage` adalah komponen bersama. Cara paling rapi adalah menambah prop `tour?: string` yang diteruskan ke elemen terluar, bukan menyisipkan pembungkus `div` baru yang bisa mengubah tata letak.

---

## Temuan

1. **Pesan akun dinonaktifkan tidak tampil di /masuk.** `EnsureRole` mengalihkan ke `/masuk` dengan `->with('error', 'Akun Anda dinonaktifkan. Hubungi admin Contact Center.')` (`app/Http/Middleware/EnsureRole.php:83-89`), tetapi `pages/public/masuk.tsx` hanya menampilkan prop `status` (`masuk.tsx:85-92`) dan tidak memakai `FlashNotice` atau `flash.error`. Warga yang dinonaktifkan hanya melihat halaman Masuk biasa, lalu "NIK/username atau kata sandi salah." saat mencoba masuk (`AuthService.php:43-51`, akun nonaktif sengaja disamakan pesannya).
2. **Ikon "Unduh lampiran" tampil di semua baris portal.** `portal.tsx:218-225` tidak memeriksa ada tidaknya lampiran dan server tidak mengirim penanda lampiran (`WargaPortalController.php:41-52`). Tiket tanpa lampiran berujung 404 (`WargaPortalController.php:90`). Usul: kirim `ada_lampiran` dan tampilkan ikon hanya bila benar.
3. **Ganti email di portal mengunci akun daftar mandiri tanpa peringatan.** `AccountService::updateProfile` mengosongkan `email_verified_at` (`AccountService.php:140-144`); permintaan berikutnya ke `/portal-warga` dibelokkan `portal.verified` ke `/verifikasi-email`. Pesan sukses "Profil dan kata sandi berhasil diperbarui." disimpan sebagai `success`, sedangkan halaman verifikasi hanya menampilkan `flash.status` (`verifikasi-email.tsx:58-62`), jadi warga tiba di halaman verifikasi tanpa penjelasan. Formulir portal juga tidak memberi peringatan sebelum menyimpan.
4. **Tiket tamu tidak pernah menyusul ke akun.** Tidak ada pencocokan `reporter_nik` ke akun. Selain itu, saat warga masuk dan percakapan tamunya digabung (`ChatService::adoptGuestConversation`, `ChatService.php:417-441`, dipanggil dari `ChatController.php:496-503`), tiket yang sudah terbit dari percakapan tamu itu tidak ikut dikaitkan; hanya jalur akun dari petugas yang memanggil `linkTicket`. Akibatnya kalimat "Halaman ini menampilkan seluruh riwayat Anda." (`portal.tsx:240`) bisa menyesatkan. Perlu keputusan: kaitkan tiket percakapan saat penggabungan, atau ubah teks.
5. **Formulir publik tidak mengisi otomatis data akun.** Warga yang sedang masuk tetap mengetik NIK dan nama sendiri (`formulir-pengaduan.tsx:77`), dan NIK yang diketik tidak dibandingkan dengan NIK akun. Tiket tetap terhubung ke akun (`PengaduanFormController.php:52`), sehingga satu akun bisa memiliki tiket dengan NIK pelapor berbeda.
6. **Pesan simpan profil selalu menyebut kata sandi.** "Profil dan kata sandi berhasil diperbarui." (`WargaPortalController.php:81`) muncul juga saat hanya email atau telepon yang diubah. Selain itu kolom telepon di portal tidak memakai aturan format yang sama dengan pendaftaran (`UpdateWargaProfileRequest.php:35` tanpa regex, bandingkan `RegisterWargaRequest.php:53`).
7. **Pegawai tidak bisa memantau laporan internalnya.** Tiket internal tidak punya `reporter_id` maupun email (`PengaduanFormController.php:74-85`), dan `/lacak` hanya mencari tiket publik (`Ticket::scopePublic`, `TicketService.php:191-192`). Pesan sukses hanya menyebut nomor tiket. Kartu samping juga menulis "Laporan internal diterima dan hanya dapat dibuka Super Admin Contact Center." (`formulir-internal.tsx:263`), padahal aksesnya ditentukan fitur "Tiket Internal" yang bisa dicentang untuk unit atau admin lain (`TicketPolicy.php:37`, `Ticket.php:368-378`).
8. **Kanal internal tidak sepenuhnya mengikuti pengaturan.** Rute `/pengaduan/internal` tetap terbuka walaupun `kanal_publik.internal.aktif` dimatikan (`PengaduanFormController::createInternal` tidak memeriksa `PublicChannels`), dan tautan "Gunakan formulir internal" di formulir publik ditanam langsung (`formulir-pengaduan.tsx:481-492`). Bila admin mengganti URL kanal internal ke sistem lain, dua pintu ini tetap ke formulir lama.
9. **Validasi formulir internal longgar.** `unit` dan `kategori` diterima sebagai teks bebas walaupun layar memakai daftar pilihan (`StorePengaduanInternalRequest.php:30-32`), dan NIP tidak dicek formatnya. `deskripsi` tidak punya batas maksimal.
10. **Peran `pegawai` tidak punya jalan masuk.** Lihat bagian 3.1. Bila ada akun seperti itu, `MasukController` mengarahkannya ke `/portal-warga` lalu 403 (`MasukController.php:45`, `EnsureRole.php:122-123`).
11. **Masa berlaku aktivasi dikirim tetapi tidak ditampilkan.** `AktivasiAkunController::show` mengirim `akun.berlaku_sampai` (`AktivasiAkunController.php:36`), tetapi `aktivasi-akun.tsx` tidak menampilkannya. Petunjuk "Paling sedikit 8 huruf, dan harus ada angkanya." (`aktivasi-akun.tsx:83`) juga kurang tepat; aturannya 8 karakter berisi huruf dan angka.
12. **Akun dari petugas yang memulihkan sandi lewat email tetap tercatat "menunggu aktivasi".** Bila akun punya email dan warga memakai /lupa-sandi, `AccountService::resetPassword` tidak mengisi `activated_at` dan tidak membatalkan tautan aktivasi yang masih berlaku (`AccountService.php:103-122`). `User::awaitingActivation()` tetap true, sehingga petugas masih ditawari "Kirim ulang tautan" (`StaffRegistrationService::resendable`, `:105-117`) dan tautan aktivasi lama masih bisa dipakai untuk mengganti sandi sampai 72 jam.
13. **Manfaat di halaman Masuk menjanjikan lanjutan chat, tetapi Portal Warga tidak punya tautan ke chat.** "Lanjutkan percakapan dengan TARA dan petugas kapan saja" (`masuk.tsx:12`) hanya terwujud lewat peluncur chat umum; portal tidak menampilkan percakapan atau tautan ke `/chat`. Data `jumlah_tanggapan` juga dikirim server (`WargaPortalController.php:51`) tetapi tidak ditampilkan di tabel.
