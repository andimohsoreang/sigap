# 01 · Publik: Chat TARA dan halaman rujukan

Bagian ini merancang tur interaktif untuk sisi warga pada Contact Center Kementerian Transmigrasi: halaman Chat TARA (`/chat`) beserta pintu masuknya dari Beranda, dan halaman pengantar rujukan portal (`/rujukan/{token}`). Semua isi diambil dari kode di `sigap/` (lihat rujukan `file:baris`). Format, kode panduan, dan nada mengikuti `00-aturan-penulisan.md`.

Singkatan path yang dipakai di dokumen ini (semua relatif ke `sigap/`):

| Singkatan | Path |
|---|---|
| `chat.tsx` | `resources/js/pages/public/chat.tsx` |
| `widget.tsx` | `resources/js/components/sigap/live-chat-widget.tsx` |
| `transition.ts` | `resources/js/lib/chat-transition.ts` |
| `beranda.tsx` | `resources/js/pages/public/beranda-transi.tsx` |
| `header.tsx` | `resources/js/components/sigap/transi-header.tsx` |
| `a11y.tsx` | `resources/js/components/sigap/accessibility.tsx` |
| `rujukan.tsx` | `resources/js/pages/public/rujukan.tsx` |
| `aktivasi.tsx` | `resources/js/pages/public/aktivasi-akun.tsx` |
| `ChatController` | `app/Http/Controllers/Web/ChatController.php` |
| `ChatService` | `app/Modules/ContactCenter/ChatService.php` |
| `Assistant` | `app/Modules/Assistant/Assistant.php` |
| `Handoff` | `app/Modules/Assistant/Handoff.php` |
| `ResponsePolicy` | `app/Modules/Assistant/ResponsePolicy.php` |
| `ReplyComposer` | `app/Modules/Assistant/ReplyComposer.php` |
| `TicketLookup` | `app/Modules/Assistant/TicketLookup.php` |
| `asisten.php` | `lang/id/asisten.php` (kalimat tetap TARA) |
| `ReferralService` | `app/Modules/Referral/ReferralService.php` |
| `ReferralPublicController` | `app/Http/Controllers/Web/ReferralPublicController.php` |
| `ContactCenterController` | `app/Http/Controllers/Web/ContactCenterController.php` |
| `StaffRegistrationService` | `app/Services/StaffRegistrationService.php` |

---

## 1. Peta fitur dari kode

### 1.1 Pintu masuk ke Chat TARA

| Pintu masuk | Lokasi | Yang terjadi |
|---|---|---|
| Tombol "Mulai chat dengan TARA" di hero Beranda | `beranda.tsx:299-305` | `goToChat({ source })` tanpa pertanyaan. |
| Kotak tanya "Tulis pertanyaan atau keluhan Anda" + tombol "Tanya TARA" | `beranda.tsx:430-479` | `goToChat({ question, source: form })`. Teks dibatasi 500 karakter di kolom (`maxLength={500}`), disimpan maksimal 2000 karakter. |
| Chip "Coba tanyakan:" (4 contoh: "Sertifikat lahan saya belum keluar", "Cek tiket TKT-261012-7KQ4MZ", "Cara daftar transmigrasi", "Saya lupa kata sandi") | `beranda.tsx:54-59`, `beranda.tsx:488-497` | Teks chip dibawa sebagai pertanyaan pertama. |
| Tombol "Tanya TARA" di FAQ | `beranda.tsx:822-832` | Tanpa pertanyaan. |
| Tombol "Chat TARA" di header (desktop) / "Chat dengan TARA" di menu ponsel | `header.tsx:95-101`, `header.tsx:141-149` | Tanpa pertanyaan. Di halaman `/chat` sendiri tombol ini hanya memfokuskan kolom pesan (`chat.tsx:563`). |
| Tombol chat di halaman lain (Lacak, Katalog, Masuk, Formulir, Lupa sandi, Program 5T) | mis. `lupa-sandi.tsx:80` (membawa "Saya lupa kata sandi dan tidak punya email"), `program-5t.tsx:211` (membawa "Jelaskan program …") | Sama, sebagian membawa pertanyaan. |

Mekanisme "pertanyaan tertahan" (`transition.ts`):

- `goToChat()` menyimpan pertanyaan di `sessionStorage` kunci `sigap-chat-pending` (`transition.ts:16-26`, `transition.ts:92-96`), lalu pindah ke `/chat`. Desktop (lebar 1024 px ke atas) memakai View Transition "membesar"; ponsel memakai animasi lembar naik dari bawah; tanpa dukungan atau bila "kurangi gerakan" aktif, pindah biasa (`transition.ts:46-89`).
- Di `/chat`, `peekPendingQuestion()` dibaca saat halaman dimuat (`chat.tsx:210-213`). Selama identitas belum lengkap, pertanyaan tampil sebagai gelembung pesan pucat di kanan dengan keterangan "Dikirim setelah Anda mengisi nama" (`chat.tsx:695-710`), dan TARA meminta kenalan dulu: "Sebelum saya bantu, boleh kenalan dulu? Pertanyaan Anda langsung saya proses setelah itu." (`chat.tsx:714-716`).
- Begitu identitas tersimpan, pertanyaan dikirim otomatis sekali, lalu `sessionStorage` dibersihkan (`chat.tsx:284-296`). Bila gagal terkirim, pertanyaan tetap tertahan dan dicoba lagi.
- "Kembali ke Beranda" (`chat.tsx:1030-1036` desktop, `chat.tsx:1127-1134` dan menu `chat.tsx:612-618` ponsel) memakai `leaveChat()` dengan animasi dibalik.

### 1.2 Tata letak `/chat`: desktop dan ponsel

Titik patah tata letak adalah `lg` (1024 px). Di bawah 1024 px (ponsel dan tablet) dipakai tata letak ponsel.

| Bagian | Desktop (lebar 1024 px ke atas) | Ponsel/tablet (di bawah 1024 px) |
|---|---|---|
| Header situs | `TransiHeader` tampil (`chat.tsx:559-565`, kelas `hidden lg:block`) | Tidak tampil |
| Panel kiri (TARA, "Status layanan", "Mulai topik baru", catatan privasi) | `LeftPanel` `chat.tsx:1024-1093`, kelas `hidden lg:flex` | Tidak ada. Topik hanya lewat chip di gelembung sapaan (`chat.tsx:669-682`) |
| Kepala percakapan | Avatar + judul + status + tombol "Transkrip" dan "Akhiri" (`chat.tsx:627-643`, aksi `chat.tsx:531-552`) | Bilah atas navy `MobileTopBar` (`chat.tsx:1110-1160`): tombol kembali, avatar, judul, status, tombol "Aksesibilitas", tombol kebab "Menu lainnya" |
| Menu tambahan | Tidak ada menu; hanya dua tombol aksi | Menu kebab (`chat.tsx:579-619`): "Unduh transkrip", "Akhiri chat", "Lanjutkan chat dari HP lain" (hanya tamu), "Kembali ke beranda" |
| Info tiket | Panel kanan "Tiket dari percakapan ini" (`chat.tsx:966-971`, `TicketPanel` `chat.tsx:1216-1398`) | Strip tiket di bawah bilah atas (`TicketStrip` `chat.tsx:1188-1212`, hanya bila ada tiket/referensi/konfirmasi/petugas, `chat.tsx:622-624`) + lembar bawah "Detail tiket" (`chat.tsx:974-1016`) berisi `TicketPanel` dan tombol "Transkrip" serta "Akhiri chat" |
| Tombol kamera di kolom pesan | Tidak ada (`lg:hidden`, `chat.tsx:912-920`) | Ada, membuka kamera belakang (`capture="environment"`, `chat.tsx:885-892`) |
| Catatan "TARA bisa keliru. Keputusan resmi selalu disampaikan petugas melalui tiket Anda." | Tampil (`chat.tsx:960-962`) | Tersembunyi di bawah 640 px (`hidden sm:block`) |
| Tombol Aksesibilitas | Tab melayang di tepi kiri layar (`a11y.tsx:165-186`) | Di bawah 640 px tombol melayang disembunyikan khusus halaman chat (`a11y.tsx:128`, `a11y.tsx:175`); dibuka lewat ikon di bilah atas (`chat.tsx:1140-1147`). 640–1023 px: keduanya tampil |
| Label tombol kirim | "Kirim" + ikon | Ikon saja (teks "Kirim" hanya untuk pembaca layar), `chat.tsx:946-958` |

### 1.3 Judul, status, dan balasan cepat

Judul percakapan (`chat.tsx:504`): "TARA", atau "TARA & {nama depan petugas}" bila petugas menangani.

Baris status (`chat.tsx:505-513`), dievaluasi berurutan:

| Kondisi | Teks status |
|---|---|
| Percakapan ditutup | "Percakapan diakhiri · tulis pesan untuk melanjutkan" |
| Ada petugas (`panel.petugas`) | "Terhubung ke petugas" (+ " · Tiket {nomor}" bila ada tiket) |
| Dijawab AI, atau status asisten belum dimuat | "Asisten Contact Center · menjawab dari sumber resmi" |
| Tanpa AI, jam layanan | "Petugas Contact Center · siap membantu" |
| Tanpa AI, di luar jam | "Petugas: {jam_label}" |

Balasan cepat di atas kolom pesan (`chat.tsx:515-529`, tampil `chat.tsx:797-811`):

| Kondisi | Chip |
|---|---|
| Kartu kenalan masih tampil | Tidak ada |
| Dijawab AI | "Bicara dengan petugas" (memanggil `POST /chat/petugas`), "Cek status tiket", "Lapor masalah" |
| Ada petugas | "Kapan selesai?", "Kirim dokumen" (membuka pemilih berkas), "Terima kasih" |
| Lainnya | Tidak ada |

Di bawahnya ada baris "Kanal pengaduan lain" (`chat.tsx:814-840`) dari pengaturan `kanal_publik` (`chat.tsx:127-136`): "SP4N-LAPOR!" (bila aktif), "Hotline WA" (bila diisi), "Form Pengaduan Internal Pegawai" (bila aktif), dan selalu "Form Pengaduan Masyarakat" (`/pengaduan/baru`). Tautan luar membuka tab baru.

### 1.4 Kartu kenalan (identitas)

- Kapan tampil (`chat.tsx:186`): tamu tanpa identitas atau tanpa provinsi; warga login yang percakapannya belum punya provinsi.
- Tamu (`IdentityCard`, `chat.tsx:1764-1907`): judul "Data singkat sebelum chat"; "Nama lengkap *" (2–100 huruf; hanya huruf, spasi, titik, koma, apostrof, tanda hubung, `chat.tsx:1739-1747`, sama dengan `StartChatRequest.php:38`); "Provinsi asal *" (pilihan dari `PROVINCE_OPTIONS`); "Kabupaten / kawasan / desa (opsional)" maks. 150 karakter, contoh "Mis. Kab. Merauke, SP 1 Kurik"; keterangan "Dipakai petugas untuk mengenali dan menindaklanjuti pertanyaan Anda. Jangan tulis NIK, nomor rekening, atau alamat lengkap."; tombol "Mulai chat"; pemberitahuan reCAPTCHA.
- Warga login: judul "Asal daerah", tanpa kolom nama, tombol "Lanjutkan" (`chat.tsx:1813`, `chat.tsx:1899`).
- Di atas kartu, gelembung TARA berisi tautan "Sudah punya akun? Masuk" (`/masuk`) dan tombol "Pernah chat dari HP lain?" yang membuka formulir lanjutkan (`chat.tsx:712-734`).
- Kolom pesan nonaktif selama kartu tampil, dengan teks bantu "Isi nama & provinsi di atas untuk mulai chat" (tamu) atau "Pilih provinsi di atas untuk mulai chat" (warga) (`chat.tsx:935-943`).
- Server: `POST /chat/mulai` (limiter `chat-mulai` 5 kali per 10 menit per IP, `AppServiceProvider.php:59`) membuat percakapan tamu dengan token di sesi dan cookie terenkripsi 30 hari `sigap_chat_tamu` (`ChatController:87-110`, `ChatController:450-457`), atau mengisi asal untuk warga (`ChatController:89-98`).
- Klik chip topik sebelum identitas lengkap tidak mengirim apa pun: topik disimpan sebagai pertanyaan tertahan dan fokus pindah ke kolom nama (`chat.tsx:449-456`).

### 1.5 Jenis pesan di utas

Setiap pesan disajikan `ChatService::present()` (`ChatService:462-495`). Tampilan dipilih di `MessageRow` (`chat.tsx:1481-1559`) dan `SystemNotice` (`widget.tsx:516-561`).

| Jenis (`meta.kind`) | Pengirim | Asal di server | Tampilan di layar warga |
|---|---|---|---|
| (pesan warga) | `guest`/`user` | `ChatController:113-160` | Gelembung kanan, jam + centang "Terkirim" |
| `lampiran` | warga | `ChatService:545-565` | Gelembung kanan berisi gambar (klik membuka tab baru) atau kartu PDF "PDF · ukuran" (`chat.tsx:1561-1595`) |
| `lampiran_ai` | sistem | `ChatService:554-562` | Pemberitahuan hijau: "Lampiran tersimpan. TARA tidak membaca isi foto atau dokumen; tekan "Bicara dengan petugas" agar petugas memeriksanya." |
| `jawaban` | TARA | `ReplyComposer:124-192` | Isi jawaban dengan daftar berbutir (`widget.tsx:235-279`), "Sumber resmi (n)" + "Lihat kutipan"/"Sembunyikan kutipan" (`widget.tsx:316-390`), kartu portal bila ada, lalu "Membantu?" "Ya"/"Tidak" (`widget.tsx:477-501`) |
| `jawaban` + `beda_sumber` | TARA | `ReplyComposer:168` | Kotak kuning "Sumber resmi menyebut ketentuan berbeda. …" (`widget.tsx:447-455`) |
| `jawaban`/`tidak_tahu` + `kebijakan` | TARA | `ReplyComposer:130-136`, `ReplyComposer:170` | Kotak "Pertanyaan kebijakan. …" dengan tautan PPID (`widget.tsx:456-474`) |
| `tidak_tahu` | TARA | `ReplyComposer:146-152`, teks `asisten.php:30` | Teks tetap + tombol "Tanyakan ke petugas" bila masih dengan AI dan belum ditutup (`widget.tsx:503-511`, `chat.tsx:1469`) |
| `tidak_jelas` | TARA | `ReplyComposer:69`, `asisten.php:28` | Teks tetap + tombol "Tanyakan ke petugas" |
| `lainnya` | TARA | `ReplyComposer:70-74` | Jawaban model (sapaan) atau "Mohon maaf, saya hanya dapat membantu informasi seputar layanan Kementerian Transmigrasi." |
| `tanya_detail` | TARA | `ResponsePolicy:57-59`, `asisten.php:21` | "Baik, saya bantu. Ceritakan masalahnya: …" |
| `ringkasan` | TARA | `ReplyComposer:56-61`, `asisten.php:22-23` | "Terima kasih. Laporan Anda saya ringkas …" + "Ringkasan: …" |
| `kompleks`, `pribadi`, `sumber_berbeda` | TARA | `ReplyComposer:44-68` | Kalimat tetap, lalu diteruskan ke petugas |
| `info` | sistem | `Handoff:36-38` (mis. "Maaf, asisten sedang tidak dapat menjawab. …"), `ReferralService:365-370`, `TicketLookup:28-29` | Pemberitahuan hijau |
| `diteruskan` | sistem | `Handoff:50-54`, `asisten.php:14`; juga `ReferralService:243-246` | Pemberitahuan kuning + "Nomor referensi: REF-…" (atau kode RJK-… untuk rujukan) |
| `minta_kontak` | sistem | `Handoff:55-58`, `asisten.php:15` | Pemberitahuan kuning + nomor referensi; formulir kontak muncul di bawah utas |
| `kontak_tersimpan` | sistem | `ChatController:199-202` | "Terima kasih. Petugas akan menghubungi Anda melalui kontak tersebut pada hari kerja berikutnya." |
| `menunggu_petugas` | TARA | `Assistant:203-220`, `asisten.php:40-41` | Tanda terima saat menunggu petugas, tidak diulang berturut-turut |
| `status_tiket` | TARA | `TicketLookup:32-47` | "Status tiket {nomor}: {status}." + kartu tiket: nomor, status, "Kategori", "Kawasan", "Batas waktu", "Isi survei kepuasan" (tiket selesai belum disurvei), "Lihat riwayat lengkap" (`widget.tsx:408-443`) |
| (pesan petugas) | `admin` | `AdminController.php:660-663` | Gelembung kiri dengan inisial, "{nama} · Petugas" |
| `konfirmasi_data` | petugas | `ContactCenterController:303-335`, `ChatService:573-583` | Kartu konfirmasi: pengantar, daftar Nama/NIK tersamar/Lokasi/Kategori, tombol "Data sudah benar" dan "Ubah data" (`chat.tsx:1597-1693`) |
| `jawaban_konfirmasi` | warga | `ChatService:586-606` | "Data sudah benar." atau "Data perlu diubah: {koreksi}" |
| `tiket_terbit` | sistem | `AdminController.php:450-453` | "Tiket {nomor} telah diterbitkan untuk laporan Anda. Perkembangannya dapat dipantau di halaman Lacak Tiket." |
| `rujukan` | TARA atau sistem | `ReplyComposer:200-229`, `ContactCenterController:124-135` | Kartu portal: nama, kegunaan, domain, "Rujukan RJK-… · pendamping {nama}", tombol "Buka pengantar & langkahnya" (`widget.tsx:605-642`) |
| `minta_bukti` | sistem | `ReferralService:175-211` (±20 jam setelah dirujuk) | "Apakah aduan Anda di {portal} sudah terkirim? Balas pesan ini dengan … yang Anda terima. …" + kartu portal |
| `aktivasi` | sistem | `StaffRegistrationService:212-250` | Teks + tombol "Buat kata sandi" (atau "Buat kata sandi baru"), atau "Tautan ini sudah tidak berlaku. Minta tautan baru ke petugas." (`widget.tsx:534-545`) |
| `ditutup` | sistem | `ContactCenterController:72-87` | Teks penutupan (hasil "lapor", "wbs", "terjawab_petugas") |
| `diakhiri` | sistem | `ChatService:228-234` | "Anda mengakhiri percakapan. Riwayatnya tetap tersimpan; tulis pesan baru kapan saja untuk melanjutkan." |
| `nilai_layanan` | sistem | `ChatService:167-175`, `app/Support/ChatSatisfaction.php:19-22` | Kartu "Seberapa puas Anda dengan layanan chat ini?" dengan pilihan "Tidak puas", "Kurang puas", "Puas", "Sangat puas"; setelah dijawab "Terima kasih. Penilaian Anda: …" (`widget.tsx:564-599`) |
| `survei` | sistem | `ChatService:197-210`, dipanggil `TicketService.php:163-166` saat tiket Selesai | "Pengaduan {nomor} sudah selesai ditangani. Mohon isi survei kepuasan singkat (kurang dari 3 menit) …" + tombol "Isi survei kepuasan" (`widget.tsx:546-553`) |

