# 05 · Pesan Masuk (`/admin/chat`)

Bagian plan tur interaktif untuk halaman **Pesan Masuk** di panel admin Contact Center Kementerian Transmigrasi. Mengikuti `00-aturan-penulisan.md`. Semua rujukan `file:baris` relatif terhadap folder `sigap/`.

Sumber yang dibaca:

- Halaman: `resources/js/pages/admin/chat.tsx` (1596 baris)
- Tata letak & antrean samping: `resources/js/layouts/admin-layout.tsx`, `resources/js/hooks/use-chat-unread.ts`
- Server: `app/Http/Controllers/Web/AdminController.php` (`chat`, `ticketSuggestion`, `readChat`, `chatUnread`, `sendChat`, `inputManualForm`, `storeManual`, `conversationThread`, `accountSummary`), `app/Http/Controllers/Web/ContactCenterController.php` (`take`, `close`, `refer`, `register`, `recover`, `resendActivation`, `requestConfirmation`, `attachment`)
- Layanan: `app/Modules/ContactCenter/ChatService.php`, `ContactCenterStats.php`, `ServiceHours.php`, `app/Modules/Assistant/Assistant.php`, `Handoff.php`, `ResponsePolicy.php`, `ReplyComposer.php`, `TicketSuggester.php`, `app/Services/StaffRegistrationService.php`, `app/Modules/Referral/ReferralService.php`, `app/Services/TicketService.php`, `app/Services/ReporterNotifier.php`
- Model & dukungan: `app/Models/ChatConversation.php`, `app/Support/ChatSatisfaction.php`, `lang/id/asisten.php`, `config/services.php`
- Akses: `app/Modules/Access/Feature.php`, `FeatureAccess.php`, `app/Policies/TicketPolicy.php`
- Siaran: `routes/channels.php`, `app/Events/ChatMessageSent.php`, `app/Events/ChatUnreadChanged.php`, `app/Http/Middleware/HandleInertiaRequests.php`
- Sisi warga (untuk menjelaskan apa yang diterima warga): `app/Http/Controllers/Web/ChatController.php`, `resources/js/pages/public/chat.tsx`, `resources/js/components/sigap/live-chat-widget.tsx`

---

## 1. Cara kerja nyata Pesan Masuk

### 1.1 Siapa yang bisa membuka halaman

| Hak akses | Yang bisa dilakukan | Rujukan |
|---|---|---|
| `pesan_masuk` Lihat | Membuka halaman, membaca semua percakapan, melihat lampiran, melihat badge dan antrean samping. Tidak bisa membalas, mengambil, menutup, merujuk, mengirim kartu konfirmasi, atau mengurus akun. Membuka percakapan **tidak** menghapus tanda belum dibaca. | `Feature.php:70`, `AdminController.php:510`, `AdminController.php:634-639` |
| `pesan_masuk` Kelola | Semua aksi di atas: "Ambil percakapan", membalas, "Minta konfirmasi data", "Daftarkan akun", "Lupa kata sandi", "Kirim ulang tautan", "Sudah terjawab", "Rujuk ke portal", "Rujuk ke Inspektorat", "Tandai tidak selesai". | `ContactCenterController.php:53,68,106,155,204,272,305`, `AdminController.php:651` |
| `input_manual` Kelola (tambahan) | Tombol "Terbitkan tiket" muncul. Tanpa ini tombol tidak tampil, walaupun `pesan_masuk` Kelola. | `chat.tsx:298`, `TicketPolicy.php:29-32` |
| Super Admin | Semua fitur tingkat tertinggi. | `FeatureAccess.php:19` |

Bawaan Admin Kawasan: `pesan_masuk` Kelola dan `input_manual` Kelola (`FeatureAccess.php:28,30`). Percakapan chat **tidak** terikat kawasan atau cakupan unit: semua admin dengan fitur ini melihat semua percakapan (`AdminController.php:500-507`). Cakupan tiket hanya memengaruhi isi "Riwayat tiket" (`AdminController.php:1454`).

### 1.2 Dari mana percakapan datang

Percakapan dibuat dari chat publik (`/chat` dan widget), oleh tamu (nama diisi sendiri, `POST /chat/mulai`) atau warga yang sudah masuk (`ChatService::forUser`). Satu warga punya **satu utas** yang dipakai berulang; satu tamu punya satu utas per token sesi.

**Saat asisten AI aktif** (`AI_ENABLED=true`, `config/services.php:52`), percakapan baru berstatus `handled_by = ai` (`ChatService.php:456-459`) dan muncul di tab "Dijawab AI". Pesan warga di percakapan ini tidak menambah tanda belum dibaca petugas (`ChatService.php:49-53`). Percakapan berpindah ke petugas (tab "Menunggu") lewat `Handoff::to()` (`Handoff.php:29-63`), yang:

1. mengubah `handled_by` menjadi `petugas`, mengisi `handoff_at`, `handoff_reason`, `ai_summary` (ringkasan dari AI, atau "Warga menulis: …" bila tidak ada), dan nomor referensi `REF-yymmdd-XXXX` (`Handoff.php:40-46,75-86`);
2. mengirim pesan sistem ke warga: di jam layanan teks `diteruskan`, di luar jam layanan teks `minta_kontak` yang meminta nomor WhatsApp atau surel (`Handoff.php:50-58`, `lang/id/asisten.php:14-15`);
3. menambah penghitung belum dibaca dan menyiarkan `ChatUnreadChanged` ke kanal `admin.chat` (`ChatService.php:74-80`).

Label "Alasan diteruskan" yang tampil ke petugas (`AdminController.php:583-594`):

| Kode | Label di layar | Pemicu nyata |
|---|---|---|
| `aduan` | "Aduan" | Model menilai pesan sebagai aduan dan cukup rinci (minimal 3 kata bermakna). AI meringkas laporan lalu meneruskan (`ResponsePolicy.php:57-72`, `ReplyComposer.php:56-61`). |
| `pribadi` | "Hak pribadi" | Pertanyaan tentang data atau hak warga sendiri (`ReplyComposer.php:64-68`). |
| `diminta` | "Diminta warga" | Warga menekan "Bicara dengan petugas" (`ChatController.php:163-177`, `public/chat.tsx:519`), atau model menandai perlu petugas (`ResponsePolicy.php:52-54`). |
| `kompleks` | "Pertanyaan kompleks" | Informasi yang perlu ditelaah sesuai keadaan warga (`ReplyComposer.php:51-55`). |
| `sumber_berbeda` | "Sumber resmi berbeda" | Sumber resmi saling berbeda dan label dasar hukum tidak memutuskan (`ResponsePolicy.php:46-48`, `ReplyComposer.php:44-48`). |
| `angka_tanpa_dasar` | "Angka jawaban tanpa dasar sumber" | Jawaban berisi angka yang tidak ada di sumber; jawaban tidak dikirim (`ResponsePolicy.php:37-42`). |
| `ai_gagal` | "AI gagal menjawab" | Layanan AI galat (`Assistant.php:100-102`, `Jobs/RespondToMessage.php:97`). |
| `diambil_petugas` | "Diambil petugas" | Petugas mengambil percakapan yang masih dijawab AI (`ChatService.php:86-96`). |
| `rujukan` | "Kendala rujukan" | Warga yang sudah dirujuk menekan bantuan di halaman rujukan; percakapan yang sudah ditutup dibuka lagi dan diberikan ke penanggung jawab rujukan (`ReferralService.php:218-250`). |
| `portal_gangguan` | "Portal tujuan gangguan" | AI hendak merujuk ke portal yang sedang tidak dapat diakses (`ReplyComposer.php:201-204`). |

**Selama menunggu petugas**, AI tetap menjawab pertanyaan umum yang ada sumber resminya, atau mengirim tanda terima `menunggu_petugas` sekali saja, **kecuali** ada balasan petugas dalam 30 menit terakhir (`Assistant.php:30,118-145,189-195`). Jadi warga tidak dibiarkan tanpa jawaban, tetapi petugas yang sedang aktif membalas tidak "disela" AI.

**Saat asisten AI mati**, percakapan baru langsung berstatus `petugas` dan setiap pesan warga menambah tanda belum dibaca (`ChatService.php:49-53`). Halaman berjudul "Pesan Masuk (Live Chat)" tanpa tab, tanpa KPI, tanpa blok detail dan tanpa tombol aksi (lihat 1.8 dan Temuan).

**"Minta dihubungi" (di luar jam layanan).** Jam layanan dari `AI_SERVICE_*`, bawaan Senin–Jumat 08.00–16.00 WIB (`config/services.php:85-91`, `ServiceHours.php`). Bila percakapan diteruskan di luar jam dan belum ada kontak, warga melihat formulir kontak (`ChatController.php:478-493` `butuh_kontak`, `public/chat.tsx:759-770`). Setelah warga mengisi nomor WhatsApp (`08…`/`62…`) atau surel (`ChatController.php:180-209`):

- kontak disimpan terenkripsi di `chat_conversations.contact` (`ChatConversation.php:75`);
- warga menerima "Terima kasih. Petugas akan menghubungi Anda melalui kontak tersebut pada hari kerja berikutnya." beserta nomor referensi;
- petugas mendapat tanda belum dibaca, dan di daftar muncul label biru "Minta dihubungi" selama percakapan belum ditutup (`AdminController.php:542`, `chat.tsx:408`);
- kontak tampil di blok detail "Kontak" dengan ikon telepon (`chat.tsx:519-529`).

Sistem **tidak** mengirim WhatsApp atau surel dari Pesan Masuk. Petugas membalas di utas chat; bila warga tidak sedang membuka chat, petugas menghubungi kontak itu di luar sistem. Tamu bisa melanjutkan percakapan di perangkat lain dengan nomor referensi + kontak tersebut (`ChatController.php:389-430`).

### 1.3 Tab, jumlah, dan pilihan otomatis

Tab hanya tampil bila AI aktif (`chat.tsx:334`). Kueri tab (`AdminController.php:513-518`):

| Tab | Isi nyata | Petunjuk di kartu kosong (`chat.tsx:165-170`) |
|---|---|---|
| "Menunggu" | Belum ditutup dan `handled_by = petugas`. Termasuk percakapan yang sudah dipegang petugas lain, bukan hanya yang belum disentuh. | "Diteruskan asisten AI atau ditulis warga, belum selesai." |
| "Dijawab AI" | Belum ditutup dan `handled_by = ai`. | "Sedang dijawab asisten. Ambil bila perlu campur tangan." |
| "Selesai" | Sudah ditutup (hasil apa pun). | "Ditutup dengan hasil: terjawab, tiket, atau dirujuk." |
| "Semua" | Semua percakapan. | "Seluruh percakapan, terbaru di atas." |

- Tab bawaan: "Menunggu" bila AI aktif, "Semua" bila AI mati (`AdminController.php:519-522`).
- Angka di atas tiap tab dihitung dari seluruh data (`tab_counts`, `AdminController.php:548`); daftar dibatasi 100 percakapan terbaru per tab (`AdminController.php:535`).
- Tanpa `?conversation=`, server **otomatis membuka percakapan teratas** di tab itu dan menandainya dibaca (untuk Kelola) (`AdminController.php:525-532`). Kartu "pilih tab" (`EmptyState`, `chat.tsx:1463-1494`) hanya muncul bila tab yang dipilih kosong.
- URL disinkronkan ke `?tab=…&conversation=…` agar muat ulang tetap di utas yang sama (`chat.tsx:223-243`).

Isi satu baris daftar (`chat.tsx:377-417`): avatar (ungu bila masih dijawab AI), nama, centang hijau "Warga terdaftar" untuk akun login, waktu relatif (tebal kuning bila sudah diteruskan dan belum ditutup, dihitung dari `handoff_at`), cuplikan (ringkasan AI, atau pesan terakhir), label "Dijawab AI" (ungu), alasan diteruskan (kuning), "Minta dihubungi" (biru), hasil penutupan (hijau), dan bulatan merah jumlah belum dibaca.

### 1.4 Pencarian

Kolom "Cari nama, isi, atau REF-…" (`chat.tsx:356-368`) menyaring **di peramban** daftar yang sudah dimuat pada tab aktif: nama, cuplikan, dan nomor referensi (`chat.tsx:207-213`). Tidak mencari ke server, tidak lintas tab, dan tidak melihat isi pesan selain cuplikan. Bila tidak ada hasil: "Tidak ada percakapan di sini." (`chat.tsx:373`).

### 1.5 KPI

Hanya saat AI aktif (`AdminController.php:550`, `chat.tsx:311-322`). Dari `ContactCenterStats::overview()` untuk percakapan 30 hari terakhir yang dijawab AI atau pernah diteruskan:

- "Selesai tanpa petugas": persentase percakapan yang mendapat jawaban AI bersumber dan tidak pernah diteruskan.
- "Waktu tunggu petugas": median menit dari diteruskan sampai balasan pertama petugas.
- "Percakapan 30 hari": jumlah percakapan itu.

Tanpa data tampil "—". Di HP, KPI disembunyikan saat utas terbuka (`chat.tsx:315`).

### 1.6 Badge dan antrean samping (layout admin)

- Menu "Pesan Masuk" (`admin-layout.tsx:85`) membawa bulatan jumlah pesan belum dibaca petugas di **seluruh** percakapan (`ChatConversation::unreadForAdmins`, `admin-layout.tsx:186-188`). Penghitung ini dipakai bersama: siapa pun petugas Kelola yang membuka percakapan menolkan penghitungnya.
- Bagian "Menunggu petugas" di sidebar (`admin-layout.tsx:197-221`) memuat paling banyak 5 percakapan terbuka yang ditangani petugas dan sudah diteruskan atau punya pesan belum dibaca, **paling lama menunggu di atas** (`ChatConversation.php:120-137`). Tiap baris menuju `/admin/chat?tab=menunggu&conversation=…`. Kosong: "Tidak ada antrean.". Bagian ini tidak tampil saat sidebar diciutkan.
- Realtime: layout berlangganan kanal privat `admin.chat` (event `.chat.unread`) dan meneruskannya ke halaman sebagai event `sigap:chat-unread`; cadangan polling `GET /admin/chat/belum-dibaca` tiap 30 detik (60 detik bila WebSocket hidup) (`use-chat-unread.ts:23-86`). Halaman berlangganan `chat.{id}` untuk utas aktif (`chat.tsx:253-260`). Pembaruan ditunda bila tab peramban tidak terlihat dan dijalankan saat terlihat lagi (`chat.tsx:217-221,262-280`).

### 1.7 Mengambil alih dan berhentinya AI

- Tombol "Ambil percakapan" (HP: "Ambil") tampil bila AI aktif, punya Kelola, percakapan belum ditutup, dan **bukan milik saya** (`chat.tsx:464-474`). Artinya tombol ini juga tampil untuk percakapan yang sedang dipegang petugas lain.
- Klik mengirim `dari = petugas_id` yang terlihat di layar. Server mengunci baris dan menolak bila penanggung jawab sudah berubah sejak layar dimuat: "Percakapan ini baru saja diambil {nama}." Bila ditutup: "Percakapan sudah ditutup." Berhasil: "Percakapan Anda tangani." dan log `chat.taken` (`ContactCenterController.php:51-63`, `ChatService.php:124-142`).
- Mengambil dari AI: `handled_by` menjadi `petugas`, `handoff_reason` menjadi `diambil_petugas` bila belum ada (`ChatService.php:86-96`). Mengambil dari petugas lain: hanya `assigned_to` yang berganti, tanpa pemberitahuan ke petugas sebelumnya.
- **Membalas** percakapan yang masih dijawab AI atau belum punya penanggung jawab sama dengan mengambilnya (`AdminController.php:657-662`). Membalas percakapan milik petugas lain **tidak** memindahkan penanggung jawab. Mengirim kartu konfirmasi data juga mengambil percakapan dari AI (`ContactCenterController.php:326-328`).
- Catatan ungu "Sedang dijawab asisten AI. Membalas atau mengambil percakapan akan menghentikan AI." muncul di atas pesan selama `mode = ai` dan belum ditutup (`chat.tsx:679-683`).
- Layar tidak menampilkan nama penanggung jawab saat ini (lihat Temuan).

### 1.8 Kartu konteks dan blok detail

Kepala kartu (`chat.tsx:437-486`): nama, centang warga terdaftar, baris bawah "Warga terdaftar · {username}" atau "Tamu · nama diisi sendiri", lalu nomor referensi. Tombol panah "Tampilkan detail"/"Sembunyikan detail" hanya ada saat AI aktif; detail terbuka bawaan di layar ≥1024 px dan tertutup di HP (`chat.tsx:199`).

Blok detail (`chat.tsx:510-583`, hanya saat AI aktif):

- "Ringkasan asisten": `ai_summary`, atau "Belum ada ringkasan; percakapan belum diteruskan asisten."
- "Kontak": kontak yang ditinggalkan warga, atau "Tidak ada".
- "Alasan diteruskan" + waktu diteruskan (bila ada).
- "Riwayat tiket": 3 tiket terakhir warga terdaftar dalam cakupan tiket admin, berupa tautan ke `/admin/tiket/{nomor}` dengan status. Tamu: "Tamu belum dapat dikenali"; warga tanpa tiket: "Belum ada tiket".
- "Rujukan": 3 rujukan terakhir percakapan ini (nama portal + status), tautan ke `/admin/rujukan?milik=semua&tab=semua&rujukan={kode}`.

Lalu salah satu dari tiga: pita hijau "Ditutup: {hasil}" dengan tautan "Buka {nomor tiket}" bila ada (`chat.tsx:585-594`); catatan Lihat "Anda hanya dapat membaca percakapan. Membalas dan menindaklanjuti butuh akses Kelola dari Super Admin." (`chat.tsx:595-598`); atau grid aksi (`chat.tsx:600-631`).

### 1.9 Strip akun (Kelola saja)

Komponen `AccountStrip` (`chat.tsx:941-1132`), tampil di bawah kepala kartu untuk Kelola, juga pada percakapan yang sudah ditutup.

| Keadaan | Tampilan |
|---|---|
| Tamu, belum ada akun terkait | "Belum masuk dengan akun. Setelah masalahnya terjawab, bantu daftarkan akun atau pulihkan akun yang lupa kata sandinya." + tombol "Lupa kata sandi" dan "Daftarkan akun" (`chat.tsx:1019-1038`) |
| Tautan aktivasi/pemulihan menunggu | Pita kuning: "Akun **{nama}** · {NIK tersamar} sudah dibuat. Menunggu warga membuat kata sandi (tautan berlaku sampai …)." atau versi "Pemulihan akun … tautan kata sandi baru sudah dikirim." + tombol "Kirim ulang tautan" (`chat.tsx:992-1011`) |
| Tautan kedaluwarsa | "Tautannya sudah kedaluwarsa." + tombol "Kirim tautan baru" |
| Akun didaftarkan petugas dan sudah aktif | "Akun aktif · didaftarkan {nama petugas}" |
| Pemulihan sudah dipakai | "Kata sandi baru sudah dibuat warga" |
| Warga login sendiri | Tidak tampil |

**"Daftarkan akun"** (`chat.tsx:1042-1128`, `ContactCenterController.php:153-194`, `StaffRegistrationService.php:46-82`): isian "NIK (16 digit)", "Nama sesuai KTP", "Nomor HP / WhatsApp (opsional)", "Surel (opsional)", centang "Saya sudah mencocokkan identitas warga, dan warga setuju datanya disimpan untuk layanan pengaduan (UU PDP).", tombol "Buat akun & kirim tautan". Server menolak NIK yang sudah punya akun ("NIK ini sudah punya akun. Minta warga masuk dengan NIK-nya, atau memakai menu Lupa Kata Sandi."), surel yang sudah dipakai, dan nomor HP yang tidak diawali 08/62. Akibatnya: akun warga baru dengan kata sandi acak, `registered_by` = petugas; nama tamu di Kotak Masuk diganti nama resmi; tiket yang sudah terbit dari percakapan ini ditautkan ke akun; **surel verifikasi dikirim bila surel diisi**; pesan sistem ke chat warga berisi tombol "Buat kata sandi" yang berlaku 72 jam dan sekali pakai (`StaffRegistrationService.php:32,212-249`, `live-chat-widget.tsx:535-544`); log `account.registered_by_staff`.

**"Lupa kata sandi"** (`RecoverForm`, `chat.tsx:1139-1226`, `ContactCenterController.php:202-267`): isian "NIK (16 digit)" dan "Nomor HP terdaftar (menurut warga)", centang "Saya sudah mencocokkan identitas penanya dengan pemilik akun.", tombol "Cocokkan & kirim tautan". Petunjuk di layar meminta petugas tidak pernah menyebutkan nomor HP terdaftar. Server:

- NIK tidak terdaftar sebagai warga: "NIK ini belum punya akun warga. Gunakan "Daftarkan akun"."; akun nonaktif: "Akun ini dinonaktifkan. Hubungi super admin."
- Nomor HP dibandingkan tanpa memedulikan format 08/62/+62 (`ContactCenterController.php:285-296`). Tidak cocok: "Nomor HP tidak cocok dengan yang terdaftar. Tanyakan lagi ke warga, jangan sebutkan nomornya." dan log `account.recovery_failed`. Lebih dari 5 kali tidak cocok per akun per jam: diblokir sementara.
- Akun tanpa nomor HP: kolom "Cara Anda mencocokkan identitas" muncul setelah galat pertama dan wajib minimal 10 karakter.
- Berhasil: pesan sistem ke chat warga dengan tombol "Buat kata sandi baru" (72 jam), log `account.recovery_sent`. Setelah dipakai, sesi lain warga dicabut dan percakapan tamu digabung ke akun (`StaffRegistrationService.php:146-185`).

**"Kirim ulang tautan"/"Kirim tautan baru"** (`ContactCenterController.php:270-282`): tautan lama dibatalkan, tautan baru 72 jam dikirim ke chat, log `account.activation_resent`.

### 1.10 Strip konfirmasi data dan kartu di sisi warga

`DataConfirmStrip` (`chat.tsx:1232-1322`), Kelola saja, percakapan belum ditutup. Teks awal: "Pastikan data laporan benar sebelum tiket terbit: kirim kartu konfirmasi ke warga." dan tombol "Minta konfirmasi data". Setelah warga menjawab benar: "Data laporan sudah dikonfirmasi warga · {waktu}" dan tombol menjadi "Kirim ulang konfirmasi".

Isian: "Nama" (wajib), "NIK (opsional)", "Lokasi (opsional)", "Kategori (opsional)", "Kalimat pembuka (opsional)", tombol "Kirim kartu konfirmasi". Server (`ContactCenterController.php:303-334`): NIK disamarkan `7324 •••• •••• 0012`; bila masih dijawab AI, percakapan diambil petugas; pesan berjenis `konfirmasi_data` dikirim atas nama petugas; log `chat.data_confirmation_requested`.

Di sisi warga kartu menampilkan data dengan tombol "Data sudah benar" dan "Ubah data" (`public/chat.tsx:1666-1674`). Jawaban "benar" mengisi `data_verified_at`; "ubah" menyimpan koreksi; keduanya menjadi pesan warga "Data sudah benar." atau "Data perlu diubah: …" (`ChatService.php:586-606`). Di layar petugas status kartu: "Menunggu jawaban warga", "Dikonfirmasi warga", atau "Warga minta perbaikan" (`chat.tsx:1376-1391`). Konfirmasi **tidak wajib** untuk menerbitkan tiket.

### 1.11 Grid aksi dan apa yang diterima warga

Grid (`chat.tsx:600-631`) hanya tampil saat AI aktif, detail terbuka, Kelola, dan belum ditutup.