Indikator mengetik (`chat.tsx:757`, `chat.tsx:1695-1716`) berganti label: "TARA sedang mengetik…", setelah 3 detik "TARA sedang mencari di sumber resmi…", setelah 15 detik "TARA masih menyiapkan jawaban, mohon tunggu sebentar…" (`widget.tsx:282-286`).

### 1.6 Aturan server yang memengaruhi tur

| Aturan | Nilai | Sumber |
|---|---|---|
| Panjang pesan | maks. 2000 karakter, tidak boleh kosong | `ChatController:115-116`, `chat.tsx:934` |
| Lampiran | JPG, PNG, WEBP, PDF; maks. 5 MB; keterangan opsional maks. 1000 karakter; foto di-encode ulang (EXIF dibuang, sisi terpanjang maks. 2000 px) | `ChatController:249-281`, `app/Services/ChatAttachmentService.php:8-28`, cek klien `chat.tsx:78-79`, `chat.tsx:354-368` |
| Limiter pesan | 20/menit per sesi, 60/menit per IP | `AppServiceProvider.php:55-58` |
| Limiter lampiran | 6/menit dan 30/jam per IP | `AppServiceProvider.php:71-74` |
| Limiter baca (polling) | 30/menit per sesi | `AppServiceProvider.php:60-63`; polling 5 detik (`chat.tsx:84`), dirapatkan 1,5 detik lalu 4 detik saat TARA menyiapkan jawaban (`widget.tsx:32-68`) |
| Jam layanan petugas | Default Senin–Jumat 08.00–16.00 WIB, label dari `AI_SERVICE_LABEL` | `config/services.php:85-91`, `app/Modules/ContactCenter/ServiceHours.php` |
| AI aktif | `AI_ENABLED`; jawaban lewat antrean `ai` bila `AI_ASYNC` | `config/services.php:52`, `config/services.php:72`, `ChatController:140-149` |
| Petugas dianggap aktif | Membalas dalam 30 menit terakhir; selama itu TARA diam | `Assistant:30`, `Assistant:188-195`, `widget.tsx:226-229` |
| Nomor referensi | `REF-yymmdd-XXXX`, dibuat saat diteruskan | `Handoff:75-86` |
| Kode rujukan | `RJK-yymmdd-XXXX`, token halaman 48 karakter | `ReferralService:406-417`, `ReferralPublicController:117-122` |
| Lanjutkan di perangkat lain | Butuh REF + kontak yang tersimpan; 6 kali gagal per IP per jam | `ChatController:389-429` |
| Tautan aktivasi | Berlaku 72 jam, sekali pakai | `StaffRegistrationService:32`, `StaffRegistrationService:215` |
| Batas tindak lanjut rujukan | 2 hari kerja; pengingat warga ±20 jam | `ReferralService:34`, `ReferralService:175-181` |

### 1.7 Halaman `/rujukan/{token}`

Dibuka dari tombol "Buka pengantar & langkahnya" di kartu portal chat. Tanpa login; tidak diindeks (`X-Robots-Tag`, `ReferralPublicController:61-65`, `rujukan.tsx:79-81`).

Urutan isi (`rujukan.tsx:69-199`):

1. Kepala halaman: eyebrow "Rujukan RJK-… · dari Contact Center", judul "Anda akan diarahkan ke {portal}" (atau "Aduan Anda sudah tercatat" bila berhasil), subjudul kegunaan portal.
2. Pesan flash dari server (`rujukan.tsx:84`).
3. Peringatan keamanan: "Portal resmi {pengelola} di {domain}. Periksa alamat ini di peramban sebelum mengisi data pribadi." (`rujukan.tsx:86-92`).
4. Bila status `berhasil`: kartu selesai "{label bukti} Anda di {portal}: {kode}" + "Buka {portal}" (`rujukan.tsx:391-411`). Bila `gagal`: "Rujukan ini sudah ditutup petugas. Bila masih membutuhkan bantuan, mulai chat baru di Contact Center." (`rujukan.tsx:96-99`).
5. Selain itu:
   - Tahapan "1. Siapkan", "2. Isi di portal", "3. Masukkan bukti di sini" (`rujukan.tsx:202-243`). Sebelum portal dibuka langkah 1 aktif; setelah dibuka langsung langkah 3.
   - Bila portal tidak dapat diakses: "{portal} sedang tidak dapat diakses. Coba beberapa saat lagi, atau beri tahu kami di bagian "Mengalami kendala?"." (`rujukan.tsx:104-112`).
   - Bila status `butuh_bantuan`: "Kendala Anda sudah diterima. Petugas pendamping akan menghubungi Anda (dan membalas di chat Contact Center)." (`rujukan.tsx:114-123`).
   - Kartu "Siapkan dulu" dan "Langkah di {portal}" (`rujukan.tsx:125-157`).
   - Kartu "Ringkasan aduan Anda" + tombol "Salin"/"Tersalin" + "Tempel ke kolom isi pengaduan di portal tujuan, lalu lengkapi bila perlu." (`rujukan.tsx:245-276`).
   - Pendamping: "{nama}, petugas Contact Center, mendampingi Anda sampai aduan tercatat." + tombol utama ke portal (label `action_label` atau "Lanjut ke {portal}", tab baru). Klik mencatat `POST /rujukan/{token}/buka` (status `dirujuk` menjadi `dibuka`, `ReferralService:82-90`) (`rujukan.tsx:57-66`, `rujukan.tsx:161-185`).
   - Formulir bukti "Sudah mengirim aduan di {portal}?" dengan kolom label bukti (default "Nomor bukti"), tombol "Simpan bukti" aktif setelah 3 karakter (`rujukan.tsx:278-323`). Server: 3–100 karakter, huruf/angka/`-`/`/`/`.`/spasi/`#` (`ReferralPublicController:78-92`); sukses "Terima kasih. Aduan Anda tercatat dan petugas pendamping sudah diberi tahu."
   - "Mengalami kendala?" / "Minta bantuan petugas" membuka formulir "Ceritakan kendalanya" (min. 5, maks. 1000 karakter) dan, bila rujukan belum punya kontak, "Nomor WhatsApp atau surel (agar petugas dapat menghubungi)"; tombol "Kirim ke petugas" (`rujukan.tsx:325-389`, `ReferralPublicController:95-110`). Sukses "Kendala Anda sudah kami terima. Petugas pendamping akan menghubungi Anda."
6. "Kontak {portal}: …" bila ada (`rujukan.tsx:192-196`).

Bukti juga bisa dikirim langsung di chat: pesan pendek yang berisi kode (mis. "kodenya ABC123") ditangkap `captureFromChat` sebelum TARA menjawab (`ChatController:140-142`, `ReferralService:130-167`).

---

## 2. Mode latihan untuk halaman publik ini

Aturan umum: latihan di halaman publik **tidak membuat data**. Untuk Chat TARA dan rujukan, latihan dijalankan sebagai **utas latihan** di sisi peramban: pesan contoh disusun dari data contoh statis, diberi pita "Latihan" di atas utas dan label "Latihan" di setiap kartu, dan semua aksi yang biasanya memanggil server disimulasikan. Rancangan teknis umumnya ada di `09-arsitektur-teknis.md`; bagian ini merinci syarat khusus halaman ini.

Syarat tampilan dan perilaku utas latihan:

- Utas asli tidak dihapus atau diubah. Selama latihan, utas asli disembunyikan dan diganti utas latihan; keluar dari latihan mengembalikan utas asli.
- Kolom pesan, chip, dan kartu tetap bisa diklik, tetapi `send`, `upload`, `startWithName`, `requestStaff`, `answerCard`, `satisfy`, `rate`, `endChat`, dan `ResumeForm.submit` (`chat.tsx:245-500`, `chat.tsx:1917-1932`) diarahkan ke simulator. Balasan contoh muncul setelah indikator mengetik 1–2 detik.
- Polling `/chat/pesan` untuk percakapan asli tetap berjalan di latar (agar balasan petugas asli tidak terlewat), tetapi hasilnya tidak ditampilkan di utas latihan. Bila `belum_dibaca` naik, tampilkan pita "Ada balasan baru di percakapan Anda" dengan tombol "Keluar dari latihan".
- Jawaban TARA di latihan adalah teks contoh, bukan panggilan model. Judul sumber diawali "Contoh:" dan tanpa URL, agar tidak terbaca sebagai ketentuan resmi.
- Nomor contoh memakai awalan yang tidak mungkin ada: `REF-LATIHAN-01`, `TKT-LATIHAN-01`, `RJK-LATIHAN-01`.
- reCAPTCHA tidak dipanggil. `sessionStorage` kunci `sigap-chat-pending` tidak dibaca dan tidak dihapus oleh latihan.
- Tautan yang membawa keluar halaman (Lacak, survei, portal luar, "Sudah punya akun? Masuk", kanal pengaduan lain) dinonaktifkan selama latihan dan diganti popover penjelasan.
- Status tur untuk tamu disimpan di `localStorage` (mis. kunci `cc-tur:{kode}`), untuk warga login mengikuti `09-arsitektur-teknis.md`.

Langkah berisiko dan penanganannya:

| Aksi di layar | Endpoint asli | Efek nyata bila dijalankan | Penanganan saat latihan |
|---|---|---|---|
| "Mulai chat" / "Lanjutkan" di kartu kenalan | `POST /chat/mulai` | Membuat percakapan, token sesi, cookie 30 hari, memakai kuota `chat-mulai` dan reCAPTCHA (`ChatController:87-110`) | Formulir diisi contoh ("Budi Santoso", "Sulawesi Tengah", "UPT Mahalona SP3"); tombol menyimpan ke state latihan saja |
| Kirim pesan / chip topik / balasan cepat | `POST /chat/pesan` | Pesan tersimpan, memanggil AI berbayar atau antrean `ai`, menandai belum-dibaca petugas, menangkap kode bukti rujukan (`ChatController:113-160`) | Pesan tampil lokal, balasan dari naskah latihan |
| "Bicara dengan petugas" / "Tanyakan ke petugas" | `POST /chat/petugas` | Percakapan pindah ke petugas, REF dibuat, lencana Kotak Masuk petugas naik (`Handoff:29-63`) | Tampilkan pemberitahuan `diteruskan` contoh dengan `REF-LATIHAN-01`; tidak ada notifikasi |
| "Simpan" di formulir kontak | `POST /chat/kontak` | Kontak tersimpan, petugas diberi tahu (`ChatController:180-209`) | Validasi format dijalankan di klien (pola sama dengan `ChatController:183-189`), hasil hanya lokal; sarankan memakai contoh "081200000000" |
| Lampirkan foto/PDF | `POST /chat/lampiran` | Berkas tersimpan di disk privat (`ChatAttachmentService`) | Pemilih berkas boleh dibuka; berkas hanya dipratinjau dengan `URL.createObjectURL`, tidak diunggah. Alternatif: tombol "Pakai foto contoh" |
| "Data sudah benar" / "Ubah data" | `POST /chat/konfirmasi/{id}` | Mengubah kartu, mengisi `data_verified_at`, bisa membuka ulang percakapan (`ChatController:293-315`) | Kartu contoh berubah status secara lokal |
| "Ya"/"Tidak" pada "Membantu?" | `POST /chat/pesan/{id}/nilai` | Menambah `helpful_count`/`unhelpful_count` artikel Basis Pengetahuan (`Assistant:173-186`) | Hanya lokal; statistik artikel tidak berubah |
| Pilihan di kartu kepuasan | `POST /chat/kepuasan/{id}` | Mengisi `csat`, masuk rekap kepuasan chat (`ChatService:178-191`, `ChatSatisfaction::summary`) | Hanya lokal |
| "Akhiri chat" | `POST /chat/akhiri` | Menutup percakapan dengan hasil (`terjawab_ai`/`diakhiri_warga`/`tiket`) yang masuk statistik, mengirim kartu kepuasan (`ChatController:352-368`) | Utas latihan menampilkan pesan `diakhiri` contoh dan kartu kepuasan contoh |
| "Transkrip" / "Unduh transkrip" | `GET /chat/transkrip` | Mengunduh transkrip percakapan asli | Unduh berkas teks dari utas latihan (dibangun di klien, nama "transkrip-latihan.txt"), atau cukup popover penjelasan |
| "Lanjutkan" di "Lanjutkan chat dari HP lain" | `POST /chat/lanjutkan` | Mengganti token sesi dan cookie, menghitung percobaan gagal per IP (`ChatController:389-429`) | Formulir diisi `REF-LATIHAN-01` dan "081200000000"; tombol menjalankan pencocokan lokal |
| "Buat kata sandi" di kartu aktivasi | `GET/POST /aktivasi/{token}` | Membuat kata sandi, login, menggabungkan percakapan (`StaffRegistrationService:145-185`) | Tombol dinonaktifkan; popover menjelaskan halaman "Buat Kata Sandi" dengan tangkapan contoh. Jangan pernah meminta warga mengetik kata sandi sungguhan saat latihan |
| "Buka pengantar & langkahnya" | `GET /rujukan/{token}` | Membuka halaman rujukan asli | Membuka halaman rujukan latihan (komponen yang sama dengan props contoh, lihat L-CHAT-07) |
| Tombol portal di halaman rujukan | `POST /rujukan/{token}/buka` + tab portal luar | Status rujukan berubah ke "Portal dibuka", dicatat di riwayat rujukan | Tidak membuka portal, tidak memanggil server; tahapan berpindah secara lokal |
| "Simpan bukti" | `POST /rujukan/{token}/berhasil` | Rujukan selesai, pesan ke chat warga, notifikasi ke pendamping (`ReferralService:97-121`) | Tombol kirim dinonaktifkan; kartu "berhasil" contoh ditampilkan setelah pengguna mengetik kode contoh |
| "Kirim ke petugas" | `POST /rujukan/{token}/bantuan` | Status "Butuh bantuan", percakapan dialihkan ke pendamping, notifikasi (`ReferralService:218-255`) | Tombol kirim dinonaktifkan; pita `butuh_bantuan` contoh ditampilkan |