| Tombol | Proses server | Diterima warga di chat | Hasil di daftar |
|---|---|---|---|
| "Terbitkan tiket" (butuh `input_manual` Kelola) | Membuka panel tiket di tempat (lihat di bawah), atau ke `/admin/input-manual?percakapan={id}` bila opsi tiket tidak tersedia. Simpan via `POST /admin/input-manual` dengan `percakapan_id`: percakapan dikunci, tiket dibuat (tidak ganda), akun warga ditautkan sebagai pelapor, percakapan ditutup `tiket` (`AdminController.php:416-470`). Tiket baru memicu notifikasi tiket ke admin terkait dan surel/pemberitahuan pelapor bila ada kontak (`TicketService.php:74-75`, `ReporterNotifier.php:25-33`). | "Tiket {nomor} telah diterbitkan untuk laporan Anda. Perkembangannya dapat dipantau di halaman Lacak Tiket." **Tidak** ada pertanyaan kepuasan. Saat tiket berstatus Selesai, warga mendapat ajakan survei di utas yang sama dengan tombol "Isi survei kepuasan" (`ChatService.php:197-210`, `TicketService.php:165`). | "Jadi tiket" |
| "Sudah terjawab" | Tutup hasil `terjawab_petugas` (`ContactCenterController.php:66-97`). | "Percakapan ditutup oleh petugas. Tulis pesan baru bila masih ada yang ingin ditanyakan." lalu kartu "Seberapa puas Anda dengan layanan chat ini?" (Tidak puas / Kurang puas / Puas / Sangat puas) (`ChatService.php:156-175`, `ChatSatisfaction.php:19-22`). | "Terjawab petugas" |
| "Rujuk ke portal" | Panel pilihan portal yang dilacak (`track_completion`) dan aktif publik (`AdminController.php:563-566`). Portal yang `is_reachable = false` tampil redup dengan "Sedang tidak dapat diakses". Klik membuat rujukan, petugas menjadi penanggung jawab, percakapan ditutup `rujuk_portal`, log `chat.referred` (`ContactCenterController.php:104-146`, `ReferralService.php:46-79`). Flash: "Warga dirujuk ke {portal}. Pantau di menu Rujukan sampai berhasil." | "Petugas merujuk Anda ke {portal}. Buka pengantar di bawah untuk langkah, hal yang perlu disiapkan, dan ringkasan aduan Anda. {Nama depan} mendampingi Anda sampai berhasil." + kartu portal, lalu kartu kepuasan. | "Dirujuk ke portal" |
| "Rujuk ke LAPOR!" (hanya bila tidak ada portal yang dilacak) | Tutup hasil `lapor`. Tidak membuat data rujukan. | Teks saran melapor lewat SP4N-LAPOR! (`ContactCenterController.php:73`) + kartu kepuasan. | "Diarahkan ke SP4N-LAPOR!" |
| "Rujuk ke Inspektorat" | Tutup hasil `wbs`. | Arahan ke PPID untuk dugaan pungli, penyalahgunaan wewenang, atau pelanggaran pegawai, diteruskan ke Inspektorat Jenderal paling lambat 30 hari kerja, opsi identitas dirahasiakan, dan Gratifikasi Online KPK (`ContactCenterController.php:74`) + kartu kepuasan. | "Diarahkan ke Inspektorat" |
| "Tandai tidak selesai (warga tidak membalas)" (tautan kecil di bawah grid, `chat.tsx:664-672`) | Tutup hasil `tidak_selesai`. | Tidak ada teks penutupan, hanya kartu kepuasan. | "Tidak selesai" |

Penutupan memakai kunci baris: petugas kedua yang menekan bersamaan mendapat "Percakapan sudah ditutup oleh {nama}." (`ContactCenterController.php:80-92,351-356`). Kartu kepuasan tidak dikirim lagi bila kartu sebelumnya belum dijawab. Jawaban kepuasan tampil di layar petugas sebagai "Warga menjawab: {label} ({n}/4)" atau "Belum dijawab warga." (`chat.tsx:1330-1334`). Kepuasan chat bukan bagian IKM (`ChatSatisfaction.php:9-13`).

**Panel "Terbitkan tiket" di tempat** (`TicketPanel`, `chat.tsx:737-930`):

1. Saat dibuka memanggil `GET /admin/chat/{id}/saran-tiket`; selama menunggu tampil "Asisten menyiapkan isian tiket…". Saran dibuat `TicketSuggester` (model AI bila aktif, selain itu kata kunci) (`AdminController.php:601-617`, `TicketSuggester.php:50-82`).
2. Teks pembuka "Periksa isian di bawah, lalu terbitkan. Nomor tiket otomatis dikirim ke chat warga." + "Alasan saran: …".
3. "Judul"; "Provinsi asal" (label "Dari warga" bila dari kartu Kenalan) + "Kabupaten / kawasan / desa (opsional)"; "Kategori" (label "Saran"); "Dampak" (Kritis/Tinggi/Sedang/Rendah dengan "selesai {n} hari kerja", label "Saran"); "Lihat / ubah uraian".
4. Kolom provinsi dan kategori yang kosong berbingkai kuning; tombol "Terbitkan tiket" mati sampai judul, provinsi, dan kategori terisi.
5. Tautan "Perlu lampiran atau NIK? Buka formulir lengkap" ke Input Manual dengan isian dari ringkasan asisten dan pita "Tiket dari percakapan live chat (REF-…)" (`AdminController.php:391-411,473-503`, `input-manual.tsx:128-132`).
6. Bila percakapan sudah jadi tiket: "Percakapan ini sudah jadi tiket {nomor}; tiket tidak diterbitkan dua kali." Berhasil: "Tiket {nomor} diterbitkan dan dikirim ke percakapan."

### 1.12 Kolom tulis

`chat.tsx:692-723`: placeholder "Tulis balasan untuk {nama}…", tombol "Kirim balasan" (ikon). Maks 2000 karakter (`AdminController.php:653-654`). Mengirim balasan juga menandai percakapan dibaca. Bila ditutup: "Percakapan ditutup. Akan terbuka lagi bila warga menulis pesan baru."; bila Lihat: "Akses Anda hanya Lihat, jadi tidak dapat membalas percakapan ini.". Petugas tidak bisa mengirim lampiran; lampiran warga tampil sebagai gambar atau berkas "unduh" (`chat.tsx:1396-1419`).

Penanda pada pesan AI: "Sumber resmi berbeda: semua versi ditampilkan ke warga. Pastikan ketentuan yang berlaku.", "Pertanyaan kebijakan: warga diarahkan ke PPID untuk pernyataan resmi atau data kinerja.", daftar sumber bernomor (artikel/kutipan langsung), dan "Warga menilai: membantu/tidak membantu" (`chat.tsx:1420-1457`).

### 1.13 Percakapan ditutup lalu warga menulis lagi

Pesan baru warga (atau jawaban kartu konfirmasi, atau lampiran) pada percakapan tertutup memanggil `reopenIfClosed` (`ChatController.php:127,272,307`, `Assistant.php:153-171`): percakapan kembali ke AI (atau petugas bila AI mati), dan hasil, penanggung jawab, alasan, ringkasan, nomor referensi, serta tautan tiket **dikosongkan**. Riwayat pesan tetap ada. Percakapan berpindah dari "Selesai" ke "Dijawab AI" (atau "Menunggu"). Warga juga bisa mengakhiri sendiri ("Akhiri chat"), dengan hasil "Terjawab AI", "Diakhiri warga", atau "Jadi tiket" (`ChatService.php:216-244`).

### 1.14 Dibaca dan belum dibaca

- `unread_admin` naik untuk pesan warga saat ditangani petugas, dan saat diteruskan/kontak disimpan.
- Membuka percakapan (Kelola), membalas, atau menerima pesan baru di utas yang sedang dibuka menolkan penghitung dan menandai pesan warga dibaca (`ChatService.php:333-348`, `AdminController.php:620-639`).
- Akses Lihat tidak menolkan penghitung agar pesan tidak terlewat oleh petugas yang menangani.

### 1.15 Layar HP (< 1024 px)

- Daftar dan utas bergantian: memilih percakapan menampilkan utas; tombol panah "Kembali ke daftar" kembali ke daftar (`chat.tsx:201-203,439-446`).
- KPI disembunyikan saat utas terbuka.
- Detail (dan grid aksi) **tertutup** bawaan; petugas harus mengetuk panah "Tampilkan detail" untuk melihat tombol aksi.
- "Ambil percakapan" disingkat "Ambil".
- Antrean "Menunggu petugas" ada di menu laci (`admin-layout.tsx:283-295`).

### 1.16 Jejak di Log Aktivitas

`chat.taken` (hanya lewat tombol Ambil), `chat.closed`, `chat.referred`, `chat.data_confirmation_requested`, `ticket.created_manual`, `account.registered_by_staff`, `account.recovery_sent`, `account.recovery_failed`, `account.activation_resent`, `account.activated`, `account.password_reset`. Balasan petugas tidak dicatat di log (tersimpan sebagai pesan).

---

## 2. Tur fitur

### F-PESAN-01 · Kenalan dengan Pesan Masuk

- **Untuk:** Admin Kawasan atau Super Admin, `pesan_masuk` Lihat minimum. Semua percakapan, tanpa batas kawasan.
- **Halaman:** /admin/chat
- **Muncul:** ditawarkan saat pertama membuka /admin/chat; bisa diulang dari Pusat Panduan.
- **Tujuan:** mengenali antrean, tab, pencarian, dan cara membuka satu percakapan.
- **Butuh data:** minimal satu percakapan di tab aktif. Bila tab kosong, langkah 5 dan 6 menyorot kartu `pesan.kartu-tab` dengan teks "Belum ada percakapan di tab ini. Pilih tab lain atau ikuti latihan kasus untuk mencoba dengan data contoh." Bila AI mati, langkah 2 dan 3 dilewati (lihat F-PESAN-03).

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `layout.menu-pesan-masuk` (admin-layout.tsx:181) | Pesan Masuk | Semua chat warga dan tamu masuk ke sini, dari kawasan mana pun. Angka merah adalah jumlah pesan yang belum dibaca petugas. | Klik "Lanjut" |
| 2 | `pesan.kpi` (chat.tsx:312) | Tiga angka 30 hari | Persentase percakapan yang selesai tanpa petugas, median waktu tunggu sejak diteruskan, dan jumlah percakapan. Pakai untuk memantau beban antrean. | Klik "Lanjut" |
| 3 | `pesan.tabs` (chat.tsx:335) | Empat tab | "Menunggu" berisi percakapan yang sudah ditangani petugas dan belum ditutup. "Dijawab AI" masih dilayani asisten, "Selesai" sudah ditutup. | Klik "Lanjut" atau pengguna mengklik tab "Menunggu" |
| 4 | `pesan.cari` (chat.tsx:361) | Cari percakapan | Cari nama, ringkasan, atau nomor REF- di tab yang sedang dibuka. Pencarian tidak mencakup tab lain. | Klik "Lanjut" |
| 5 | `pesan.daftar` (chat.tsx:371) | Daftar percakapan | Label kuning adalah alasan diteruskan, biru berarti warga minta dihubungi, hijau adalah hasil penutupan. Waktu tebal kuning menunjukkan lama menunggu sejak diteruskan. | Klik "Lanjut" |
| 6 | `pesan.item-percakapan` (chat.tsx:377), baris pertama | Buka percakapan | Klik baris untuk membuka utasnya di sebelah kanan. Membuka percakapan menghapus tanda belum dibacanya. | Pengguna mengklik satu baris |
| 7 | `layout.antrean-menunggu` (admin-layout.tsx:198) | Antrean menunggu | Lima percakapan yang paling lama menunggu petugas tampil di sini dari halaman mana pun. Kerjakan dari yang paling atas. | Klik "Selesai" |

- **Varian:**
  - Lihat: teks langkah 6 diganti "Klik baris untuk membaca utasnya. Dengan akses Lihat, tanda belum dibaca tetap ada untuk petugas yang menangani."
  - Sidebar diciutkan: langkah 7 dilewati (bagian antrean tidak dirender). Tur boleh menawarkan "Lebarkan menu" dulu.
  - HP: langkah 2 tetap; langkah 6 menunggu ketukan dan utas mengganti daftar; langkah 7 meminta pengguna membuka menu laci dulu, atau dilewati.
  - Super Admin: sama.
- **Selesai kalau:** pengguna mencapai langkah 7 atau membuka satu percakapan di langkah 6 lalu menutup tur.

### F-PESAN-02 · Menangani satu percakapan