---

## 3. Tur sambutan

### S-CHAT-01 · Kenalan dengan Chat TARA

- **Untuk:** tamu (belum login) dan warga login. Tidak ada kunci fitur.
- **Halaman:** /chat
- **Muncul:** otomatis sekali pada kunjungan pertama ke `/chat`, setelah utas selesai dimuat (`loaded`, `chat.tsx:203-207`). Pengecualian:
  - Bila ada pertanyaan tertahan dari Beranda (`pending`), tur tidak dimulai otomatis supaya warga tidak menunggu. Tampilkan T-CHAT-01 saja, lalu tawarkan S-CHAT-01 lewat chip kecil "Lihat panduan chat" setelah jawaban pertama tiba.
  - Bila percakapan sudah punya pesan (warga lama), tur hanya ditawarkan, tidak otomatis.
  - Bila percakapan sedang dipegang petugas (ada `panel.petugas` dan belum ditutup), tunda sampai percakapan ditutup.
- **Tujuan:** warga tahu di mana menulis, siapa yang menjawab, dan di mana nomor tiket akan muncul.
- **Butuh data:** tidak ada. Langkah 2 hanya muncul bila kartu kenalan tampil; langkah 6 di ponsel hanya bila strip tiket ada.

Desktop (lebar 1024 px ke atas):

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `chat.percakapan` (chat.tsx:571) | Ruang chat Anda | Tanya, lapor, atau cek status tiket di sini. TARA menjawab lebih dulu, petugas menyusul bila perlu tindakan. | Klik "Lanjut" |
| 2 | `chat.kenalan` (chat.tsx:1807) | Isi data singkat | Nama dan provinsi asal wajib diisi sebelum chat dimulai. Jangan tulis NIK atau alamat lengkap di sini. | Klik "Lanjut" (tidak memaksa mengisi) |
| 3 | `chat.status-layanan` (chat.tsx:1058) | Status layanan | TARA menjawab kapan saja. Petugas membalas pada jam layanan; di luar jam itu Anda bisa meninggalkan nomor WhatsApp. | Klik "Lanjut" |
| 4 | `chat.topik` (chat.tsx:1072) | Mulai dari topik | Pilih topik untuk mengirim pertanyaan siap pakai, atau tulis sendiri di kolom pesan. | Klik "Lanjut" |
| 5 | `chat.kolom-pesan` (chat.tsx:893) | Tulis pesan | Ketik pertanyaan lalu tekan "Kirim". Ikon klip untuk melampirkan foto atau PDF, maksimal 5 MB. | Klik "Lanjut" |
| 6 | `chat.panel-tiket` (chat.tsx:966) | Tiket dari percakapan ini | Bila urusan Anda ditindaklanjuti, nomor referensi, petugas, dan langkah penanganan tampil di sini. | Klik "Lanjut" |
| 7 | `chat.aksi` (chat.tsx:642) | Simpan atau akhiri | "Transkrip" mengunduh isi chat. "Akhiri" menutup sesi; riwayat tetap tersimpan. | Klik "Selesai" |

Ponsel/tablet (di bawah 1024 px):

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `chat.percakapan` (chat.tsx:571) | Ruang chat Anda | Tanya, lapor, atau cek status tiket di sini. TARA menjawab lebih dulu, petugas menyusul bila perlu tindakan. | Klik "Lanjut" |
| 2 | `chat.kenalan` (chat.tsx:1807) | Isi data singkat | Nama dan provinsi asal wajib diisi sebelum chat dimulai. Jangan tulis NIK atau alamat lengkap di sini. | Klik "Lanjut" |
| 3 | `chat.status-atas` (chat.tsx:1136) | Siapa yang menjawab | Baris ini menunjukkan apakah TARA atau petugas yang sedang melayani Anda. | Klik "Lanjut" |
| 4 | `chat.balasan-cepat` (chat.tsx:798) atau `chat.topik-sapaan` (chat.tsx:670) | Pilihan cepat | Ketuk pilihan ini untuk mengirim pertanyaan siap pakai, termasuk "Bicara dengan petugas". | Klik "Lanjut" |
| 5 | `chat.kolom-pesan` (chat.tsx:893) | Tulis pesan | Ketik pertanyaan lalu ketuk tombol kirim. Ikon klip dan kamera untuk mengirim foto atau PDF. | Klik "Lanjut" |
| 6 | `chat.aksesibilitas` (chat.tsx:1140) | Atur tampilan | Ketuk ikon ini untuk memperbesar huruf, kontras tinggi, atau mode gelap. | Klik "Lanjut" |
| 7 | `chat.menu-lainnya` (chat.tsx:1148) | Menu lainnya | Unduh transkrip, akhiri chat, atau lanjutkan chat dari HP lain ada di menu ini. | Klik "Selesai" |

- **Varian:**
  - Warga login: langkah 2 memakai teks "Pilih provinsi asal Anda agar laporan tercatat di wilayah yang tepat." (kartu "Asal daerah", tanpa nama). Langkah 7 ponsel tanpa menyebut "lanjutkan chat dari HP lain" (menu itu hanya untuk tamu, `chat.tsx:600-611`).
  - AI tidak aktif (`layanan.ai_aktif` false): baris "TARA" di status layanan tidak ada (`chat.tsx:1060`). Langkah 1 dan 3 memakai teks "Pesan Anda dibaca dan dibalas petugas pada jam layanan."; langkah 4 ponsel dilewati bila tidak ada chip.
  - Kartu kenalan sudah terisi: langkah 2 dilewati; langkah 4 desktop menyorot `chat.topik`, langkah 4 ponsel menyorot `chat.topik-sapaan` bila utas kosong, atau `chat.balasan-cepat` bila sudah ada percakapan.
  - Ponsel dengan strip tiket: sisipkan langkah `chat.strip-tiket` (chat.tsx:1191) "Nomor tiket Anda" / "Ketuk "Detail" untuk melihat langkah penanganan dan petugas yang menangani." sebelum langkah 6.
  - Penempatan popover di ponsel: di atas elemen (kolom pesan ada di bawah layar); jangan menutup kartu kenalan saat langkah 2.
- **Selesai kalau:** pengguna menekan "Selesai" atau "Lewati". Keduanya dicatat sebagai sudah dilihat; tur bisa diulang dari Pusat Panduan.

---

## 4. Tur fitur

### F-CHAT-01 · Kartu kenalan dan pertanyaan tertahan

- **Untuk:** tamu; warga login (varian).
- **Halaman:** /chat
- **Muncul:** ditawarkan saat kartu kenalan tampil dan pengguna diam lebih dari 20 detik tanpa mengisi, atau dari Pusat Panduan.
- **Tujuan:** warga berhasil mengisi data singkat dan paham pertanyaannya akan terkirim otomatis.
- **Butuh data:** kartu kenalan tampil (`needsIdentity`). Bila sudah terisi, tur dari Pusat Panduan berjalan di utas latihan.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `chat.pertanyaan-tertahan` (chat.tsx:696) | Pertanyaan Anda tersimpan | Pertanyaan dari Beranda belum terkirim. TARA mengirimnya otomatis setelah Anda mengisi data. | Klik "Lanjut" (langkah dilewati bila tidak ada pertanyaan tertahan) |
| 2 | `chat.kenalan-nama` (chat.tsx:1821) | Nama lengkap | Tulis nama Anda, minimal 2 huruf. Angka dan simbol selain titik, koma, apostrof, dan tanda hubung tidak diterima. | Kolom nama valid |
| 3 | `chat.kenalan-provinsi` (chat.tsx:1843) | Provinsi asal | Pilih provinsi asal laporan atau pertanyaan Anda. Data ini dipakai untuk meneruskan ke wilayah yang tepat. | Provinsi dipilih |
| 4 | `chat.kenalan-lokasi` (chat.tsx:1869) | Lokasi (opsional) | Bila ada, tulis kabupaten, kawasan, atau desa, misalnya "Kab. Merauke, SP 1 Kurik". | Klik "Lanjut" |
| 5 | `chat.kenalan-kirim` (chat.tsx:1893) | Mulai chat | Tekan "Mulai chat". Setelah itu kolom pesan aktif dan pertanyaan tertahan langsung terkirim. | Pengguna menekan "Mulai chat" dan identitas tersimpan |
| 6 | `chat.kenalan-pilihan` (chat.tsx:717) | Sudah pernah chat? | Punya akun, tekan "Sudah punya akun? Masuk". Pernah chat dari HP lain, tekan "Pernah chat dari HP lain?". | Klik "Selesai" |

- **Varian:**
  - Warga login: langkah 2 dilewati; langkah 5 menyebut tombol "Lanjutkan"; langkah 6 dilewati.
  - Gagal reCAPTCHA atau limiter (`chat.tsx:331-342`): popover tambahan di `chat.kenalan-info` (chat.tsx:1882) "Data belum tersimpan. Baca pesan merah di atas tombol, lalu coba lagi."
  - Dari Pusat Panduan: berjalan di utas latihan, tombol "Mulai chat" tidak memanggil server.
- **Selesai kalau:** identitas tersimpan (nyata) atau langkah 6 ditutup (latihan).

### F-CHAT-02 · Membaca jawaban TARA

- **Untuk:** tamu dan warga login; hanya bila AI aktif.
- **Halaman:** /chat
- **Muncul:** ditawarkan sekali saat jawaban TARA pertama dengan `jenis = jawaban` dan sumber muncul; atau Pusat Panduan.
- **Tujuan:** warga tahu jawaban TARA bersumber resmi, cara memeriksa sumber, dan cara memberi nilai.
- **Butuh data:** pesan TARA berjenis `jawaban` dengan `sumber` tidak kosong. Bila tidak ada, jalankan di utas latihan dengan jawaban contoh.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `chat.jawaban` (chat.tsx:1543, gelembung jawaban terbaru) | Jawaban TARA | TARA hanya menjawab dari sumber resmi Kementerian. Angka [1], [2] di jawaban menunjuk ke daftar sumber di bawahnya. | Klik "Lanjut" |
| 2 | `chat.sumber` (widget.tsx:322) | Sumber resmi | Klik judul sumber untuk membukanya di tab baru. | Klik "Lanjut" |
| 3 | `chat.lihat-kutipan` (widget.tsx:328) | Cocokkan dengan kutipan | Tekan "Lihat kutipan" untuk membaca potongan teks asli sumbernya. | Pengguna menekan "Lihat kutipan" atau klik "Lanjut" (langkah dilewati bila tidak ada kutipan) |
| 4 | `chat.membantu` (widget.tsx:478) | Beri penilaian | Tekan "Ya" atau "Tidak". Penilaian membantu petugas memperbaiki artikel. | Pengguna menekan "Ya" atau "Tidak" |
| 5 | `chat.disclaimer` (chat.tsx:960) | Keputusan resmi | TARA bisa keliru. Keputusan resmi selalu disampaikan petugas melalui tiket. | Klik "Selesai" |

- **Varian:**
  - Jawaban dengan `beda_sumber`: sisipkan langkah `chat.beda-sumber` (widget.tsx:448) "Sumber berbeda" / "Sumber resmi menyebut ketentuan berbeda. Pastikan ke petugas atau dinas transmigrasi kabupaten/kota."
  - Jawaban dengan `kebijakan`: sisipkan langkah `chat.kebijakan` (widget.tsx:457) "Pertanyaan kebijakan" / "Untuk pernyataan resmi atau data kinerja, ajukan permohonan informasi ke PPID."
  - Ponsel di bawah 640 px: langkah 5 menyorot gelembung jawaban (catatan disclaimer tersembunyi di ponsel, lihat Temuan).
- **Selesai kalau:** langkah 5 ditutup.

### F-CHAT-03 · Minta petugas dan menunggu balasan

- **Untuk:** tamu dan warga login; AI aktif.
- **Halaman:** /chat
- **Muncul:** ditawarkan saat pemberitahuan `diteruskan` atau `minta_kontak` pertama kali muncul; atau Pusat Panduan.
- **Tujuan:** warga tahu cara memanggil petugas, arti nomor referensi, dan bahwa TARA tetap bisa ditanya sambil menunggu.
- **Butuh data:** percakapan dengan AI (untuk langkah 1) atau yang baru diteruskan.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `chat.balasan-cepat` (chat.tsx:798) | Bicara dengan petugas | Tekan "Bicara dengan petugas" bila Anda ingin dilayani langsung oleh petugas. | Pengguna menekan "Bicara dengan petugas" atau klik "Lanjut" |
| 2 | `chat.tanya-petugas` (widget.tsx:504) | Bila TARA belum tahu | Bila TARA tidak menemukan jawabannya, tekan "Tanyakan ke petugas". Pertanyaan Anda diteruskan beserta ringkasannya. | Klik "Lanjut" (dilewati bila tombol tidak ada) |
| 3 | `chat.pemberitahuan` (chat.tsx:1498, pemberitahuan `diteruskan` terbaru) | Nomor referensi | Simpan nomor REF ini. Nomor ini dipakai petugas dan untuk melanjutkan chat dari HP lain. | Klik "Lanjut" |
| 4 | `chat.status-atas` (chat.tsx:1136) atau `chat.kepala` (chat.tsx:627) | Menunggu petugas | Petugas akan membalas di percakapan ini. Sambil menunggu, TARA tetap bisa menjawab pertanyaan umum. | Klik "Lanjut" |
| 5 | `chat.panel-tiket` (chat.tsx:966) atau `chat.strip-tiket` (chat.tsx:1191) | Pantau di sini | Langkah "Diteruskan ke petugas" sudah tercentang. Nama petugas muncul di sini saat percakapan diambil. | Klik "Selesai" |

- **Varian:**
  - Di luar jam layanan: setelah langkah 3 lanjutkan ke F-CHAT-03b (formulir kontak), yaitu langkah `chat.form-kontak` (chat.tsx:760) "Tinggalkan kontak" / "Isi nomor WhatsApp (08…) atau surel, lalu tekan "Simpan". Petugas menghubungi pada hari kerja berikutnya."
  - Petugas sudah membalas: langkah 4 diganti "Petugas sudah terhubung" / "Judul berubah menjadi TARA & {nama petugas}. Pilihan cepat kini "Kapan selesai?", "Kirim dokumen", dan "Terima kasih"."
  - AI tidak aktif: tur ini tidak ditawarkan (tidak ada tombol petugas; semua pesan langsung ke petugas).
- **Selesai kalau:** langkah terakhir ditutup.

### F-CHAT-04 · Mengirim foto atau dokumen

- **Untuk:** tamu dan warga login yang sudah mengisi kartu kenalan.
- **Halaman:** /chat
- **Muncul:** ditawarkan saat pengguna pertama kali menekan ikon klip atau kamera; atau Pusat Panduan.
- **Tujuan:** warga mengirim lampiran yang sesuai aturan dan tahu TARA tidak membaca isinya.
- **Butuh data:** kartu kenalan sudah terisi (tombol klip baru muncul setelah itu, `chat.tsx:900-922`).

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `chat.lampiran` (chat.tsx:902) | Lampirkan berkas | Kirim foto JPG, PNG, WEBP, atau dokumen PDF, maksimal 5 MB per berkas. | Pengguna memilih berkas atau klik "Lanjut" |
| 2 | `chat.kamera` (chat.tsx:912) | Ambil foto langsung | Di HP, ikon kamera membuka kamera untuk memotret bukti di lokasi. | Klik "Lanjut" (hanya ponsel) |
| 3 | `chat.pratinjau-lampiran` (chat.tsx:853) | Periksa sebelum kirim | Tambahkan keterangan di kolom pesan bila perlu, lalu tekan "Kirim". Tekan silang untuk membatalkan. | Pengguna menekan "Kirim" atau membatalkan |
| 4 | `chat.pemberitahuan` (pesan `lampiran_ai` terbaru) | TARA tidak membaca lampiran | Bila ingin lampiran diperiksa, tekan "Bicara dengan petugas". | Klik "Selesai" |

- **Varian:** saat petugas menangani, langkah 4 dilewati (pemberitahuan `lampiran_ai` hanya dikirim bila masih dengan AI, `ChatService:554`). Galat klien: "Hanya foto (JPG, PNG, WEBP) atau PDF yang bisa dikirim." / "Ukuran file maksimal 5 MB." (`chat.tsx:356-362`). Latihan: berkas tidak diunggah.
- **Selesai kalau:** lampiran terkirim (nyata) atau langkah terakhir ditutup.

### F-CHAT-05 · Panel tiket dan langkah penanganan

- **Untuk:** tamu dan warga login yang percakapannya sudah diteruskan, punya kartu konfirmasi, atau punya tiket.
- **Halaman:** /chat
- **Muncul:** ditawarkan saat tiket pertama kali terbit (pesan `tiket_terbit`); atau Pusat Panduan (utas latihan bila belum ada tiket).
- **Tujuan:** warga paham arti setiap langkah dan tahu cara melacak tiket.
- **Butuh data:** `panel.tiket` terisi. Bila kosong, panel menampilkan "Belum ada tiket" (`chat.tsx:1220-1232`), dan tur memakai data latihan.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `chat.panel-nomor` (chat.tsx:1286) | Nomor tiket | Ini nomor tiket laporan Anda. Tekan ikon salin untuk menyimpannya. | Klik "Lanjut" |
| 2 | `chat.panel-langkah` (chat.tsx:1320) | Langkah penanganan | Centang hijau berarti selesai, lingkaran emas berarti tahap yang sedang berjalan. | Klik "Lanjut" |
| 3 | `chat.panel-petugas` (chat.tsx:1369) | Petugas penanggung jawab | Nama dan unit petugas yang menangani laporan Anda. | Klik "Lanjut" (dilewati bila belum ada) |
| 4 | `chat.panel-kontak` (chat.tsx:1381) | Kontak Anda | Petugas bisa menghubungi Anda lewat kontak ini walau halaman chat ditutup. | Klik "Lanjut" (dilewati bila tidak ada kontak) |
| 5 | `chat.panel-lacak` (chat.tsx:1388) | Lacak tiket | Tekan "Buka halaman lacak tiket" untuk melihat riwayat lengkap kapan saja. | Klik "Selesai" |

- **Varian:**
  - Ponsel: tambahkan langkah awal `chat.strip-tiket` (chat.tsx:1191) "Ketuk "Detail" untuk membuka rincian tiket." dengan "Lanjut saat" = pengguna mengetuk "Detail"; langkah 1–5 berjalan di dalam lembar `chat.lembar-tiket` (chat.tsx:982).
  - Ada kartu konfirmasi: langkah 2 menambah kalimat "Data diverifikasi menunggu jawaban Anda di kartu konfirmasi."
  - Tiket ditolak: sorot lencana "Ditolak" (chat.tsx:1311) dengan teks "Laporan ini ditolak. Baca pesan petugas di chat atau halaman lacak untuk alasannya."
- **Selesai kalau:** langkah 5 ditutup.

### F-CHAT-06 · Transkrip, akhiri chat, dan penilaian

- **Untuk:** tamu dan warga login dengan percakapan yang sudah punya pesan.
- **Halaman:** /chat
- **Muncul:** Pusat Panduan; tips T-CHAT-10 menautkan ke tur ini.
- **Tujuan:** warga tahu cara menyimpan isi chat, mengakhiri sesi, dan memberi penilaian.
- **Butuh data:** `hasConversation` (tombol nonaktif bila belum ada pesan, `chat.tsx:503`, `chat.tsx:535-546`).

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `chat.transkrip` (chat.tsx:533) | Unduh transkrip | Tekan "Transkrip" untuk menyimpan isi percakapan sebagai berkas teks. | Klik "Lanjut" |
| 2 | `chat.akhiri` (chat.tsx:543) | Akhiri percakapan | Tekan "Akhiri" bila urusan Anda sudah selesai. | Pengguna menekan "Akhiri" |
| 3 | `chat.konfirmasi-akhiri` (chat.tsx:777) | Pastikan dulu | Riwayat tetap tersimpan. Tekan "Akhiri chat" untuk menutup, atau "Batal". | Pengguna menekan "Akhiri chat" atau "Batal" |
| 4 | `chat.kepuasan` (widget.tsx:576) | Nilai layanan chat | Pilih salah satu jawaban. Pertanyaan ini hanya sekali per sesi. | Pengguna memilih nilai |
| 5 | `chat.kolom-pesan` (chat.tsx:893) | Lanjut kapan saja | Tulis pesan baru untuk membuka percakapan lagi. | Klik "Selesai" |

- **Varian:**
  - Ponsel: langkah 1 dan 2 menyorot `chat.menu-lainnya` (chat.tsx:1148) lalu `chat.menu-transkrip` (chat.tsx:580) dan `chat.menu-akhiri` (chat.tsx:589).
  - Percakapan bertiket: kartu kepuasan tidak muncul (`ChatController:361`); langkah 4 diganti "Survei untuk tiket" / "Karena laporan Anda jadi tiket, survei kepuasan dikirim di chat ini saat tiket selesai."
  - Latihan: tombol "Transkrip" mengunduh transkrip latihan; "Akhiri chat" dan kartu kepuasan hanya lokal.
- **Selesai kalau:** langkah 5 ditutup.

### F-CHAT-07 · Lanjutkan chat dari HP lain

- **Untuk:** tamu saja (menu disembunyikan untuk warga login, `chat.tsx:600`, server menolak `ChatController:391-393`).
- **Halaman:** /chat
- **Muncul:** Pusat Panduan; ditawarkan saat tamu menekan "Pernah chat dari HP lain?" pertama kali.
- **Tujuan:** tamu bisa membuka percakapan lamanya di perangkat baru.
- **Butuh data:** di perangkat lama, percakapan sudah punya REF dan kontak tersimpan. Lihat L-CHAT-06.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `chat.kenalan-pilihan` (chat.tsx:717) atau `chat.menu-lanjutkan` (chat.tsx:601) | Pernah chat sebelumnya | Tekan "Pernah chat dari HP lain?" untuk membuka percakapan lama Anda. | Pengguna membuka formulir |
| 2 | `chat.lanjutkan-ref` (chat.tsx:1948) | Nomor referensi | Masukkan nomor REF yang tertera di chat sebelumnya, misalnya REF-261025-NMAJ. | Kolom terisi |
| 3 | `chat.lanjutkan-kontak` (chat.tsx:1959) | Kontak yang sama | Masukkan nomor WhatsApp atau surel yang dulu Anda tinggalkan di chat. | Kolom terisi |
| 4 | `chat.lanjutkan-kirim` (chat.tsx:1981) | Cocokkan | Tekan "Lanjutkan". Bila cocok, riwayat chat lama langsung tampil. | Pengguna menekan "Lanjutkan" |

- **Varian:** desktop dengan identitas sudah terisi tidak punya pintu masuk ke formulir ini (lihat Temuan); tur dari Pusat Panduan menampilkan formulir di utas latihan.
- **Selesai kalau:** pencocokan berhasil, atau langkah 4 ditutup.

### F-RUJUKAN-01 · Halaman pengantar rujukan

- **Untuk:** tamu dan warga yang membuka `/rujukan/{token}` dari chat.
- **Halaman:** /rujukan/{token}
- **Muncul:** otomatis sekali saat halaman rujukan pertama kali dibuka dan status rujukan `dirujuk`; bisa diulang dari Pusat Panduan (memakai halaman rujukan latihan).
- **Tujuan:** warga tahu urutannya: siapkan, isi di portal, kembali dan masukkan bukti.
- **Butuh data:** rujukan terbuka (`dirujuk`, `dibuka`, `butuh_bantuan`). Untuk `berhasil` dan `gagal` tur tidak ditawarkan.

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `rujukan.keamanan` (rujukan.tsx:86) | Periksa alamat portal | Pastikan alamat di peramban sama dengan domain ini sebelum mengisi data pribadi. | Klik "Lanjut" |
| 2 | `rujukan.tahapan` (rujukan.tsx:102) | Tiga tahap | Siapkan dokumen, isi aduan di portal tujuan, lalu kembali ke sini untuk memasukkan bukti. | Klik "Lanjut" |
| 3 | `rujukan.siapkan` (rujukan.tsx:126) | Siapkan dulu | Siapkan dokumen dalam daftar ini, lalu ikuti langkah di portal tujuan. | Klik "Lanjut" (dilewati bila daftar kosong) |
| 4 | `rujukan.ringkasan` (rujukan.tsx:159) | Ringkasan aduan | Tekan "Salin", lalu tempel di kolom isi pengaduan portal tujuan. | Pengguna menekan "Salin" atau klik "Lanjut" |
| 5 | `rujukan.tombol-portal` (rujukan.tsx:175) | Buka portal | Tombol ini membuka portal di tab baru. Halaman ini tetap terbuka untuk langkah berikutnya. | Klik "Lanjut" |
| 6 | `rujukan.bukti` (rujukan.tsx:287) | Masukkan bukti | Setelah aduan terkirim, masukkan kode yang Anda terima lalu tekan "Simpan bukti". | Klik "Lanjut" |
| 7 | `rujukan.bantuan` (rujukan.tsx:335) | Ada kendala | Tekan "Minta bantuan petugas" bila formulir portal tidak bisa dikirim atau kode tidak diterima. | Klik "Selesai" |

- **Varian:**
  - Portal tidak dapat diakses: langkah 5 diganti sorotan `rujukan.portal-gangguan` (rujukan.tsx:105) "Portal sedang gangguan" / "Coba beberapa saat lagi, atau tekan "Minta bantuan petugas" di bawah."
  - Status `butuh_bantuan`: langkah 2 menyorot `rujukan.status-bantuan` (rujukan.tsx:115) "Kendala Anda sudah diterima. Petugas pendamping akan menghubungi Anda."
  - Ponsel: tahapan tampil bertumpuk; popover diletakkan di bawah elemen.
- **Selesai kalau:** langkah 7 ditutup.

---

## 5. Tips sekali tampil

| Kode | Kondisi pertama kali | Sorot (`data-tour`) | Teks popover |
|---|---|---|---|
| T-CHAT-01 | Masuk `/chat` membawa pertanyaan tertahan dan kartu kenalan tampil | `chat.kenalan` (chat.tsx:1807) | Pertanyaan Anda sudah disimpan. Isi nama dan provinsi, lalu pertanyaan langsung terkirim. |
| T-CHAT-02 | Jawaban pertama dengan "Lihat kutipan" | `chat.lihat-kutipan` (widget.tsx:328) | Tekan "Lihat kutipan" untuk mencocokkan jawaban dengan teks sumber aslinya. |
| T-CHAT-03 | Pesan TARA `tidak_tahu` atau `tidak_jelas` pertama | `chat.tanya-petugas` (widget.tsx:504) | TARA tidak menebak. Tekan "Tanyakan ke petugas" agar petugas yang menjawab. |
| T-CHAT-04 | Pemberitahuan `diteruskan` pertama | `chat.pemberitahuan` (pesan terbaru) | Simpan nomor referensi ini. Petugas akan membalas di percakapan ini. |
| T-CHAT-05 | Formulir kontak di luar jam muncul (`asisten.butuh_kontak`) | `chat.form-kontak` (chat.tsx:760) | Petugas sedang di luar jam layanan. Tinggalkan nomor WhatsApp atau surel agar Anda dihubungi. |
| T-CHAT-06 | Kartu konfirmasi data pertama | `chat.kartu-konfirmasi` (chat.tsx:1615) | Periksa data Anda. Tekan "Data sudah benar", atau "Ubah data" bila ada yang keliru. |
| T-CHAT-07 | Pesan `tiket_terbit` pertama | `chat.panel-tiket` (chat.tsx:966) / `chat.strip-tiket` (chat.tsx:1191) | Tiket Anda sudah terbit. Nomor dan langkah penanganannya ada di sini. |
| T-CHAT-08 | Kartu `aktivasi` pertama | `chat.aktivasi` (widget.tsx:536) | Tekan "Buat kata sandi" untuk mengaktifkan akun. Jangan bagikan tautan ini kepada siapa pun. |
| T-CHAT-09 | Kartu portal dengan rujukan pertama | `chat.kartu-portal` (widget.tsx:607) | Urusan ini ditangani portal lain. Tekan "Buka pengantar & langkahnya" untuk panduan dan tempat bukti. |
| T-CHAT-10 | Kartu kepuasan pertama | `chat.kepuasan` (widget.tsx:576) | Satu pertanyaan singkat tentang layanan chat ini. Pilih jawaban yang paling sesuai. |
| T-CHAT-11 | Pesan `survei` pertama | `chat.pemberitahuan` (pesan `survei`) | Laporan Anda sudah selesai. Tekan "Isi survei kepuasan", hanya kurang dari 3 menit. |
| T-CHAT-12 | Lampiran pertama terkirim saat masih dengan TARA | `chat.pemberitahuan` (pesan `lampiran_ai`) | Lampiran tersimpan, tetapi TARA tidak membaca isinya. Tekan "Bicara dengan petugas" agar diperiksa. |
| T-CHAT-13 | Status pertama kali "Percakapan diakhiri · tulis pesan untuk melanjutkan" | `chat.status-atas` / `chat.kepala` | Percakapan ini sudah ditutup. Tulis pesan baru bila masih ada yang ingin ditanyakan. |
| T-CHAT-14 | Baris kanal lain pertama kali terlihat (desktop dan ponsel) | `chat.kanal-lain` (chat.tsx:815) | Selain chat, Anda juga bisa memakai kanal pengaduan resmi lain di baris ini. |
| T-CHAT-15 | Pesan `minta_bukti` pertama | `chat.pemberitahuan` (pesan `minta_bukti`) | Sudah mengirim aduan di portal? Balas dengan kodenya di sini, atau tulis kendalanya. |
| T-RUJUKAN-01 | Setelah tombol portal ditekan pertama kali | `rujukan.bukti` (rujukan.tsx:287) | Setelah selesai di portal, kembali ke tab ini dan masukkan kode yang Anda terima. |

Catatan: tips tidak tampil selama S-, F-, atau L- sedang berjalan; antre dan tampil setelahnya.

---

## 6. Latihan kasus

Semua latihan di bagian ini berjalan di utas latihan (bagian 2). Tidak ada data yang dibuat, tidak ada AI yang dipanggil, dan tidak ada notifikasi ke petugas. Langkah yang di dunia nyata dilakukan petugas (mengambil percakapan, mengirim kartu konfirmasi, menerbitkan tiket, membuat akun, merujuk) dimainkan oleh naskah latihan dengan jeda singkat dan label "Latihan: petugas contoh".

### L-CHAT-01 · Tanya syarat pendaftaran, dijawab TARA dari sumber resmi