- **Untuk:** `pesan_masuk` Kelola; langkah 9 butuh `input_manual` Kelola.
- **Halaman:** /admin/chat?conversation={id}
- **Muncul:** ditawarkan setelah F-PESAN-01 selesai, atau saat pertama membuka percakapan yang belum ditutup; bisa diulang dari Pusat Panduan.
- **Tujuan:** memahami detail percakapan, alat bantu akun dan konfirmasi data, tombol hasil, dan kolom balasan.
- **Butuh data:** percakapan terbuka yang sudah diteruskan (punya ringkasan dan alasan). Idealnya tamu, agar strip akun tampil. Bila yang terbuka adalah percakapan tertutup, tur meminta pengguna memilih percakapan di tab "Menunggu" dulu; bila tab kosong, tur menyarankan L-PESAN-01.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pesan.kepala-percakapan` (chat.tsx:438) | Siapa penanya | Centang hijau berarti warga sudah masuk dengan akun. "Tamu" berarti nama diisi sendiri dan belum terverifikasi. | Klik "Lanjut" |
| 2 | `pesan.ambil` (chat.tsx:465) | Ambil percakapan | Tekan "Ambil percakapan" agar Anda tercatat sebagai penanggung jawab dan asisten AI berhenti menjawab. | Klik "Lanjut" (tidak memaksa klik pada data asli) |
| 3 | `pesan.detail` (chat.tsx:512) | Ringkasan dan konteks | Baca "Ringkasan asisten" dan "Alasan diteruskan" sebelum membalas. Riwayat tiket dan rujukan warga ada di kolom kanan. | Klik "Lanjut" |
| 4 | `pesan.detail-kontak` (chat.tsx:520) | Kontak warga | Bila warga meninggalkan nomor WhatsApp atau surel di luar jam layanan, nomornya tampil di sini. Sistem tidak mengirim pesan ke kontak ini. | Klik "Lanjut" |
| 5 | `pesan.pesan` (chat.tsx:678) | Isi percakapan | Pesan asisten AI ditandai ikon robot beserta sumbernya. Pesan sistem berwarna kuning di tengah. | Klik "Lanjut" |
| 6 | `pesan.balas` (chat.tsx:702) | Balas warga | Tulis jawaban lalu tekan tombol kirim. Membalas percakapan yang masih dijawab AI otomatis mengambilnya. | Klik "Lanjut" |
| 7 | `pesan.strip-konfirmasi` (chat.tsx:1243) | Konfirmasi data | Untuk laporan, kirim kartu berisi nama, NIK tersamar, lokasi, dan kategori. Warga menjawab "Data sudah benar" atau "Ubah data". | Klik "Lanjut" |
| 8 | `pesan.strip-akun` (chat.tsx:1020) | Akun warga | Setelah masalahnya terjawab, bantu tamu membuat akun atau memulihkan kata sandi. Tautan dikirim ke chat ini, tanpa surel. | Klik "Lanjut" |
| 9 | `pesan.aksi-tiket` (chat.tsx:603) | Terbitkan tiket | Untuk aduan yang perlu ditindaklanjuti unit. Isian disarankan asisten, Anda periksa lalu terbitkan; nomornya otomatis dikirim ke warga. | Klik "Lanjut" |
| 10 | `pesan.aksi-terjawab` (chat.tsx:615) | Sudah terjawab | Tutup percakapan bila pertanyaan sudah dijawab tuntas. Warga menerima pemberitahuan dan satu pertanyaan kepuasan. | Klik "Lanjut" |
| 11 | `pesan.aksi-rujuk` (chat.tsx:619) | Rujuk ke portal | Untuk urusan yang ditangani portal lain. Anda menjadi pendamping warga sampai berhasil, dipantau di menu Rujukan. | Klik "Lanjut" |
| 12 | `pesan.aksi-inspektorat` (chat.tsx:627) | Rujuk ke Inspektorat | Untuk dugaan pungli atau penyalahgunaan wewenang pegawai. Warga menerima arahan kanal pelaporan resmi. | Klik "Lanjut" |
| 13 | `pesan.aksi-tidak-selesai` (chat.tsx:665) | Warga tidak membalas | Pakai tautan ini bila warga berhenti membalas. Percakapan terbuka lagi bila warga menulis kembali. | Klik "Selesai" |

- **Varian:**
  - Tanpa `input_manual` Kelola: langkah 9 dilewati.
  - Tidak ada portal yang dilacak: langkah 11 menyorot `pesan.aksi-lapor` (chat.tsx:623) dengan teks "Arahkan warga ke SP4N-LAPOR! bila aduannya juga menyangkut instansi lain."
  - Percakapan milik saya: langkah 2 dilewati (tombol tidak dirender). Percakapan milik petugas lain: teks langkah 2 menjadi "Percakapan ini dipegang petugas lain. Ambil hanya bila sudah disepakati, misalnya petugasnya cuti."
  - Warga login: langkah 8 dilewati (strip tidak tampil).
  - Lihat: tur diganti F-PESAN-04.
  - HP: sebelum langkah 3 ada langkah tambahan menyorot `pesan.tombol-detail` (chat.tsx:476): "Ketuk panah ini untuk membuka detail dan tombol tindak lanjut." Lanjut saat pengguna mengetuknya.
  - AI mati: langkah 2, 3, 4, 9–13 tidak tersedia; pakai F-PESAN-03.
- **Selesai kalau:** langkah 13 tercapai.

### F-PESAN-03 · Pesan Masuk tanpa asisten AI

- **Untuk:** `pesan_masuk` Lihat minimum, saat `ai_enabled = false`.
- **Halaman:** /admin/chat (judul "Pesan Masuk (Live Chat)")
- **Muncul:** ditawarkan menggantikan F-PESAN-01 bila AI mati.
- **Tujuan:** memahami tampilan live chat polos.
- **Butuh data:** satu percakapan; bila kosong, langkah 2 menyorot area kosong "Pilih percakapan untuk membalas." (`chat.tsx:1469`).

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pesan.daftar` (chat.tsx:371) | Semua percakapan | Tanpa asisten AI, setiap chat langsung menunggu petugas dan tampil di satu daftar, terbaru di atas. | Klik "Lanjut" |
| 2 | `pesan.item-percakapan` (chat.tsx:377) | Buka dan balas | Klik percakapan lalu balas di kolom bawah. Bulatan merah menunjukkan pesan yang belum dibaca. | Pengguna mengklik satu baris |
| 3 | `pesan.balas` (chat.tsx:702) | Kolom balasan | Balasan langsung tampil di layar warga. | Klik "Selesai" |

- **Varian:** Lihat: langkah 3 menyorot `pesan.balas-lihat` (chat.tsx:698) dengan teks "Akses Anda hanya Lihat, jadi kolom balasan tidak tersedia."
- **Selesai kalau:** langkah 3 tercapai.

### F-PESAN-04 · Memantau dengan akses Lihat

- **Untuk:** `pesan_masuk` Lihat (tanpa Kelola).
- **Halaman:** /admin/chat
- **Muncul:** ditawarkan menggantikan F-PESAN-02 saat pertama membuka percakapan dengan akses Lihat.
- **Tujuan:** memahami batas akses Lihat.
- **Butuh data:** satu percakapan terbuka.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pesan.detail` (chat.tsx:512) | Konteks tetap terlihat | Anda bisa membaca ringkasan, alasan diteruskan, kontak, riwayat tiket, dan rujukan. | Klik "Lanjut" |
| 2 | `pesan.catatan-lihat` (chat.tsx:596) | Hanya membaca | Membalas, mengambil, menutup, dan merujuk butuh akses Kelola dari Super Admin. | Klik "Lanjut" |
| 3 | `pesan.balas-lihat` (chat.tsx:698) | Tidak bisa membalas | Kolom balasan diganti keterangan ini. Tanda belum dibaca tetap ada untuk petugas yang menangani. | Klik "Selesai" |

- **Varian:** AI mati: langkah 1 dan 2 dilewati.
- **Selesai kalau:** langkah 3 tercapai.

---

## 3. Tips sekali tampil

| Kode | Kondisi pertama kali | Sorot (`data-tour`) | Teks popover |
|---|---|---|---|
| T-PESAN-01 | Membuka percakapan dengan catatan ungu AI (`active.mode === 'ai'`, belum ditutup) | `pesan.catatan-ai` (chat.tsx:680) | Percakapan ini masih dijawab asisten AI. Bila Anda membalas atau menekan "Ambil percakapan", AI berhenti dan Anda menjadi penanggung jawab. |
| T-PESAN-02 | Ada baris berlabel "Minta dihubungi" di daftar | `pesan.label-dihubungi` (chat.tsx:408) | Warga menulis di luar jam layanan dan meninggalkan kontak. Balas di chat ini, lalu hubungi kontak di detail bila warga belum membuka chat. |
| T-PESAN-03 | Pesan AI dengan penanda "Sumber resmi berbeda" | `pesan.penanda-beda-sumber` (chat.tsx:1421) | Asisten menemukan sumber resmi yang berbeda dan menampilkan semuanya ke warga. Pastikan ketentuan yang berlaku lalu balas warga. |
| T-PESAN-04 | Pesan AI dengan penanda "Pertanyaan kebijakan" | `pesan.penanda-kebijakan` (chat.tsx:1426) | Untuk pertanyaan kebijakan, warga diarahkan ke PPID. Jangan memberi pernyataan resmi atas nama kementerian di chat. |
| T-PESAN-05 | Strip akun menampilkan "Tautannya sudah kedaluwarsa." | `pesan.akun-kirim-ulang` (chat.tsx:1004) | Tautan berlaku 72 jam. Tekan "Kirim tautan baru" bila warga belum sempat membuat kata sandi. |
| T-PESAN-06 | Kartu konfirmasi berstatus "Warga minta perbaikan" | `pesan.pesan` (chat.tsx:678) | Warga meminta data diperbaiki. Baca koreksinya, lalu tekan "Kirim ulang konfirmasi" dengan data yang benar. |
| T-PESAN-07 | Panel "Rujuk ke portal" berisi portal redup | `pesan.panel-rujuk` (chat.tsx:641) | Portal yang redup sedang tidak dapat diakses. Bantu warga di chat ini dulu, atau pilih penutupan lain. |
| T-PESAN-08 | Membuka percakapan di HP dengan detail tertutup | `pesan.tombol-detail` (chat.tsx:476) | Tombol tindak lanjut ada di dalam detail. Ketuk panah ini untuk membukanya. |
| T-PESAN-09 | Membuka percakapan beralasan "Kendala rujukan" | `pesan.detail` (chat.tsx:512) | Warga mengalami kendala di portal tujuan rujukan. Bantu di chat ini, lalu perbarui status rujukannya di menu Rujukan. |
| T-PESAN-10 | Membuka percakapan di tab "Selesai" pertama kali | `pesan.ditutup` (chat.tsx:586) | Percakapan ini sudah ditutup. Bila warga menulis lagi, percakapan terbuka kembali sebagai sesi baru tanpa hasil sebelumnya. |
| T-PESAN-11 | Galat "Percakapan ini baru saja diambil {nama}." pertama kali | `layout.flash` (admin-layout.tsx:384) | Petugas lain lebih dulu mengambil percakapan ini. Koordinasikan sebelum mengambil alih. |

---

## 4. Latihan kasus

Ketentuan umum semua latihan di halaman ini (rinci di bagian 5):

- Percakapan, pesan warga, akun, tiket, dan rujukan latihan diberi label "Latihan" dan hanya terlihat oleh pengguna yang berlatih.
- **Balasan warga disimulasikan** oleh mesin tur (pesan berskrip yang disisipkan setelah aksi petugas). Tidak ada warga sungguhan.
- Tidak ada panggilan AI: ringkasan, alasan, jawaban AI, dan saran tiket (`/saran-tiket`) diganti teks contoh.
- Tidak ada siaran `admin.chat`/`chat.{id}` ke admin lain, tidak menambah badge atau antrean samping admin lain, tidak masuk KPI Pesan Masuk, kepuasan chat, Matriks, IKM, SLA, atau Sebaran Wilayah.

### L-PESAN-01 · Warga minta bicara dengan petugas soal sertifikat lahan

- **Situasi:** Pak Darmin (tamu) bertanya lewat chat kapan sertifikat lahan usaha II di UPT Mahalona SP2 terbit. Asisten AI menjawab ketentuan umum, lalu Pak Darmin menekan "Bicara dengan petugas" di jam layanan.
- **Pemeran:** Admin Kawasan, `pesan_masuk` Kelola.
- **Alur nyata di sistem:**
  1. `POST /chat/petugas` memanggil `Handoff::to(..., 'diminta')`: status jadi `petugas`, referensi REF dibuat, warga menerima teks `diteruskan`, `unread_admin` naik, siaran `admin.chat` (`ChatController.php:163-177`, `Handoff.php:29-63`).
  2. Percakapan muncul di tab "Menunggu" dan di antrean samping "Menunggu petugas" dengan label "Diminta warga".
  3. Petugas membuka, membaca ringkasan, lalu membalas. `sendChat` mengambil percakapan bila belum ada penanggung jawab, pesan dikirim, penghitung dinolkan (`AdminController.php:649-668`). AI diam selama 30 menit sejak balasan terakhir petugas (`Assistant.php:189-195`).
  4. Warga menjawab "Baik, terima kasih". Petugas menekan "Sudah terjawab": warga menerima pesan penutupan dan kartu kepuasan; log `chat.closed` (`ContactCenterController.php:66-97`).
  5. Opsional: warga menulis lagi besoknya, percakapan terbuka kembali sebagai sesi baru di "Dijawab AI" (`Assistant.php:153-171`).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `layout.antrean-menunggu` (admin-layout.tsx:198) | Ada warga menunggu | Percakapan Pak Darmin (Latihan) masuk antrean. Klik namanya untuk membuka. | Pengguna mengklik baris latihan di antrean, atau di tab "Menunggu" |
| 2 | `pesan.detail` (chat.tsx:512) | Baca konteks | Ringkasan menyebut sertifikat lahan usaha II, alasan "Diminta warga". Baca juga jawaban asisten di bawah. | Klik "Lanjut" |
| 3 | `pesan.balas` (chat.tsx:702) | Jawab warga | Tulis jawaban, misalnya tahapan penerbitan sertifikat dan instansi yang memprosesnya, lalu kirim. | Pengguna mengirim balasan (minimal 20 karakter) |
| 4 | `pesan.pesan` (chat.tsx:678) | Warga membalas | Pak Darmin menulis "Baik, terima kasih, sudah jelas." Pertanyaannya sudah tuntas. | Pesan warga berskrip muncul (otomatis 3 detik) |
| 5 | `pesan.aksi-terjawab` (chat.tsx:615) | Tutup percakapan | Tekan "Sudah terjawab". Warga menerima pemberitahuan dan pertanyaan kepuasan singkat. | Pengguna mengklik "Sudah terjawab" |
| 6 | `pesan.ditutup` (chat.tsx:586) | Ditutup | Hasilnya "Terjawab petugas". Kartu kepuasan di bawah akan menampilkan jawaban warga. | Klik "Lanjut" |
| 7 | `pesan.pesan` (chat.tsx:678) | Warga menilai | Warga memilih "Puas". Penilaian ini tidak masuk IKM. | Jawaban kepuasan berskrip muncul; klik "Selesai" |

- **Data latihan:** satu percakapan tamu "Darmin (Latihan)", provinsi Sulawesi Selatan, lokasi "UPT Mahalona SP2, Luwu Timur", 3 pesan warga + 1 jawaban AI contoh dengan 1 sumber artikel contoh, `handoff_reason = diminta`, `ai_summary` contoh, referensi `REF-LATIHAN-XXXX`, `handoff_at` 12 menit lalu. Skrip warga: balasan setelah langkah 3, jawaban kepuasan nilai 3 setelah langkah 5. Tidak boleh: siaran ke admin lain, AI menjawab balasan warga berskrip, masuk KPI "Waktu tunggu petugas" dan rekap kepuasan chat.
- **Kesalahan yang sering terjadi:** menutup sebelum warga mengonfirmasi jawabannya (tur menunggu pesan warga sebelum menyorot tombol); memakai "Tandai tidak selesai" padahal sudah terjawab (tombol itu tidak disorot dan klik di luar sorotan ditahan selama langkah 5).
- **Hasil yang terlihat:** percakapan latihan pindah ke tab "Selesai" dengan label hijau "Terjawab petugas", pesan penutupan dan "Warga menjawab: Puas (3/4)".

### L-PESAN-02 · Laporan kerusakan jalan: konfirmasi data lalu terbitkan tiket

- **Situasi:** Bu Sulastri (tamu) melapor jalan poros SP3 Kurik rusak parah sejak Januari dan truk hasil panen tidak bisa lewat. Asisten AI meringkas aduan dan meneruskannya ("Aduan").
- **Pemeran:** Admin Kawasan, `pesan_masuk` Kelola + `input_manual` Kelola.
- **Alur nyata di sistem:**
  1. AI menilai `aduan` dengan detail cukup: pesan `aduan_diringkas` + ringkasan, lalu `Handoff::to(..., 'aduan')` (`ReplyComposer.php:56-61`).
  2. Petugas menekan "Minta konfirmasi data", mengisi nama, NIK, lokasi, kategori, lalu "Kirim kartu konfirmasi". Pesan `konfirmasi_data` atas nama petugas; percakapan diambil petugas bila masih AI; log (`ContactCenterController.php:303-334`).
  3. Warga menekan "Data sudah benar": `data_verified_at` terisi, pesan "Data sudah benar." (`ChatService.php:586-606`).
  4. Petugas menekan "Terbitkan tiket": panel memuat saran (`AdminController.php:601-617`), petugas memeriksa judul, provinsi, kategori, dampak, lalu "Terbitkan tiket". `storeManual` mengunci percakapan, membuat tiket sumber `live_chat`, mengirim nomor tiket ke chat, menutup percakapan `tiket` tanpa kartu kepuasan (`AdminController.php:416-470`). Di kondisi nyata: tiket masuk daftar tiket/SLA dan notifikasi tiket, pelapor menerima surel bila ada kontak surel (`TicketService.php:74-75`).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pesan.item-percakapan` (chat.tsx:377) | Aduan baru | Buka percakapan Bu Sulastri (Latihan) berlabel "Aduan". | Pengguna membuka percakapan latihan |