- **Situasi:** Bu Rina dari Sulawesi Tengah membuka Beranda, menekan chip "Cara daftar transmigrasi", lalu ingin tahu dokumen apa saja yang perlu disiapkan.
- **Pemeran:** tamu (belum login). AI aktif.
- **Alur nyata di sistem:**
  1. Chip memanggil `goToChat({ question })`; pertanyaan disimpan di `sessionStorage` lalu pindah ke `/chat` (`beranda.tsx:492`, `transition.ts:92-96`).
  2. Kartu kenalan tampil; pertanyaan terlihat sebagai gelembung "Dikirim setelah Anda mengisi nama" (`chat.tsx:695-710`).
  3. "Mulai chat" memanggil `POST /chat/mulai` dengan reCAPTCHA; percakapan tamu dibuat dengan `handled_by = ai` (`ChatController:100-109`, `ChatService:384-399`).
  4. Pertanyaan tertahan terkirim otomatis (`chat.tsx:284-296`) ke `POST /chat/pesan`. Bila `AI_ASYNC`, `ai_pending_at` diisi dan job `RespondToMessage` dijalankan di antrean `ai`; layar menampilkan indikator mengetik bertahap (`ChatController:143-146`, `widget.tsx:282-310`).
  5. `Assistant::respond` mencari sumber (Basis Pengetahuan dan Sumber Resmi), `Consultation` memanggil model dengan teks yang sudah disamarkan, `ResponsePolicy::decide` memilih `ANSWER`, `ReplyComposer::answer` menyimpan jawaban `jenis = jawaban` dengan daftar sumber bernomor ulang (`Assistant:80-108`, `ReplyComposer:124-192`). `used_count` artikel/sumber bertambah.
  6. Bu Rina menekan "Lihat kutipan", lalu "Ya" pada "Membantu?". `POST /chat/pesan/{id}/nilai` menambah `helpful_count` artikel (hanya artikel, bukan kutipan) (`Assistant:173-186`). Tampilan berubah menjadi "Terima kasih atas penilaian Anda."
  7. Bila jawaban kosong atau tanpa sumber, yang tampil adalah kalimat tetap `tidak_tahu` (lihat L-CHAT-02).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `beranda.chip-tanya` (beranda.tsx:490) | Mulai dari contoh | Tekan "Cara daftar transmigrasi" untuk membawa pertanyaan ini ke chat. | Pengguna menekan chip (latihan: chip contoh di dalam utas latihan) |
| 2 | `chat.pertanyaan-tertahan` (chat.tsx:696) | Pertanyaan tersimpan | Pertanyaan Anda menunggu di sini sampai data singkat diisi. | Klik "Lanjut" |
| 3 | `chat.kenalan` (chat.tsx:1807) | Isi data singkat | Formulir sudah diisi contoh. Tekan "Mulai chat". | Pengguna menekan "Mulai chat" |
| 4 | `chat.mengetik` (chat.tsx:1699) | TARA mencari jawaban | TARA mencari di sumber resmi. Tunggu beberapa detik. | Jawaban contoh muncul |
| 5 | `chat.jawaban` (chat.tsx:1543) | Jawaban bersumber | Angka [1] di jawaban menunjuk ke sumber di bawahnya. | Klik "Lanjut" |
| 6 | `chat.lihat-kutipan` (widget.tsx:328) | Periksa sumbernya | Tekan "Lihat kutipan" untuk membaca teks asli sumbernya. | Pengguna menekan "Lihat kutipan" |
| 7 | `chat.membantu` (widget.tsx:478) | Beri nilai | Tekan "Ya" bila jawaban ini membantu, "Tidak" bila belum. | Pengguna menekan "Ya" atau "Tidak" |
| 8 | `chat.balasan-cepat` (chat.tsx:798) | Masih ada pertanyaan | Tulis pertanyaan lanjutan, atau tekan "Bicara dengan petugas" bila perlu dibantu langsung. | Klik "Selesai" |

- **Data latihan:** identitas contoh "Budi Santoso", "Sulawesi Tengah", "UPT Mahalona SP3"; jawaban contoh tiga butir dengan penanda [1] dan [2]; dua sumber "Contoh: Persyaratan calon transmigran" (jenis `kutipan`, dengan kutipan dan label) dan "Contoh: Tanya jawab pendaftaran" (jenis `artikel`), keduanya tanpa URL. TIDAK boleh terjadi: `POST /chat/mulai`, `POST /chat/pesan`, panggilan model, kenaikan `used_count`/`helpful_count`, cookie tamu baru.
- **Kesalahan yang sering terjadi:** menganggap jawaban TARA sebagai keputusan resmi (langkah 8 dan F-CHAT-02 langkah 5 menegaskan); tidak membuka sumber (langkah 6 menunggu klik); mengetik NIK di pertanyaan (popover langkah 3 sudah mengingatkan lewat teks kartu).
- **Hasil yang terlihat:** jawaban contoh dengan "Sumber resmi (2)", kutipan terbuka, dan "Terima kasih atas penilaian Anda."

### L-CHAT-02 · TARA belum menemukan jawaban, pertanyaan diteruskan ke petugas

- **Situasi:** Pak Yosef di Papua Selatan bertanya kapan bantuan bibit untuk SP-nya dicairkan. TARA tidak menemukan sumber resmi.
- **Pemeran:** tamu, identitas sudah terisi. AI aktif. Jam layanan.
- **Alur nyata di sistem:**
  1. Pesan dikirim ke `POST /chat/pesan`. Tidak ada sumber yang dikutip, jadi `ReplyComposer::answer` mengirim kalimat tetap `tidak_tahu` "Maaf, saya belum menemukan informasi resmi untuk pertanyaan tersebut, jadi saya tidak akan menebak. …" dan mencatat pertanyaan tersamar untuk petugas Basis Pengetahuan (`ReplyComposer:146-152`, `asisten.php:30`).
  2. Di bawahnya tampil tombol "Tanyakan ke petugas" (`widget.tsx:503-511`).
  3. Tombol memanggil `POST /chat/petugas` → `Handoff::to(…, 'diminta')`: `handled_by = staff`, `handoff_at`, ringkasan cadangan "Warga menulis: …", nomor `REF-yymmdd-XXXX` (`Handoff:29-63`, `Handoff:65-86`).
  4. Jam layanan: pemberitahuan `diteruskan` "Pesan Anda kami teruskan ke petugas beserta ringkasannya. …" + "Nomor referensi: REF-…" (`asisten.php:14`). Petugas menerima lencana belum-dibaca dan siaran `ChatUnreadChanged` (`ChatService:74-80`).
  5. Panel: langkah "Diteruskan ke petugas" tercentang; strip ponsel menampilkan REF dan "Diteruskan ke petugas" (`chat.tsx:1196-1201`).
  6. Sambil menunggu, pesan umum yang punya sumber tetap dijawab TARA; pesan pendek ("baik") mendapat tanda terima `menunggu_petugas` sekali (`Assistant:118-144`, `Assistant:203-220`).
  7. Petugas mengambil percakapan dan membalas (`AdminController.php:660-663`): judul berubah "TARA & {nama}", status "Terhubung ke petugas", balasan cepat berganti; TARA diam selama petugas membalas dalam 30 menit terakhir.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `chat.kolom-pesan` (chat.tsx:893) | Tulis pertanyaan | Kolom sudah berisi pertanyaan contoh. Tekan "Kirim". | Pengguna menekan "Kirim" |
| 2 | `chat.jawaban` (pesan `tidak_tahu` contoh) | TARA tidak menebak | Bila sumber resmi tidak ada, TARA mengatakannya terus terang. | Klik "Lanjut" |
| 3 | `chat.tanya-petugas` (widget.tsx:504) | Teruskan ke petugas | Tekan "Tanyakan ke petugas" agar pertanyaan Anda diteruskan beserta ringkasannya. | Pengguna menekan "Tanyakan ke petugas" |
| 4 | `chat.pemberitahuan` (pesan `diteruskan` contoh) | Nomor referensi | Pertanyaan sudah diteruskan dengan nomor REF-LATIHAN-01. Simpan nomor ini. | Klik "Lanjut" |
| 5 | `chat.panel-langkah` (chat.tsx:1320) / `chat.strip-tiket` (chat.tsx:1191) | Langkah berjalan | Tahap "Diteruskan ke petugas" sudah tercentang. | Klik "Lanjut" (ponsel: pengguna mengetuk "Detail") |
| 6 | `chat.pesan-petugas` (chat.tsx:1523, pesan petugas contoh) | Petugas membalas | Balasan petugas tampil dengan nama dan label "Petugas". Judul chat ikut berubah. | Klik "Lanjut" |
| 7 | `chat.balasan-cepat` (chat.tsx:798) | Pilihan saat dengan petugas | Kini tersedia "Kapan selesai?", "Kirim dokumen", dan "Terima kasih". | Klik "Selesai" |

- **Data latihan:** pertanyaan contoh "Kapan bantuan bibit untuk SP 2 dicairkan?"; pesan `tidak_tahu` dengan teks persis `asisten.php:30`; pemberitahuan `diteruskan` dengan `REF-LATIHAN-01`; balasan "Petugas Contoh · Petugas": "Baik Pak, saya cek jadwal penyaluran ke UPT Bapak dulu ya." TIDAK boleh terjadi: `POST /chat/petugas`, kenaikan lencana Kotak Masuk, catatan pertanyaan tak terjawab di Basis Pengetahuan.
- **Kesalahan yang sering terjadi:** mengulang pertanyaan berkali-kali alih-alih menekan "Tanyakan ke petugas" (langkah 3 menunggu tombol ini); menutup halaman sebelum menyimpan REF (langkah 4).
- **Hasil yang terlihat:** pemberitahuan kuning dengan nomor referensi, panel dengan langkah kedua tercentang, judul "TARA & Petugas".

### L-CHAT-03 · Di luar jam layanan, meninggalkan kontak

- **Situasi:** Sabtu malam, Pak Arif menulis bahwa sumur bor di kawasannya rusak dan meminta petugas.
- **Pemeran:** tamu. AI aktif. Di luar jam layanan (default Senin–Jumat 08.00–16.00 WIB).
- **Alur nyata di sistem:**
  1. Panel kiri desktop menampilkan "Petugas: Di luar jam layanan" dengan titik kuning dan "Jam petugas: {label}" (`chat.tsx:1061-1070`).
  2. Pak Arif menekan "Bicara dengan petugas" (`POST /chat/petugas`). Karena `ServiceHours::isOpen()` false, `Handoff` mengirim `minta_kontak`: "Saat ini di luar jam layanan petugas ({jam}). Pesan Anda sudah kami catat dengan nomor referensi {REF}. Tinggalkan nomor WhatsApp atau surel …" (`Handoff:50-58`, `asisten.php:15`).
  3. `asisten.butuh_kontak` menjadi true (`ChatController:491`), formulir "Nomor WhatsApp atau surel (ref. REF-…)" muncul di bawah utas (`chat.tsx:759-770`, `widget.tsx:645-706`).
  4. "Simpan" memanggil `POST /chat/kontak`; validasi: nomor diawali 08/62/+62 atau surel sah, maks. 100 karakter, galat "Masukkan nomor WhatsApp (08…) atau alamat surel yang valid." (`ChatController:180-190`).
  5. Kontak disimpan di `contact`, pesan `kontak_tersimpan` dikirim, petugas diberi tahu (`ChatController:197-203`). Formulir hilang; panel menampilkan "Petugas dapat menghubungi Anda di 0812 •••• 4471, meskipun halaman ini ditutup." dengan kontak tersamar (`ChatService:290-304`, `chat.tsx:1381-1386`).
  6. Pesan berikutnya dijawab TARA bila ada sumber, atau tanda terima "… akan dibalas pada jam layanan ({jam}) …" (`asisten.php:41`).
  7. Kontak ini juga yang memungkinkan "Lanjutkan chat dari HP lain" (L-CHAT-06).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `chat.status-layanan` (chat.tsx:1058) / `chat.status-atas` (chat.tsx:1136) | Di luar jam layanan | Petugas sedang tidak bertugas. TARA tetap menjawab, dan pesan Anda dicatat untuk petugas. | Klik "Lanjut" |
| 2 | `chat.balasan-cepat` (chat.tsx:798) | Minta petugas | Tekan "Bicara dengan petugas" untuk mencatat pesan Anda bagi petugas. | Pengguna menekan "Bicara dengan petugas" |
| 3 | `chat.pemberitahuan` (pesan `minta_kontak` contoh) | Nomor referensi | Pesan Anda dicatat dengan nomor REF-LATIHAN-01. | Klik "Lanjut" |
| 4 | `chat.form-kontak` (chat.tsx:760) | Tinggalkan kontak | Isi nomor WhatsApp yang diawali 08, atau alamat surel, lalu tekan "Simpan". | Pengguna menekan "Simpan" dengan format yang lolos validasi |
| 5 | `chat.pemberitahuan` (pesan `kontak_tersimpan` contoh) | Kontak tersimpan | Petugas menghubungi Anda pada hari kerja berikutnya. | Klik "Lanjut" |
| 6 | `chat.panel-kontak` (chat.tsx:1381) | Kontak disamarkan | Nomor Anda tampil sebagian saja di layar ini. | Klik "Selesai" |

- **Data latihan:** jam layanan dipaksa "tutup" di simulator; pesan contoh "Sumur bor di SP 3 rusak sejak minggu lalu"; kontak contoh "081200000000" (ditampilkan "0812 •••• 0000"). TIDAK boleh terjadi: penyimpanan kontak, notifikasi ke petugas, REF asli.
- **Kesalahan yang sering terjadi:** menulis nomor tanpa 08 atau dengan huruf (latihan menampilkan pesan galat persis dari server); menunggu balasan malam itu juga (langkah 5 menjelaskan hari kerja berikutnya).
- **Hasil yang terlihat:** pemberitahuan kuning `minta_kontak`, lalu `kontak_tersimpan`, dan kontak tersamar di panel.

### L-CHAT-04 · Melapor masalah sampai tiket terbit, data dikonfirmasi, lalu survei

- **Situasi:** Ibu Sari melapor jalan poros kawasan rusak dan tidak bisa dilalui truk hasil panen.
- **Pemeran:** tamu (atau warga login). AI aktif. Jam layanan. Petugas memiliki `pesan_masuk` Kelola (dimainkan naskah).
- **Alur nyata di sistem:**
  1. Chip "Lapor masalah" mengirim "Saya mau melapor masalah". Model menggolongkan sebagai aduan dengan kata bermakna kurang dari 3, jadi `ASK_DETAILS`: "Baik, saya bantu. Ceritakan masalahnya: apa yang terjadi, di kawasan atau SP mana, dan sejak kapan? …" (`ResponsePolicy:57-59`, `asisten.php:21`).
  2. Ibu Sari menulis detailnya. Keputusan `COMPLAINT`: TARA mengirim `ringkasan` "Terima kasih. Laporan Anda saya ringkas untuk petugas …" + "Ringkasan: …", lalu `Handoff` dengan alasan `aduan`, REF baru, pemberitahuan `diteruskan` (`ReplyComposer:56-61`). Bila aduan ini ditangani portal lain, jalurnya menjadi rujukan (L-CHAT-07).
  3. Petugas mengambil percakapan; `panel.petugas` terisi dengan nama dan unit (`ChatService:269-272`).
  4. Petugas mengirim kartu konfirmasi data (`ContactCenterController:303-335`): pengantar default "Mohon konfirmasi data berikut agar laporan Anda bisa kami teruskan:", baris Nama, NIK tersamar "7324 •••• •••• 0012", Lokasi, Kategori. Panel menambah langkah "Data diverifikasi" dengan keterangan "Menunggu konfirmasi Anda" (`chat.tsx:1238-1252`).
  5. Ibu Sari menekan "Ubah data", mengisi "Apa yang perlu diubah?", menekan "Kirim perbaikan" (`chat.tsx:1626-1657`). Server menyimpan `status = ubah` + koreksi, mengirim pesan "Data perlu diubah: …" (`ChatService:586-606`). Kartu menampilkan "Anda meminta perbaikan data"; panel "Data sedang diperbaiki".
  6. Petugas mengirim kartu baru. Ibu Sari menekan "Data sudah benar": `data_verified_at` terisi, pesan "Data sudah benar.", langkah "Data diverifikasi" tercentang.
  7. Petugas menerbitkan tiket dari percakapan (`AdminController.php:416-469`): pesan sistem `tiket_terbit` "Tiket TKT-… telah diterbitkan untuk laporan Anda. …", percakapan ditutup dengan hasil "Jadi tiket" (tanpa kartu kepuasan, `ChatService:158-160`). Bila penanya punya akun, tiket dikaitkan ke akunnya.
  8. Panel menampilkan nomor tiket, kategori, prioritas, langkah "Tiket diterbitkan" tercentang, "Ditindaklanjuti" dengan "Target selesai {tanggal}" dari `sla_due_at`, tautan "Buka halaman lacak tiket" (`ChatService:274-285`, `chat.tsx:1253-1267`). Status atas berubah menjadi "Percakapan diakhiri · tulis pesan untuk melanjutkan".
  9. Saat petugas mengubah status ke Selesai, `TicketService` memanggil `ChatService::inviteSurvey` (`TicketService.php:163-166`): pesan `survei` "Pengaduan {nomor} sudah selesai ditangani. Mohon isi survei kepuasan singkat (kurang dari 3 menit) …" dengan tombol "Isi survei kepuasan" ke `/lacak/{nomor}/survei` (`Ticket.php:168-172`). Panel "Selesai & penilaian" tercentang.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `chat.balasan-cepat` (chat.tsx:798) atau `chat.topik` (chat.tsx:1072) | Mulai melapor | Tekan "Lapor masalah". | Pengguna menekan "Lapor masalah" |