| 2 | `pesan.detail` (chat.tsx:512) | Periksa ringkasan | Ringkasan asisten menyebut jalan poros SP3 Kurik rusak. Pastikan data pelapor benar sebelum tiket terbit. | Klik "Lanjut" |
| 3 | `pesan.strip-konfirmasi` (chat.tsx:1243) | Minta konfirmasi | Tekan "Minta konfirmasi data". | Pengguna mengklik "Minta konfirmasi data" |
| 4 | `pesan.form-konfirmasi` (chat.tsx:1266) | Isi data | Isi nama, NIK 16 digit dari chat, lokasi "SP3 Kurik, Merauke", dan kategori. NIK tampil tersamar di layar warga. | Pengguna mengklik "Kirim kartu konfirmasi" dengan nama terisi |
| 5 | `pesan.pesan` (chat.tsx:678) | Menunggu warga | Kartu terkirim berstatus "Menunggu jawaban warga". Warga akan menekan salah satu tombol. | Jawaban berskrip "Data sudah benar." muncul (otomatis 4 detik) |
| 6 | `pesan.strip-konfirmasi` (chat.tsx:1243) | Data dikonfirmasi | Strip kini menunjukkan data sudah dikonfirmasi warga beserta waktunya. | Klik "Lanjut" |
| 7 | `pesan.aksi-tiket` (chat.tsx:603) | Terbitkan tiket | Tekan "Terbitkan tiket" untuk membuka isian yang disarankan. | Pengguna mengklik "Terbitkan tiket" |
| 8 | `pesan.panel-tiket` (chat.tsx:796) | Periksa saran | Label "Saran" menandai isian dari asisten, "Dari warga" dari kartu Kenalan. Periksa kategori dan dampak sebelum menerbitkan. | Klik "Lanjut" |
| 9 | `pesan.tiket-dampak` (chat.tsx:862) | Pilih dampak | Dampak menentukan target selesai. Jalan yang memutus akses panen cocok dinilai "Tinggi". | Pengguna memilih satu dampak |
| 10 | `pesan.tiket-terbitkan` (chat.tsx:919) | Terbitkan | Tombol aktif bila judul, provinsi, dan kategori terisi. Tekan "Terbitkan tiket". | Pengguna mengklik "Terbitkan tiket" dan berhasil |
| 11 | `pesan.ditutup` (chat.tsx:586) | Jadi tiket | Nomor tiket latihan dikirim ke chat warga dan percakapan ditutup "Jadi tiket". Warga baru diajak mengisi survei saat tiketnya selesai. | Klik "Selesai" |

- **Data latihan:** percakapan tamu "Sulastri (Latihan)", provinsi Papua Selatan, lokasi "SP3 Kurik, Merauke", 4 pesan warga, pesan AI `aduan_diringkas` contoh, `handoff_reason = aduan`, NIK contoh fiktif `9999010101900001` disebut warga di chat. Saran tiket statis: judul "Jalan poros SP3 Kurik rusak, truk panen tidak bisa lewat", kategori latihan "Infrastruktur", dampak "Sedang", alasan saran contoh. Tiket latihan bernomor berawalan `LAT-`. Tidak boleh: panggilan AI `TicketSuggester`, tiket masuk daftar `/admin/tiket` admin lain, Matriks, SLA, Sebaran Wilayah; `ReporterNotifier` (surel/WA); siaran `TicketChanged`; notifikasi disposisi; undangan survei.
- **Kesalahan yang sering terjadi:** menerbitkan tanpa memeriksa kategori (langkah 8 dan 9 wajib dilalui); memilih "Buka formulir lengkap" dan keluar halaman (tautan dinonaktifkan selama latihan, dijelaskan di popover langkah 8 sebagai opsi untuk lampiran atau NIK); menekan "Terbitkan tiket" dua kali (server menolak tiket ganda, tur menampilkan pesan dari server bila terjadi).
- **Hasil yang terlihat:** pesan sistem "Tiket LAT-… telah diterbitkan untuk laporan Anda…", pita "Ditutup: Jadi tiket" dengan tautan "Buka LAT-…" (membuka tiket latihan), percakapan di tab "Selesai".

### L-PESAN-03 · Warga lupa kata sandi dipulihkan lewat chat

- **Situasi:** Pak Yohanes membuka chat sebagai tamu karena tidak bisa masuk; ia lupa kata sandi dan tidak punya surel. Ia pernah mendaftar dengan NIK dan nomor HP.
- **Pemeran:** Admin Kawasan, `pesan_masuk` Kelola.
- **Alur nyata di sistem:**
  1. Petugas menanyakan NIK dan nomor HP terdaftar lewat chat, lalu menekan "Lupa kata sandi" (`chat.tsx:1024-1030`).
  2. `POST /admin/chat/{id}/akun/pulihkan`: NIK dicari, nomor HP dicocokkan tanpa memedulikan format; tidak cocok dicatat `account.recovery_failed` dan dibatasi 5 kali per jam per akun (`ContactCenterController.php:202-267`).
  3. Cocok: tautan pemulihan 72 jam sekali pakai dikirim ke chat (tombol "Buat kata sandi baru"), log `account.recovery_sent` (`StaffRegistrationService.php:90-100,212-249`).
  4. Strip akun menampilkan "Pemulihan akun … Menunggu warga membuat kata sandi baru (tautan berlaku sampai …)."
  5. Setelah warga memakai tautan: kata sandi baru tersimpan, sesi lain dicabut, warga masuk, percakapan tamu digabung ke akunnya; strip menjadi "Kata sandi baru sudah dibuat warga".
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pesan.item-percakapan` (chat.tsx:377) | Warga tidak bisa masuk | Buka percakapan Yohanes (Latihan). Ia menulis lupa kata sandi. | Pengguna membuka percakapan latihan |
| 2 | `pesan.balas` (chat.tsx:702) | Tanyakan identitas | Minta NIK dan nomor HP yang dulu didaftarkan. Jangan menyebutkan nomor yang terdaftar. | Pengguna mengirim balasan |
| 3 | `pesan.pesan` (chat.tsx:678) | Warga menjawab | Warga menyebut NIK dan nomor HP-nya. | Jawaban berskrip muncul |
| 4 | `pesan.akun-pulihkan` (chat.tsx:1025) | Lupa kata sandi | Tekan "Lupa kata sandi" untuk membuka formulir pencocokan. | Pengguna mengklik "Lupa kata sandi" |
| 5 | `pesan.form-pulihkan` (chat.tsx:1149) | Cocokkan | Isi NIK dan nomor HP sesuai jawaban warga, centang konfirmasi, lalu tekan "Cocokkan & kirim tautan". | Server latihan menerima pengajuan |
| 6 | `pesan.form-pulihkan` (chat.tsx:1149) | Nomor tidak cocok | Bila nomornya tidak cocok, tanyakan lagi ke warga. Sistem membatasi percobaan untuk melindungi akun. | Hanya tampil bila pengguna memasukkan nomor berbeda; lanjut setelah pengajuan benar |
| 7 | `pesan.strip-akun` (chat.tsx:994) | Tautan terkirim | Warga menerima tombol "Buat kata sandi baru" yang berlaku 72 jam. Strip ini menunjukkan batas waktunya. | Klik "Lanjut" |
| 8 | `pesan.strip-akun` (chat.tsx:978) | Selesai dipulihkan | Warga sudah membuat kata sandi baru. Tutup percakapan dengan "Sudah terjawab" bila tidak ada pertanyaan lain. | Status berskrip berubah "aktif"; pengguna mengklik "Sudah terjawab" |

- **Data latihan:** akun warga latihan "Yohanes Wenda (Latihan)" dengan NIK fiktif `9999020202850002`, nomor HP fiktif `0812-0000-1122`, tanpa surel, hanya ada di data latihan; percakapan tamu tanpa akun login. Skrip: jawaban warga berisi NIK dan "0812 0000 1122" (format berbeda, untuk menunjukkan pencocokan format bebas); setelah langkah 7, aktivasi disimulasikan. Tidak boleh: token aktivasi yang berfungsi untuk akun asli (tombol di sisi warga latihan tidak mengarah ke `/aktivasi/…` sungguhan), mencabut sesi akun asli, penghitung `RateLimiter` `pemulihan-chat:{id}` akun asli, log `account.*` tanpa tanda latihan.
- **Kesalahan yang sering terjadi:** membacakan nomor HP terdaftar ke penanya (popover langkah 2 dan teks formulir mengingatkan); memakai "Daftarkan akun" untuk warga yang sudah punya akun (tur hanya menyorot "Lupa kata sandi"; bila pengguna mencoba, pesan server "NIK ini sudah punya akun…" ditampilkan apa adanya).
- **Hasil yang terlihat:** pesan sistem tautan pemulihan di utas, strip "Kata sandi baru sudah dibuat warga", percakapan ditutup "Terjawab petugas".

### L-PESAN-04 · Warga baru dibuatkan akun setelah masalahnya terjawab

- **Situasi:** Ibu Ratna (tamu) bertanya syarat pindah lahan pekarangan; petugas sudah menjawab. Ia ingin bisa memantau laporan berikutnya tetapi tidak punya surel.
- **Pemeran:** Admin Kawasan, `pesan_masuk` Kelola.
- **Alur nyata di sistem:**
  1. Petugas menekan "Daftarkan akun", mengisi NIK, nama sesuai KTP, nomor HP (opsional), surel (opsional), mencentang persetujuan UU PDP, lalu "Buat akun & kirim tautan" (`chat.tsx:1042-1128`).
  2. Server membuat akun warga dengan kata sandi acak dan `registered_by`, mengganti nama tamu dengan nama resmi, menautkan tiket percakapan ini bila ada, mengirim surel verifikasi bila surel diisi, dan mengirim tombol "Buat kata sandi" (72 jam) ke chat (`StaffRegistrationService.php:46-82`).
  3. Strip akun: "Akun **Ratna …** · NIK tersamar sudah dibuat. Menunggu warga membuat kata sandi…". Bila kedaluwarsa, "Kirim tautan baru".
  4. Warga memakai tautan, langsung masuk; percakapan tamu digabung ke akunnya dan tampil dengan centang "Warga terdaftar".
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pesan.kepala-percakapan` (chat.tsx:438) | Penanya tamu | Ibu Ratna (Latihan) masih tamu. Pertanyaannya sudah Anda jawab. | Klik "Lanjut" |
| 2 | `pesan.akun-daftar` (chat.tsx:1031) | Daftarkan akun | Tekan "Daftarkan akun" bila warga setuju dibuatkan akun. | Pengguna mengklik "Daftarkan akun" |
| 3 | `pesan.form-daftar` (chat.tsx:1042) | Isi identitas | Tanyakan NIK dan nama sesuai KTP lewat chat. Nomor HP penting agar akun bisa dipulihkan lewat chat nanti. | Klik "Lanjut" |
| 4 | `pesan.form-daftar-setuju` (chat.tsx:1106) | Persetujuan warga | Centang hanya bila identitas sudah dicocokkan dan warga setuju datanya disimpan. | Pengguna mencentang |
| 5 | `pesan.form-daftar-kirim` (chat.tsx:1120) | Buat akun | Tekan "Buat akun & kirim tautan". Warga menerima tombol untuk membuat kata sandinya sendiri. | Pengajuan latihan berhasil |
| 6 | `pesan.strip-akun` (chat.tsx:994) | Menunggu warga | Tautan berlaku 72 jam dan sekali pakai. Bila warga belum sempat, gunakan "Kirim ulang tautan". | Klik "Lanjut" |
| 7 | `pesan.akun-kirim-ulang` (chat.tsx:1004) | Kirim ulang | Coba tekan "Kirim ulang tautan". Tautan sebelumnya otomatis tidak berlaku. | Pengguna mengklik; lalu "Selesai" |