| 2 | `chat.jawaban` (pesan `tanya_detail` contoh) | Ceritakan detailnya | TARA meminta apa yang terjadi, di mana, dan sejak kapan. | Klik "Lanjut" |
| 3 | `chat.kolom-pesan` (chat.tsx:893) | Tulis laporan | Kolom sudah berisi laporan contoh. Tekan "Kirim". | Pengguna menekan "Kirim" |
| 4 | `chat.jawaban` (pesan `ringkasan` contoh) | Laporan diringkas | TARA meringkas laporan Anda dan meneruskannya ke petugas. | Klik "Lanjut" |
| 5 | `chat.kartu-konfirmasi` (chat.tsx:1615) | Periksa data | Petugas meminta Anda memeriksa data. Lokasinya keliru, tekan "Ubah data". | Pengguna menekan "Ubah data" |
| 6 | `chat.koreksi` (chat.tsx:1631) | Tulis perbaikan | Tulis data yang benar, lalu tekan "Kirim perbaikan". | Pengguna menekan "Kirim perbaikan" |
| 7 | `chat.kartu-konfirmasi` (kartu kedua contoh) | Data sudah diperbaiki | Bila data sudah sesuai, tekan "Data sudah benar". | Pengguna menekan "Data sudah benar" |
| 8 | `chat.pemberitahuan` (pesan `tiket_terbit` contoh) | Tiket terbit | Laporan Anda kini punya nomor tiket TKT-LATIHAN-01. | Klik "Lanjut" |
| 9 | `chat.panel-langkah` (chat.tsx:1320) / `chat.strip-tiket` (chat.tsx:1191) | Pantau langkahnya | Tahap berikutnya "Ditindaklanjuti" dengan target selesai. | Klik "Lanjut" (ponsel: pengguna mengetuk "Detail") |
| 10 | `chat.pemberitahuan` (pesan `survei` contoh) | Isi survei | Saat laporan selesai, ajakan survei muncul di sini. Tekan "Isi survei kepuasan". | Klik "Selesai" (tombol survei dinonaktifkan di latihan) |

- **Data latihan:** laporan contoh "Jalan poros SP 2 ke pasar rusak, truk hasil panen tidak bisa lewat sejak awal bulan"; kartu konfirmasi contoh Nama "Sari Wulandari", NIK "7324 •••• •••• 0012", Lokasi "UPT Mahalona SP2" (sengaja keliru), Kategori "Infrastruktur"; kartu kedua dengan Lokasi "UPT Mahalona SP3"; tiket `TKT-LATIHAN-01`, kategori "Infrastruktur", prioritas "Sedang", target 14 hari ke depan. Waktu dipercepat: langkah 8–10 muncul berurutan dengan jeda. TIDAK boleh terjadi: tiket sungguhan, `data_verified_at`, email pelapor, notifikasi ke petugas, masuk Matriks/SLA/IKM/Sebaran Wilayah, tautan ke `/lacak/TKT-LATIHAN-01`.
- **Kesalahan yang sering terjadi:** menekan "Data sudah benar" tanpa membaca (langkah 5 sengaja memakai data keliru); menulis "Terima kasih" setelah tiket terbit, yang di sistem nyata membuka ulang percakapan dan menghapus kaitan tiket di chat (lihat Temuan 1); latihan menampilkan popover peringatan bila pengguna mengetik pesan baru setelah langkah 8: "Tiket sudah terbit. Pantau di panel tiket atau halaman Lacak Tiket."
- **Hasil yang terlihat:** utas berisi ringkasan, dua kartu konfirmasi (satu "Anda meminta perbaikan data", satu "Anda menyatakan data sudah benar"), pemberitahuan tiket terbit, panel dengan lima atau enam langkah, dan ajakan survei.

### L-CHAT-05 · Dibuatkan akun oleh petugas lewat chat

- **Situasi:** Pak Danu tidak punya surel dan ingin bisa memantau laporannya. Ia menekan topik "Buatkan akun".
- **Pemeran:** tamu. Petugas `pesan_masuk` Kelola (dimainkan naskah).
- **Alur nyata di sistem:**
  1. Topik "Buatkan akun" mengirim "Saya mau dibuatkan akun Contact Center" (`chat.tsx:123`). Jalurnya tergantung keputusan TARA; umumnya diteruskan ke petugas.
  2. Petugas menanyakan NIK dan nama sesuai KTP lewat chat, lalu mengisi "Daftarkan akun" (NIK 16 digit belum terdaftar, nama, nomor HP opsional 08/62, surel opsional, centang konfirmasi) (`ContactCenterController:153-200`).
  3. `StaffRegistrationService::registerFromConversation` membuat akun warga dengan kata sandi acak, mengganti nama tamu dengan nama resmi, mengaitkan tiket bila sudah ada, mengirim verifikasi surel bila surel diisi (`StaffRegistrationService:45-80`).
  4. Pesan sistem `aktivasi`: "Petugas sudah membuatkan akun Contact Center atas nama {nama}. Tekan tombol di bawah untuk membuat kata sandi Anda. … Tautan berlaku sampai {tanggal, jam} WIB dan hanya bisa dipakai sekali. Jangan bagikan tautan ini kepada siapa pun." dengan tombol "Buat kata sandi" (`StaffRegistrationService:235-250`, `widget.tsx:534-545`). Berlaku 72 jam.
  5. Tombol membuka `/aktivasi/{token}`: judul "Buat Kata Sandi", "Akun atas nama {nama} (NIK …) sudah dibuat petugas. Tinggal buat kata sandi Anda.", kolom "Kata sandi" (minimal 8 huruf dan harus ada angka), "Ketik ulang kata sandi", tombol "Simpan dan masuk", catatan "Petugas tidak akan pernah menanyakan kata sandi Anda." (`aktivasi.tsx:65-135`).
  6. Setelah disimpan: akun aktif, warga langsung masuk, percakapan tamu digabung ke akun (`StaffRegistrationService:145-185`). Kembali ke `/chat`, identitas bertipe warga, menu "Lanjutkan chat dari HP lain" hilang.
  7. Tautan kedaluwarsa: tombol diganti "Tautan ini sudah tidak berlaku. Minta tautan baru ke petugas."; halaman aktivasi menampilkan "Tautan tidak berlaku". Petugas bisa "Kirim ulang tautan" (`ContactCenterController:270-283`).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `chat.topik` (chat.tsx:1072) / `chat.topik-sapaan` (chat.tsx:670) | Minta dibuatkan akun | Tekan "Buatkan akun". Petugas akan membantu tanpa perlu surel. | Pengguna menekan "Buatkan akun" |
| 2 | `chat.pesan-petugas` (pesan petugas contoh) | Petugas memeriksa identitas | Petugas menanyakan data sesuai KTP. Jawab hanya di chat ini, jangan di kanal lain. | Klik "Lanjut" |
| 3 | `chat.aktivasi` (widget.tsx:536) | Tautan aktivasi | Tautan ini berlaku 72 jam dan hanya sekali pakai. Jangan bagikan kepada siapa pun. | Klik "Lanjut" |
| 4 | `chat.aktivasi` (widget.tsx:536) | Buat kata sandi | Di sistem nyata tombol ini membuka halaman "Buat Kata Sandi". Pada latihan, halaman itu hanya diperlihatkan. | Klik "Lanjut" (tombol dinonaktifkan) |
| 5 | (gambar contoh halaman aktivasi di dalam popover) | Simpan dan masuk | Buat kata sandi minimal 8 huruf dengan angka, ketik ulang, lalu tekan "Simpan dan masuk". | Klik "Lanjut" |
| 6 | `chat.kepala` (chat.tsx:627) / `chat.status-atas` (chat.tsx:1136) | Sudah masuk | Setelah masuk, riwayat chat ini ikut ke akun Anda. Lain kali masuk dengan NIK dan kata sandi. | Klik "Selesai" |

- **Data latihan:** percakapan contoh dengan balasan petugas "Baik Pak, mohon tulis nama sesuai KTP."; kartu aktivasi contoh dengan nama "Danu Pratama" dan batas waktu 72 jam dari sekarang; tangkapan layar statis halaman "Buat Kata Sandi". TIDAK boleh terjadi: akun dibuat, verifikasi surel, tautan aktivasi asli, permintaan mengetik kata sandi atau NIK sungguhan.
- **Kesalahan yang sering terjadi:** membagikan tautan ke orang lain (langkah 3); menunda sampai tautan kedaluwarsa (langkah 3 menyebut 72 jam); mengira petugas akan menanyakan kata sandi (langkah 5 mengutip catatan halaman aktivasi).
- **Hasil yang terlihat:** kartu aktivasi dengan tombol "Buat kata sandi" berlabel "Latihan" dan penjelasan halaman aktivasi.

### L-CHAT-06 · Melanjutkan chat dari HP lain

- **Situasi:** Pak Arif (L-CHAT-03) meninggalkan nomor WhatsApp di HP istrinya. Senin pagi ia ingin membaca balasan petugas dari HP-nya sendiri.
- **Pemeran:** tamu di perangkat baru.
- **Alur nyata di sistem:**
  1. Di perangkat baru belum ada token tamu, sehingga kartu kenalan tampil. Gelembung TARA berisi "Pernah chat dari HP lain?" (`chat.tsx:724-731`). Di ponsel, menu kebab juga punya "Lanjutkan chat dari HP lain" (`chat.tsx:600-611`).
  2. Formulir "Lanjutkan chat dari HP lain": "Nomor referensi" (contoh REF-261025-NMAJ) dan "Nomor WhatsApp atau surel"; tombol "Lanjutkan" aktif bila keduanya terisi (`chat.tsx:1911-1991`).
  3. `POST /chat/lanjutkan` (limiter `akun`): mencari percakapan tamu dengan REF itu, membandingkan kontak tanpa memedulikan format 08/62/+62 dan huruf besar surel (`ChatController:389-429`, `ChatController:460-475`). Gagal: "Nomor referensi dan kontak tidak cocok. Periksa lagi, atau mulai chat baru dan sebutkan nomor referensi lama Anda." Gagal 6 kali per IP per jam: "Terlalu banyak percobaan. Coba lagi dalam {n} menit."
  4. Berhasil: token tamu di sesi diganti, sesi diregenerasi, cookie 30 hari diperbarui; utas lama dimuat.
  5. Syarat: percakapan punya REF (diteruskan) dan kontak (hanya tersimpan lewat formulir kontak di luar jam, `ChatController:180-209`). Warga login ditolak: "Anda sudah masuk; riwayat chat mengikuti akun Anda."
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `chat.kenalan-pilihan` (chat.tsx:717) / `chat.menu-lanjutkan` (chat.tsx:601) | Pernah chat sebelumnya | Tekan "Pernah chat dari HP lain?" untuk membuka percakapan lama. | Pengguna menekan tombol |
| 2 | `chat.lanjutkan-ref` (chat.tsx:1948) | Nomor referensi | Masukkan REF-LATIHAN-01, nomor referensi dari chat sebelumnya. | Kolom berisi REF-LATIHAN-01 |
| 3 | `chat.lanjutkan-kontak` (chat.tsx:1959) | Kontak yang sama | Masukkan 081200000000, kontak yang dulu Anda tinggalkan. | Kolom berisi kontak contoh (format 62… juga diterima) |
| 4 | `chat.lanjutkan-kirim` (chat.tsx:1981) | Cocokkan | Tekan "Lanjutkan". | Pengguna menekan "Lanjutkan" |
| 5 | `chat.percakapan` (chat.tsx:571) | Riwayat kembali | Percakapan lama tampil lengkap dengan balasan petugas. | Klik "Selesai" |

- **Data latihan:** utas latihan "lama" dari L-CHAT-03 (minta_kontak, kontak_tersimpan, balasan petugas Senin pagi); pasangan cocok `REF-LATIHAN-01` + `081200000000`. Simulator menampilkan pesan gagal persis dari server bila salah ketik. TIDAK boleh terjadi: `POST /chat/lanjutkan`, penggantian token sesi/cookie, hitungan percobaan gagal per IP.
- **Kesalahan yang sering terjadi:** memakai nomor tiket (TKT-…) atau kode rujukan (RJK-…) sebagai REF; memakai kontak berbeda; mengira fitur ini tersedia tanpa pernah meninggalkan kontak (popover pembuka L-CHAT-06 menyebut syaratnya: "Fitur ini butuh nomor REF dan kontak yang pernah Anda tinggalkan di chat.").
- **Hasil yang terlihat:** utas lama muncul di perangkat baru tanpa mengisi kartu kenalan.

### L-CHAT-07 · Dirujuk ke portal lain lalu mengirim bukti

- **Situasi:** Pak Hasan melapor sertifikat lahannya belum terbit. Aduan lahan ditangani portal lain (misalnya Trans Tuntas) yang mencatat kode tracking.
- **Pemeran:** tamu. AI aktif. Portal terdaftar di Katalog Portal dengan `track_completion` aktif dan dapat diakses.
- **Alur nyata di sistem:**
  1. Pesan aduan diputuskan `REFER` bila portal yang disebut model menangani aduan itu (`ResponsePolicy:61-64`). Bila portal tidak dapat diakses, percakapan diteruskan ke petugas dengan "{portal} sedang tidak dapat diakses. …" (`ReplyComposer:202-204`, `asisten.php:37`).
  2. `ReferralService::create` membuat rujukan: token 48 karakter, kode `RJK-…`, ringkasan, status `dirujuk`, penanggung jawab = petugas percakapan atau admin dengan rujukan terbuka paling sedikit, batas 2 hari kerja, notifikasi "Rujukan baru" ke penanggung jawab (`ReferralService:46-79`).
  3. TARA mengirim `rujukan`: "Masalah ini ditangani langsung oleh {portal} ({pengelola}). Saya sudah menyiapkan pengantar … {nama} dari Contact Center mendampingi Anda sampai aduan tercatat." + kartu portal dengan "Rujukan RJK-… · pendamping {nama}" dan tombol "Buka pengantar & langkahnya" (`ReplyComposer:212-228`, `widget.tsx:605-624`). Petugas juga bisa merujuk manual (pesan "Petugas merujuk Anda ke {portal}. …", percakapan ditutup "Dirujuk ke portal" dan kartu kepuasan dikirim, `ContactCenterController:104-147`).
  4. Halaman `/rujukan/{token}`: Pak Hasan membaca "Siapkan dulu", "Langkah di {portal}", menekan "Salin" ringkasan, lalu tombol portal. `POST /buka` mengubah status ke "Portal dibuka"; tahapan pindah ke "3. Masukkan bukti di sini" (`rujukan.tsx:53-66`).
  5. Setelah mengirim aduan di portal, ia mengetik kode di "Sudah mengirim aduan di {portal}?" dan menekan "Simpan bukti". `ReferralService::confirm`: status `berhasil`, kode disimpan huruf besar, pesan ke chat "Terima kasih. {label} Anda di {portal} tercatat: {kode}. Simpan kode ini …", notifikasi "Rujukan berhasil" ke pendamping (`ReferralService:97-121`). Halaman berganti ke "Aduan Anda sudah tercatat".
  6. Jalan lain: membalas kode langsung di chat ("kodenya TT-2026-00123"); `captureFromChat` menangkapnya sebelum TARA (`ReferralService:130-167`). Bila belum ada bukti ±20 jam, sistem mengirim pengingat `minta_bukti` ke chat (`ReferralService:175-211`).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `chat.kolom-pesan` (chat.tsx:893) | Laporkan masalah lahan | Kolom berisi laporan contoh. Tekan "Kirim". | Pengguna menekan "Kirim" |
| 2 | `chat.kartu-portal` (widget.tsx:607) | Ditangani portal lain | Urusan ini dicatat di portal lain. Pendamping dari Contact Center memastikan Anda berhasil. | Klik "Lanjut" |
| 3 | `chat.kartu-portal-buka` (widget.tsx:622) | Buka pengantar | Tekan "Buka pengantar & langkahnya". | Pengguna menekan tombol (latihan: membuka halaman rujukan latihan) |
| 4 | `rujukan.keamanan` (rujukan.tsx:86) | Periksa alamat | Pastikan alamat portal di peramban sama dengan domain ini. | Klik "Lanjut" |
| 5 | `rujukan.ringkasan` (rujukan.tsx:159) | Salin ringkasan | Tekan "Salin" untuk menempelkan ringkasan di portal tujuan. | Pengguna menekan "Salin" |
| 6 | `rujukan.tombol-portal` (rujukan.tsx:175) | Isi di portal | Di sistem nyata tombol ini membuka portal di tab baru. Pada latihan, anggap aduan sudah terkirim. | Pengguna menekan tombol (latihan: tidak membuka portal, tahapan pindah ke 3) |
| 7 | `rujukan.bukti` (rujukan.tsx:287) | Masukkan bukti | Ketik kode contoh TT-2026-00123 di kolom ini. | Kolom berisi kode minimal 3 karakter |
| 8 | `rujukan.bukti-kirim` (rujukan.tsx:312) | Simpan bukti | Tekan "Simpan bukti". Pendamping langsung tahu aduan Anda tercatat. | Pengguna menekan "Simpan bukti" (latihan: tidak dikirim, kartu selesai contoh tampil) |
| 9 | `rujukan.selesai` (rujukan.tsx:393) | Simpan kode ini | Pantau perkembangan aduan di portal tujuan dengan kode ini. | Klik "Selesai" |

- **Data latihan:** portal contoh "Portal Contoh Pertanahan" dengan domain `contoh.go.id`, label bukti "Kode tracking", dua butir "Siapkan dulu" dan tiga "Langkah"; kode rujukan `RJK-LATIHAN-01`; pendamping "Petugas"; ringkasan contoh. Halaman rujukan latihan dirender dengan komponen `rujukan.tsx` dan props contoh (tanpa token asli). TIDAK boleh terjadi: pembuatan rujukan, `POST /rujukan/{token}/buka`, `POST /berhasil`, tab portal luar terbuka, notifikasi "Rujukan baru"/"Rujukan berhasil", catatan di riwayat rujukan.
- **Kesalahan yang sering terjadi:** menutup tab pengantar setelah membuka portal (popover langkah 6 dan T-RUJUKAN-01); mengetik nomor HP atau NIK sebagai kode (latihan menolak dengan pesan "Masukkan kode dari portal, bukan nomor HP atau NIK."); lupa kembali memasukkan bukti (pengingat `minta_bukti` disebut di popover langkah 9 versi panjang bila ruang cukup).
- **Hasil yang terlihat:** halaman rujukan latihan berganti ke "Aduan Anda sudah tercatat" dengan "Kode tracking Anda di Portal Contoh Pertanahan: TT-2026-00123".

### L-CHAT-08 · Mengalami kendala dan minta bantuan di halaman rujukan

- **Situasi:** Ibu Nur sudah membuka portal tujuan, tetapi formulirnya meminta KTP-el yang belum ia miliki.
- **Pemeran:** tamu dengan rujukan berstatus "Portal dibuka".
- **Alur nyata di sistem:**
  1. Di halaman rujukan, ia menekan "Mengalami kendala?" / "Minta bantuan petugas" (`rujukan.tsx:336-347`).
  2. Mengisi "Ceritakan kendalanya" (min. 5 karakter) dan, bila rujukan belum punya kontak, "Nomor WhatsApp atau surel (agar petugas dapat menghubungi)" (pola `ReferralPublicController:100`, galat "Tulis nomor WhatsApp atau alamat surel yang valid."). Tombol "Kirim ke petugas".
  3. `ReferralService::requestHelp`: status `butuh_bantuan`, kontak disimpan di rujukan, riwayat "butuh_bantuan"; percakapan asal dibuka lagi bila tertutup, dialihkan ke petugas penanggung jawab dengan ringkasan "Kendala rujukan RJK-… ke {portal}: …"; pesan sistem `diteruskan` "Kendala Anda sudah kami terima. Petugas penanggung jawab akan membantu di percakapan ini." dengan kode rujukan; lencana Kotak Masuk; notifikasi "Warga butuh bantuan" ke pendamping (`ReferralService:218-255`).
  4. Halaman kembali dengan flash "Kendala Anda sudah kami terima. Petugas pendamping akan menghubungi Anda." dan pita "Kendala Anda sudah diterima. Petugas pendamping akan menghubungi Anda dan membalas di chat Contact Center." (`rujukan.tsx:114-123`). Formulir bukti tetap tersedia.
  5. Di chat, pendamping membalas (`ReferralService:271-288` bila lewat menu Rujukan), dan percakapan dipegang pendamping.
  6. Bila rujukan sudah ditutup: "Rujukan ini sudah ditutup." (`ReferralPublicController:103-105`).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `rujukan.tahapan` (rujukan.tsx:102) | Portal sudah dibuka | Anda sudah sampai tahap memasukkan bukti, tetapi ada kendala di portal. | Klik "Lanjut" |
| 2 | `rujukan.bantuan` (rujukan.tsx:336) | Minta bantuan | Tekan "Minta bantuan petugas". | Pengguna membuka formulir |
| 3 | `rujukan.bantuan-pesan` (rujukan.tsx:354) | Ceritakan kendalanya | Tulis singkat apa yang menghalangi, misalnya formulir meminta KTP-el. | Isian minimal 5 karakter |
| 4 | `rujukan.bantuan-kontak` (rujukan.tsx:370) | Kontak Anda | Isi nomor WhatsApp atau surel agar pendamping bisa menghubungi Anda. | Kolom valid atau dikosongkan (opsional) |
| 5 | `rujukan.bantuan-kirim` (rujukan.tsx:382) | Kirim ke petugas | Tekan "Kirim ke petugas". | Pengguna menekan tombol (latihan: tidak dikirim) |
| 6 | `rujukan.status-bantuan` (rujukan.tsx:115) | Kendala diterima | Pendamping akan menghubungi Anda dan membalas di chat Contact Center. | Klik "Lanjut" |
| 7 | `chat.pemberitahuan` (utas latihan, pesan `diteruskan` dengan RJK-LATIHAN-01) | Lanjut di chat | Di chat, percakapan Anda kini dipegang pendamping. Balasan muncul di sana. | Klik "Selesai" |

- **Data latihan:** halaman rujukan latihan berstatus `dibuka`, `punya_kontak` false (agar kolom kontak tampil), `ada_chat` true; kendala contoh "Formulir meminta KTP-el, saya baru punya surat keterangan"; kontak contoh "081200000000". TIDAK boleh terjadi: `POST /rujukan/{token}/bantuan`, perubahan status, pembukaan ulang percakapan asli, notifikasi "Warga butuh bantuan".
- **Kesalahan yang sering terjadi:** menulis kendala terlalu pendek (latihan menampilkan galat validasi minimal 5 karakter); menulis nomor dengan huruf; mengira formulir bukti hilang setelah minta bantuan (langkah 6 menyorot bahwa formulir bukti tetap ada).
- **Hasil yang terlihat:** pita "Kendala Anda sudah diterima" di halaman rujukan latihan dan pemberitahuan `diteruskan` di utas latihan.

### L-CHAT-09 · Mengirim foto bukti, mengakhiri chat, dan memberi penilaian

- **Situasi:** Pak Made menanyakan bantuan rumah yang atapnya bocor, mengirim foto, lalu mengakhiri chat setelah petugas menjawab tanpa perlu tiket.
- **Pemeran:** warga login di HP. AI aktif. Jam layanan.
- **Alur nyata di sistem:**
  1. Ikon kamera (ponsel) atau klip membuka pemilih berkas; klien menolak selain JPG/PNG/WEBP/PDF dan berkas di atas 5 MB (`chat.tsx:354-368`). Pratinjau menampilkan nama, ukuran, dan "Tambahkan keterangan bila perlu, lalu kirim" (`chat.tsx:852-877`).
  2. `POST /chat/lampiran`: server memeriksa jenis dari isi berkas, encode ulang foto (EXIF dibuang), menyimpan di disk privat, mengirim pesan `lampiran` (keterangan atau "📎 {nama}"), dan bila masih dengan AI, pemberitahuan `lampiran_ai` (`ChatController:250-281`, `ChatService:545-565`).
  3. Pak Made menekan "Bicara dengan petugas"; petugas membalas dan menutup sebagai "Terjawab petugas": pesan `ditutup` "Percakapan ditutup oleh petugas. Tulis pesan baru bila masih ada yang ingin ditanyakan." lalu kartu kepuasan (`ContactCenterController:66-101`, `ChatService:145-161`). Atau Pak Made sendiri menekan "Akhiri chat".
  4. "Akhiri chat" (menu kebab ponsel atau tombol "Akhiri" desktop) memunculkan bilah "Akhiri percakapan? Riwayatnya tetap tersimpan dan bisa dilanjutkan kapan saja." dengan "Batal" dan "Akhiri chat" (`chat.tsx:776-794`). `POST /chat/akhiri` mencatat hasil `terjawab_ai` atau `diakhiri_warga`, mengirim `diakhiri`, dan kartu kepuasan bila tanpa tiket (`ChatController:352-368`, `ChatService:216-244`).
  5. Kartu "Seberapa puas Anda dengan layanan chat ini?" dijawab sekali; nilai masuk `csat` percakapan dan rekap kepuasan chat (bukan IKM) (`ChatService:178-191`, `ChatSatisfaction.php:8-14`).
  6. "Unduh transkrip" mengunduh berkas teks berisi semua pesan, nomor referensi, dan nomor tiket bila ada (`ChatController:371-383`, `ChatService:307-330`).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `chat.kamera` (chat.tsx:912) / `chat.lampiran` (chat.tsx:902) | Kirim foto | Ketuk ikon kamera atau klip. Pada latihan, foto contoh dipakai. | Pengguna mengetuk ikon (latihan: foto contoh dipilih otomatis) |
| 2 | `chat.pratinjau-lampiran` (chat.tsx:853) | Tambahkan keterangan | Tulis keterangan singkat di kolom pesan, lalu ketuk kirim. | Pengguna mengirim |
| 3 | `chat.pemberitahuan` (pesan `lampiran_ai` contoh) | TARA tidak membaca foto | Ketuk "Bicara dengan petugas" agar petugas memeriksa foto Anda. | Pengguna mengetuk "Bicara dengan petugas" |
| 4 | `chat.pesan-petugas` (balasan petugas contoh) | Petugas menjawab | Petugas sudah memeriksa foto dan menjawab pertanyaan Anda. | Klik "Lanjut" |
| 5 | `chat.menu-lainnya` (chat.tsx:1148) / `chat.akhiri` (chat.tsx:543) | Akhiri chat | Bila sudah cukup, buka menu lalu pilih "Akhiri chat". | Pengguna memilih "Akhiri chat" |
| 6 | `chat.konfirmasi-akhiri` (chat.tsx:777) | Pastikan | Riwayat tetap tersimpan. Ketuk "Akhiri chat" untuk menutup. | Pengguna mengetuk "Akhiri chat" |
| 7 | `chat.kepuasan` (widget.tsx:576) | Beri penilaian | Pilih seberapa puas Anda dengan layanan chat ini. | Pengguna memilih nilai |
| 8 | `chat.menu-transkrip` (chat.tsx:580) / `chat.transkrip` (chat.tsx:533) | Simpan transkrip | Pilih "Unduh transkrip" untuk menyimpan isi percakapan. | Pengguna memilih (latihan: unduh transkrip latihan) atau klik "Selesai" |

- **Data latihan:** foto contoh atap (aset statis, tidak diunggah); keterangan contoh "Atap rumah bantuan bocor di dua titik"; balasan petugas contoh; kartu kepuasan contoh. TIDAK boleh terjadi: unggahan berkas, penutupan percakapan asli, `csat`, masuk rekap kepuasan chat, unduhan transkrip asli.
- **Kesalahan yang sering terjadi:** mengirim PDF di atas 5 MB atau berkas Word (latihan menampilkan galat klien persis); mengira mengakhiri chat menghapus riwayat (langkah 6); melewatkan kartu kepuasan.
- **Hasil yang terlihat:** foto contoh di gelembung kanan, pemberitahuan `diakhiri`, kartu kepuasan dengan "Terima kasih. Penilaian Anda: …", berkas transkrip latihan.

---

## 7. Anchor yang perlu ditambah

Belum ada atribut `data-tour` di kode (dicek dengan pencarian `data-tour` di `resources/js`). Baris di bawah adalah elemen tempat atribut ditambahkan. Untuk elemen yang berulang per pesan (gelembung, kartu), atribut dipasang di setiap salinan dan tur memilih salinan terakhir.