- **Data latihan:** percakapan tamu "Ratna (Latihan)" dengan 2 pesan warga dan 1 jawaban petugas contoh; NIK fiktif `9999030303920003` yang belum terdaftar di data latihan. Akun yang dibuat adalah akun latihan, tidak masuk tabel `users` produksi (atau masuk dengan tanda latihan dan dihapus bersama data latihan), tidak bisa dipakai masuk. Tidak boleh: surel verifikasi `AccountService::sendVerification` (bila pengguna mengisi surel, tampilkan keterangan "Di latihan, surel verifikasi tidak dikirim."), tautan aktivasi yang berfungsi, NIK latihan bentrok dengan NIK asli.
- **Kesalahan yang sering terjadi:** mengisi NIK kurang dari 16 digit (tombol mati, popover langkah 3 menyebut 16 digit); mengisi nomor HP tanpa awalan 08/62 (galat server "Nomor HP harus diawali 08 atau 62." ditampilkan); mendaftarkan sebelum masalah warga dijawab (urutan tur dimulai setelah jawaban).
- **Hasil yang terlihat:** pesan sistem dengan tombol "Buat kata sandi" di utas, strip kuning menunggu, lalu pesan kirim ulang.

### L-PESAN-05 · Pertanyaan di luar wewenang dirujuk ke portal

- **Situasi:** Pak Ahmad (warga login) melapor batas lahan usahanya diserobot tetangga di SP1. Urusan sengketa lahan ditangani portal khusus; asisten AI sudah meneruskannya ("Aduan") tanpa merujuk.
- **Pemeran:** Admin Kawasan, `pesan_masuk` Kelola.
- **Alur nyata di sistem:**
  1. Petugas menekan "Rujuk ke portal": panel portal yang dilacak tampil dengan keterangan kegunaan; portal gangguan redup "Sedang tidak dapat diakses" (`chat.tsx:640-663`).
  2. Klik portal: `ReferralService::create` membuat rujukan dengan ringkasan AI, petugas menjadi penanggung jawab, warga menerima pengantar dan kartu portal, percakapan ditutup "Dirujuk ke portal", lalu kartu kepuasan; log `chat.referred` (`ContactCenterController.php:104-146`).
  3. Rujukan tampil di blok detail "Rujukan" dan di menu Rujukan untuk dipantau sampai warga mengirim bukti.
  4. Bila warga kemudian butuh bantuan dari halaman rujukan, percakapan terbuka lagi dengan alasan "Kendala rujukan" (`ReferralService.php:218-250`).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pesan.detail` (chat.tsx:512) | Kenali urusannya | Ringkasan menyebut sengketa batas lahan. Urusan ini ditangani portal khusus, bukan tiket Contact Center. | Pengguna membuka percakapan latihan, lalu "Lanjut" |
| 2 | `pesan.balas` (chat.tsx:702) | Jelaskan ke warga | Sampaikan bahwa aduan lahan diproses di portal khusus dan Anda akan mendampingi. | Pengguna mengirim balasan |
| 3 | `pesan.aksi-rujuk` (chat.tsx:619) | Rujuk ke portal | Tekan "Rujuk ke portal" untuk memilih tujuan. | Pengguna mengklik |
| 4 | `pesan.panel-rujuk` (chat.tsx:641) | Pilih portal | Pilih portal sesuai kegunaannya. Portal redup sedang tidak dapat diakses dan tidak bisa dipilih. | Pengguna mengklik portal latihan yang tersedia |
| 5 | `pesan.ditutup` (chat.tsx:586) | Anda pendamping | Percakapan ditutup "Dirujuk ke portal" dan Anda menjadi penanggung jawab sampai warga berhasil. | Klik "Lanjut" |
| 6 | `pesan.detail-rujukan` (chat.tsx:565) | Pantau rujukan | Statusnya ada di sini dan di menu Rujukan. Klik nama portal untuk membuka rujukannya. | Klik "Selesai" |

- **Data latihan:** percakapan warga login latihan "Ahmad Fauzi (Latihan)" dengan `handoff_reason = aduan` dan ringkasan contoh; daftar portal latihan meniru tiga portal yang dilacak di data asli (mis. Trans Tuntas, SP4N-LAPOR!, SIBARDUKTRANS) dengan satu portal latihan disetel `tersedia = false` untuk menunjukkan keadaan redup. Rujukan latihan berkode `LAT-…`. Tidak boleh: rujukan masuk menu Rujukan admin lain atau badge `rujukan_perlu`, notifikasi "Rujukan baru" ke admin lain, tautan publik rujukan yang bisa dibuka warga, pengingat tindak lanjut (`follow_up_due_at`) yang berjalan.
- **Kesalahan yang sering terjadi:** memakai "Terbitkan tiket" untuk urusan yang ditangani portal lain (popover langkah 1 menjelaskan); menutup "Sudah terjawab" lalu menyuruh warga membuka portal sendiri tanpa pendamping (tur hanya menyorot "Rujuk ke portal").
- **Hasil yang terlihat:** pesan sistem pengantar rujukan dengan kartu portal, kartu kepuasan, pita "Ditutup: Dirujuk ke portal", baris "Rujukan" di detail.
- **Varian:** bila tidak ada portal yang dilacak, langkah 3–4 diganti menyorot "Rujuk ke LAPOR!" (`chat.tsx:623`); warga menerima saran melapor lewat SP4N-LAPOR! dan percakapan ditutup "Diarahkan ke SP4N-LAPOR!" tanpa data rujukan.

### L-PESAN-06 · Dugaan pungli dirujuk ke Inspektorat

- **Situasi:** Seorang tamu bernama "Warga SP5" menulis bahwa oknum pegawai meminta uang Rp2 juta agar namanya masuk daftar penerima bantuan.
- **Pemeran:** Admin Kawasan, `pesan_masuk` Kelola.
- **Alur nyata di sistem:**
  1. Percakapan diteruskan dengan alasan "Aduan" (atau "Diminta warga").
  2. Petugas tidak menerbitkan tiket biasa. Ia menekan "Rujuk ke Inspektorat": warga menerima teks arahan ke PPID, penerusan ke Inspektorat Jenderal paling lambat 30 hari kerja, opsi melapor dengan identitas dirahasiakan, dan Gratifikasi Online KPK; percakapan ditutup "Diarahkan ke Inspektorat"; kartu kepuasan; log `chat.closed` (`ContactCenterController.php:66-97`).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pesan.pesan` (chat.tsx:678) | Kenali jenis aduan | Warga melaporkan permintaan uang oleh pegawai. Aduan seperti ini ditangani lewat kanal pengawasan, bukan tiket biasa. | Pengguna membuka percakapan latihan, lalu "Lanjut" |
| 2 | `pesan.balas` (chat.tsx:702) | Tanggapi dengan hati-hati | Ucapkan terima kasih dan jangan meminta warga menyebut nama pegawai di chat ini. | Pengguna mengirim balasan |
| 3 | `pesan.aksi-inspektorat` (chat.tsx:627) | Rujuk ke Inspektorat | Tekan "Rujuk ke Inspektorat". Warga menerima arahan kanal pelaporan resmi beserta opsi identitas dirahasiakan. | Pengguna mengklik |
| 4 | `pesan.pesan` (chat.tsx:678) | Yang diterima warga | Pesan arahan dan pertanyaan kepuasan tampil di utas warga. | Klik "Selesai" |

- **Data latihan:** percakapan tamu "Warga SP5 (Latihan)" dengan 2 pesan contoh, tanpa nama pegawai sungguhan, `handoff_reason = aduan`. Tidak boleh: pesan latihan masuk rekap apa pun, log tanpa tanda latihan, nama pegawai atau unit asli di teks contoh.
- **Kesalahan yang sering terjadi:** menerbitkan tiket sehingga aduan terbuka bagi unit yang mungkin terlibat (tombol "Terbitkan tiket" tidak disorot; popover langkah 1 menjelaskan alasannya); meminta detail identitas pegawai di chat.
- **Hasil yang terlihat:** pesan sistem arahan, kartu kepuasan, label hijau "Diarahkan ke Inspektorat".

### L-PESAN-07 · Warga minta dihubungi di luar jam, lalu tidak membalas