| `data-tour` | File:baris | Elemen |
|---|---|---|
| `beranda.mulai-chat` | beranda-transi.tsx:299 | Tombol "Mulai chat dengan TARA" |
| `beranda.kotak-tanya` | beranda-transi.tsx:430 | Form kotak tanya |
| `beranda.chip-tanya` | beranda-transi.tsx:490 | Chip contoh pertanyaan (tiap chip) |
| `chat.percakapan` | chat.tsx:571 | `<section>` percakapan |
| `chat.kepala` | chat.tsx:627 | Kepala percakapan desktop |
| `chat.aksi` | chat.tsx:642 | Wadah tombol "Transkrip" dan "Akhiri" desktop |
| `chat.transkrip` | chat.tsx:533 | Tautan "Transkrip" (desktop) |
| `chat.akhiri` | chat.tsx:543 | Tombol "Akhiri" (desktop) |
| `chat.status-atas` | chat.tsx:1136 | Blok judul + status di `MobileTopBar` |
| `chat.aksesibilitas` | chat.tsx:1140 | Tombol "Aksesibilitas" bilah atas ponsel |
| `chat.menu-lainnya` | chat.tsx:1148 | Tombol kebab "Menu lainnya" |
| `chat.menu-transkrip` | chat.tsx:580 | "Unduh transkrip" di menu kebab |
| `chat.menu-akhiri` | chat.tsx:589 | "Akhiri chat" di menu kebab |
| `chat.menu-lanjutkan` | chat.tsx:601 | "Lanjutkan chat dari HP lain" di menu kebab |
| `chat.strip-tiket` | chat.tsx:1191 | Root `TicketStrip` |
| `chat.lembar-tiket` | chat.tsx:982 | Isi lembar bawah "Detail tiket" |
| `chat.utas` | chat.tsx:646 | Utas (`role="log"`) |
| `chat.topik-sapaan` | chat.tsx:670 | Chip topik di gelembung sapaan |
| `chat.pertanyaan-tertahan` | chat.tsx:696 | Gelembung pertanyaan tertahan/terkirim |
| `chat.kenalan-pilihan` | chat.tsx:717 | Baris "Sudah punya akun? Masuk" / "Pernah chat dari HP lain?" |
| `chat.kenalan` | chat.tsx:1807 | Form `IdentityCard` |
| `chat.kenalan-nama` | chat.tsx:1821 | Input nama |
| `chat.kenalan-provinsi` | chat.tsx:1843 | Select provinsi |
| `chat.kenalan-lokasi` | chat.tsx:1869 | Input lokasi |
| `chat.kenalan-info` | chat.tsx:1882 | Paragraf keterangan/galat kartu kenalan |
| `chat.kenalan-kirim` | chat.tsx:1893 | Tombol "Mulai chat"/"Lanjutkan" |
| `chat.lanjutkan` | chat.tsx:1938 | Form `ResumeForm` |
| `chat.lanjutkan-ref` | chat.tsx:1948 | Input nomor referensi |
| `chat.lanjutkan-kontak` | chat.tsx:1959 | Input kontak |
| `chat.lanjutkan-kirim` | chat.tsx:1981 | Tombol "Lanjutkan" |
| `chat.mengetik` | chat.tsx:1699 | Indikator mengetik |
| `chat.form-kontak` | chat.tsx:760 | Pembungkus `ContactForm` (atau widget.tsx:673 di form) |
| `chat.konfirmasi-akhiri` | chat.tsx:777 | Bilah konfirmasi akhiri |
| `chat.balasan-cepat` | chat.tsx:798 | Wadah balasan cepat |
| `chat.kanal-lain` | chat.tsx:815 | `<nav>` "Kanal pengaduan lain" |
| `chat.pratinjau-lampiran` | chat.tsx:853 | Kartu pratinjau lampiran |
| `chat.kolom-pesan` | chat.tsx:893 | Wadah kolom pesan + tombol |
| `chat.lampiran` | chat.tsx:902 | Tombol klip |
| `chat.kamera` | chat.tsx:912 | Tombol kamera |
| `chat.kirim` | chat.tsx:946 | Tombol kirim |
| `chat.disclaimer` | chat.tsx:960 | Catatan "TARA bisa keliru…" |
| `chat.panel-tiket` | chat.tsx:966 | `<aside>` panel tiket desktop |
| `chat.panel-nomor` | chat.tsx:1286 | Baris nomor + tombol salin |
| `chat.panel-langkah` | chat.tsx:1320 | `<ol>` langkah |
| `chat.panel-petugas` | chat.tsx:1369 | Kartu petugas |
| `chat.panel-kontak` | chat.tsx:1381 | Paragraf kontak tersamar |
| `chat.panel-lacak` | chat.tsx:1388 | Tautan "Buka halaman lacak tiket" |
| `chat.status-layanan` | chat.tsx:1058 | Blok "Status layanan" panel kiri |
| `chat.topik` | chat.tsx:1072 | Blok "Mulai topik baru" panel kiri |
| `chat.kembali` | chat.tsx:1030 | "Kembali ke Beranda" desktop |
| `chat.pemberitahuan` | chat.tsx:1498 | Pembungkus pesan sistem (tiap pesan; tambahkan juga `data-jenis={m.jenis}` agar tur bisa memilih jenis) |
| `chat.pesan-petugas` | chat.tsx:1523 | Baris pesan petugas (pasang bila `fromStaff`) |
| `chat.jawaban` | chat.tsx:1543 | Gelembung jawaban TARA (tambahkan `data-jenis`) |
| `chat.kartu-konfirmasi` | chat.tsx:1615 | Root `ConfirmationCard` |
| `chat.koreksi` | chat.tsx:1631 | Textarea "Apa yang perlu diubah?" |
| `chat.sumber` | widget.tsx:322 | Root `SourceList` |
| `chat.lihat-kutipan` | widget.tsx:328 | Tombol "Lihat kutipan" |
| `chat.tiket-status` | widget.tsx:409 | Kartu status tiket dari TARA |
| `chat.kartu-portal` | widget.tsx:607 | Root `PortalCard` |
| `chat.kartu-portal-buka` | widget.tsx:622 | Tombol "Buka pengantar & langkahnya" |
| `chat.beda-sumber` | widget.tsx:448 | Kotak sumber berbeda |
| `chat.kebijakan` | widget.tsx:457 | Kotak pertanyaan kebijakan |
| `chat.membantu` | widget.tsx:478 | Baris "Membantu? Ya/Tidak" |
| `chat.tanya-petugas` | widget.tsx:504 | Tombol "Tanyakan ke petugas" |
| `chat.aktivasi` | widget.tsx:536 | Tombol "Buat kata sandi" |
| `chat.survei` | widget.tsx:547 | Tombol "Isi survei kepuasan" di pesan `survei` |
| `chat.kepuasan` | widget.tsx:576 | Root `SatisfactionCard` |
| `rujukan.keamanan` | rujukan.tsx:86 | Peringatan domain |
| `rujukan.tahapan` | rujukan.tsx:206 | `<ol>` tahapan (komponen `Progress`; dipanggil di rujukan.tsx:102) |
| `rujukan.portal-gangguan` | rujukan.tsx:105 | Pita portal tidak dapat diakses |
| `rujukan.status-bantuan` | rujukan.tsx:115 | Pita butuh bantuan |
| `rujukan.siapkan` | rujukan.tsx:126 | Wadah kartu "Siapkan dulu" dan "Langkah di …" |
| `rujukan.ringkasan` | rujukan.tsx:259 | `TaraCard` "Ringkasan aduan Anda" (dipanggil di rujukan.tsx:159) |
| `rujukan.pendamping` | rujukan.tsx:161 | Blok pendamping + tombol portal |
| `rujukan.tombol-portal` | rujukan.tsx:175 | Tombol ke portal |
| `rujukan.bukti` | rujukan.tsx:287 | `<section>` formulir bukti |
| `rujukan.bukti-kirim` | rujukan.tsx:312 | Tombol "Simpan bukti" |
| `rujukan.bantuan` | rujukan.tsx:335 | `<section>` "Mengalami kendala?" (tombol pembuka di rujukan.tsx:336) |
| `rujukan.bantuan-pesan` | rujukan.tsx:354 | Textarea kendala |
| `rujukan.bantuan-kontak` | rujukan.tsx:370 | Input kontak |
| `rujukan.bantuan-kirim` | rujukan.tsx:382 | Tombol "Kirim ke petugas" |
| `rujukan.selesai` | rujukan.tsx:393 | Root `DoneCard` |

Elemen baru yang disarankan (belum ada di kode): tombol "Panduan chat" untuk membuka Pusat Panduan dari halaman chat, di menu kebab ponsel (setelah chat.tsx:611) dan di aksi desktop (chat.tsx:531-552), dengan anchor `chat.panduan`.

---

## 8. Temuan

1. **Pesan baru setelah tiket terbit menghapus kaitan tiket di chat.** Menerbitkan tiket menutup percakapan (`AdminController.php:454`, `ChatService:145-161`). Pesan apa pun sesudahnya memanggil `reopenIfClosed`, yang mengosongkan `ticket_id`, `reference`, `assigned_to`, dan ringkasan (`Assistant:153-171`; juga dipanggil di `ChatController:127`, `ChatController:272`, `ChatController:307`). Akibatnya panel/strip kehilangan tiket, survei saat tiket Selesai tidak lagi sampai ke chat (`ChatService:203` mencari percakapan berdasarkan `ticket_id`), dan REF lama tidak bisa dipakai untuk "Lanjutkan chat dari HP lain" (`ChatController:409-413`). Pemicunya mudah: chip "Kapan selesai?" dan "Terima kasih" tetap tampil setelah ditutup karena `panel.petugas` masih terisi (`chat.tsx:523-528`, `ChatService:269`), dan status mengajak "tulis pesan untuk melanjutkan" (`chat.tsx:506`).
2. **Status "Terhubung ke petugas · Tiket {nomor}" praktis tidak pernah tampil.** Tiket selalu terbit bersamaan dengan penutupan percakapan, dan cabang `closed` dievaluasi lebih dulu (`chat.tsx:505-508`); setelah dibuka ulang, tiket sudah dilepas (Temuan 1).
3. **Formulir kontak di luar jam tidak muncul bila AI mati.** `butuh_kontak` dan `POST /chat/kontak` mensyaratkan `handoff_at` (`ChatController:193`, `ChatController:491`), padahal tanpa AI percakapan langsung `handled_by = staff` tanpa serah (`ChatService:456-459`). Tamu di luar jam tidak bisa meninggalkan kontak dan tidak bisa memakai "Lanjutkan chat dari HP lain".
4. **"Lanjutkan chat dari HP lain" hanya bisa dipakai bila kontak pernah ditinggalkan di luar jam.** Kontak percakapan hanya diisi lewat `POST /chat/kontak` (`ChatController:197`). Di jam layanan tidak ada tempat meninggalkan kontak, padahal formulir berkata "yang Anda tinggalkan di chat sebelumnya" (`chat.tsx:1943-1945`). Kontak dari halaman rujukan disimpan di rujukan, bukan percakapan (`ReferralService:226-229`).
5. **Desktop tidak punya pintu masuk "Lanjutkan chat dari HP lain" setelah kartu kenalan terisi.** Menu itu hanya ada di kebab ponsel (`chat.tsx:600-611`, bilah atas `lg:hidden`) dan di gelembung kenalan (`chat.tsx:724-731`).
6. **Lanjutkan di perangkat lain mengganti percakapan tamu yang sedang aktif tanpa peringatan.** Token sesi dan cookie langsung ditimpa (`ChatController:424-426`); percakapan tamu sebelumnya di perangkat itu tidak bisa dibuka lagi.
7. **Salinan sapaan tidak sesuai aturan dan SLA.** Gelembung pertama memakai emoji dan tanpa titik akhir ("Halo…! Saya TARA 👋 …", `chat.tsx:660-663`). Gelembung kedua menjanjikan "diselesaikan maksimal 7 hari kerja" (`chat.tsx:667-668`), padahal target selesai dampak Sedang dan Rendah 14 hari (`app/Enums/TicketImpact.php:27-33`).
8. **Klaim "NIK dan nomor HP disamarkan otomatis" berlebihan.** Penyamaran hanya berlaku untuk teks yang dikirim ke AI dan beberapa meta (`app/Modules/Ai/AiGateway.php:95`, `ReplyComposer:50`, `ReplyComposer:134`). Isi pesan disimpan dan ditampilkan apa adanya ke petugas dan di transkrip (`ChatService:36-42`, `ChatService:321-327`). Teks di `chat.tsx:1088-1089` perlu disesuaikan, misalnya "NIK dan nomor HP disamarkan sebelum dibaca TARA."
9. **Nama berkas transkrip memuat "sigap".** `transkrip-sigap-{REF}.txt` (`ChatController:376`) terlihat oleh warga. Nama internal lain (`sigap-chat-pending`, cookie `sigap_chat_tamu`, id `sigap-chat-contact`) tidak terlihat dan bisa dibiarkan demi kompatibilitas.
10. **Tombol aktivasi lama tetap aktif setelah dipakai atau dikirim ulang.** `activationLink` hanya memeriksa batas waktu (`ChatService:615-628`), sementara pemakaian atau kirim ulang menandai tautan lama `used_at` (`StaffRegistrationService:157-161`, `StaffRegistrationService:219-222`). Warga bisa menekan "Buat kata sandi" di pesan lama dan mendapat "Tautan tidak berlaku".
11. **Pesan `tiket_terbit` tidak punya tautan.** Teks menyebut "dapat dipantau di halaman Lacak Tiket", tetapi `SystemNotice` hanya merender tautan untuk jenis `survei` (`widget.tsx:546-553`), padahal meta `tiket.url` tersedia (`AdminController.php:452`).
12. **Chip contoh Beranda "Cek tiket TKT-261012-7KQ4MZ" kemungkinan besar menghasilkan "Tiket … tidak ditemukan."** (`beranda.tsx:56`, `TicketLookup:28-29`, `asisten.php:44`). Kesan pertama warga menjadi galat; lebih baik chip "Cek status tiket" tanpa nomor.
13. **Disclaimer "TARA bisa keliru…" tidak tampil di ponsel** (`chat.tsx:960`, `hidden sm:block`), padahal mayoritas warga memakai HP.
14. **Komentar dan perilaku tombol Aksesibilitas tidak cocok.** Komentar menyebut "buka lewat menu ☰" (`a11y.tsx:127`), kenyataannya ikon tersendiri di bilah atas (`chat.tsx:1140-1147`). Pada lebar 640–1023 px, tombol melayang (`sm:flex`, `a11y.tsx:175`) dan ikon bilah atas (`lg:hidden`) tampil bersamaan.
15. **Topik "Buatkan akun" tetap ditawarkan ke warga yang sudah login** (`chat.tsx:119-124`, `chat.tsx:1074-1085`, `chat.tsx:670-682`).
16. **Langkah panel untuk tiket ditolak menyesatkan.** "Ditindaklanjuti" tetap "Sedang berlangsung" dan "Selesai & penilaian" tidak pernah selesai; hanya ada lencana "Ditolak" (`chat.tsx:1235-1267`, `chat.tsx:1311-1315`). Langkah pertama selalu "Laporan diterima TARA" walau AI mati (`chat.tsx:1237`).
17. **Cabang "Data perlu diubah. Saya jelaskan di pesan berikutnya." tidak terjangkau dari layar.** Tombol "Kirim perbaikan" nonaktif bila koreksi kosong (`chat.tsx:1650`), sedangkan server menyiapkan teks untuk koreksi kosong (`ChatService:601-603`). Menjawab kartu lama setelah tiket terbit juga ikut membuka ulang percakapan (Temuan 1, `ChatController:307`).
18. **Penutupan "Tidak selesai" oleh petugas tidak memberi penjelasan ke warga.** Tidak ada pesan `ditutup` untuk hasil `tidak_selesai` (`ContactCenterController:72-77`); warga hanya melihat kartu kepuasan dan status "Percakapan diakhiri".
19. **Server tidak mewajibkan provinsi.** `StartChatRequest.php:40` `nullable`, sementara layar mewajibkannya (`chat.tsx:304-307`, `chat.tsx:1785`). Klien lain (API) bisa melewatinya.
20. **Tahapan halaman rujukan melompat dari 1 ke 3.** `Progress` hanya menerima 1 atau 3 (`rujukan.tsx:102`), sehingga "2. Isi di portal" tidak pernah menjadi tahap aktif.
21. **Tombol portal tetap aktif saat portal tidak dapat diakses** (`rujukan.tsx:104-112` vs `rujukan.tsx:175-184`). Label bawaan juga berbeda: "Lanjut ke {portal}" di halaman rujukan (`ReferralPublicController:43`) vs "Buka {portal}" di kartu chat (`app/Models/Portal.php:110`).
22. **Validasi kontak tidak seragam.** Rujukan menerima 8–20 digit apa pun (`ReferralPublicController:100`, galat "Tulis nomor WhatsApp atau alamat surel yang valid."), chat mewajibkan awalan 08/62 (`ChatController:185`, galat "Masukkan nomor WhatsApp (08…) atau alamat surel yang valid."). Placeholder juga berbeda ("08xxxxxxxxxx" vs "08xx-xxxx-xxxx" vs "08…").
23. **Pesan ganda setelah minta bantuan di rujukan.** Flash "Kendala Anda sudah kami terima. …" (`ReferralPublicController:109`) dan pita "Kendala Anda sudah diterima. …" (`rujukan.tsx:114-123`) tampil bersamaan.
24. **Halaman rujukan tertutup tidak punya tautan ke chat.** Teks "mulai chat baru di Contact Center" tanpa tombol (`rujukan.tsx:96-99`); halaman rujukan juga tidak punya jalan kembali ke `/chat` di status lain.
25. **Rujukan manual oleh petugas langsung menutup percakapan dan meminta penilaian** (`ContactCenterController:137`, `ChatService:158-160`), padahal rujukan belum berhasil. Warga diminta menilai sebelum urusannya tuntas.
26. **Tombol "Tanyakan ke petugas" muncul di setiap pesan `tidak_tahu`/`tidak_jelas` lama di riwayat** selama percakapan masih dengan AI (`chat.tsx:1469`, `widget.tsx:503`), bukan hanya yang terbaru.
27. **Kesalahan penilaian dan kepuasan diabaikan diam-diam.** `rate` dan `satisfy` memperbarui tampilan lebih dulu dan menelan galat jaringan (`chat.tsx:476-484`), sehingga warga mengira nilai tersimpan padahal belum.