- **Situasi:** Jumat pukul 20.10, Bu Endang (tamu) bertanya pencairan jaminan hidup. Asisten meneruskan ("Hak pribadi") dan karena di luar jam layanan, Bu Endang meninggalkan nomor WhatsApp. Senin pagi petugas membalas, tetapi sampai sore tidak ada jawaban.
- **Pemeran:** Admin Kawasan, `pesan_masuk` Kelola.
- **Alur nyata di sistem:**
  1. Handoff di luar jam: warga menerima teks `minta_kontak` dengan nomor referensi; formulir kontak tampil (`Handoff.php:55-58`, `ChatController.php:490-491`).
  2. Kontak disimpan terenkripsi, warga menerima konfirmasi, petugas mendapat tanda belum dibaca, label "Minta dihubungi" tampil (`ChatController.php:180-209`).
  3. Petugas membalas di chat; bila warga tidak membuka chat, petugas menghubungi nomor di "Kontak" lewat saluran di luar sistem.
  4. Warga tidak membalas: petugas memakai "Tandai tidak selesai (warga tidak membalas)": hasil `tidak_selesai`, hanya kartu kepuasan yang terkirim, tanpa teks penutupan (`ContactCenterController.php:72-77`).
  5. Bila warga menulis lagi, percakapan terbuka kembali (`Assistant.php:153-171`).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pesan.label-dihubungi` (chat.tsx:408) | Minta dihubungi | Label biru berarti warga menulis di luar jam layanan dan meninggalkan kontak. Buka percakapannya. | Pengguna membuka percakapan latihan |
| 2 | `pesan.detail-kontak` (chat.tsx:520) | Kontak warga | Nomor ini ditinggalkan warga. Sistem tidak mengirim WhatsApp; hubungi lewat saluran resmi kantor bila perlu. | Klik "Lanjut" |
| 3 | `pesan.balas` (chat.tsx:702) | Balas di chat | Balas lebih dulu di chat agar jawaban tersimpan di riwayat warga. | Pengguna mengirim balasan |
| 4 | `pesan.pesan` (chat.tsx:678) | Belum ada jawaban | Simulasi: beberapa jam berlalu dan warga tidak membalas. | Klik "Lanjut" (waktu disimulasikan) |
| 5 | `pesan.aksi-tidak-selesai` (chat.tsx:665) | Tandai tidak selesai | Tekan tautan ini. Warga hanya menerima pertanyaan kepuasan, dan percakapan terbuka lagi bila ia menulis. | Pengguna mengklik |
| 6 | `pesan.ditutup` (chat.tsx:586) | Hasil tercatat | Percakapan ditutup "Tidak selesai". Label "Minta dihubungi" hilang karena percakapan sudah ditutup. | Klik "Lanjut" |
| 7 | `pesan.tabs` (chat.tsx:335) | Bila warga kembali | Simulasi: warga menulis lagi. Percakapan pindah ke "Dijawab AI" sebagai sesi baru tanpa hasil sebelumnya. | Pesan warga berskrip muncul; klik "Selesai" |

- **Data latihan:** percakapan tamu "Endang (Latihan)", `handoff_reason = pribadi`, `handoff_at` Jumat 20.10, kontak fiktif `0812-0000-3344`, pesan `minta_kontak` dan `kontak_tersimpan` contoh dengan referensi `REF-LATIHAN-…`. Skrip "warga menulis lagi" di langkah 7 tanpa memicu AI (jawaban AI diganti teks contoh atau tidak ada). Tidak boleh: WhatsApp/surel ke nomor apa pun, kontak latihan tersimpan di percakapan asli, pesan "warga kembali" memicu `CitizenMessageReceived` atau model.
- **Kesalahan yang sering terjadi:** menutup "Sudah terjawab" padahal warga belum menerima jawaban (popover langkah 5 membedakan); menghubungi kontak sebelum membalas di chat.
- **Hasil yang terlihat:** label hijau "Tidak selesai", kartu kepuasan "Belum dijawab warga.", lalu percakapan muncul lagi di "Dijawab AI".

### L-PESAN-08 · Mengambil alih percakapan petugas lain yang cuti

- **Situasi:** Rekan Anda, Pak Bagus, memegang percakapan dengan Ibu Wati soal bantuan bibit. Pak Bagus cuti tiga hari dan Ibu Wati menulis lagi menanyakan kelanjutannya.
- **Pemeran:** Admin Kawasan, `pesan_masuk` Kelola.
- **Alur nyata di sistem:**
  1. Percakapan ada di "Menunggu" dengan penanggung jawab Pak Bagus. Tombol "Ambil percakapan" tetap tampil karena bukan milik Anda (`chat.tsx:464`).
  2. Klik "Ambil percakapan" mengirim `dari` = id Pak Bagus. Server mengunci baris; bila penanggung jawab masih Pak Bagus, `assigned_to` berganti ke Anda, log `chat.taken`, flash "Percakapan Anda tangani." Bila sudah diambil orang lain sejak layar dimuat: "Percakapan ini baru saja diambil {nama}." (`ChatService.php:124-142`).
  3. Membalas tanpa mengambil **tidak** memindahkan penanggung jawab (`AdminController.php:660`).
  4. Pak Bagus tidak diberi notifikasi.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pesan.item-percakapan` (chat.tsx:377) | Warga menanyakan kelanjutan | Buka percakapan Wati (Latihan). Percakapan ini dipegang Pak Bagus (Latihan) yang sedang cuti. | Pengguna membuka percakapan latihan |
| 2 | `pesan.pesan` (chat.tsx:678) | Baca riwayat | Baca balasan Pak Bagus sebelumnya agar jawaban Anda tidak bertentangan. | Klik "Lanjut" |
| 3 | `pesan.ambil` (chat.tsx:465) | Ambil alih | Tekan "Ambil percakapan" agar tindak lanjut tercatat atas nama Anda. Pastikan sudah disepakati dengan atasan atau rekan. | Pengguna mengklik |
| 4 | `layout.flash` (admin-layout.tsx:384) | Berhasil | Anda kini penanggung jawab. Pak Bagus tidak menerima pemberitahuan, jadi kabari ia di luar sistem. | Klik "Lanjut" |
| 5 | `pesan.balas` (chat.tsx:702) | Lanjutkan layanan | Perkenalkan diri sebagai pengganti dan jawab pertanyaan warga. | Pengguna mengirim balasan; klik "Selesai" |

- **Data latihan:** pengguna latihan "Bagus (Latihan)" sebagai penanggung jawab fiktif (bukan admin asli), percakapan tamu "Wati (Latihan)" dengan 3 balasan dari "Bagus (Latihan)" dan 1 pesan warga terbaru belum dibaca. Variasi opsional: mesin tur memindahkan penanggung jawab ke "Sari (Latihan)" sesaat sebelum klik, agar pengguna melihat galat "Percakapan ini baru saja diambil Sari (Latihan)." Tidak boleh: mengubah penanggung jawab percakapan asli, notifikasi ke admin asli, log tanpa tanda latihan.
- **Kesalahan yang sering terjadi:** mengambil percakapan rekan yang sedang aktif (layar tidak menunjukkan siapa pemegangnya; popover langkah 1 dan 3 menyebutnya, lihat Temuan); menganggap membalas sudah memindahkan penanggung jawab.
- **Hasil yang terlihat:** flash hijau "Percakapan Anda tangani.", tombol "Ambil percakapan" hilang, balasan Anda di utas.

### L-PESAN-09 · Admin dengan akses Lihat hanya memantau

- **Situasi:** Kepala Bidang di unit kerja diberi akses `pesan_masuk` Lihat untuk memantau antrean tanpa menangani.
- **Pemeran:** Admin Kawasan dengan `pesan_masuk` Lihat.
- **Alur nyata di sistem:**
  1. Halaman terbuka (`requireFeature(..., Lihat)`, `AdminController.php:510`); daftar, tab, KPI, antrean samping, detail, dan lampiran terlihat.
  2. Tombol "Ambil percakapan", strip akun, strip konfirmasi, grid aksi, dan kolom balasan tidak tampil; diganti dua keterangan (`chat.tsx:595-598,697-700`).
  3. Membuka percakapan tidak menolkan penghitung belum dibaca (`AdminController.php:634-639`). Semua aksi Kelola juga ditolak server dengan 403 "Anda belum diberi akses ke fitur Pesan Masuk." (`Controller.php:15-18`).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pesan.tabs` (chat.tsx:335) | Pantau antrean | Angka di tiap tab menunjukkan beban saat ini. "Menunggu" yang menumpuk berarti petugas perlu bantuan. | Klik "Lanjut" |
| 2 | `pesan.kpi` (chat.tsx:312) | Pantau kinerja | Perhatikan "Waktu tunggu petugas". Angka yang naik perlu dibahas dengan tim. | Klik "Lanjut" |
| 3 | `pesan.item-percakapan` (chat.tsx:377) | Baca percakapan | Buka satu percakapan latihan. Tanda belum dibacanya tetap ada untuk petugas. | Pengguna membuka percakapan latihan |
| 4 | `pesan.catatan-lihat` (chat.tsx:596) | Batas akses | Tombol tindak lanjut tidak tersedia untuk akses Lihat. | Klik "Lanjut" |
| 5 | `pesan.balas-lihat` (chat.tsx:698) | Tanpa balasan | Bila perlu menangani sendiri, minta akses Kelola Pesan Masuk ke Super Admin. | Klik "Selesai" |

- **Data latihan:** tiga percakapan latihan (satu "Menunggu" dengan 2 pesan belum dibaca, satu "Dijawab AI", satu "Selesai"); angka KPI latihan statis. Tidak boleh: KPI dihitung dari data latihan, penghitung belum dibaca asli berubah.
- **Kesalahan yang sering terjadi:** mengira pesan sudah ditangani karena sudah dibaca (popover langkah 3).
- **Hasil yang terlihat:** pengguna membaca percakapan dan memahami dua keterangan akses Lihat.

### L-PESAN-10 · Campur tangan pada percakapan yang masih dijawab AI

- **Situasi:** Di tab "Dijawab AI", seorang warga berulang kali menanyakan nasib usulan pindah lokasi dan jawaban asisten tidak menjawab kasusnya. Belum ada penerusan.
- **Pemeran:** Admin Kawasan, `pesan_masuk` Kelola.
- **Alur nyata di sistem:**
  1. Percakapan `handled_by = ai`, catatan ungu tampil, tidak ada ringkasan ("Belum ada ringkasan; percakapan belum diteruskan asisten.").
  2. "Ambil percakapan" (atau membalas): `handled_by` menjadi `petugas`, `handoff_reason = diambil_petugas`, `handoff_at` diisi, penanggung jawab Anda (`ChatService.php:86-96`). Percakapan pindah ke "Menunggu". Tidak ada nomor referensi karena tidak lewat `Handoff`.
  3. AI tidak menjawab selama 30 menit sejak balasan terakhir petugas.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pesan.tabs` (chat.tsx:335) | Pantau jawaban AI | Buka tab "Dijawab AI" untuk melihat percakapan yang masih dilayani asisten. | Pengguna mengklik tab "Dijawab AI" |
| 2 | `pesan.item-percakapan` (chat.tsx:377) | Pilih percakapan | Buka percakapan latihan berlabel ungu "Dijawab AI". | Pengguna membuka |
| 3 | `pesan.catatan-ai` (chat.tsx:680) | AI masih menjawab | Warga bertanya hal yang sama tiga kali. Saatnya petugas mengambil alih. | Klik "Lanjut" |
| 4 | `pesan.ambil` (chat.tsx:465) | Ambil percakapan | Tekan "Ambil percakapan". Asisten berhenti menjawab dan percakapan pindah ke "Menunggu". | Pengguna mengklik |
| 5 | `pesan.detail` (chat.tsx:512) | Alasan tercatat | Alasan kini "Diambil petugas". Lanjutkan dengan membalas warga. | Pengguna mengirim balasan; klik "Selesai" |

- **Data latihan:** percakapan warga login latihan "Rahmat (Latihan)" dengan 3 pertanyaan warga dan 3 jawaban AI contoh (teks statis, satu tanpa sumber), `handled_by = ai`. Tidak boleh: AI menjawab balasan berikutnya, masuk KPI "Selesai tanpa petugas".
- **Kesalahan yang sering terjadi:** menunggu AI meneruskan sendiri padahal warga sudah frustrasi.
- **Hasil yang terlihat:** catatan ungu hilang, label "Diambil petugas" di daftar tab "Menunggu", balasan petugas di utas.

---

## 5. Kebutuhan mode latihan khusus Pesan Masuk

Ringkasan efek samping nyata yang harus diredam untuk data latihan, beserta titik kodenya:

| Efek samping nyata | Titik kode | Perlakuan latihan |
|---|---|---|
| Siaran pesan ke `chat.{id}` dan `admin.chat` | `ChatService::broadcast` (`ChatService.php:630-637`), `ChatUnreadChanged` | Jangan siarkan; mesin tur memperbarui layar pengguna sendiri. |
| Badge dan antrean samping semua admin | `unreadForAdmins`, `waitingForStaff` (`ChatConversation.php:120-143`), `HandleInertiaRequests.php:58-60` | Kecualikan percakapan latihan dari kueri bersama; tampilkan hanya untuk pemiliknya. |
| Tab, jumlah tab, daftar | `AdminController.php:513-548` | Percakapan latihan hanya muncul bagi pemiliknya, dengan label "Latihan". |
| KPI | `ContactCenterStats::overview` | Kecualikan data latihan. |
| Panggilan AI | `Assistant::respond`, `CitizenMessageReceived`, `TicketSuggester::fromModel` (`TicketSuggester.php:68`) | Ganti dengan teks contoh; `/saran-tiket` mengembalikan saran statis. |
| Penerbitan tiket | `storeManual` (`AdminController.php:416-470`), `TicketService::create`, `ReporterNotifier::ticketCreated`, `TicketChanged` | Tiket latihan (`LAT-…`) tanpa notifikasi, tanpa SLA, tanpa masuk Matriks, IKM, Sebaran Wilayah; undangan survei tidak dikirim. |
| Akun warga & tautan | `StaffRegistrationService::registerFromConversation`, `sendLink`, `AccountService::sendVerification` | Akun latihan tidak dapat dipakai masuk; tanpa surel; tautan tidak mengarah ke `/aktivasi/…` yang berfungsi. |
| Batas percobaan pemulihan | `RateLimiter` `pemulihan-chat:{user_id}` (`ContactCenterController.php:239-243`) | Pakai kunci terpisah untuk akun latihan. |
| Rujukan | `ReferralService::create`, `notify` | Rujukan latihan tidak masuk menu Rujukan admin lain, tanpa notifikasi dan pengingat. |
| Kepuasan chat | `ChatSatisfaction::summary`, kolom `csat` | Kecualikan data latihan. |
| Log Aktivitas | `AuditService::safe` | Tetap dicatat dengan tanda latihan. |
| Pembersihan | Prune tamu 180 hari (`ChatConversation.php:151-160`) tidak cukup | Hapus semua data latihan saat latihan selesai atau 24 jam. |

---

## Anchor yang perlu ditambah

Semua di `resources/js/pages/admin/chat.tsx` kecuali disebut lain. Baris merujuk elemen pembuka.

| `data-tour` | File:baris | Elemen |
|---|---|---|
| `layout.menu-pesan-masuk` | `resources/js/layouts/admin-layout.tsx:181` | `NavLink` untuk item `/admin/chat` (tambahkan lewat prop atau berdasarkan `item.href`) |
| `layout.antrean-menunggu` | `resources/js/layouts/admin-layout.tsx:198` | `div.mt-6` bagian "Menunggu petugas" |
| `layout.flash` | `resources/js/layouts/admin-layout.tsx:384` | Kotak pesan berhasil/galat |
| `pesan.kpi` | 312 | Kotak tiga KPI |
| `pesan.antrean` | 326 | `section` "Daftar percakapan" |
| `pesan.tabs` | 335 | `div role="tablist"` |
| `pesan.tab-menunggu`, `pesan.tab-ai`, `pesan.tab-selesai`, `pesan.tab-semua` | 337 | Tombol tab (pakai `t.value`) |
| `pesan.cari` | 361 | Input pencarian |
| `pesan.daftar` | 371 | `ul` daftar percakapan |
| `pesan.item-percakapan` | 377 | Tombol baris percakapan |
| `pesan.label-dihubungi` | 408 | Tag "Minta dihubungi" |
| `pesan.kartu-tab` | 1476 | Grid kartu `EmptyState` |
| `pesan.kepala-percakapan` | 438 | Baris kepala kartu konteks |
| `pesan.kembali` | 439 | Tombol "Kembali ke daftar" (HP) |
| `pesan.ambil` | 465 | Tombol "Ambil percakapan" |
| `pesan.tombol-detail` | 476 | Tombol tampilkan/sembunyikan detail |
| `pesan.strip-akun` | 978, 985, 994, 1018 | Semua keadaan `AccountStrip` (pasang di tiap elemen akar yang dikembalikan) |
| `pesan.akun-kirim-ulang` | 1004 | Tombol "Kirim ulang tautan"/"Kirim tautan baru" |
| `pesan.akun-pulihkan` | 1025 | Tombol "Lupa kata sandi" |
| `pesan.akun-daftar` | 1031 | Tombol "Daftarkan akun" |
| `pesan.form-daftar` | 1042 | Formulir daftarkan akun |
| `pesan.form-daftar-setuju` | 1106 | Label centang persetujuan |
| `pesan.form-daftar-kirim` | 1120 | Tombol "Buat akun & kirim tautan" |
| `pesan.form-pulihkan` | 1149 | Formulir `RecoverForm` |
| `pesan.strip-konfirmasi` | 1243 | Strip `DataConfirmStrip` tertutup |
| `pesan.form-konfirmasi` | 1266 | Formulir kartu konfirmasi |
| `pesan.detail` | 512 | `dl` blok detail |
| `pesan.detail-ringkasan` | 513 | Kolom "Ringkasan asisten" |
| `pesan.detail-kontak` | 520 | Nilai "Kontak" |
| `pesan.detail-alasan` | 532 | "Alasan diteruskan" |
| `pesan.detail-riwayat-tiket` | 546 | "Riwayat tiket" |
| `pesan.detail-rujukan` | 567 | "Rujukan" |
| `pesan.ditutup` | 586 | Pita "Ditutup: …" |
| `pesan.catatan-lihat` | 596 | Keterangan akses Lihat di detail |
| `pesan.aksi` | 600 | Grid aksi |
| `pesan.aksi-tiket` | 603 dan 611 | Kedua varian tombol "Terbitkan tiket" (perlu prop `dataTour` di `ActionButton`, 1496) |
| `pesan.aksi-terjawab` | 615 | "Sudah terjawab" |
| `pesan.aksi-rujuk` | 619 | "Rujuk ke portal" |
| `pesan.aksi-lapor` | 623 | "Rujuk ke LAPOR!" |
| `pesan.aksi-inspektorat` | 627 | "Rujuk ke Inspektorat" |
| `pesan.panel-tiket` | 796 | Formulir `TicketPanel` |
| `pesan.tiket-dampak` | 862 | `fieldset` Dampak |
| `pesan.tiket-formulir-lengkap` | 912 | Tautan "Perlu lampiran atau NIK? Buka formulir lengkap" |
| `pesan.tiket-terbitkan` | 919 | Tombol "Terbitkan tiket" di panel |
| `pesan.panel-rujuk` | 641 | Panel pilihan portal |
| `pesan.aksi-tidak-selesai` | 665 | Tautan "Tandai tidak selesai (warga tidak membalas)" |
| `pesan.pesan` | 678 | Kotak daftar pesan |
| `pesan.catatan-ai` | 680 | Catatan ungu AI |
| `pesan.penanda-beda-sumber` | 1421 | Penanda "Sumber resmi berbeda" |
| `pesan.penanda-kebijakan` | 1426 | Penanda "Pertanyaan kebijakan" |
| `pesan.balas` | 702 | Formulir balasan |
| `pesan.balas-ditutup` | 694 | Keterangan percakapan ditutup |
| `pesan.balas-lihat` | 698 | Keterangan akses Lihat di kolom tulis |

---

## Temuan

1. **AI mati = tanpa tombol tindak lanjut.** Grid aksi, panel tiket, panel rujukan, "Tandai tidak selesai", pita "Ditutup", blok detail, tombol "Ambil percakapan", dan keterangan Lihat di detail semuanya berada di dalam `aiEnabled && detailsOpen` atau `canAct && aiEnabled` (`chat.tsx:464,475,510`). Dalam mode live chat polos petugas hanya bisa membalas: tidak bisa menutup, menerbitkan tiket dari chat, atau merujuk, sehingga tab "Selesai" (yang juga tidak tampil) tidak pernah terisi dari panel. Server tetap mengizinkan semua aksi itu.
2. **Di HP tombol aksi tersembunyi.** Detail (beserta grid aksi) tertutup bawaan di bawah 1024 px (`chat.tsx:199`) tanpa petunjuk. Perlu tips T-PESAN-08 atau penempatan aksi di luar blok detail.
3. **Nama penanggung jawab tidak tampil.** Server mengirim `petugas` di daftar dan utas (`AdminController.php:544,1468`), tetapi `chat.tsx` tidak merendernya. Tombol "Ambil percakapan" tampil juga untuk percakapan milik petugas lain tanpa konfirmasi, dan petugas sebelumnya tidak diberi tahu.
4. **Membuka halaman otomatis menandai percakapan teratas dibaca.** Tanpa `?conversation=`, server memilih percakapan teratas dan memanggil `markReadIfHandler` (`AdminController.php:525-532`). Di HP utasnya bahkan tidak terlihat (daftar yang tampil), sehingga bulatan merah hilang tanpa dibaca. Berisiko pesan terlewat.
5. **Tab "Menunggu" tidak hanya yang menunggu.** Kuerinya semua percakapan terbuka yang ditangani petugas (`AdminController.php:515`), termasuk yang sedang aktif dibalas. Hint "Diteruskan asisten AI atau ditulis warga, belum selesai." sesuai, tetapi namanya bisa menyesatkan; antrean samping memakai definisi lain (`ChatConversation.php:120-137`).
6. **Pencarian terbatas.** Hanya menyaring 100 percakapan yang dimuat di tab aktif, berdasarkan nama, cuplikan, dan REF (`chat.tsx:207-213`, `AdminController.php:535`). Percakapan lama atau di tab lain tidak ditemukan.
7. **Pembukaan ulang tidak mengosongkan kontak dan status konfirmasi data.** `reopenIfClosed` mengosongkan hasil, referensi, ringkasan, penanggung jawab, dan tiket, tetapi tidak `contact` dan `data_verified_at` (`Assistant.php:159-170`). Akibatnya sesi baru langsung berlabel "Minta dihubungi" (`AdminController.php:542`) dan strip konfirmasi menyatakan "Data laporan sudah dikonfirmasi warga" dari sesi lama.
8. **Nomor referensi lama tidak berlaku setelah dibuka ulang.** `reference` dikosongkan saat dibuka ulang, sehingga tamu tidak bisa lagi "Lanjutkan" dengan REF lama (`ChatController.php:408-412`), padahal pesan kontak menyuruh menyimpan REF.
9. **Balasan ke percakapan tertutup.** `sendChat` mengabaikan hasil `takeOverIf` (yang mengembalikan "Percakapan sudah ditutup.") dan tetap mengirim pesan (`AdminController.php:660-665`). UI menyembunyikan kolom balasan saat ditutup, tetapi halaman yang belum dimuat ulang bisa mengirim; pesan masuk ke percakapan tertutup tanpa membukanya. `requestConfirmation` juga tidak memeriksa status ditutup (`ContactCenterController.php:303-334`).
10. **Tiket bisa diterbitkan dari percakapan yang sudah ditutup.** `inputManualForm` hanya menyaring `ticket_id` kosong (`AdminController.php:396`) dan `storeManual` hanya memeriksa `ticket_id` (`AdminController.php:436-438`). Percakapan yang sudah "Terjawab petugas" bisa dijadikan tiket lewat `/admin/input-manual?percakapan=…`, menimpa hasil menjadi "Jadi tiket" sementara kartu kepuasan sudah terkirim.
11. **Server rujukan tidak memeriksa ketersediaan portal.** UI menonaktifkan portal `tersedia = false`, tetapi `refer()` hanya memvalidasi portal aktif dan publik, tanpa `is_reachable` dan `track_completion` (`ContactCenterController.php:108-111`).
12. **Saran tiket memanggil AI setiap panel dibuka.** `TicketPanel` memanggil `/saran-tiket` tiap kali dibuka atau berpindah percakapan (`chat.tsx:754-778`), dan `TicketSuggester` memanggil model bila AI aktif. Sumber saran (`sumber: ai | kata_kunci`) dikirim tetapi tidak ditampilkan; label "Saran" muncul sama untuk keduanya.
13. **Label nama asisten berbeda.** Server memberi `penulis = 'Asisten AI'` (`AdminController.php:1482`), tetapi UI menimpa dengan "TARA (asisten AI)" (`chat.tsx:1342`). Untuk tur, gunakan "asisten AI".
14. **Prop tidak terpakai.** `outcomes` dikirim server (`AdminController.php:551`) tetapi tidak dipakai di `chat.tsx` (label tombol ditulis langsung). `jumlah_tiket`, `mulai`, `kontak` di daftar juga tidak dirender.
15. **Pengambilalihan lewat balasan tidak tercatat di log.** Log `chat.taken` hanya dari tombol Ambil (`ContactCenterController.php:60`); pengambilalihan karena membalas atau mengirim kartu konfirmasi tidak tercatat.
16. **Antrean samping hilang saat sidebar diciutkan.** Bagian "Menunggu petugas" hanya dirender bila `!compact` (`admin-layout.tsx:197`), tanpa indikator pengganti.
17. **"Rujuk ke LAPOR!" praktis tidak pernah tampil.** Seeder menandai SP4N-LAPOR! sebagai portal dilacak (`PortalSeeder.php:64-85`), jadi "Rujuk ke portal" selalu menggantikannya. Tombol LAPOR hanya muncul bila semua portal dilacak dinonaktifkan.
