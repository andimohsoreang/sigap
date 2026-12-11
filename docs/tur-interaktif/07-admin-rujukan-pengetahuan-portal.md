# 07 · Panel admin: Rujukan, Basis Pengetahuan, Katalog Portal

Bagian ini merancang tur fitur, tips sekali tampil, dan latihan kasus untuk tiga kelompok halaman panel admin Contact Center Kementerian Transmigrasi:

1. **Rujukan** `/admin/rujukan`: daftar kerja petugas penanggung jawab yang mendampingi warga yang dirujuk ke portal lain sampai warga mengirim bukti dari portal tujuan.
2. **Basis Pengetahuan** `/admin/pengetahuan`, `/admin/pengetahuan/tinjau`, `/admin/pengetahuan/dokumen`, `/admin/pengetahuan/sumber`: sumber jawaban asisten AI.
3. **Katalog Portal** `/admin/portal`: daftar portal Kementerian yang boleh dirujuk asisten AI dan petugas.

Semua isi diambil dari kode di `sigap/`. Rujukan `file:baris` relatif terhadap `sigap/`. Format, kode tur (`F-`, `L-`, `T-`), dan nada popover mengikuti `00-aturan-penulisan.md`. Mode latihan mengikuti prinsip di `00-aturan-penulisan.md` dan rancangan teknis di `09-arsitektur-teknis.md`; bagian 6 dokumen ini merinci efek samping yang khusus untuk ketiga fitur ini.

Sumber kode utama:

| Area | Berkas |
|---|---|
| Rute | `routes/web.php:125-129` (halaman warga), `routes/web.php:166-200` (admin) |
| Jadwal | `bootstrap/app.php:27-51` |
| Hak akses | `app/Modules/Access/Feature.php`, `app/Http/Controllers/Controller.php:15-18` |
| Rujukan | `app/Http/Controllers/Web/ReferralController.php`, `app/Http/Controllers/Web/ReferralPublicController.php`, `app/Modules/Referral/ReferralService.php`, `app/Models/Referral.php`, `app/Models/ReferralEvent.php`, `app/Console/Commands/ReferralReminderCommand.php`, `resources/js/pages/admin/rujukan.tsx`, `resources/js/pages/public/rujukan.tsx` |
| Pengetahuan | `app/Http/Controllers/Web/KnowledgeController.php`, `KnowledgeDocumentController.php`, `KnowledgeSourceController.php`, `app/Models/KnowledgeArticle.php`, `KnowledgeDocument.php`, `KnowledgeSource.php`, `app/Models/Concerns/HasLegalBasis.php`, `app/Modules/Knowledge/**`, `resources/js/pages/admin/pengetahuan*.tsx`, `resources/js/components/sigap/legal-basis-fields.tsx` |
| Portal | `app/Http/Controllers/Web/PortalController.php`, `app/Models/Portal.php`, `app/Modules/Referral/PortalDirectory.php`, `PortalHealthCheck.php`, `app/Console/Commands/PortalCheckCommand.php`, `resources/js/pages/admin/portal.tsx` |
| Pemakai portal | `app/Modules/Assistant/ReplyComposer.php:124-232`, `app/Modules/Assistant/ResponsePolicy.php:61-64`, `app/Http/Controllers/Web/ContactCenterController.php:98-140`, `app/Http/Controllers/Web/AdminController.php:576-578`, `resources/js/pages/admin/chat.tsx:618-660` |

---

## 1. Peta hak akses

Ketiga halaman ada di grup rute `role:admin_kawasan,super_admin` (`routes/web.php:131`). Di dalamnya, setiap aksi diperiksa per fitur dan tingkat (`Lihat` / `Kelola`) lewat `requireFeature()` (`app/Http/Controllers/Controller.php:15-18`). Super Admin memiliki tingkat tertinggi semua fitur (`Feature::highest()`, `Feature.php:91-96`).

| Kunci fitur | Label menu (`Feature.php:30-48`) | Lihat (`Feature.php:62-82`) | Kelola |
|---|---|---|---|
| `rujukan` | Rujukan | "Daftar rujukan, catatan dan pesan; tandai berhasil, alihkan, atau tutup rujukan milik sendiri" | "Tandai berhasil, alihkan, atau tutup semua rujukan; papan beban petugas" |
| `pengetahuan` | Basis Pengetahuan | "Daftar artikel, dokumen, dan sumber resmi" | "Tulis draf artikel, unggah dokumen, tambah dan sinkron sumber" |
| `terbitkan_pengetahuan` | Terbitkan Pengetahuan | (tidak ada) | "Tinjau, terbitkan, kembalikan, dan hapus artikel, dokumen, sumber" |
| `portal` | Katalog Portal | "Daftar portal dan cek tautan" | "Tambah, ubah, dan hapus portal" |

Rincian per aksi, sesuai pemeriksaan di server:

| Aksi | Syarat di server | Rujukan kode |
|---|---|---|
| Buka `/admin/rujukan` | `rujukan` Lihat | `ReferralController.php:41` |
| Kirim pesan / simpan catatan pada rujukan **mana pun** | `rujukan` Lihat | `ReferralController.php:74-94` |
| Tandai berhasil, Alihkan, Tutup tidak berhasil | `rujukan` Kelola **atau** penanggung jawab rujukan itu | `ReferralController.php:140-144` |
| Centang "Tampilkan rujukan semua petugas" dan papan | `rujukan` Kelola | `ReferralController.php:45,69`, `rujukan.tsx:86,165` |
| Buka `/admin/pengetahuan`, `/dokumen`, `/sumber`, Uji pencarian, buka berkas | `pengetahuan` Lihat | `KnowledgeController.php:37`, `KnowledgeDocumentController.php:37,129`, `KnowledgeSourceController.php:37` |
| Tulis/ubah artikel, unggah dokumen, simpan usulan, proses ulang, tambah/ubah/ambil ulang sumber | `pengetahuan` Kelola | `KnowledgeController.php:77,92`, `KnowledgeDocumentController.php:72,100,118`, `KnowledgeSourceController.php:63,99,133,143` |
| Buka `/admin/pengetahuan/tinjau`, Terbitkan, Kembalikan, Hapus artikel/dokumen/situs | `terbitkan_pengetahuan` Kelola | `KnowledgeController.php:112,138,151,162`, `KnowledgeDocumentController.php:152`, `KnowledgeSourceController.php:156` |
| Buka `/admin/portal`, tombol "Cek" | `portal` Lihat | `PortalController.php:31,122` |
| "Portal baru", ubah, hapus/nonaktifkan | `portal` Kelola | `PortalController.php:76,86,101` |
| Merujuk warga dari Pesan Masuk ("Rujuk ke portal") | `pesan_masuk` Kelola | `ContactCenterController.php:105` |

Lencana angka di menu samping "Rujukan" berisi jumlah rujukan **milik pengguna sendiri** yang perlu tindakan (`app/Http/Middleware/HandleInertiaRequests.php:62`, `resources/js/layouts/admin-layout.tsx:187`).

---

## 2. Rujukan

### 2.1 Konsep

Rujukan dibuat ketika warga di chat diarahkan ke portal lain yang **dilacak sampai berhasil** (`track_completion`). Setiap rujukan punya satu penanggung jawab dan baru selesai bila bukti dari portal tujuan tercatat atau petugas menutupnya dengan alasan (`app/Models/Referral.php:10-18`, `ReferralService.php:19-31`).

Asal rujukan:

| Asal | Siapa penanggung jawab | Kode |
|---|---|---|
| Asisten AI menilai pesan warga sebagai aduan yang dilayani portal ber-pelacakan | Petugas yang sedang memegang percakapan; bila tidak ada, admin aktif berfitur Rujukan dengan rujukan terbuka paling sedikit | `ResponsePolicy.php:61-64`, `ReplyComposer.php:200-231`, `ReferralService.php:46-48,341-352` |
| Petugas menekan "Rujuk ke portal" di Pesan Masuk | Petugas itu sendiri; percakapan chat ditutup dengan hasil `rujuk_portal` | `chat.tsx:618-621`, `ContactCenterController.php:98-140` |

Kode rujukan berbentuk `RJK-yymmdd-XXXX` (`ReferralService.php:406-417`). Warga menerima kartu di chat berisi tautan pengantar `/rujukan/{token}` (token acak 48 karakter, `ReferralService.php:52`, `Referral.php:147-150`).

### 2.2 Status rujukan

| Nilai | Label (`Referral.php:38-44`) | Arti | Terbuka? |
|---|---|---|---|
| `dirujuk` | Dirujuk | Pengantar sudah diberikan, warga belum menekan tombol ke portal | Ya |
| `dibuka` | Portal dibuka | Warga menekan tombol portal di halaman pengantar (`ReferralService.php:82-90`) | Ya |
| `butuh_bantuan` | Butuh bantuan | Warga melaporkan kendala (`ReferralService.php:218-255`) | Ya |
| `berhasil` | Berhasil | Bukti tercatat, oleh warga atau petugas (`ReferralService.php:97-121`) | Tidak |
| `gagal` | Tidak berhasil | Ditutup petugas dengan alasan (`ReferralService.php:300-309`) | Tidak |

Jejak langkah (`ReferralEvent::LABELS`, `app/Models/ReferralEvent.php:13-25`) tampil di bagian "Riwayat (N langkah)" (`rujukan.tsx:381-417`): "Rujukan dibuat", "Penanggung jawab ditetapkan", "Penanggung jawab dialihkan", "Warga membuka portal tujuan", "Warga meminta bantuan", "Catatan tindak lanjut", "Pesan ke warga", "Pengingat tindak lanjut", "Warga diingatkan lewat chat", "Warga berhasil", "Ditutup tidak berhasil". Pelaku ditulis sebagai nama petugas, "Warga", nama asisten AI, atau "Sistem" (`ReferralController.php:193-198`).

### 2.3 Batas tindak lanjut

- Saat dibuat, `follow_up_due_at` = sekarang + **2 hari kerja** (Senin sampai Jumat) (`ReferralService.php:34,63,360-363`).
- Batas diperpanjang 2 hari kerja setiap kali petugas **menyimpan catatan** atau **mengirim pesan** (`ReferralService.php:264-288`). Pesan sukses catatan: "Catatan tindak lanjut disimpan. Batas tindak lanjut diperpanjang 2 hari kerja." (`ReferralController.php:81`).
- Membuka portal atau meminta bantuan **tidak** mengubah batas.

### 2.4 Arti tiga tab

Tab di layar hanya tiga (`rujukan.tsx:70-74`); server juga mengenal `semua` tetapi tidak ada tombolnya (`ReferralController.php:32`).

| Tab | Isi menurut kode (`ReferralController.php:146-155`, `Referral.php:119-125`) | Bahasa sederhana |
|---|---|---|
| "Perlu tindakan" | Terbuka **dan** (status `butuh_bantuan` **atau** batas tindak lanjut sudah lewat) | Warga minta tolong, atau sudah lebih dari 2 hari kerja tanpa kabar |
| "Menunggu warga" | Terbuka, bukan `butuh_bantuan`, dan batas belum lewat (atau kosong) | Warga sedang mengisi portal; belum perlu apa-apa |
| "Selesai" | Status `berhasil` atau `gagal` | Sudah ada bukti, atau ditutup dengan alasan |

Urutan daftar: `butuh_bantuan` paling atas, lalu batas terdekat, lalu terbaru; paling banyak 100 baris (`ReferralController.php:50-56`). Kotak "Cari nama atau RJK-…" hanya menyaring 100 baris yang sudah dimuat (`rujukan.tsx:92-96`).

Kalimat keadaan di setiap baris (`rujukan.tsx:256-262`):

| Kondisi | Teks |
|---|---|
| `butuh_bantuan` | "Warga minta bantuan" |
| `berhasil` | "Berhasil" |
| `gagal` | "Ditutup" |
| Terbuka dan batas lewat | "Belum ada kabar, hubungi warga" |
| Lainnya | "Menunggu warga sampai {tanggal}" |

Tiga angka di atas (`rujukan.tsx:107-116`): "Perlu tindakan" (merah bila lebih dari 0), "Sedang didampingi" (semua rujukan terbuka), "Berhasil 30 hari". Angka mengikuti cakupan yang sedang tampil (milik sendiri atau semua petugas).

### 2.5 Milik sendiri vs semua petugas

- Pengguna dengan `rujukan` **Kelola** membuka halaman dalam mode `milik=semua` secara bawaan; pengguna Lihat dalam mode `milik=saya` (`ReferralController.php:45`).
- Kotak centang "Tampilkan rujukan semua petugas" hanya tampil untuk Kelola (`rujukan.tsx:165-177`). Dalam mode semua petugas, baris menampilkan nama pendamping setelah nama portal (`rujukan.tsx:198-201`).
- "Papan penanggung jawab" (kolom "Petugas", "Didampingi", "Perlu tindakan", "Berhasil 30 hari") dikirim hanya untuk Kelola dan hanya memuat admin aktif yang punya rujukan aktif atau berhasil 30 hari (`ReferralController.php:226-243`). Di layar, papan hanya tampil bila **tidak ada rujukan yang sedang dibuka** (`rujukan.tsx:222`); lihat Temuan R-3.

### 2.6 Kotak "Langkah berikutnya"

Setiap rujukan menampilkan satu kotak berwarna dengan satu aksi utama (`rujukan.tsx:427-484`).

| Varian | Syarat | Judul kotak | Isi | Templat pesan yang terisi otomatis |
|---|---|---|---|---|
| Hijau | `berhasil` | "Selesai: warga berhasil" | "{Label bukti}: **KODE**. Tidak ada yang perlu dilakukan lagi." | (tidak ada) |
| Abu-abu tertutup | `gagal` | "Ditutup tidak berhasil" | Alasan penutupan | (tidak ada) |
| Kuning | `butuh_bantuan` | "Warga minta bantuan. Balas sekarang." | Kutipan kendala terakhir dari warga, atau "Warga mengalami kendala di portal tujuan." | "Halo Bapak/Ibu {nama depan}, kami sudah menerima kendala Anda. " |
| Merah | Terbuka dan batas lewat | "Belum ada kabar. Tanyakan ke warga." | "Lewat 2 hari kerja tanpa kode bukti dari {portal}." | "…apakah aduan Anda di {portal} sudah berhasil dikirim? Bila sudah, mohon kirim {label bukti} yang Anda terima. Bila ada kendala, balas pesan ini." |
| Abu-abu menunggu | Terbuka, belum lewat | "Menunggu warga. Belum perlu tindakan." | "Warga sedang mengisi {portal}. Anda diingatkan bila belum ada kabar sampai {tanggal jam}." | "…kami ingin memastikan aduan Anda di {portal} sudah terkirim. Bila sudah, mohon kirim {label bukti} yang Anda terima." |

Pada tiga varian terbuka:

- Kotak tulis (`Composer`, `rujukan.tsx:487-532`) terbuka langsung pada varian kuning dan merah. Pada varian menunggu, kotak tertutup dan diganti tombol "Kirim pengingat ke warga" (bila ada chat) atau "Catat hasil menghubungi warga" (bila tidak ada chat) (`rujukan.tsx:492-501`).
- Tautan "Warga sudah memberi {label bukti} lewat telepon? Masukkan di sini" hanya tampil bila `bisa_kelola` (penanggung jawab atau Kelola) (`rujukan.tsx:477-481`).

### 2.7 "Kirim ke warga" vs "Simpan catatan"

| | Rujukan berasal dari chat (`percakapan_id` ada) | Tidak ada chat (percakapan tamu sudah terhapus setelah 180 hari, `ChatConversation.php:151-159`, FK `nullOnDelete`) |
|---|---|---|
| Label kotak | "Pesan ke warga (masuk ke chat-nya)" | "Hubungi {kontak atau warga}, lalu tulis hasilnya" |
| Tombol | "Kirim ke warga" | "Simpan catatan" |
| Rute | `POST /admin/rujukan/{kode}/pesan` | `POST /admin/rujukan/{kode}/catatan` |
| Efek | Percakapan dibuka kembali bila sudah ditutup, **diambil alih** oleh pengirim, pesan terkirim sebagai pesan admin, batas +2 hari kerja, jejak "Pesan ke warga" (`ReferralService.php:271-288`) | Batas +2 hari kerja, jejak "Catatan tindak lanjut" (`ReferralService.php:264-268`) |
| Pesan sukses | "Pesan terkirim ke chat warga." | "Catatan tindak lanjut disimpan. Batas tindak lanjut diperpanjang 2 hari kerja." |

Bila ada chat tetapi petugas sudah menelepon dan tidak ingin mengirim apa pun ke chat, gunakan menu "Lainnya" → "Catat tanpa mengirim pesan" (hanya muncul bila rujukan terbuka dan ada chat, `rujukan.tsx:327-329`). Formulirnya berlabel "Catatan (tidak dikirim ke warga)" dengan tombol "Simpan catatan" (`rujukan.tsx:554-560`).

### 2.8 Aksi lain

| Aksi | Letak | Formulir | Aturan server | Hasil |
|---|---|---|---|---|
| Tandai berhasil | Tautan "...Masukkan di sini" di kotak langkah | "{Label bukti} dari warga", tombol "Tandai berhasil" (`rujukan.tsx:547-553`) | Penanggung jawab atau Kelola; 3-100 karakter; rujukan harus terbuka (`ReferralController.php:96-109`) | Status `berhasil`, kode disimpan dalam huruf besar, jejak "Warga berhasil" dengan pelaku petugas, warga menerima pesan konfirmasi di chat bila ada chat (`ReferralService.php:103-114`), log audit `referral.confirmed`. Pesan: "Rujukan ditandai berhasil." |
| Alihkan | "Lainnya" → "Alihkan ke petugas lain" (`rujukan.tsx:330-332`) | "Alihkan ke" berisi daftar admin aktif kecuali penanggung jawab sekarang, tombol "Alihkan" (`rujukan.tsx:581-596`) | Penanggung jawab atau Kelola; tujuan harus admin aktif (`ReferralController.php:111-123`) | `assigned_to` berganti, jejak "Penanggung jawab dialihkan" ("Dari A ke B."), notifikasi "Rujukan dialihkan ke Anda" ke petugas baru (`ReferralService.php:290-298`). Pesan: "Rujukan dialihkan ke {nama}." |
| Tutup tidak berhasil | "Lainnya" → "Tutup tidak berhasil" | "Alasan ditutup tanpa bukti", contoh isian "Mis. warga tidak dapat dihubungi 3× dalam 5 hari kerja", tombol "Tutup rujukan" (`rujukan.tsx:562-568`) | Penanggung jawab atau Kelola; alasan 10-1000 karakter; rujukan terbuka (`ReferralController.php:125-138`) | Status `gagal`, alasan tersimpan, jejak "Ditutup tidak berhasil", log audit `referral.failed`. Pesan: "Rujukan ditutup dengan alasan tercatat." Warga tidak diberi tahu. |
| Salin tautan pengantar | "Lainnya" → "Salin tautan pengantar untuk warga" (berubah menjadi "Tautan tersalin" 2,5 detik) (`rujukan.tsx:286-294,337-339`) | | Selalu tersedia | Menyalin `/rujukan/{token}`. Tautan ini adalah satu-satunya kunci halaman pengantar warga; kirim hanya ke warga yang bersangkutan. |
| Buka portal | "Lainnya" → "Buka {portal}" | | | Membuka halaman layanan portal di tab baru |
| Buka percakapan | "Lainnya" → "Buka percakapan chat" | | Bila ada chat | Ke `/admin/chat?tab=semua&conversation={id}` |

### 2.9 Bagaimana sisi warga mengisi halaman ini

Halaman pengantar `/rujukan/{token}` (`ReferralPublicController.php`, `resources/js/pages/public/rujukan.tsx`) tidak memerlukan login, tidak diindeks, dan tidak mengirim Referer ke portal tujuan (`ReferralPublicController.php:61-65`).

| Yang dilakukan warga | Rute | Perubahan di sistem | Yang terlihat petugas di `/admin/rujukan` |
|---|---|---|---|
| Menekan tombol portal (teks dari "Teks tombol" portal, bawaan "Lanjut ke {portal}") | `POST /rujukan/{token}/buka` | `dirujuk` → `dibuka`, jejak "Warga membuka portal tujuan" (`ReferralService.php:82-90`) | Baris tetap di "Menunggu warga"; Riwayat bertambah |
| Mengisi kotak bukti lalu "Simpan bukti" (`public/rujukan.tsx:279-320`) | `POST /rujukan/{token}/berhasil` | Status `berhasil`, jejak pelaku "Warga", notifikasi "Rujukan berhasil" ke penanggung jawab (`ReferralService.php:116-118`) | Pindah ke "Selesai", kotak hijau |
| Membalas kode di chat, misalnya "kodenya TT-2026-00123" | Chat biasa | `captureFromChat()` mengenali kode (maks 80 karakter, maks 6 kata, ada angka, bukan `TKT-`, bukan deret angka ≥10 digit seperti NIK/HP) dan langsung menandai berhasil (`ReferralService.php:130-167`, dipanggil di `ChatController.php:140`) | Sama seperti di atas |
| "Mengalami kendala?" → "Ceritakan kendalanya" → "Kirim ke petugas" (`public/rujukan.tsx:344-383`) | `POST /rujukan/{token}/bantuan` | Status `butuh_bantuan`, kontak baru disimpan bila diisi, percakapan dibuka kembali dan diserahkan ke penanggung jawab dengan alasan `rujukan`, pesan sistem "Kendala Anda sudah kami terima. Petugas penanggung jawab akan membantu di percakapan ini.", notifikasi "Warga butuh bantuan" (`ReferralService.php:218-255`) | Pindah ke "Perlu tindakan" paling atas, kotak kuning berisi kutipan kendala; percakapan juga muncul di Pesan Masuk |
| Menulis lagi tentang hal yang sama di chat ketika rujukan ke portal itu masih terbuka | Chat | Asisten tidak membuat rujukan kedua; pesan dianggap kendala (`ReplyComposer.php:206-210`) | Sama seperti "Mengalami kendala?" |

### 2.10 Penjadwal dan notifikasi

| Jadwal | Perintah | Isi | Rujukan |
|---|---|---|---|
| Senin-Jumat, tiap jam, antara 08:00 dan 17:00 (zona waktu aplikasi) | `sigap:pantau-rujukan` | (1) Warga yang dirujuk ≥20 jam lalu, status `dirujuk`/`dibuka`, punya chat, belum pernah diingatkan, menerima pesan "Apakah aduan Anda di {portal} sudah terkirim? Balas pesan ini dengan {label bukti} yang Anda terima. Bila mengalami kendala, tulis kendalanya di sini." (sekali per rujukan, jejak "Warga diingatkan lewat chat"). (2) Rujukan "Perlu tindakan" yang belum diingatkan hari ini mendapat jejak "Pengingat tindak lanjut", dan penanggung jawab menerima satu notifikasi "Rujukan perlu tindak lanjut" berisi jumlahnya | `bootstrap/app.php:32`, `ReferralReminderCommand.php`, `ReferralService.php:175-211,316-335` |

Notifikasi ke penanggung jawab dikirim lewat `NotificationService` dengan judul surel "[Contact Center] {judul} — {kode}" dan tombol "Buka rujukan" ke `/admin/rujukan?rujukan={kode}` (`ReferralService.php:388-404`): "Rujukan baru", "Rujukan berhasil", "Warga butuh bantuan", "Rujukan dialihkan ke Anda", "Rujukan perlu tindak lanjut".

### 2.11 Tur fitur Rujukan

### F-RUJUKAN-01 · Daftar kerja penanggung jawab

- **Untuk:** admin dengan `rujukan` Lihat (admin kawasan atau Super Admin)
- **Halaman:** /admin/rujukan
- **Muncul:** ditawarkan saat pertama membuka halaman; bisa diulang dari Pusat Panduan
- **Tujuan:** pengguna paham arti tiga tab dan tahu bahwa setiap rujukan hanya punya satu langkah berikutnya
- **Butuh data:** minimal satu rujukan di daftar. Bila daftar kosong, langkah 4 sampai 7 menyorot pesan kosong "Tidak ada yang perlu dikerjakan sekarang." dan menawarkan latihan L-RUJUKAN-01 (data latihan) sebagai gantinya

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `rujukan.kpi` (rujukan.tsx:107) | Ringkasan rujukan Anda | Angka "Perlu tindakan" yang merah berarti ada warga yang menunggu Anda. "Sedang didampingi" adalah semua rujukan yang belum selesai. | Klik "Lanjut" |
| 2 | `rujukan.tabs` (rujukan.tsx:127) | Tiga keadaan rujukan | "Perlu tindakan" berisi warga yang minta bantuan atau sudah lewat 2 hari kerja tanpa kabar. Kerjakan tab ini lebih dulu. | Klik "Lanjut" |
| 3 | `rujukan.tab-menunggu` (rujukan.tsx:129, tombol tab bernilai `menunggu`) | Menunggu warga | Di sini warga sedang mengisi portal tujuan dan belum perlu dihubungi. Rujukan pindah ke "Perlu tindakan" sendiri bila batasnya lewat. | Klik "Lanjut" |
| 4 | `rujukan.cari` (rujukan.tsx:157) | Cari rujukan | Ketik nama warga atau kode yang diawali RJK-. Pencarian berlaku untuk daftar yang sedang tampil. | Klik "Lanjut" |
| 5 | `rujukan.daftar` (rujukan.tsx:180) | Satu baris, satu keadaan | Setiap baris menyebut portal tujuan dan keadaannya dalam satu kalimat. Pilih baris untuk melihat langkah berikutnya. | Pengguna mengklik salah satu baris |
| 6 | `rujukan.langkah` (rujukan.tsx:356) | Langkah berikutnya | Kotak ini menyebut apa yang perlu Anda lakukan sekarang. Warnanya kuning bila warga minta bantuan, merah bila belum ada kabar. | Klik "Lanjut" |
| 7 | `rujukan.riwayat` (rujukan.tsx:382) | Riwayat rujukan | Semua langkah tercatat di sini, termasuk saat warga membuka portal dan pengingat dari sistem. | Klik "Lanjut" |
| 8 | `rujukan.lainnya` (rujukan.tsx:318) | Aksi yang jarang dipakai | Alihkan, tutup, salin tautan pengantar, dan buka percakapan ada di menu "Lainnya". | Klik "Selesai" |

- **Varian:**
  - Lihat, bukan penanggung jawab rujukan yang dibuka: menu "Lainnya" tidak memuat "Alihkan ke petugas lain" dan "Tutup tidak berhasil", dan tautan "Masukkan di sini" tidak tampil. Langkah 8 memakai teks: "Menu "Lainnya" berisi salin tautan pengantar dan pembuka percakapan. Alihkan dan tutup hanya untuk penanggung jawabnya."
  - Kelola: setelah langkah 4 disisipkan langkah dari F-RUJUKAN-03 no 1 (kotak centang).
  - Layar HP (`< lg`): daftar dan detail tidak tampil bersamaan (`rujukan.tsx:110,123,212`). Langkah 6 dan 7 baru dijalankan setelah pengguna mengklik baris; tambah langkah 6a menyorot tombol kembali `rujukan.kembali` (rujukan.tsx:300) dengan teks "Ketuk panah ini untuk kembali ke daftar."
- **Selesai kalau:** pengguna mencapai langkah 8, atau mengklik sebuah baris dan menutup tur setelah langkah 6.

### F-RUJUKAN-02 · Menangani satu rujukan

- **Untuk:** penanggung jawab rujukan (`rujukan` Lihat) atau `rujukan` Kelola
- **Halaman:** /admin/rujukan?rujukan={kode}
- **Muncul:** ditawarkan saat pengguna pertama kali membuka rujukan yang terbuka; bisa diulang dari Pusat Panduan
- **Tujuan:** pengguna tahu bedanya mengirim pesan ke warga, mencatat tanpa pesan, dan menandai berhasil
- **Butuh data:** satu rujukan terbuka milik pengguna. Bila tidak ada, tur dijalankan pada rujukan latihan (lihat 6.1)

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `rujukan.langkah` (rujukan.tsx:356) | Baca keadaannya | Judul kotak menyebut keadaan rujukan dan apa yang perlu dilakukan. Isi pesan sudah disiapkan dari templat. | Klik "Lanjut" |
| 2 | `rujukan.pesan` (rujukan.tsx:514) | Pesan masuk ke chat warga | Pesan ini terkirim ke chat warga dan Anda mengambil alih percakapannya. Ubah isinya bila perlu sebelum mengirim. | Klik "Lanjut" |
| 3 | `rujukan.kirim` (rujukan.tsx:523) | Kirim ke warga | Setelah terkirim, batas tindak lanjut diperpanjang 2 hari kerja. Rujukan pindah ke "Menunggu warga". | Klik "Lanjut" |
| 4 | `rujukan.masukkan-bukti` (rujukan.tsx:478) | Bukti lewat telepon | Bila warga menyebutkan kodenya lewat telepon, masukkan di sini. Rujukan langsung selesai dan warga diberi tahu di chat. | Klik "Lanjut" |
| 5 | `rujukan.kontak` (rujukan.tsx:361) | Ringkasan dan kontak | Ringkasan aduan dan kontak warga ada di sini. Bila kontak kosong, hubungi warga lewat chat. | Klik "Lanjut" |
| 6 | `rujukan.lainnya` (rujukan.tsx:318) | Catat tanpa mengirim | Sudah menelepon dan tidak perlu mengirim pesan? Pilih "Catat tanpa mengirim pesan" di menu ini. | Klik "Selesai" |

- **Varian:**
  - Rujukan tanpa chat: langkah 2 dan 3 menyorot elemen yang sama tetapi teksnya: "Hubungi warga lewat kontak yang tercatat, lalu tulis hasilnya di sini." dan "Catatan memperpanjang batas tindak lanjut 2 hari kerja. Catatan tidak dikirim ke warga." Langkah 6 dilewati (menu tidak memuat "Catat tanpa mengirim pesan").
  - Keadaan menunggu: kotak tulis tertutup. Langkah 2 menyorot `rujukan.buka-tulis` (rujukan.tsx:494) dengan teks "Belum perlu tindakan. Tombol ini membuka pesan pengingat bila Anda tetap ingin menyapa warga." dan menunggu klik.
  - Pengguna Lihat yang bukan penanggung jawab: langkah 4 dilewati.
  - Rujukan sudah selesai: tur tidak ditawarkan.
- **Selesai kalau:** pengguna mencapai langkah 6 (atau 5 untuk rujukan tanpa chat).

### F-RUJUKAN-03 · Memantau rujukan semua petugas

- **Untuk:** `rujukan` Kelola (termasuk Super Admin)
- **Halaman:** /admin/rujukan
- **Muncul:** ditawarkan sekali setelah F-RUJUKAN-01 selesai, hanya untuk Kelola
- **Tujuan:** pemantau tahu cara melihat beban tiap petugas dan mengambil alih rujukan yang tertinggal
- **Butuh data:** minimal satu admin dengan rujukan aktif. Papan hanya tampil saat tidak ada rujukan yang dibuka; tur memulai dengan membuka halaman pada tab yang kosong atau meminta pengguna menutup detail (lihat Temuan R-3)

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `rujukan.semua-petugas` (rujukan.tsx:166) | Semua petugas | Centang untuk melihat rujukan semua petugas. Nama pendamping tampil di setiap baris. | Klik "Lanjut" |
| 2 | `rujukan.papan` (rujukan.tsx:223) | Papan penanggung jawab | Kolom "Perlu tindakan" yang merah menunjukkan petugas yang tertinggal. Hubungi petugasnya atau alihkan rujukannya. | Klik "Lanjut" |
| 3 | `rujukan.lainnya` (rujukan.tsx:318) | Bertindak atas nama petugas | Dengan akses Kelola Anda dapat menandai berhasil, mengalihkan, atau menutup rujukan siapa pun. Setiap tindakan tercatat di Riwayat. | Klik "Selesai" |

- **Varian:** layar HP menampilkan papan di bawah daftar; langkah 2 menggulir ke papan.
- **Selesai kalau:** langkah 3 tercapai.

### 2.12 Tips sekali tampil Rujukan

| Kode | Pemicu | Sorot | Teks |
|---|---|---|---|
| T-RUJUKAN-01 | Pertama kali rujukan berstatus `butuh_bantuan` tampil di daftar pengguna | `rujukan.daftar` (baris pertama) | Warga ini menekan "Mengalami kendala?" di halaman pengantar. Percakapannya juga sudah masuk ke Pesan Masuk Anda. |
| T-RUJUKAN-02 | Pertama kali ada rujukan milik pengguna yang masuk "Perlu tindakan" karena batas lewat | `rujukan.tab-perlu-tindakan` (rujukan.tsx:129) | Rujukan ini lewat 2 hari kerja tanpa kode bukti. Tanyakan ke warga atau catat hasil menghubunginya. |
| T-RUJUKAN-03 | Pertama kali pengguna membuka menu "Lainnya" pada rujukan yang punya chat | `rujukan.salin-tautan` (rujukan.tsx:337) | Tautan pengantar adalah kunci halaman warga tanpa login. Kirim hanya ke warga yang bersangkutan. |
| T-RUJUKAN-04 | Pertama kali pengguna membuka rujukan berstatus `berhasil` yang ditandai oleh warga lewat chat | `rujukan.riwayat` | Warga cukup membalas kodenya di chat dan sistem mencatatnya otomatis. Tidak ada yang perlu Anda lakukan. |

---

## 3. Basis Pengetahuan

### 3.1 Dari mana asisten AI menjawab

Asisten AI hanya memakai dua jenis sumber (subjudul `pengetahuan.tsx:285`, `KnowledgeRetriever.php:333,371`):

1. **Artikel** berstatus `terbit` (cache `knowledge:published`, dihapus otomatis setiap simpan/hapus, `KnowledgeArticle.php:61-66`).
2. **Kutipan** dari Sumber Resmi yang **aktif**: situs resmi yang diambil berkala dan berkas PDF/DOCX yang diunggah (`KnowledgeSource.php:12-16`).

Pencarian bersifat leksikal BM25 tanpa embedding dan tanpa memanggil model AI (`KnowledgeRetriever.php:15`), sehingga "Uji pencarian" aman dipakai saat latihan.

### 3.2 Status artikel dan siapa yang memindahkannya

Status: `draf` ("Draf"), `ditinjau` ("Ditinjau"), `terbit` ("Terbit") (`KnowledgeArticle.php:19-25`, `pengetahuan.tsx:78`).

| Dari → ke | Siapa | Caranya | Kode |
|---|---|---|---|
| (baru) → `draf` / `ditinjau` | `pengetahuan` Kelola | "Artikel baru", pilih Status "Draf" atau "Ditinjau", "Simpan artikel" | `KnowledgeController.php:75-88` |
| (baru atau ubah) → `terbit` diminta, tanpa hak terbit | `pengetahuan` Kelola tanpa `terbitkan_pengetahuan` | Pilihan status tertulis "Ajukan untuk terbit"; server menyimpannya sebagai `ditinjau` dan menampilkan "Artikel disimpan dan menunggu persetujuan Super Admin sebelum dipakai AI." | `pengetahuan.tsx:429`, `KnowledgeController.php:191-203` |
| `terbit` → diubah oleh editor tanpa hak terbit | `pengetahuan` Kelola | Menyimpan perubahan dengan status tetap "Ajukan untuk terbit" membuat artikel menjadi `ditinjau`, sehingga **berhenti dipakai AI** sampai disetujui lagi | `KnowledgeController.php:90-103` |
| (baru atau ubah) → `terbit` langsung | `pengetahuan` Kelola **dan** `terbitkan_pengetahuan` Kelola | Status "Terbit (dipakai AI)". Pesan "Artikel terbit dan langsung dipakai asisten AI." | `pengetahuan.tsx:429`, `KnowledgeController.php:202` |
| `ditinjau` → `terbit` | `terbitkan_pengetahuan` Kelola | Tombol "Terbitkan" di baris tabel (hanya untuk baris Ditinjau) atau di Tinjau berurutan | `pengetahuan.tsx:226-236`, `KnowledgeController.php:149-158` |
| `ditinjau` → `draf` | `terbitkan_pengetahuan` Kelola | "Perlu diperbaiki" → isi catatan (opsional) → "Kembalikan ke draf". Pesan "Artikel dikembalikan ke draf untuk diperbaiki." Catatan hanya masuk Log Aktivitas | `pengetahuan-tinjau.tsx:133-163`, `KnowledgeController.php:136-146` |
| apa pun → dihapus | `terbitkan_pengetahuan` Kelola | Ikon tempat sampah → "Yakin hapus" | `pengetahuan.tsx:249-276`, `KnowledgeController.php:160-169` |

Kotak informasi di atas tabel menjelaskan batas hak kepada pengguna:

- Lihat saja: "Anda dapat membaca artikel[ dan menerbitkan artikel yang menunggu tinjauan]. Menulis dan mengubah artikel butuh akses Kelola dari Super Admin." (`pengetahuan.tsx:325-330`)
- Kelola tanpa hak terbit: "Artikel yang Anda tulis atau ubah akan berstatus **Ditinjau** sampai disetujui petugas yang berwenang menerbitkan. Setelah terbit, artikel langsung dipakai asisten AI." (`pengetahuan.tsx:331-336`)

### 3.3 Isian artikel

Panel samping "Artikel baru" / "Ubah artikel" / "Lihat artikel" (`pengetahuan.tsx:338-449`):

| Isian | Wajib | Keterangan |
|---|---|---|
| "Judul (pertanyaan warga)" | Ya | Contoh "Apa syarat menjadi peserta transmigrasi?" |
| "Jawaban" | Ya | 10 sampai 10.000 karakter (`KnowledgeArticle::MAX_BODY`); isi utuh dikirim ke asisten |
| "Kategori" | | Saran dari kategori yang sudah ada |
| "Sumber resmi", "Rujukan (halaman / pasal)", "Tautan dokumen resmi" | | Tampil ke warga sebagai label sumber (`KnowledgeArticle::sourceLabel()`) |
| "Dasar hukum", "Tanggal penetapan", "Status aturan" ("Berlaku" / "Sudah diganti" / "Belum diketahui"), "Diganti oleh" | "Diganti oleh" wajib bila status "Sudah diganti" | Label dikirim ke model; bila dua sumber berbeda, asisten memilih yang "Berlaku" (`HasLegalBasis.php:36-51`, `legal-basis-fields.tsx:84-90`) |
| "Kata kunci tambahan" | | Istilah warga, dipisah koma; menambah peluang artikel ditemukan |
| "Status" | Ya | Lihat 3.2 |
| "Tinjau ulang pada" | | Lihat 3.4 |

Tabel artikel (`pengetahuan.tsx:148-280`) memuat kolom "Judul & sumber" (dengan penanda "· dari dokumen" bila dibuat dari dokumen), "Status", "Tinjau ulang", "Dipakai AI" ("{n}× dipakai" dan "{p}% membantu" atau "Belum ada penilaian"), serta aksi. Filter "Semua status" tersedia.

### 3.4 Tanggal tinjau ulang

- `review_at` hanya penanda. Artikel dianggap lewat bila tanggalnya sudah lewat dan bukan hari ini (`KnowledgeArticle.php:91-94`).
- Kolom "Tinjau ulang" menampilkan "Lewat · {tanggal}" berwarna merah (`pengetahuan.tsx:188-206`). Angka "Lewat tanggal tinjau" hanya menghitung artikel **terbit** yang lewat (`KnowledgeController.php:65`).
- Tanggal ini **tidak** menghentikan artikel dipakai AI dan tidak memicu pengingat apa pun (lihat Temuan P-4).

### 3.5 Uji pencarian

Kartu "Uji pencarian" (`pengetahuan.tsx:512-599`): "Tulis pertanyaan seperti warga. Artikel terbit yang ditemukan menjadi sumber jawaban AI." Tombol "Cari" memuat ulang hanya data `probe` (`?uji=`).

| Hasil | Arti |
|---|---|
| Daftar bernomor [1], [2], … dengan "skor · cakupan%" | Lima artikel terbit teratas; cakupan = persentase kata pertanyaan yang tercakup |
| "Tidak ada artikel yang cocok; AI menjawab dari kutipan di bawah." | Hanya kutipan Sumber Resmi yang cocok |
| "Kutipan Sumber Resmi yang ikut dikirim" | Kutipan yang ikut dikirim; tautannya membuka sumbernya di `/admin/pengetahuan/sumber?sumber=` |
| "Tidak ada artikel atau kutipan yang cocok. AI akan menjawab "belum menemukan informasi resmi" dan menawarkan petugas." | Pertanyaan ini akan masuk "Belum bisa dijawab AI" |

Halaman Sumber Resmi punya kartu serupa "Uji pertanyaan warga" yang hanya menguji kutipan (`pengetahuan-sumber.tsx:447-470`).

### 3.6 "Belum bisa dijawab AI"

- Isi: pertanyaan warga 30 hari terakhir yang dijawab asisten dengan jenis `tidak_tahu` (tidak menemukan sumber), dikelompokkan menurut teks dan diurutkan dari yang paling sering, maksimal 10 (`KnowledgeController.php:211-230`). Teks pertanyaan sudah disamarkan saat disimpan (`ReplyComposer.php:134,150`).
- Pertanyaan kebijakan tanpa sumber juga dicatat di sini (`ReplyComposer.php:128-136`).
- Tombol "Buat artikel" (hanya `pengetahuan` Kelola) membuka panel "Artikel baru" dengan judul terisi pertanyaan itu (`pengetahuan.tsx:490-499`, `openNew()` di `pengetahuan.tsx:99-105`).
- Pertanyaan tidak hilang dari daftar setelah artikel dibuat; ia keluar sendiri setelah 30 hari tanpa kemunculan baru.

### 3.7 Dokumen resmi → usulan tanya-jawab

Halaman "Buat artikel dari dokumen resmi" (`pengetahuan-dokumen.tsx`), langkah di atas: "Unggah dokumen", "Tinjau usulan AI", "Simpan sebagai draf".

Alur di belakang:

1. "Unggah PDF/DOCX resmi" → pilih berkas → "Unggah & proses". Validasi: PDF atau DOCX, maks 20 MB (`KnowledgeDocumentController.php:74-77`). Pesan: "Dokumen diunggah. Isinya sedang dibaca untuk kutipan asisten dan usulan artikel."
2. Job `ProcessKnowledgeDocument` (antrean, sekali coba, batas 300 detik) (`ProcessKnowledgeDocument.php`). Halaman memuat ulang tiap 3 detik selama status "Sedang diproses…" (`pengetahuan-dokumen.tsx:75-80`).
3. Teks per halaman dibaca. DOCX tidak berhalaman: setiap bagian berjudul dihitung satu halaman (`KnowledgeDocumentService.php:144-156`). Bila tidak ada teks: "Tidak ada teks yang dapat dibaca. Dokumen hasil pindai (gambar) belum didukung."
4. **Sebelum AI dipanggil**, isi berkas langsung dibuat menjadi Sumber Resmi berjenis berkas yang **aktif** dan kutipannya bisa dipakai asisten (`KnowledgeDocumentService.php:57-66`, kolom `is_active` bawaan `true`). Subjudul halaman menyebut ini: "Isi dokumen langsung dapat dikutip asisten AI (lihat Sumber Resmi)." Lihat Temuan P-1.
5. AI (tugas `UsulArtikel`) dipanggil per potongan ±24.000 karakter, maks 24 usulan (`KnowledgeDocumentService.php:28-31,68-75,191-219`). Ini **memakai token AI**.
6. Setiap usulan berisi judul, jawaban, kategori, halaman, tanda "Cek angka/tanggal" (bila jawabannya berangka), dan "Mirip artikel terbit: "…"" (bila judulnya mirip artikel yang ada). Usulan yang mirip tidak dicentang otomatis (`pengetahuan-dokumen.tsx:70`).
7. Petugas mengedit judul/jawaban bila perlu, mencentang, lalu "Simpan {n} sebagai draf". Bilah bawah mengingatkan "dipilih · masuk sebagai **draf**, belum dipakai AI" (`pengetahuan-dokumen.tsx:376-388`). Server membuat artikel `draf` dengan Sumber = nama berkas tanpa ekstensi dan Rujukan = "Hal. N" atau "Bagian N" (`KnowledgeDocumentService.php:106-137`), lalu mengarah ke `/admin/pengetahuan` dengan pesan "{n} artikel disimpan sebagai draf. Tinjau lalu terbitkan agar dipakai AI."
8. Lencana "Hal. N" membuka berkas di halaman itu (`#page=N`) untuk dicocokkan.
9. Bila gagal: kartu merah berisi alasan dan tombol "Proses ulang" (Kelola) (`pengetahuan-dokumen.tsx:280-297`). Bila AI tidak dapat dihubungi, dokumen tetap "siap" dengan pesan galat yang tidak ditampilkan (Temuan P-2).
10. Hapus dokumen (`terbitkan_pengetahuan` Kelola): ikon tempat sampah → "Yakin hapus". Berkas dan kutipannya dihapus; artikel yang sudah dibuat tetap ada (`KnowledgeDocumentController.php:150-160`).

### 3.8 Sumber Resmi

Halaman "Sumber Resmi" (`pengetahuan-sumber.tsx`). Spanduk hijau: "{n} kutipan aktif dari {m} sumber. Hanya situs {daftar domain} (dan subdomainnya) yang dapat didaftarkan. Situs diambil ulang otomatis tiap Senin dini hari; kutipan diganti hanya bila isinya berubah. Artikel Basis Pengetahuan yang sudah terbit tetap diutamakan." (`pengetahuan-sumber.tsx:118-126`).

| Hal | Isi menurut kode |
|---|---|
| Domain yang diizinkan | Bawaan `transmigrasi.go.id`, `peraturan.bpk.go.id`, `peraturan.go.id` beserta subdomain; dapat diubah lewat `KNOWLEDGE_ALLOWED_HOSTS` (`config/services.php:97-101`). Juga ditolak: alamat dengan nama pengguna/kata sandi dan port selain 80/443 (`OfficialWebFetcher.php:25-40`). Pesan galat: "Hanya situs resmi yang diizinkan: … (beserta subdomainnya)." |
| Tambah situs | "Tambah situs resmi": "Alamat halaman" (wajib), "Nama (opsional)", centang "Ikuti tautan di bagian yang sama" ("Ambil juga halaman lain di bawah alamat ini serta PDF/DOCX yang ditautkan (maks. 25 halaman)."), tombol "Tambah & ambil". Alamat yang sudah ada ditolak: "Alamat ini sudah terdaftar." (`KnowledgeSourceController.php:61-95`) |
| Status sumber | "Menunggu", "Sedang diambil", "Siap", "Gagal" (`pengetahuan-sumber.tsx:72`). Halaman memuat ulang tiap 4 detik selama ada yang diproses |
| Aktif saat dibuat | Ya. Begitu siap, kutipannya langsung dipakai asisten (Temuan P-1) |
| Ambil ulang | "Ambil ulang" per sumber atau "Ambil ulang semua situs" (hanya situs aktif) (`KnowledgeSourceController.php:131-152`) |
| Jadwal | `sigap:sinkron-sumber` setiap Senin 02:00 zona waktu aplikasi, hanya situs aktif (`bootstrap/app.php:38`, `SinkronSumberCommand.php`). Lihat Temuan P-5 |
| Ganti kutipan | Hanya bila isi berubah (hash); tanggal "isi berubah" diperbarui (`SourceIngestor.php:61-74`) |
| Gagal ambil ulang | Pesan galat tampil; bila ada kutipan lama: "Kutipan dari pengambilan terakhir yang berhasil tetap dipakai." (`pengetahuan-sumber.tsx:372-380`) |
| Sakelar | "Dipakai asisten AI" (aktif/nonaktif), "Ikuti tautan di bagian yang sama" (situs) atau "Warga boleh membuka berkas dari tautan sumber" (berkas) (`pengetahuan-sumber.tsx:382-397`) |
| Dasar hukum | Formulir "Simpan dasar hukum" per sumber (Kelola) (`pengetahuan-sumber.tsx:265-294`) |
| Hapus | Hanya situs, `terbitkan_pengetahuan` Kelola. Berkas cukup dinonaktifkan di sini; menghapusnya dari halaman dokumen (`KnowledgeSourceController.php:154-166`) |

### 3.9 Tinjau berurutan

Tombol "Tinjau berurutan ({n})" muncul bila pengguna punya hak terbit dan ada artikel Ditinjau (`pengetahuan.tsx:288-294`). Halaman "Tinjau artikel" (`pengetahuan-tinjau.tsx`):

1. Satu artikel per layar, urut dari ID terkecil. Penghitung "Sisa {n} artikel · {m} dilewati".
2. Angka, jangka waktu, nominal, dan pasal diberi tanda kuning; keterangan "Bertanda kuning = angka, jangka waktu, atau pasal. Pastikan sama persis dengan sumbernya." (`pengetahuan-tinjau.tsx:94-97,204-232`).
3. Kotak sumber: "Buka sumber" bila ada tautan; bila tidak: "Tidak ada tautan sumber. Sebaiknya dikembalikan."
4. Tombol "Terbitkan" baru aktif setelah centang "Isi artikel, terutama bagian bertanda kuning, sudah saya cocokkan dengan sumbernya." (`pengetahuan-tinjau.tsx:123-131,166-173`).
5. "Perlu diperbaiki" → "Apa yang perlu diperbaiki? (opsional)" → "Kembalikan ke draf".
6. "Lewati" menyimpan ID di `?lewati=` lalu menampilkan artikel berikutnya. "Ubah sendiri" membuka `/admin/pengetahuan?edit={id}` (formulir terbuka otomatis, `pengetahuan.tsx:126-132`).
7. Antrean habis: "Semua artikel sudah ditinjau." atau "Tidak ada lagi artikel di antrean ini." dengan tombol "Tinjau yang dilewati" / "Kembali".

### 3.10 Tur fitur Basis Pengetahuan

### F-PENGETAHUAN-01 · Kenali Basis Pengetahuan

- **Untuk:** `pengetahuan` Lihat
- **Halaman:** /admin/pengetahuan
- **Muncul:** ditawarkan saat pertama membuka halaman; bisa diulang dari Pusat Panduan
- **Tujuan:** pengguna paham bahwa hanya artikel Terbit dan kutipan Sumber Resmi yang dipakai AI, dan tahu cara mengujinya
- **Butuh data:** daftar artikel (boleh kosong: langkah 3 menyorot pesan "Belum ada artikel."), daftar "Belum bisa dijawab AI" (boleh kosong: teks "Belum ada pertanyaan yang tidak terjawab.")

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pengetahuan.statistik` (pengetahuan.tsx:313) | Empat angka penting | Hanya artikel "Terbit" yang dipakai asisten AI. "Menunggu tinjauan" berisi artikel yang belum disetujui. | Klik "Lanjut" |
| 2 | `pengetahuan.aksi` (pengetahuan.tsx:287) | Sumber jawaban lain | Selain artikel, asisten mengutip situs dan berkas resmi dari "Sumber Resmi". Dokumen resmi bisa diubah menjadi usulan artikel. | Klik "Lanjut" |
| 3 | `pengetahuan.tabel` (pengetahuan.tsx:452) | Daftar artikel | Kolom "Dipakai AI" menunjukkan seberapa sering artikel dipakai dan dinilai membantu. Klik judul untuk membaca isinya. | Klik "Lanjut" |
| 4 | `pengetahuan.uji` (pengetahuan.tsx:527) | Uji pencarian | Tulis pertanyaan seperti warga lalu klik "Cari". Artikel yang muncul di sini yang akan dipakai AI. | Pengguna mengklik "Cari" (`?uji=` terisi) |
| 5 | `pengetahuan.uji-hasil` (pengetahuan.tsx:548) | Baca hasilnya | Angka pertama adalah skor, angka kedua cakupan kata pertanyaan. Bila kosong, AI akan menawarkan petugas. | Klik "Lanjut" |
| 6 | `pengetahuan.belum-terjawab` (pengetahuan.tsx:470) | Belum bisa dijawab AI | Pertanyaan warga 30 hari terakhir yang tidak menemukan sumber. Yang paling sering ditanyakan ada di atas. | Klik "Selesai" |

- **Varian:**
  - Kelola: langkah 6 ditambah kalimat kedua diganti "Klik "Buat artikel" untuk menulis jawabannya." Tambah langkah 7 menyorot `pengetahuan.artikel-baru` (pengetahuan.tsx:306): "Artikel baru": "Tulis jawaban resmi beserta sumbernya. Artikel Anda menunggu persetujuan sebelum dipakai AI." (versi tanpa hak terbit) atau "Pilih status "Terbit (dipakai AI)" hanya setelah isinya dicocokkan dengan sumber." (versi dengan hak terbit).
  - Hak terbit: bila ada artikel Ditinjau, tambah langkah yang menyorot `pengetahuan.tinjau-berurutan` (pengetahuan.tsx:289): "Tinjau satu per satu": "Artikel yang menunggu persetujuan dapat ditinjau berurutan di sini."
  - Layar HP: kartu Uji pencarian berada di bawah tabel; langkah 4 menggulir ke kartu.
- **Selesai kalau:** langkah terakhir tercapai.

### F-PENGETAHUAN-02 · Menulis artikel

- **Untuk:** `pengetahuan` Kelola
- **Halaman:** /admin/pengetahuan (panel "Artikel baru")
- **Muncul:** ditawarkan saat pengguna pertama kali membuka panel "Artikel baru" atau "Ubah artikel"
- **Tujuan:** pengguna mengisi artikel lengkap dengan sumber dan memahami arti status
- **Butuh data:** tidak ada

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pengetahuan.form-judul` (pengetahuan.tsx:358) | Judul berupa pertanyaan | Tulis judul seperti warga bertanya. Asisten mencocokkan pertanyaan warga dengan judul dan isi ini. | Klik "Lanjut" |
| 2 | `pengetahuan.form-jawaban` (pengetahuan.tsx:365) | Jawaban resmi | Gunakan langkah bernomor untuk prosedur. Tulis angka dan jangka waktu persis seperti di dokumen sumber. | Klik "Lanjut" |
| 3 | `pengetahuan.form-sumber` (pengetahuan.tsx:386) | Sumber dan tautan | Isi nama dokumen, halaman atau pasal, dan tautannya. Peninjau mencocokkan artikel dengan sumber ini. | Klik "Lanjut" |
| 4 | `pengetahuan.form-dasar-hukum` (pengetahuan.tsx:408) | Dasar hukum | Bila dua sumber berbeda, asisten memakai yang berstatus "Berlaku". Isi hanya dari naskah peraturan resmi. | Klik "Lanjut" |
| 5 | `pengetahuan.form-kata-kunci` (pengetahuan.tsx:414) | Istilah warga | Tambahkan istilah yang biasa dipakai warga, dipisah koma. Ini membantu artikel ditemukan. | Klik "Lanjut" |
| 6 | `pengetahuan.form-status` (pengetahuan.tsx:421) | Status artikel | "Draf" belum dipakai AI. "Ajukan untuk terbit" mengirim artikel ke peninjau. | Klik "Lanjut" |
| 7 | `pengetahuan.form-tinjau-ulang` (pengetahuan.tsx:433) | Tanggal tinjau ulang | Isi tanggal untuk memeriksa ulang artikel, misalnya saat aturan biasa berubah. Artikel yang lewat tanggal ditandai merah. | Klik "Selesai" |

- **Varian:** pengguna dengan hak terbit: langkah 6 berteks "Pilih "Terbit (dipakai AI)" hanya bila isinya sudah dicocokkan. Artikel terbit langsung dipakai asisten." Saat mengubah artikel terbit tanpa hak terbit, tampilkan T-PENGETAHUAN-02.
- **Selesai kalau:** langkah 7 tercapai. Tur tidak menekan "Simpan artikel".

### F-PENGETAHUAN-03 · Tinjau berurutan

- **Untuk:** `terbitkan_pengetahuan` Kelola
- **Halaman:** /admin/pengetahuan/tinjau
- **Muncul:** ditawarkan saat pertama membuka halaman
- **Tujuan:** peninjau mencocokkan angka dengan sumber sebelum menerbitkan
- **Butuh data:** minimal satu artikel Ditinjau. Bila kosong, tur hanya menyorot `pengetahuan-tinjau.selesai` (pengetahuan-tinjau.tsx:62) dengan teks "Belum ada artikel yang menunggu. Coba latihan L-PENGETAHUAN-02 untuk mencoba alurnya."

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pengetahuan-tinjau.sisa` (pengetahuan-tinjau.tsx:55) | Antrean tinjauan | Artikel ditampilkan satu per satu. Setelah Anda memutuskan, artikel berikutnya langsung tampil. | Klik "Lanjut" |
| 2 | `pengetahuan-tinjau.isi` (pengetahuan-tinjau.tsx:90) | Cocokkan yang bertanda kuning | Angka, jangka waktu, nominal, dan pasal diberi tanda kuning. Pastikan sama persis dengan sumbernya. | Klik "Lanjut" |
| 3 | `pengetahuan-tinjau.sumber` (pengetahuan-tinjau.tsx:101) | Buka sumbernya | Klik "Buka sumber" untuk membaca dokumen asli. Artikel tanpa tautan sumber sebaiknya dikembalikan. | Klik "Lanjut" |
| 4 | `pengetahuan-tinjau.cek` (pengetahuan-tinjau.tsx:123) | Konfirmasi pencocokan | Centang ini setelah selesai mencocokkan. Tombol "Terbitkan" baru aktif setelahnya. | Pengguna mencentang |
| 5 | `pengetahuan-tinjau.aksi` (pengetahuan-tinjau.tsx:165) | Putuskan | "Terbitkan" membuat artikel langsung dipakai AI. "Perlu diperbaiki" mengembalikannya ke draf, "Lewati" menundanya. | Klik "Selesai" |

- **Varian:** bila pengguna juga punya `pengetahuan` Kelola, tambahkan satu kalimat pada langkah 5 melalui popover terpisah di `pengetahuan-tinjau.ubah` (pengetahuan-tinjau.tsx:188): "Kesalahan kecil bisa Anda perbaiki sendiri lewat "Ubah sendiri"." Tanpa Kelola, langkah ini dilewati (formulir terbuka hanya-baca).
- **Selesai kalau:** langkah 5 tercapai. Tur tidak menekan "Terbitkan".

### F-PENGETAHUAN-04 · Artikel dari dokumen resmi

- **Untuk:** `pengetahuan` Lihat (langkah 1 sampai 2 dan 4); `pengetahuan` Kelola untuk langkah unggah dan simpan
- **Halaman:** /admin/pengetahuan/dokumen
- **Muncul:** ditawarkan saat pertama membuka halaman
- **Tujuan:** pengguna tahu bahwa isi dokumen langsung dikutip asisten dan usulan AI masuk sebagai draf
- **Butuh data:** boleh kosong. Bila belum ada dokumen, langkah 4 sampai 6 menyorot "Unggah dokumen untuk mulai." dan menawarkan L-PENGETAHUAN-03

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pengetahuan-dokumen.langkah` (pengetahuan-dokumen.tsx:112) | Tiga langkah | Unggah dokumen, periksa usulan dari AI, lalu simpan yang benar sebagai draf. | Klik "Lanjut" |
| 2 | `pengetahuan-dokumen.unggah` (pengetahuan-dokumen.tsx:145) | Unggah PDF atau Word | Pakai PDF teks atau .docx resmi, maksimal 20 MB. Hasil pindai berupa gambar belum dapat dibaca. | Klik "Lanjut" |
| 3 | `pengetahuan-dokumen.unggah` (pengetahuan-dokumen.tsx:145) | Langsung dikutip | Begitu terbaca, isi dokumen langsung dapat dikutip asisten. Pastikan hanya dokumen resmi yang berlaku yang diunggah. | Klik "Lanjut" |
| 4 | `pengetahuan-dokumen.daftar` (pengetahuan-dokumen.tsx:175) | Dokumen terunggah | Pilih dokumen untuk melihat usulannya. Angka "tersimpan" menunjukkan usulan yang sudah menjadi draf. | Klik "Lanjut" |
| 5 | `pengetahuan-dokumen.usulan` (pengetahuan-dokumen.tsx:314, usulan pertama) | Periksa setiap usulan | Klik lencana halaman untuk membuka halaman sumbernya. Usulan bertanda "Cek angka/tanggal" perlu dicocokkan lebih teliti. | Klik "Lanjut" |
| 6 | `pengetahuan-dokumen.simpan` (pengetahuan-dokumen.tsx:377) | Simpan sebagai draf | Usulan terpilih masuk sebagai draf dan belum dipakai AI. Draf tetap perlu diajukan dan diterbitkan. | Klik "Selesai" |

- **Varian:** Lihat saja: langkah 2, 3, dan 6 dilewati; tombol aksi utama di Basis Pengetahuan tertulis "Dokumen resmi" (`pengetahuan.tsx:302`). Hak terbit: tambah langkah di tombol hapus `pengetahuan-dokumen.hapus` (pengetahuan-dokumen.tsx:258): "Menghapus dokumen juga menghapus kutipannya. Artikel yang sudah dibuat tetap ada."
- **Selesai kalau:** langkah terakhir tercapai.

### F-PENGETAHUAN-05 · Sumber Resmi

- **Untuk:** `pengetahuan` Lihat; langkah 2 sampai 3 dan 6 sampai 7 untuk Kelola
- **Halaman:** /admin/pengetahuan/sumber
- **Muncul:** ditawarkan saat pertama membuka halaman
- **Tujuan:** pengguna paham situs mana yang boleh didaftarkan, kapan isinya diperbarui, dan cara menghentikan sebuah sumber
- **Butuh data:** minimal satu sumber agar langkah 5 sampai 7 bisa menyorot detail. Bila kosong, langkah 5 sampai 7 dilewati

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pengetahuan-sumber.ringkasan` (pengetahuan-sumber.tsx:118) | Situs yang diizinkan | Hanya situs resmi pada daftar ini dan subdomainnya yang dapat didaftarkan. Situs diambil ulang otomatis tiap pekan. | Klik "Lanjut" |
| 2 | `pengetahuan-sumber.tambah` (pengetahuan-sumber.tsx:131) | Tambah situs resmi | Tempel alamat halaman yang berisi informasi untuk warga. Begitu siap, kutipannya langsung dipakai asisten. | Klik "Lanjut" |
| 3 | `pengetahuan-sumber.ikuti-tautan` (pengetahuan-sumber.tsx:163) | Ikuti tautan | Centang bila halaman lain di bawah alamat ini juga perlu diambil. Paling banyak 25 halaman. | Klik "Lanjut" |
| 4 | `pengetahuan-sumber.daftar-situs` (pengetahuan-sumber.tsx:184) | Situs dan berkas | Berkas yang diunggah di halaman dokumen resmi otomatis masuk ke daftar "Berkas unggahan". Pilih sumber untuk melihat kutipannya. | Pengguna mengklik satu sumber |
| 5 | `pengetahuan-sumber.detail` (pengetahuan-sumber.tsx:306) | Detail sumber | Di sini terlihat jumlah kutipan, berapa kali dirujuk, dan tanggal terakhir diambil. | Klik "Lanjut" |
| 6 | `pengetahuan-sumber.sakelar` (pengetahuan-sumber.tsx:382) | Hentikan sementara | Hapus centang "Dipakai asisten AI" bila isi sumber sedang tidak berlaku. Kutipannya tetap tersimpan. | Klik "Lanjut" |
| 7 | `pengetahuan-sumber.dasar-hukum` (pengetahuan-sumber.tsx:280) | Dasar hukum sumber | Isi status aturan agar asisten tahu mana yang berlaku bila dua sumber berbeda. | Klik "Lanjut" |
| 8 | `pengetahuan-sumber.uji` (pengetahuan-sumber.tsx:447) | Uji kutipan | Tulis pertanyaan seperti warga untuk melihat kutipan mana yang ikut dikirim ke asisten. | Klik "Selesai" |

- **Varian:** Lihat saja: langkah 2, 3, 6, 7 dilewati (sakelar tampil tetapi nonaktif). Sumber berstatus gagal dengan kutipan lama: tampilkan T-PENGETAHUAN-04.
- **Selesai kalau:** langkah 8 tercapai.

### 3.11 Tips sekali tampil Basis Pengetahuan

| Kode | Pemicu | Sorot | Teks |
|---|---|---|---|
| T-PENGETAHUAN-01 | Pengguna berhak terbit dan `stats.ditinjau` > 0 untuk pertama kali | `pengetahuan.tinjau-berurutan` (pengetahuan.tsx:289) | Ada artikel yang menunggu persetujuan Anda. Tinjau berurutan agar cepat selesai. |
| T-PENGETAHUAN-02 | Pengguna tanpa hak terbit membuka "Ubah artikel" pada artikel berstatus Terbit | `pengetahuan.form-status` (pengetahuan.tsx:421) | Menyimpan perubahan akan mengembalikan artikel ke status Ditinjau. Artikel berhenti dipakai AI sampai disetujui lagi. |
| T-PENGETAHUAN-03 | `stats.lewat_tinjau` > 0 untuk pertama kali | `pengetahuan.statistik` | Ada artikel terbit yang lewat tanggal tinjau. Artikel itu masih dipakai AI, jadi periksa isinya. |
| T-PENGETAHUAN-04 | Pertama kali membuka sumber berstatus Gagal yang masih punya kutipan | `pengetahuan-sumber.galat` (pengetahuan-sumber.tsx:372) | Pengambilan terakhir gagal, tetapi kutipan lama masih dipakai. Klik "Ambil ulang" setelah situsnya pulih. |
| T-PENGETAHUAN-05 | Pertama kali usulan dokumen bertanda "Mirip artikel terbit" tampil | lencana mirip (pengetahuan-dokumen.tsx:363) | Usulan ini mirip artikel yang sudah terbit, jadi tidak dicentang otomatis. Simpan hanya bila isinya berbeda. |

---

## 4. Katalog Portal

### 4.1 Isian portal

Panel "Portal baru" / "Ubah {nama}" (`portal.tsx:307-531`), validasi di `PortalController.php:130-159`:

| Bagian | Isian | Wajib | Dipakai oleh |
|---|---|---|---|
| "Identitas" | "Nama" | Ya | Semua tampilan |
| | "Kode" (huruf kecil, angka, tanda hubung; unik) | Ya | Kode yang dipilih AI dan petugas; divalidasi ulang agar kode karangan tidak sampai ke warga (`PortalDirectory.php:31-34`) |
| | "Untuk": "Publik" / "Internal (khusus pegawai)" | Ya | Internal tidak pernah dikirim ke AI dan tidak bisa dirujuk |
| | "Urutan" ("Angka kecil tampil lebih dulu") | | Urutan katalog |
| | "Aktif" | | Hanya aktif yang dipakai dan dicek tiap jam |
| "Tautan" | "Alamat beranda" | Ya | Cadangan tujuan tombol |
| | "Halaman layanan" ("Tujuan tombol utama di halaman pengantar, mis. halaman Buat Pengaduan") | | `destination()` = halaman layanan bila ada, selain itu beranda (`Portal.php:79-83`). Alamat inilah yang dicek |
| | "Teks tombol" | | Tombol di pengantar, bawaan "Lanjut ke {nama}" (pengantar) atau "Buka {nama}" (kartu chat) |
| "Untuk AI" | "Kegunaan" ("Dibaca AI untuk memilih portal") | Ya | Dikirim ke model dan ke pencocokan kata kunci |
| | "Keterangan" | | Dikirim ke model (dipotong 300 karakter bersama Kegunaan) dan tampil di pengantar |
| | "Kata kunci" ("Istilah warga, pisahkan dengan koma") | | Pencocokan kata kunci (`PortalDirectory.php:55-93`) |
| "Pengantar untuk warga" | "Langkah" ("Satu langkah per baris") | | Daftar langkah di `/rujukan/{token}` |
| | "Yang perlu disiapkan" ("Satu butir per baris") | | Daftar persiapan di pengantar |
| | "Pengelola" | | Disebut di pesan rujukan AI dan pengantar |
| | "Kontak" | | Pengantar |
| "Pelacakan" | "Lacak sampai warga berhasil" ("Rujukan ke portal ini punya petugas penanggung jawab dan baru selesai setelah warga memasukkan bukti.") | | Hanya portal publik; server memaksa `false` untuk internal (`PortalController.php:152-155`) |
| | "Label bukti" ("Nama bukti yang diminta dari warga", contoh "Kode tracking") | | Tampil hanya bila pelacakan dicentang; bawaan "Nomor bukti" (`ReferralService.php:354-357`) |

### 4.2 Publik, internal, dan pelacakan

| Jenis portal | AI menyebutnya? | AI membuat rujukan? | Petugas bisa merujuk dari chat? |
|---|---|---|---|
| Internal | Tidak (`PortalDirectory.php:24-28`) | Tidak | Tidak (`ContactCenterController.php:108`) |
| Publik, aktif, tanpa pelacakan | Ya, sebagai kartu portal di jawaban ("portal_tersedia") bila tidak ada sumber jawaban (`ReplyComposer.php:138-144`) | Tidak | Tidak tampil di daftar "Rujuk ke portal" (`AdminController.php:576`) |
| Publik, aktif, dilacak | Ya | Ya, bila pesan warga dinilai aduan (`ResponsePolicy.php:61-64`) dan portal dapat diakses | Ya, lewat "Rujuk ke portal" (`chat.tsx:618-660`); portal yang tidak dapat diakses tampil nonaktif dengan teks "Sedang tidak dapat diakses" |
| Nonaktif | Tidak | Tidak | Tidak |

Daftar portal untuk AI disimpan di cache 10 menit (`PortalDirectory.php:24`) dan dihapus setiap portal disimpan (`Portal.php:57-62`).

### 4.3 "Cek" dan ketersediaan

- Tombol "Cek" ada di setiap baris untuk semua pemegang `portal` Lihat (`portal.tsx:242-251`). Ia mengirim `GET` ke `destination()` dengan batas 8 detik (`PortalHealthCheck.php:17-35`).
- **Status HTTP di bawah 500 dianggap dapat diakses**, termasuk 401, 403, dan 404. Hanya galat jaringan, waktu habis, atau 5xx yang dianggap "Tidak dapat diakses" (`PortalHealthCheck.php:12-13,23`). Lihat Temuan PT-1.
- Hasil: "{nama} dapat diakses." atau "{nama} tidak dapat diakses. AI tidak akan merujuk warga ke portal ini sampai pulih." (`PortalController.php:124-126`).
- Kolom "Tautan" menampilkan "Dapat diakses" / "Tidak dapat diakses" / "Belum dicek", serta "HTTP {kode} · {waktu relatif}" (`portal.tsx:592-607`). Angka "Tidak dapat diakses" di atas menghitung portal aktif yang putus.
- Otomatis: `sigap:cek-portal` setiap jam untuk semua portal aktif (`bootstrap/app.php:33`, `PortalCheckCommand.php`).
- Akibat bila tidak dapat diakses:
  - Asisten AI tidak merujuk; percakapan diteruskan ke petugas dengan alasan `portal_gangguan` (`ReplyComposer.php:202-204`).
  - Petugas tidak dapat memilih portal itu di "Rujuk ke portal" (UI saja, lihat Temuan PT-2).
  - Pengantar yang sudah terkirim menampilkan "{portal} sedang tidak dapat diakses. Coba beberapa saat lagi, atau beri tahu kami di bagian "Mengalami kendala?"." (`public/rujukan.tsx:104-111`).
  - Rujukan yang sudah ada tidak berubah status.

### 4.4 Nonaktifkan vs hapus

| | Nonaktifkan | Hapus |
|---|---|---|
| Kapan | Portal sudah pernah dipakai untuk rujukan, atau hanya ingin berhenti sementara | Portal belum pernah dipakai merujuk warga |
| Cara | Matikan "Aktif" di formulir, atau tombol "Nonaktifkan portal" di dialog hapus | Ikon tempat sampah → "Hapus portal" |
| Dialog | Judul "{nama} tidak bisa dihapus", isi "Portal ini sudah dipakai untuk {n} rujukan warga, dan riwayat rujukan itu tetap menunjuk ke portal ini. Agar asisten AI dan petugas berhenti merujuk warga ke sini, nonaktifkan portal." | Judul "Hapus {nama}?", isi "Portal dihapus dari katalog, dan asisten AI serta petugas tidak bisa lagi merujuk warga ke portal ini. Penghapusan tidak bisa dibatalkan." |
| Server | `PUT` dengan `is_active=false` | Ditolak bila ada rujukan: "Portal {nama} tidak bisa dihapus: … Nonaktifkan saja agar riwayat rujukannya tetap utuh." (`PortalController.php:99-111`); FK `restrictOnDelete` juga menjaga |
| Riwayat | Rujukan lama tetap utuh dan tautan pengantar tetap bisa dibuka | Tidak ada riwayat yang hilang karena hanya portal tanpa rujukan yang bisa dihapus |

Baris portal nonaktif tampil pudar dengan pil "Nonaktif" (`portal.tsx:214,579`).

### 4.5 Tur fitur Katalog Portal

### F-PORTAL-01 · Membaca katalog dan mengecek tautan

- **Untuk:** `portal` Lihat
- **Halaman:** /admin/portal
- **Muncul:** ditawarkan saat pertama membuka halaman
- **Tujuan:** pengguna paham portal mana yang ditawarkan ke warga dan cara mengecek portal yang dikeluhkan tidak bisa dibuka
- **Butuh data:** minimal satu portal (katalog resmi sudah diisi lewat migrasi). Bila kosong, langkah 3 sampai 5 menyorot "Belum ada portal di katalog."

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `portal.statistik` (portal.tsx:293) | Ringkasan katalog | "Dilacak sampai berhasil" adalah portal yang rujukannya didampingi petugas. Angka merah "Tidak dapat diakses" perlu diperhatikan. | Klik "Lanjut" |
| 2 | `portal.kolom-untuk` (portal.tsx:201) | Publik atau khusus pegawai | Portal "Khusus pegawai" tidak pernah ditawarkan ke warga, baik oleh asisten AI maupun petugas. | Klik "Lanjut" |
| 3 | `portal.kolom-tautan` (portal.tsx:592) | Keadaan tautan | Sistem mengecek portal aktif setiap jam. Portal yang tidak dapat diakses tidak dirujuk sampai pulih. | Klik "Lanjut" |
| 4 | `portal.cek` (portal.tsx:242, baris pertama) | Cek sekarang | Bila warga bilang portal tidak bisa dibuka, klik "Cek" untuk memeriksanya saat ini juga. | Pengguna mengklik "Cek" |
| 5 | `portal.kolom-rujukan` (portal.tsx:224) | Rujukan 30 hari | Jumlah warga yang dirujuk ke portal ini dan yang berhasil dalam 30 hari terakhir. | Klik "Selesai" |

- **Varian:** Kelola: tambahkan langkah dari F-PORTAL-02 no 1. Layar HP: tabel menjadi kartu; langkah 2, 3, 5 menyorot label di dalam kartu pertama.
- **Selesai kalau:** pengguna mengklik "Cek" di langkah 4 dan mencapai langkah 5. Catatan: "Cek" pada portal sungguhan adalah aksi nyata yang aman (hanya membaca), tetapi hasilnya memengaruhi asisten AI. Di tur, langkah 4 boleh dilewati dengan "Lanjut".

### F-PORTAL-02 · Mengisi data portal

- **Untuk:** `portal` Kelola
- **Halaman:** /admin/portal (panel "Portal baru" / "Ubah {nama}")
- **Muncul:** ditawarkan saat pertama membuka panel
- **Tujuan:** pengguna tahu isian mana yang dibaca AI, mana yang dibaca warga, dan kapan pelacakan dinyalakan
- **Butuh data:** tidak ada

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `portal.baru` (portal.tsx:287) | Portal baru | Tambahkan hanya portal resmi Kementerian Transmigrasi. Setiap perubahan langsung dipakai asisten AI. | Pengguna mengklik "Portal baru" |
| 2 | `portal.form-identitas` (portal.tsx:320) | Identitas | Kode dipakai sistem untuk mengenali portal dan tidak boleh sama. Pilih "Internal" untuk portal khusus pegawai. | Klik "Lanjut" |
| 3 | `portal.form-tautan` (portal.tsx:371) | Tujuan tombol | Isi "Halaman layanan" bila warga harus langsung ke halaman tertentu. Alamat inilah yang dicek setiap jam. | Klik "Lanjut" |
| 4 | `portal.form-ai` (portal.tsx:406) | Dibaca asisten AI | "Kegunaan" dan "Kata kunci" menentukan kapan asisten menyarankan portal ini. Pakai istilah yang biasa dipakai warga. | Klik "Lanjut" |
| 5 | `portal.form-pengantar` (portal.tsx:446) | Dibaca warga | Langkah dan hal yang perlu disiapkan tampil di halaman pengantar warga. Tulis satu butir per baris. | Klik "Lanjut" |
| 6 | `portal.form-pelacakan` (portal.tsx:487) | Lacak sampai berhasil | Nyalakan bila warga harus didampingi sampai mendapat bukti. Isi "Label bukti" sesuai nama bukti di portal itu. | Klik "Selesai" |

- **Varian:** saat "Untuk" diubah ke Internal, langkah 6 berteks "Pelacakan tidak tersedia untuk portal internal."
- **Selesai kalau:** langkah 6 tercapai. Tur tidak menekan "Simpan portal".

### 4.6 Tips sekali tampil Katalog Portal

| Kode | Pemicu | Sorot | Teks |
|---|---|---|---|
| T-PORTAL-01 | `stats.putus` > 0 untuk pertama kali | `portal.statistik` | Ada portal yang tidak dapat diakses. Asisten AI meneruskan warga ke petugas sampai portal itu pulih. |
| T-PORTAL-02 | Pertama kali pengguna Kelola membuka dialog hapus untuk portal yang sudah punya rujukan | `portal.dialog-hapus` (portal.tsx:535) | Portal yang sudah dipakai tidak bisa dihapus agar riwayat rujukan tetap utuh. Nonaktifkan untuk menghentikan rujukan baru. |
| T-PORTAL-03 | Pertama kali "Cek" menghasilkan "Dapat diakses" dengan HTTP 4xx | `portal.kolom-tautan` | Portal menjawab dengan kode 4xx, jadi server hidup. Buka tautannya sendiri untuk memastikan halamannya benar. |

---

## 5. Latihan kasus

Semua latihan memakai mode latihan (bagian 6). Nama warga, nomor, dan kode di bawah adalah contoh.

### L-RUJUKAN-01 · Warga minta bantuan, petugas membalas, warga mengirim kode lewat chat

- **Situasi:** Ibu Sri Wahyuni (contoh) mengadu di chat situs bahwa sertifikat lahan usahanya tumpang tindih. Asisten AI merujuknya ke portal pengaduan lahan yang dilacak, dengan label bukti "Kode tracking". Sehari kemudian ia membuka pengantar, menekan "Mengalami kendala?", dan menulis "Formulirnya minta NIB, saya tidak punya."
- **Pemeran:** penanggung jawab rujukan, `rujukan` Lihat. Untuk melihat percakapan di Pesan Masuk tidak diperlukan dalam latihan ini.
- **Alur nyata di sistem:**
  1. AI membuat rujukan `RJK-…` dengan status `dirujuk`, penanggung jawab ditetapkan, notifikasi "Rujukan baru" dikirim bila penanggung jawab bukan pembuat (`ReferralService.php:46-79`).
  2. Warga membuka portal: `dibuka` (`ReferralService.php:82-90`).
  3. Warga mengirim kendala: `butuh_bantuan`, percakapan dibuka kembali dan diserahkan ke penanggung jawab, pesan sistem ke warga, notifikasi "Warga butuh bantuan" (`ReferralService.php:218-255`). Rujukan muncul paling atas di "Perlu tindakan", lencana menu bertambah.
  4. Petugas membalas lewat "Kirim ke warga": pesan masuk ke chat, petugas mengambil alih percakapan, batas +2 hari kerja, jejak "Pesan ke warga" (`ReferralService.php:271-288`). Status tetap `butuh_bantuan` (lihat Temuan R-5).
  5. Warga membalas di chat "kodenya TT-2026-00123": `captureFromChat()` mengenali kode, rujukan `berhasil`, warga menerima "Terima kasih. Kode tracking Anda di … tercatat: TT-2026-00123. …", penanggung jawab menerima notifikasi "Rujukan berhasil" (`ReferralService.php:97-138`).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `rujukan.tab-perlu-tindakan` (rujukan.tsx:129) | Ada warga yang minta bantuan | Rujukan latihan Ibu Sri ada di tab "Perlu tindakan". Buka tab ini. | Pengguna mengklik tab "Perlu tindakan" |
| 2 | `rujukan.daftar` (baris latihan) | Paling atas | Warga yang minta bantuan selalu di urutan teratas. Klik barisnya. | Pengguna mengklik baris latihan |
| 3 | `rujukan.langkah` (rujukan.tsx:356) | Baca kendalanya | Kotak kuning mengutip kendala yang ditulis warga. Balas di kotak pesan di bawahnya. | Klik "Lanjut" |
| 4 | `rujukan.pesan` (rujukan.tsx:514) | Lengkapi balasan | Lanjutkan templat dengan jalan keluarnya, misalnya NIB tidak wajib dan kolomnya boleh dikosongkan. | Isi pesan berubah dari templat |
| 5 | `rujukan.kirim` (rujukan.tsx:523) | Kirim ke warga | Pesan masuk ke chat warga dan batas tindak lanjut diperpanjang 2 hari kerja. | Pengguna mengklik "Kirim ke warga" |
| 6 | `rujukan.riwayat` (rujukan.tsx:382) | Tercatat di riwayat | Balasan Anda tercatat sebagai "Pesan ke warga". Sekarang warga latihan akan membalas dengan kodenya. | Klik "Lanjut" (simulator mengirim balasan warga) |
| 7 | `rujukan.langkah` | Rujukan selesai | Warga cukup membalas kode di chat dan sistem menandai rujukan berhasil. Tidak ada yang perlu Anda lakukan lagi. | Kotak hijau "Selesai: warga berhasil" tampil |
| 8 | `rujukan.tab-selesai` (rujukan.tsx:129) | Pindah ke Selesai | Rujukan yang berhasil pindah ke tab "Selesai" beserta kode buktinya. | Klik "Selesai" |

- **Data latihan:** satu rujukan latihan berlabel "Latihan" milik pengguna: portal latihan dilacak (label bukti "Kode tracking"), percakapan chat latihan, status `butuh_bantuan`, jejak "Rujukan dibuat" (pelaku asisten AI), "Penanggung jawab ditetapkan", "Warga membuka portal tujuan", "Warga meminta bantuan" dengan catatan "Formulirnya minta NIB, saya tidak punya." Pada langkah 6, simulator memanggil jalur yang sama dengan `captureFromChat()` pada rujukan latihan dengan teks "kodenya TT-2026-00123". **Tidak boleh terjadi:** pesan ke chat warga sungguhan, pengambilalihan percakapan sungguhan, notifikasi atau surel "Rujukan berhasil", perubahan lencana menu, masuk KPI/papan/angka "Rujukan 30 hari" di Katalog Portal.
- **Kesalahan yang sering terjadi:** petugas mengirim templat tanpa jawaban atas kendala (langkah 4 menunggu isi berubah); petugas menandai berhasil sendiri padahal warga belum memberi kode (tautan "Masukkan di sini" tidak disorot di latihan ini).
- **Hasil yang terlihat:** kotak hijau "Selesai: warga berhasil" dengan "Kode tracking: TT-2026-00123", Riwayat berisi "Pesan ke warga" dan "Warga berhasil".

### L-RUJUKAN-02 · Warga memberi kode lewat telepon, petugas menandai berhasil

- **Situasi:** Bapak Yohanes Lado (contoh) menelepon call center dan menyebut kode dari portal tujuan "tt-2026-00456". Ia tidak sempat membalas di chat.
- **Pemeran:** penanggung jawab rujukan (`rujukan` Lihat), atau pemegang `rujukan` Kelola.
- **Alur nyata di sistem:** tautan "Warga sudah memberi kode tracking lewat telepon? Masukkan di sini" membuka formulir "Kode tracking dari warga"; "Tandai berhasil" memanggil `POST /admin/rujukan/{kode}/berhasil` (`ReferralController.php:96-109`). Kode disimpan dalam huruf besar, status `berhasil`, `closed_by` = petugas, jejak "Warga berhasil" dengan pelaku petugas, warga menerima pesan konfirmasi di chat bila ada chat, log audit `referral.confirmed`. Tidak ada notifikasi ke penanggung jawab karena petugas sendiri yang mencatat (`ReferralService.php:116`).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `rujukan.tab-menunggu` (rujukan.tsx:129) | Cari rujukannya | Rujukan Bapak Yohanes masih menunggu warga. Buka tab "Menunggu warga". | Pengguna mengklik tab |
| 2 | `rujukan.daftar` (baris latihan) | Pilih rujukan | Klik baris rujukan latihan untuk Bapak Yohanes. | Pengguna mengklik baris |
| 3 | `rujukan.masukkan-bukti` (rujukan.tsx:478) | Kode dari telepon | Warga menyebut kodenya lewat telepon. Klik tautan ini untuk mencatatnya. | Pengguna mengklik tautan |
| 4 | `rujukan.form-tambahan` (rujukan.tsx:577) | Tulis kodenya | Ketik kode persis seperti yang disebut warga. Huruf kecil otomatis menjadi huruf besar. | Isian bukti berisi minimal 3 karakter |
| 5 | `rujukan.form-kirim` (rujukan.tsx:620) | Tandai berhasil | Rujukan langsung selesai dan warga menerima konfirmasi di chat-nya. | Pengguna mengklik "Tandai berhasil" |
| 6 | `rujukan.langkah` | Tercatat | Kode tersimpan sebagai bukti dan Riwayat menyebut Anda sebagai pencatatnya. | Klik "Selesai" |

- **Data latihan:** rujukan latihan berstatus `dibuka`, batas belum lewat, dengan percakapan latihan. **Tidak boleh terjadi:** pesan konfirmasi ke chat sungguhan, log audit tanpa tanda latihan, perubahan KPI "Berhasil 30 hari" dan angka "berhasil" portal.
- **Kesalahan yang sering terjadi:** mengetik nomor HP atau NIK sebagai kode. Tur menampilkan peringatan di langkah 4 bila isian berupa deret angka 10 digit atau lebih: "Ini terlihat seperti nomor HP atau NIK. Pastikan yang Anda tulis adalah kode dari portal tujuan." (aturan yang sama dengan `extractCode()`, `ReferralService.php:154-157`).
- **Hasil yang terlihat:** kotak hijau "Selesai: warga berhasil", "Kode tracking: TT-2026-00456".

### L-RUJUKAN-03 · Rujukan tanpa kabar, kirim pengingat, lalu tutup tidak berhasil

- **Situasi:** Bapak Arif Setiawan (contoh) dirujuk tiga hari kerja lalu dan tidak pernah membalas. Pengingat otomatis sudah terkirim. Petugas mengirim pengingat, dan setelah beberapa hari tetap tidak ada jawaban maupun kontak telepon yang bisa dihubungi.
- **Pemeran:** penanggung jawab rujukan (`rujukan` Lihat).
- **Alur nyata di sistem:**
  1. ±20 jam setelah dirujuk, `sigap:pantau-rujukan` mengirim pesan "Apakah aduan Anda di … sudah terkirim? …" ke chat warga (jejak "Warga diingatkan lewat chat") (`ReferralService.php:175-211`).
  2. Lewat 2 hari kerja: rujukan masuk "Perlu tindakan"; sekali sehari jejak "Pengingat tindak lanjut" dan notifikasi "Rujukan perlu tindak lanjut" ke penanggung jawab (`ReferralService.php:316-335`).
  3. Petugas mengirim pesan templat merah: batas +2 hari kerja, rujukan kembali ke "Menunggu warga".
  4. Setelah batas baru lewat dan tetap tanpa kabar, petugas memilih "Lainnya" → "Tutup tidak berhasil", menulis alasan minimal 10 karakter, "Tutup rujukan": status `gagal`, alasan tersimpan, log audit `referral.failed`, warga tidak diberi tahu (`ReferralService.php:300-309`).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `rujukan.daftar` (baris latihan) | Belum ada kabar | Baris bertanda merah "Belum ada kabar, hubungi warga" sudah lewat 2 hari kerja. Klik barisnya. | Pengguna mengklik baris |
| 2 | `rujukan.riwayat` (rujukan.tsx:382) | Sudah diingatkan | Buka Riwayat. Sistem sudah mengingatkan warga lewat chat dan mengingatkan Anda. | Pengguna membuka Riwayat |
| 3 | `rujukan.kirim` (rujukan.tsx:523) | Tanyakan ke warga | Templat sudah menanyakan kode bukti dan kendalanya. Klik "Kirim ke warga". | Pengguna mengklik "Kirim ke warga" |
| 4 | `rujukan.tab-menunggu` | Batas diperpanjang | Rujukan kembali ke "Menunggu warga" dengan batas 2 hari kerja berikutnya. Latihan ini memajukan waktu sampai batas itu lewat. | Klik "Lanjut" (simulator memajukan waktu rujukan latihan) |
| 5 | `rujukan.lainnya` (rujukan.tsx:318) | Tetap tanpa kabar | Bila warga tetap tidak dapat dihubungi, tutup rujukan dengan alasan. Buka menu "Lainnya". | Pengguna membuka menu |
| 6 | `rujukan.menu-tutup` (rujukan.tsx:334) | Tutup tidak berhasil | Pilih menu ini. Penutupan wajib disertai alasan tertulis. | Pengguna memilih menu |
| 7 | `rujukan.form-tambahan` (rujukan.tsx:577) | Tulis alasannya | Tulis apa saja yang sudah dilakukan, misalnya berapa kali dihubungi dan lewat apa. Minimal 10 karakter. | Isian alasan minimal 10 karakter |
| 8 | `rujukan.form-kirim` (rujukan.tsx:620) | Tutup rujukan | Rujukan pindah ke "Selesai" dengan status tidak berhasil. Warga tidak menerima pesan. | Pengguna mengklik "Tutup rujukan" |

- **Data latihan:** rujukan latihan dengan `created_at` 3 hari kerja lalu, `follow_up_due_at` kemarin, jejak "Warga diingatkan lewat chat" dan "Pengingat tindak lanjut". Langkah 4 memundurkan `follow_up_due_at` rujukan latihan saja. **Tidak boleh terjadi:** pesan ke chat sungguhan, pengingat terjadwal sungguhan untuk rujukan latihan (perintah `sigap:pantau-rujukan` harus melewati data latihan), notifikasi, masuk papan penanggung jawab dan lencana menu.
- **Kesalahan yang sering terjadi:** menutup rujukan tanpa pernah menghubungi warga; alasan terlalu umum seperti "tidak ada kabar". Langkah 2 dan 3 memastikan pengingat dikirim lebih dulu, dan langkah 7 memberi contoh alasan.
- **Hasil yang terlihat:** kotak abu-abu "Ditutup tidak berhasil" berisi alasan; baris di tab "Selesai" bertuliskan "Ditutup".

### L-RUJUKAN-04 · Petugas cuti, rujukannya dialihkan

- **Situasi:** Petugas A (contoh) mengambil cuti seminggu dan masih memegang rujukan terbuka. Koordinator memantau papan dan mengalihkannya ke petugas B.
- **Pemeran:** `rujukan` Kelola (koordinator atau Super Admin). Varian: petugas A sendiri (penanggung jawab dengan `rujukan` Lihat) mengalihkan sebelum cuti.
- **Alur nyata di sistem:** `POST /admin/rujukan/{kode}/alihkan` dengan `admin_id` admin aktif (`ReferralController.php:111-123`). `assigned_to` berubah, jejak "Penanggung jawab dialihkan" ("Dari {pengalih} ke {tujuan}."), notifikasi "Rujukan dialihkan ke Anda" ke tujuan, log audit `referral.reassigned`. Status dan batas tindak lanjut tidak berubah. Percakapan chat terkait **tidak** ikut dialihkan (Temuan R-6).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `rujukan.semua-petugas` (rujukan.tsx:166) | Lihat semua petugas | Pastikan kotak ini tercentang agar rujukan petugas lain ikut tampil. | Kotak tercentang |
| 2 | `rujukan.papan` (rujukan.tsx:223) | Siapa yang perlu dibantu | Baris Petugas A Latihan masih punya rujukan yang didampingi. | Klik "Lanjut" |
| 3 | `rujukan.cari` (rujukan.tsx:157) | Temukan rujukannya | Ketik nama warga latihan atau kodenya, lalu klik barisnya. | Pengguna mengklik baris latihan |
| 4 | `rujukan.lainnya` (rujukan.tsx:318) | Alihkan | Buka menu "Lainnya" lalu pilih "Alihkan ke petugas lain". | Pengguna memilih menu alihkan |
| 5 | `rujukan.form-tambahan` (rujukan.tsx:582) | Pilih petugas | Pilih petugas yang bertugas selama Petugas A cuti. | Pilihan terisi |
| 6 | `rujukan.form-kirim` (rujukan.tsx:620) | Alihkan | Petugas baru menerima pemberitahuan dan menjadi penanggung jawab mulai sekarang. | Pengguna mengklik "Alihkan" |
| 7 | `rujukan.riwayat` | Jejak pengalihan | Riwayat mencatat siapa mengalihkan ke siapa. Batas tindak lanjut tetap sama. | Klik "Selesai" |

- **Varian:** penanggung jawab (Lihat) mengalihkan rujukannya sendiri: langkah 1 dan 2 dilewati; daftar langsung memuat rujukan miliknya.
- **Data latihan:** dua akun bayangan "Petugas A Latihan" dan "Petugas B Latihan" yang **hanya** muncul di daftar pilihan dan papan selama latihan pengguna ini; satu rujukan latihan milik Petugas A. **Tidak boleh terjadi:** pengalihan ke admin sungguhan, notifikasi atau surel ke admin mana pun, perubahan papan untuk pengguna lain.
- **Kesalahan yang sering terjadi:** papan tidak terlihat karena ada rujukan yang sedang dibuka (Temuan R-3). Tur membuka halaman tanpa parameter `rujukan` dan pada tab yang tidak memuat rujukan latihan agar papan tampil.
- **Hasil yang terlihat:** kepala detail berbunyi "… · pendamping Petugas B Latihan"; papan menunjukkan angka Didampingi berpindah.

### L-RUJUKAN-05 · Rujukan tanpa chat: catat hasil menelepon

- **Situasi:** rujukan lama milik tamu yang percakapannya sudah terhapus otomatis setelah 180 hari tanpa pesan. Yang tersisa hanya nomor kontak. Petugas menelepon warga dan warga bilang sedang menyiapkan KTP.
- **Pemeran:** penanggung jawab (`rujukan` Lihat).
- **Alur nyata di sistem:** tanpa `percakapan_id`, kotak tulis berlabel "Hubungi {kontak}, lalu tulis hasilnya" dan tombol "Simpan catatan" memanggil `/catatan` (`rujukan.tsx:486-532`). Batas +2 hari kerja, jejak "Catatan tindak lanjut". Bila petugas memaksa `/pesan`, server menolak: "Rujukan ini tidak berasal dari chat. Hubungi warga lewat kontak yang tercatat." (`ReferralController.php:89-91`).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `rujukan.kontak` (rujukan.tsx:361) | Tidak ada chat | Rujukan ini tidak punya percakapan chat lagi. Hubungi warga lewat kontak yang tercatat di sini. | Klik "Lanjut" |
| 2 | `rujukan.pesan` (rujukan.tsx:514) | Tulis hasilnya | Setelah menelepon, tulis hasilnya di sini. Catatan tidak dikirim ke warga. | Isian minimal 3 karakter |
| 3 | `rujukan.kirim` (rujukan.tsx:523) | Simpan catatan | Catatan memperpanjang batas tindak lanjut 2 hari kerja. | Pengguna mengklik "Simpan catatan" |
| 4 | `rujukan.riwayat` | Tercatat | Catatan Anda muncul di Riwayat sebagai "Catatan tindak lanjut". | Klik "Selesai" |

- **Data latihan:** rujukan latihan berstatus `dirujuk`, batas lewat, `conversation_id` kosong, kontak contoh "0812-0000-0000". **Tidak boleh terjadi:** panggilan telepon atau pesan sungguhan (tur tidak menyediakan tombol panggil), nomor sungguhan pada data contoh.
- **Kesalahan yang sering terjadi:** menulis catatan sebelum benar-benar menghubungi warga. Teks langkah 2 menegaskan urutannya.
- **Hasil yang terlihat:** rujukan pindah ke "Menunggu warga", Riwayat berisi catatan baru.

### L-PENGETAHUAN-01 · Pertanyaan yang belum bisa dijawab AI dijadikan artikel dan diajukan terbit

- **Situasi:** dalam sebulan, tujuh warga bertanya "berapa lama proses pindah lokasi transmigrasi?" dan asisten tidak menemukan sumbernya. Petugas pengetahuan menulis artikelnya dari pedoman resmi.
- **Pemeran:** `pengetahuan` Kelola tanpa `terbitkan_pengetahuan`. Varian: dengan hak terbit.
- **Alur nyata di sistem:**
  1. Asisten menyimpan pesan jenis `tidak_tahu` dengan pertanyaan tersamar (`ReplyComposer.php:146-151`); halaman mengelompokkannya (`KnowledgeController.php:211-230`).
  2. "Buat artikel" membuka panel dengan judul terisi.
  3. Petugas mengisi jawaban, sumber, tautan, kata kunci, status "Ajukan untuk terbit", "Simpan artikel". Server menyimpan `ditinjau`, log audit `knowledge.created`, pesan "Artikel disimpan dan menunggu persetujuan Super Admin sebelum dipakai AI." (`KnowledgeController.php:75-88,191-203`).
  4. "Uji pencarian" belum menemukan artikel ini karena belum terbit.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pengetahuan.uji` (pengetahuan.tsx:527) | Uji dulu | Tulis "berapa lama proses pindah lokasi" lalu klik "Cari". Lihat apakah sudah ada artikel yang cocok. | Pengguna mengklik "Cari" |
| 2 | `pengetahuan.uji-hasil` (pengetahuan.tsx:548) | Belum ada sumber | Bila tidak ada yang cocok, asisten akan menawarkan petugas. Artikel baru akan menutup celah ini. | Klik "Lanjut" |
| 3 | `pengetahuan.belum-terjawab` (pengetahuan.tsx:470) | Pertanyaan yang sering muncul | Pertanyaan latihan ini muncul 7 kali. Klik "Buat artikel" di barisnya. | Pengguna mengklik "Buat artikel" pada baris latihan |
| 4 | `pengetahuan.form-jawaban` (pengetahuan.tsx:365) | Tulis jawabannya | Salin jawaban dari pedoman latihan yang ditampilkan di samping. Tulis angka persis seperti sumbernya. | Isian jawaban minimal 10 karakter |
| 5 | `pengetahuan.form-sumber` (pengetahuan.tsx:386) | Sebut sumbernya | Isi nama pedoman dan halamannya. Peninjau akan mencocokkannya. | Isian "Sumber resmi" terisi |
| 6 | `pengetahuan.form-kata-kunci` (pengetahuan.tsx:414) | Istilah warga | Tambahkan istilah seperti "pindah lokasi, mutasi, relokasi". | Klik "Lanjut" |
| 7 | `pengetahuan.form-status` (pengetahuan.tsx:421) | Ajukan untuk terbit | Pilih "Ajukan untuk terbit". Artikel menunggu persetujuan sebelum dipakai AI. | Status dipilih |
| 8 | `pengetahuan.form-simpan` (pengetahuan.tsx:442) | Simpan artikel | Artikel tersimpan dengan status Ditinjau. | Pengguna mengklik "Simpan artikel" |
| 9 | `pengetahuan.tabel` (pengetahuan.tsx:452) | Menunggu tinjauan | Artikel latihan Anda berstatus Ditinjau. Ulangi "Uji pencarian" setelah terbit untuk memastikan artikelnya ditemukan. | Klik "Selesai" |

- **Varian:** dengan hak terbit, langkah 7 berbunyi "Pilih "Terbit (dipakai AI)" hanya bila isinya sudah dicocokkan. Di latihan, artikel tetap tidak dipakai AI." dan langkah 9 menjalankan ulang "Uji pencarian" yang menampilkan artikel latihan sebagai hasil [1] (hanya untuk pengguna ini).
- **Data latihan:** satu baris "Belum bisa dijawab AI" buatan untuk pengguna ini ("berapa lama proses pindah lokasi transmigrasi?", 7×); kutipan pedoman contoh berlabel "Pedoman latihan" ditampilkan di panel bantuan tur, bukan sebagai Sumber Resmi. **Tidak boleh terjadi:** artikel masuk tabel `knowledge_articles` yang dibaca `KnowledgeRetriever` atau cache `knowledge:published`; artikel latihan terlihat di tabel pengguna lain atau di antrean "Tinjau berurutan" peninjau sungguhan; log audit tanpa tanda latihan.
- **Kesalahan yang sering terjadi:** menulis jawaban tanpa sumber (langkah 5 menunggu "Sumber resmi" terisi); mengira "Ajukan untuk terbit" langsung dipakai AI (langkah 7 dan 9 menjelaskan).
- **Hasil yang terlihat:** baris artikel berpil "Ditinjau" dengan label "Latihan"; angka "Menunggu tinjauan" pengguna bertambah satu (versi latihan).

### L-PENGETAHUAN-02 · Peninjau menerbitkan satu artikel dan mengembalikan satu artikel

- **Situasi:** dua artikel menunggu tinjauan. Artikel pertama sesuai sumber. Artikel kedua menulis "30 hari" padahal pedoman menyebut "30 hari kerja", dan tidak punya tautan sumber.
- **Pemeran:** `terbitkan_pengetahuan` Kelola.
- **Alur nyata di sistem:** "Terbitkan" → `POST /admin/pengetahuan/{id}/terbitkan`, status `terbit`, log `knowledge.published`, cache dibersihkan, artikel langsung dipakai AI (`KnowledgeController.php:149-158`). "Perlu diperbaiki" → "Kembalikan ke draf" → status `draf`, catatan hanya di log `knowledge.rejected` (`KnowledgeController.php:136-146`). Artikel berikutnya tampil otomatis.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pengetahuan.tinjau-berurutan` (pengetahuan.tsx:289) | Mulai meninjau | Ada 2 artikel latihan yang menunggu. Klik "Tinjau berurutan". | Pengguna membuka halaman tinjau |
| 2 | `pengetahuan-tinjau.isi` (pengetahuan-tinjau.tsx:90) | Cocokkan angka | Bandingkan bagian bertanda kuning dengan pedoman latihan di samping. | Klik "Lanjut" |
| 3 | `pengetahuan-tinjau.sumber` (pengetahuan-tinjau.tsx:101) | Ada sumbernya | Artikel ini punya tautan sumber. Klik "Buka sumber" untuk membandingkan. | Klik "Lanjut" |
| 4 | `pengetahuan-tinjau.cek` (pengetahuan-tinjau.tsx:123) | Sudah cocok | Isinya sama dengan sumber. Centang konfirmasinya. | Pengguna mencentang |
| 5 | `pengetahuan-tinjau.terbitkan` (pengetahuan-tinjau.tsx:166) | Terbitkan | Artikel latihan diterbitkan dan artikel berikutnya langsung tampil. | Pengguna mengklik "Terbitkan" |
| 6 | `pengetahuan-tinjau.isi` | Periksa jangka waktunya | Artikel ini menulis "30 hari", sedangkan sumbernya "30 hari kerja". Tautan sumbernya juga kosong. | Klik "Lanjut" |
| 7 | `pengetahuan-tinjau.perbaiki` (pengetahuan-tinjau.tsx:174) | Perlu diperbaiki | Klik "Perlu diperbaiki" untuk mengembalikan artikel ke penulisnya. | Pengguna mengklik tombol |
| 8 | `pengetahuan-tinjau.catatan` (pengetahuan-tinjau.tsx:138) | Tulis catatan | Sebut apa yang salah dan apa yang benar menurut sumber. | Isian catatan terisi |
| 9 | `pengetahuan-tinjau.kembalikan` (pengetahuan-tinjau.tsx:154) | Kembalikan ke draf | Artikel kembali menjadi draf dan tidak dipakai AI. | Pengguna mengklik "Kembalikan ke draf" |
| 10 | `pengetahuan-tinjau.selesai` (pengetahuan-tinjau.tsx:62) | Antrean selesai | Semua artikel latihan sudah ditinjau. | Klik "Selesai" |

- **Data latihan:** dua artikel latihan `ditinjau` yang hanya masuk antrean tinjau pengguna ini (artikel sungguhan disembunyikan selama latihan agar tidak ikut terbit); pedoman contoh untuk pembanding. **Tidak boleh terjadi:** penerbitan artikel sungguhan; artikel latihan berstatus `terbit` terbaca oleh asisten AI, FAQ, atau "Uji pencarian" pengguna lain; log audit tanpa tanda latihan.
- **Kesalahan yang sering terjadi:** menerbitkan tanpa membuka sumber. Tombol "Terbitkan" memang terkunci sampai kotak dicentang; tur menambah langkah 2 sampai 3 sebelum centang.
- **Hasil yang terlihat:** "Semua artikel sudah ditinjau."; di Basis Pengetahuan, satu artikel latihan "Terbit" dan satu "Draf".

### L-PENGETAHUAN-03 · Surat edaran PDF menjadi draf tanya-jawab

- **Situasi:** biro hukum menerbitkan surat edaran tentang jadwal pendaftaran calon transmigran. Petugas mengunggah PDF-nya agar asisten bisa menjawab pertanyaan jadwal.
- **Pemeran:** `pengetahuan` Kelola.
- **Alur nyata di sistem:** lihat 3.7. Ringkasnya: unggah → job membaca halaman → Sumber Resmi berkas aktif dibuat (langsung dikutip asisten) → AI mengusulkan tanya-jawab → petugas memilih → artikel `draf`.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pengetahuan.dokumen` (pengetahuan.tsx:300) | Buat dari dokumen resmi | Klik tombol ini untuk membuka halaman dokumen resmi. | Pengguna membuka /admin/pengetahuan/dokumen |
| 2 | `pengetahuan-dokumen.unggah` (pengetahuan-dokumen.tsx:156) | Pilih berkas | Pilih berkas "SE-latihan-jadwal-pendaftaran.pdf" yang disediakan latihan. | Berkas terpilih |
| 3 | `pengetahuan-dokumen.unggah-kirim` (pengetahuan-dokumen.tsx:163) | Unggah dan proses | Dokumen dibaca dan diringkas menjadi usulan. Di latihan, prosesnya hanya beberapa detik. | Pengguna mengklik "Unggah & proses" |
| 4 | `pengetahuan-dokumen.usulan` (usulan pertama) | Usulan dari AI | Setiap usulan menyebut halaman sumbernya. Klik lencana halaman untuk mencocokkannya. | Klik "Lanjut" |
| 5 | `pengetahuan-dokumen.cek-angka` (pengetahuan-dokumen.tsx:360) | Cek angka dan tanggal | Usulan ini memuat tanggal. Pastikan sama dengan halaman yang disebut. | Klik "Lanjut" |
| 6 | `pengetahuan-dokumen.usulan` (usulan kedua) | Perbaiki bila perlu | Judul dan jawaban bisa diubah sebelum disimpan. Ubah judul agar berbentuk pertanyaan warga. | Judul usulan kedua berubah |
| 7 | `pengetahuan-dokumen.mirip` (pengetahuan-dokumen.tsx:363) | Mirip artikel terbit | Usulan ini mirip artikel yang sudah ada, jadi tidak dicentang. Biarkan tidak terpilih. | Klik "Lanjut" |
| 8 | `pengetahuan-dokumen.simpan` (pengetahuan-dokumen.tsx:384) | Simpan sebagai draf | Usulan terpilih menjadi draf dan belum dipakai AI. | Pengguna mengklik "Simpan {n} sebagai draf" |
| 9 | `pengetahuan.tabel` (pengetahuan.tsx:452) | Draf dari dokumen | Draf bertanda "dari dokumen". Ubah statusnya menjadi "Ajukan untuk terbit" setelah diperiksa. | Klik "Selesai" |

- **Data latihan:** berkas PDF contoh 3 halaman berisi teks surat edaran fiktif berlabel "LATIHAN"; tiga usulan tetap (satu bertanda "Cek angka/tanggal", satu biasa, satu "Mirip artikel terbit"). **Tidak boleh terjadi:** memanggil AI `UsulArtikel` (usulan diambil dari teks contoh), menjalankan job sungguhan, membuat `KnowledgeSource` aktif dari berkas latihan (kutipannya akan langsung dipakai asisten, lihat Temuan P-1), menyimpan berkas latihan di daftar dokumen pengguna lain, artikel draf latihan terbaca di tabel pengguna lain. Unggahan berkas milik pengguna sendiri **tidak** diterima selama latihan; tombol unggah hanya menerima berkas contoh.
- **Kesalahan yang sering terjadi:** menyimpan semua usulan tanpa membuka halaman sumbernya; menyimpan usulan yang mirip artikel terbit sehingga muncul duplikat. Langkah 4, 5, dan 7 menahan pengguna di titik itu.
- **Hasil yang terlihat:** "2 artikel disimpan sebagai draf. Tinjau lalu terbitkan agar dipakai AI." dan dua baris "Draf · dari dokumen" berlabel "Latihan".

### L-PENGETAHUAN-04 · Menambah situs sumber resmi

- **Situasi:** PPID Kementerian menerbitkan halaman tanya-jawab baru. Petugas mendaftarkannya agar asisten bisa mengutip langsung. Petugas sempat salah menempel alamat dari situs berita.
- **Pemeran:** `pengetahuan` Kelola.
- **Alur nyata di sistem:** "Tambah & ambil" memeriksa domain (`OfficialWebFetcher::isAllowed`), menolak alamat ganda, membuat sumber `antre` yang aktif, menjalankan job `SyncKnowledgeSource` (sampai 900 detik), log `knowledge.source_added` (`KnowledgeSourceController.php:61-95`). Saat siap, kutipan langsung dipakai asisten. Situs diambil ulang tiap Senin (`bootstrap/app.php:38`).
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `pengetahuan.sumber` (pengetahuan.tsx:295) | Sumber Resmi | Klik "Sumber Resmi" untuk melihat situs dan berkas yang dikutip asisten. | Pengguna membuka /admin/pengetahuan/sumber |
| 2 | `pengetahuan-sumber.ringkasan` (pengetahuan-sumber.tsx:118) | Domain yang diizinkan | Perhatikan daftar domain ini. Alamat di luar daftar akan ditolak. | Klik "Lanjut" |
| 3 | `pengetahuan-sumber.url` (pengetahuan-sumber.tsx:143) | Coba alamat yang salah | Tempel alamat berita yang disediakan latihan, lalu klik "Tambah & ambil". | Pengguna mengirim formulir |
| 4 | `pengetahuan-sumber.url` | Ditolak | Hanya situs resmi yang diizinkan. Ganti dengan alamat halaman PPID latihan. | Pengguna mengirim alamat yang diizinkan |
| 5 | `pengetahuan-sumber.ikuti-tautan` (pengetahuan-sumber.tsx:163) | Satu halaman cukup | Halaman tanya-jawab ini berdiri sendiri, jadi biarkan "Ikuti tautan" tidak dicentang. | Klik "Lanjut" |
| 6 | `pengetahuan-sumber.detail` (pengetahuan-sumber.tsx:306) | Isi sedang diambil | Status berubah menjadi "Siap" setelah isinya terbaca. Kutipannya tampil di bawah. | Status latihan menjadi "Siap" |
| 7 | `pengetahuan-sumber.uji` (pengetahuan-sumber.tsx:447) | Uji kutipan | Tulis pertanyaan yang dijawab halaman itu untuk melihat kutipannya ditemukan. | Pengguna mengklik "Cari" |
| 8 | `pengetahuan-sumber.sakelar` (pengetahuan-sumber.tsx:382) | Bisa dihentikan | Bila isi halaman tidak lagi berlaku, hapus centang "Dipakai asisten AI". | Klik "Selesai" |

- **Data latihan:** alamat contoh yang ditolak (domain berita fiktif, misalnya `https://berita-contoh.test/transmigrasi`) dan alamat contoh yang diterima (`https://ppid.transmigrasi.go.id/latihan-faq`, tidak benar-benar diambil); isi halaman contoh 6 kutipan. **Tidak boleh terjadi:** permintaan HTTP ke situs mana pun, job `SyncKnowledgeSource`, sumber latihan ikut di `sigap:sinkron-sumber` atau "Ambil ulang semua situs", kutipan latihan masuk cache `knowledge:passages` dan dibaca asisten, validasi "Alamat ini sudah terdaftar" bentrok dengan sumber sungguhan.
- **Kesalahan yang sering terjadi:** mendaftarkan situs berita atau media sosial; mencentang "Ikuti tautan" pada beranda sehingga mengambil 25 halaman yang tidak relevan. Langkah 3 sampai 5 melatih keduanya.
- **Hasil yang terlihat:** sumber latihan "Siap" dengan 6 kutipan, ditemukan di "Uji pertanyaan warga".

### L-PORTAL-01 · Portal tujuan sedang tidak dapat diakses

- **Situasi:** seorang warga menulis di chat bahwa portal pengaduan lahan "error terus". Petugas memeriksanya di Katalog Portal.
- **Pemeran:** `portal` Lihat.
- **Alur nyata di sistem:** "Cek" memanggil `PortalHealthCheck::check()`; bila gagal jaringan atau 5xx: `is_reachable=false`, `last_status` tersimpan, pesan "{nama} tidak dapat diakses. AI tidak akan merujuk warga ke portal ini sampai pulih." (`PortalController.php:120-127`). Selama itu asisten meneruskan warga ke petugas (`ReplyComposer.php:202-204`), pilihan di "Rujuk ke portal" dinonaktifkan, dan pengantar menampilkan pemberitahuan gangguan. Pemeriksaan per jam akan memulihkan status sendiri saat portal kembali.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `portal.kolom-tautan` (portal.tsx:592, baris portal latihan) | Hasil cek terakhir | Portal latihan terakhir dicek sejam lalu dan dapat diakses. Warga baru saja melaporkan gangguan. | Klik "Lanjut" |
| 2 | `portal.cek` (portal.tsx:242, baris portal latihan) | Cek sekarang | Klik "Cek" untuk memeriksa portal saat ini juga. | Pengguna mengklik "Cek" |
| 3 | `portal.kolom-tautan` | Tidak dapat diakses | Portal latihan menjawab HTTP 503. Asisten AI berhenti merujuk ke sini dan meneruskan warga ke petugas. | Klik "Lanjut" |
| 4 | `portal.statistik` (portal.tsx:293) | Angka gangguan | Angka "Tidak dapat diakses" bertambah. Sistem memeriksa lagi setiap jam dan memulihkan status sendiri. | Klik "Lanjut" |
| 5 | `portal.cek` | Cek ulang | Klik "Cek" sekali lagi. Di latihan, portal sudah pulih. | Pengguna mengklik "Cek" |
| 6 | `portal.kolom-tautan` | Sudah pulih | Portal dapat diakses lagi, jadi asisten kembali merujuk warga ke sini. Kabari warga yang tadi melapor. | Klik "Selesai" |

- **Data latihan:** satu portal latihan publik, dilacak, aktif, hanya terlihat oleh pengguna ini. Hasil "Cek" untuk portal latihan disimulasikan: pertama HTTP 503, kedua HTTP 200. **Tidak boleh terjadi:** permintaan HTTP sungguhan untuk portal latihan; perubahan `is_reachable` portal sungguhan; portal latihan masuk cache `portals:public`, daftar "Rujuk ke portal", atau perintah `sigap:cek-portal`.
- **Kesalahan yang sering terjadi:** mengira portal yang membalas 404 sedang baik-baik saja. Tambahkan popover penutup opsional: "Hasil "Dapat diakses" berarti server menjawab. Bila warga tetap gagal, buka sendiri halaman layanannya." (lihat Temuan PT-1).
- **Hasil yang terlihat:** kolom "Tautan" berubah merah "Tidak dapat diakses · HTTP 503" lalu kembali hijau.

### L-PORTAL-02 · Portal lama diganti: nonaktifkan, bukan hapus

- **Situasi:** sebuah portal layanan digantikan portal baru dengan alamat lain. Portal lama sudah dipakai untuk puluhan rujukan.
- **Pemeran:** `portal` Kelola.
- **Alur nyata di sistem:** ikon hapus membuka dialog. Karena `blokir_hapus` berisi "sudah dipakai untuk {n} rujukan warga", dialog berjudul "{nama} tidak bisa dihapus" dan menawarkan "Nonaktifkan portal" (`portal.tsx:534-570`). Nonaktifkan = `PUT` dengan `is_active=false`, log `portal.updated`, cache portal publik dibersihkan. Portal baru ditambah lewat "Portal baru" dengan pelacakan dan label bukti.
- **Langkah tur:**

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `portal.hapus` (portal.tsx:265, baris portal latihan lama) | Hentikan portal lama | Klik ikon hapus pada portal latihan lama. | Dialog terbuka |
| 2 | `portal.dialog-hapus` (portal.tsx:535) | Tidak bisa dihapus | Portal ini sudah dipakai merujuk warga, jadi riwayatnya harus tetap utuh. | Klik "Lanjut" |
| 3 | `portal.dialog-nonaktifkan` (portal.tsx:556) | Nonaktifkan | Portal nonaktif tidak dirujuk lagi, tetapi tautan pengantar lama tetap bisa dibuka warga. | Pengguna mengklik "Nonaktifkan portal" |
| 4 | `portal.baru` (portal.tsx:287) | Tambah penggantinya | Klik "Portal baru" untuk menambahkan portal pengganti. | Panel terbuka |
| 5 | `portal.form-identitas` (portal.tsx:320) | Kode baru | Gunakan kode yang berbeda dari portal lama. | Nama dan kode terisi |
| 6 | `portal.form-tautan` (portal.tsx:371) | Alamat baru | Isi alamat beranda dan halaman layanan portal pengganti. | Alamat beranda terisi |
| 7 | `portal.form-ai` (portal.tsx:406) | Salin kegunaan | Kegunaan dan kata kunci dari portal lama biasanya masih berlaku. Sesuaikan bila layanannya berubah. | Kegunaan terisi |
| 8 | `portal.form-pelacakan` (portal.tsx:487) | Tetap dilacak | Nyalakan pelacakan dan isi label bukti sesuai nama bukti di portal baru. | Pengguna mengklik "Simpan portal" |

- **Data latihan:** portal latihan lama (aktif, 12 rujukan latihan) dan formulir portal baru yang disimpan sebagai portal latihan. **Tidak boleh terjadi:** perubahan portal sungguhan, cache `portals:public` dibersihkan atau diisi portal latihan, asisten AI melihat portal latihan, log audit tanpa tanda latihan.
- **Kesalahan yang sering terjadi:** mengubah alamat portal lama di tempat, sehingga tautan pengantar lama berpindah tujuan dan statistik bercampur. Tur mengarahkan ke nonaktifkan lalu tambah baru.
- **Hasil yang terlihat:** portal lama pudar dengan pil "Nonaktif"; portal baru "Aktif" dengan keterangan "Dilacak sampai berhasil".

---

## 6. Data latihan dan efek yang harus ditekan

### 6.1 Data contoh yang perlu disiapkan per pengguna

| Data | Isi | Dipakai di |
|---|---|---|
| Portal latihan | Publik, dilacak, label bukti "Kode tracking", langkah dan persiapan contoh, `destination` ke alamat `.test` | L-RUJUKAN-01..05, L-PORTAL-01, F-RUJUKAN-02 |
| Portal latihan lama | Publik, aktif, punya 12 rujukan latihan | L-PORTAL-02 |
| Percakapan chat latihan | Satu per rujukan yang punya chat; warga fiktif | L-RUJUKAN-01..04 |
| Rujukan latihan | Status dan jejak seperti tertulis di tiap latihan; `assigned_to` = pengguna (atau Petugas A Latihan untuk L-RUJUKAN-04) | L-RUJUKAN-01..05 |
| Akun bayangan | "Petugas A Latihan", "Petugas B Latihan" (bukan pengguna sungguhan; tidak bisa login) | L-RUJUKAN-04 |
| Pertanyaan belum terjawab | 1 baris contoh, 7× | L-PENGETAHUAN-01 |
| Artikel latihan | 2 artikel `ditinjau` + pedoman pembanding | L-PENGETAHUAN-02 |
| Berkas PDF contoh | 3 halaman, teks surat edaran fiktif, plus 3 usulan tetap | L-PENGETAHUAN-03 |
| Halaman situs contoh | 6 kutipan tetap, alamat ditolak dan diterima | L-PENGETAHUAN-04 |

### 6.2 Efek samping kode yang harus dicegah

| Efek nyata | Dipicu oleh | Saat latihan |
|---|---|---|
| Pesan ke chat warga | `ChatService::send()` di `ReferralService::message()`, `confirm()` (via `tellCitizen`), `remindCitizens()`, `requestHelp()` | Ditulis ke percakapan latihan saja, tidak disiarkan |
| Pengambilalihan dan pembukaan kembali percakapan | `ChatService::takeOver()`, `forceFill(['closed_at' => null])` di `ReferralService.php:232-247,278-281` | Hanya pada percakapan latihan |
| Notifikasi/surel ke admin | `ReferralService::notify()` (`ReferralService.php:388-404`), `ChatService::notifyStaff()` | Tidak dikirim |
| Lencana menu "Rujukan" | `HandleInertiaRequests.php:62` | Rujukan latihan tidak dihitung |
| KPI, tab, papan | `ReferralController::kpi()`, `board()`, `tab_counts` | Rujukan latihan hanya dihitung di tampilan pengguna yang berlatih; papan pengguna lain tidak berubah |
| Pemerataan beban | `leastLoadedAdmin()` (`ReferralService.php:341-352`) | Rujukan latihan tidak dihitung sebagai beban |
| Pengingat terjadwal | `sigap:pantau-rujukan` | Melewati rujukan latihan |
| Statistik portal | `PortalController::index()` `rujukan_30`, `berhasil_30`, `blokir_hapus` | Rujukan latihan hanya terhitung pada portal latihan |
| Artikel dipakai AI | `KnowledgeRetriever` (`published()`, cache `knowledge:published`), `used_count` | Artikel latihan tidak pernah terbaca retriever pengguna lain atau asisten; "Uji pencarian" pengguna yang berlatih boleh menampilkannya |
| Kutipan dipakai AI | `KnowledgeSource::active()` + cache `knowledge:passages`, dibuat otomatis oleh `KnowledgeDocumentService::process()` | Berkas dan situs latihan tidak membuat `KnowledgeSource` sungguhan |
| Token AI | `AiGateway::run(AiTask::UsulArtikel)` | Diganti usulan tetap |
| Permintaan HTTP keluar | `PortalHealthCheck::check()`, `OfficialWebFetcher::fetch()` | Hasil disimulasikan |
| Job antrean | `ProcessKnowledgeDocument`, `SyncKnowledgeSource` | Tidak dijalankan |
| Cache portal | `Portal::booted()` (`portals:public`) | Portal latihan tidak masuk; cache tidak dibersihkan oleh simpanan latihan |
| Log audit | `AuditService::safe()` (`referral.*`, `knowledge.*`, `portal.*`) | Tetap tercatat dengan tanda latihan |

---

## 7. Anchor yang perlu ditambah

Semua `file:baris` relatif terhadap `sigap/resources/js/pages/`.

| `data-tour` | Elemen | Letak |
|---|---|---|
| `rujukan.kpi` | Kisi tiga angka | admin/rujukan.tsx:107 |
| `rujukan.tabs` | `div role="tablist"` | admin/rujukan.tsx:127 |
| `rujukan.tab-perlu-tindakan`, `rujukan.tab-menunggu`, `rujukan.tab-selesai` | Tombol tab per nilai (`data-tour={\`rujukan.tab-${...}\`}`, dengan `_` diganti `-`) | admin/rujukan.tsx:129 |
| `rujukan.cari` | Input "Cari nama atau RJK-…" | admin/rujukan.tsx:157 |
| `rujukan.semua-petugas` | Label kotak centang "Tampilkan rujukan semua petugas" | admin/rujukan.tsx:166 |
| `rujukan.daftar` | `ul` daftar rujukan | admin/rujukan.tsx:180 |
| `rujukan.baris` | Tombol baris (tambahkan juga `data-tour-latihan` untuk baris latihan) | admin/rujukan.tsx:188 |
| `rujukan.papan` | Kartu "Papan penanggung jawab" | admin/rujukan.tsx:223 |
| `rujukan.kembali` | Tombol panah kembali (HP) | admin/rujukan.tsx:300 |
| `rujukan.lainnya` | Pemicu menu "Lainnya" | admin/rujukan.tsx:318 |
| `rujukan.menu-catat`, `rujukan.menu-alihkan`, `rujukan.menu-tutup`, `rujukan.salin-tautan` | Item menu | admin/rujukan.tsx:328, 331, 334, 337 |
| `rujukan.langkah` | Pembungkus `NextStep` + `ExtraForm` | admin/rujukan.tsx:356 |
| `rujukan.kontak` | `dl` ringkasan dan kontak | admin/rujukan.tsx:361 |
| `rujukan.riwayat` | Tombol "Riwayat (N langkah)" | admin/rujukan.tsx:382 |
| `rujukan.masukkan-bukti` | Tautan "…Masukkan di sini" | admin/rujukan.tsx:478 |
| `rujukan.buka-tulis` | Tombol "Kirim pengingat ke warga" / "Catat hasil menghubungi warga" | admin/rujukan.tsx:494 |
| `rujukan.pesan` | `textarea#pesan-warga` | admin/rujukan.tsx:514 |
| `rujukan.kirim` | Tombol "Kirim ke warga" / "Simpan catatan" | admin/rujukan.tsx:523 |
| `rujukan.form-tambahan` | Formulir `ExtraForm` | admin/rujukan.tsx:577 |
| `rujukan.form-kirim` | Tombol kirim `ExtraForm` ("Tandai berhasil", "Simpan catatan", "Alihkan", "Tutup rujukan") | admin/rujukan.tsx:620 |
| `pengetahuan.aksi` | Pembungkus tombol aksi kepala halaman | admin/pengetahuan.tsx:287 |
| `pengetahuan.tinjau-berurutan` | Tombol "Tinjau berurutan (n)" | admin/pengetahuan.tsx:289 |
| `pengetahuan.sumber` | Tombol "Sumber Resmi" | admin/pengetahuan.tsx:295 |
| `pengetahuan.dokumen` | Tombol "Buat dari dokumen resmi" / "Dokumen resmi" | admin/pengetahuan.tsx:300 |
| `pengetahuan.artikel-baru` | Tombol "Artikel baru" | admin/pengetahuan.tsx:306 |
| `pengetahuan.statistik` | Kisi empat angka | admin/pengetahuan.tsx:313 |
| `pengetahuan.form-judul`, `-jawaban`, `-sumber`, `-dasar-hukum`, `-kata-kunci`, `-status`, `-tinjau-ulang` | Komponen `Field` / `LegalBasisFields` (tambahkan prop `tour` ke `Field` di pengetahuan.tsx:606) | admin/pengetahuan.tsx:358, 365, 386, 408, 414, 421, 433 |
| `pengetahuan.form-simpan` | Tombol "Simpan artikel" / "Simpan perubahan" | admin/pengetahuan.tsx:442 |
| `pengetahuan.tabel` | `DataTable` artikel | admin/pengetahuan.tsx:452 |
| `pengetahuan.belum-terjawab` | Kartu "Belum bisa dijawab AI" | admin/pengetahuan.tsx:470 |
| `pengetahuan.buat-artikel` | Tombol "Buat artikel" per baris | admin/pengetahuan.tsx:491 |
| `pengetahuan.uji` | Kartu "Uji pencarian" | admin/pengetahuan.tsx:527 |
| `pengetahuan.uji-hasil` | Blok hasil probe | admin/pengetahuan.tsx:548 |
| `pengetahuan-tinjau.selesai` | Kartu antrean kosong | admin/pengetahuan-tinjau.tsx:62 |
| `pengetahuan-tinjau.sisa` | Penghitung "Sisa n artikel" | admin/pengetahuan-tinjau.tsx:55 |
| `pengetahuan-tinjau.isi` | Isi artikel bertanda | admin/pengetahuan-tinjau.tsx:90 |
| `pengetahuan-tinjau.sumber` | Kotak sumber | admin/pengetahuan-tinjau.tsx:101 |
| `pengetahuan-tinjau.cek` | Label kotak centang konfirmasi | admin/pengetahuan-tinjau.tsx:123 |
| `pengetahuan-tinjau.catatan` | `textarea#catatan-kembali` | admin/pengetahuan-tinjau.tsx:138 |
| `pengetahuan-tinjau.kembalikan` | Tombol "Kembalikan ke draf" | admin/pengetahuan-tinjau.tsx:154 |
| `pengetahuan-tinjau.aksi` | Baris tombol keputusan | admin/pengetahuan-tinjau.tsx:165 |
| `pengetahuan-tinjau.terbitkan`, `.perbaiki`, `.ubah` | Tombol "Terbitkan", "Perlu diperbaiki", tautan "Ubah sendiri" | admin/pengetahuan-tinjau.tsx:166, 174, 188 |
| `pengetahuan-dokumen.langkah` | `ol` tiga langkah | admin/pengetahuan-dokumen.tsx:112 |
| `pengetahuan-dokumen.unggah` | Kartu unggah | admin/pengetahuan-dokumen.tsx:145 |
| `pengetahuan-dokumen.unggah-kirim` | Tombol "Unggah & proses" | admin/pengetahuan-dokumen.tsx:163 |
| `pengetahuan-dokumen.daftar` | Kartu "Dokumen terunggah" | admin/pengetahuan-dokumen.tsx:175 |
| `pengetahuan-dokumen.hapus` | Tombol hapus dokumen | admin/pengetahuan-dokumen.tsx:258 |
| `pengetahuan-dokumen.gagal` | Kartu gagal + "Proses ulang" | admin/pengetahuan-dokumen.tsx:281 |
| `pengetahuan-dokumen.usulan` | `article` per usulan | admin/pengetahuan-dokumen.tsx:314 |
| `pengetahuan-dokumen.halaman`, `.cek-angka`, `.mirip` | Lencana "Hal. N", "Cek angka/tanggal", "Mirip artikel terbit" | admin/pengetahuan-dokumen.tsx:347, 360, 363 |
| `pengetahuan-dokumen.simpan` | Bilah simpan | admin/pengetahuan-dokumen.tsx:377 |
| `pengetahuan-sumber.ringkasan` | Spanduk hijau | admin/pengetahuan-sumber.tsx:118 |
| `pengetahuan-sumber.tambah` | Kartu "Tambah situs resmi" | admin/pengetahuan-sumber.tsx:131 |
| `pengetahuan-sumber.url` | Input "Alamat halaman" | admin/pengetahuan-sumber.tsx:143 |
| `pengetahuan-sumber.ikuti-tautan` | Kotak centang "Ikuti tautan di bagian yang sama" | admin/pengetahuan-sumber.tsx:163 |
| `pengetahuan-sumber.daftar-situs`, `.daftar-berkas` | `SourceList` (tambahkan prop `tour`) | admin/pengetahuan-sumber.tsx:184, 185 |
| `pengetahuan-sumber.detail` | Kartu `SourceDetail` | admin/pengetahuan-sumber.tsx:306 |
| `pengetahuan-sumber.galat` | Kotak galat | admin/pengetahuan-sumber.tsx:372 |
| `pengetahuan-sumber.sakelar` | `fieldset` sakelar | admin/pengetahuan-sumber.tsx:382 |
| `pengetahuan-sumber.dasar-hukum` | Formulir `LegalBasisForm` | admin/pengetahuan-sumber.tsx:280 |
| `pengetahuan-sumber.uji` | Kartu "Uji pertanyaan warga" | admin/pengetahuan-sumber.tsx:447 |
| `portal.baru` | Tombol "Portal baru" | admin/portal.tsx:287 |
| `portal.statistik` | Kisi empat angka | admin/portal.tsx:293 |
| `portal.form-identitas`, `-tautan`, `-ai`, `-pengantar`, `-pelacakan` | `Section` (tambahkan prop `tour` ke `Section` di portal.tsx:610) | admin/portal.tsx:320, 371, 406, 446, 487 |
| `portal.dialog-hapus` | `DialogContent` | admin/portal.tsx:535 |
| `portal.dialog-nonaktifkan` | Tombol "Nonaktifkan portal" | admin/portal.tsx:556 |
| `portal.kolom-untuk`, `portal.kolom-tautan`, `portal.kolom-rujukan` | Isi sel kolom "Untuk", `Reachability`, kolom "30 hari" | admin/portal.tsx:201, 592, 227 |
| `portal.cek`, `portal.ubah`, `portal.hapus` | Tombol aksi per baris | admin/portal.tsx:242, 254, 265 |
| `chat.rujuk-portal` | Tombol "Rujuk ke portal" (untuk tur Pesan Masuk yang menautkan ke sini) | admin/chat.tsx:619 |

`DataTable` (`@/components/sigap/data-table`) perlu cara meneruskan `data-tour` ke sel/baris tertentu (misalnya prop `rowTourId`) agar baris latihan bisa disorot.

---

## 8. Temuan

Kode dan tampilan yang tidak konsisten, atau perilaku yang perlu diketahui sebelum tur dibuat.

**Rujukan**

- **R-1 · `?milik=semua` tidak dijaga server.** Kotak "Tampilkan rujukan semua petugas" hanya tampil untuk Kelola (`rujukan.tsx:165`), tetapi pengguna Lihat yang menambahkan `?milik=semua` di alamat langsung melihat semua rujukan (`ReferralController.php:45,48`). Detail rujukan siapa pun juga bisa dibuka lewat `?rujukan={kode}` (`ReferralController.php:58-60`), termasuk kontak warga. Kelas ini memang menyebut "Semua admin dapat melihat" (`ReferralController.php:25`), jadi perlu diputuskan mana yang benar: UI atau server.
- **R-2 · Pesan ke warga tidak memerlukan hak Pesan Masuk.** `POST /rujukan/{kode}/pesan` hanya memeriksa `rujukan` Lihat dan tidak memeriksa penanggung jawab (`ReferralController.php:84-94`), tetapi mengambil alih dan membuka kembali percakapan chat (`ReferralService.php:278-282`). Admin tanpa `pesan_masuk` Kelola, atau bukan penanggung jawab, dapat mengirim pesan dan merebut percakapan.
- **R-3 · "Papan penanggung jawab" hampir tidak pernah terlihat.** Papan hanya tampil bila `!active` (`rujukan.tsx:222`), sedangkan server memilih baris pertama daftar sebagai `active` bila tidak ada `?rujukan=` (`ReferralController.php:58-60`). Papan hanya muncul saat tab yang dibuka kosong.
- **R-4 · KPI yang dihitung tetapi tidak ditampilkan.** `tingkat_berhasil` dan `median_jam` dikirim (`ReferralController.php:216-217`) tetapi tidak dipakai di `rujukan.tsx`.
- **R-5 · Membalas warga yang minta bantuan tidak mengubah status.** Setelah "Kirim ke warga", status tetap `butuh_bantuan`, sehingga rujukan tetap di "Perlu tindakan" dan kotak kuning tetap meminta "Balas sekarang." Tidak ada aksi untuk menandai kendala sudah ditangani, dan `remindOverdue()` akan tetap mengingatkan setiap hari (`Referral.php:120-125`, `ReferralService.php:316-335`).
- **R-6 · Alihkan tidak memindahkan percakapan chat.** `reassign()` hanya mengubah `assigned_to` rujukan (`ReferralService.php:290-298`). Bila warga lalu menulis kendala, `requestHelp()` memang mengarahkan percakapan ke penanggung jawab baru, tetapi percakapan yang sedang terbuka tetap di petugas lama.
- **R-7 · Pemeriksaan "masih terbuka" tidak seragam.** `confirm` dan `close` menolak rujukan tertutup, tetapi `reassign`, `note`, dan `message` tidak (`ReferralController.php:74-123`). Pesan ke warga pada rujukan yang sudah berhasil tetap memperpanjang `follow_up_due_at`. UI menyembunyikan aksi itu untuk rujukan tertutup, kecuali kotak tulis yang memang tidak tampil.
- **R-8 · Pencarian hanya atas 100 baris.** Daftar dibatasi 100 (`ReferralController.php:55`) dan "Cari nama atau RJK-…" menyaring di peramban (`rujukan.tsx:92-96`). Rujukan lama di tab "Selesai" bisa tidak ditemukan.
- **R-9 · Jam pengingat mengikuti zona waktu aplikasi.** `->between('8:00', '17:00')` dan `->weekdays()` (`bootstrap/app.php:32`) memakai `APP_TIMEZONE`, yang di `.env` dan `.env.example` bernilai `UTC`. Bila produksi juga UTC, pengingat berjalan pukul 15.00 sampai 24.00 WIB.
- **R-10 · Validasi kode bukti berbeda.** Formulir warga membatasi karakter (`regex` di `ReferralPublicController.php:82`), formulir petugas tidak (`ReferralController.php:99`).

**Basis Pengetahuan**

- **P-1 · Aturan dua orang terlewati oleh dokumen dan situs.** Artikel perlu persetujuan pemegang `terbitkan_pengetahuan`, tetapi pemegang `pengetahuan` Kelola bisa mengunggah dokumen atau menambah situs yang kutipannya **langsung aktif** dan dipakai asisten (`KnowledgeDocumentService.php:57-66`, `KnowledgeSourceController.php:81-90`, `is_active` bawaan `true` di migrasi `2026_10_27_000001…:24`). Ini juga alasan latihan dokumen dan situs tidak boleh membuat `KnowledgeSource`.
- **P-2 · Galat AI pada dokumen "siap" tidak tampil.** Bila AI tidak dapat dihubungi, dokumen tetap `siap` dengan `error` berisi penjelasan dan usulan kosong (`KnowledgeDocumentService.php:76-85`). Halaman hanya menampilkan `error` untuk status `gagal` (`pengetahuan-dokumen.tsx:280`), sehingga pengguna melihat "AI tidak menemukan bagian yang relevan untuk warga di dokumen ini." dan tidak ada tombol "Proses ulang".
- **P-3 · Catatan pengembalian tidak sampai ke penulis.** "Apa yang perlu diperbaiki?" hanya masuk log audit (`KnowledgeController.php:141-143`). Penulis tidak diberi tahu dan tidak melihat catatannya di formulir artikel.
- **P-4 · Tanggal tinjau ulang tanpa tindak lanjut.** Artikel lewat tanggal tetap dipakai AI dan tidak ada pengingat ke siapa pun (`KnowledgeArticle.php:91-94`).
- **P-5 · "Senin dini hari" tergantung zona waktu.** `sigap:sinkron-sumber` dijadwalkan `weeklyOn(1, '02:00')` tanpa `->timezone()` (`bootstrap/app.php:38`), padahal uji asisten di baris 43 memakai `Asia/Jakarta`. Dengan `APP_TIMEZONE=UTC`, pengambilan berjalan Senin 09.00 WIB, bukan dini hari seperti tertulis di spanduk (`pengetahuan-sumber.tsx:122-123`).
- **P-6 · Teks menyebut "Super Admin" padahal hak berbasis fitur.** Pesan "…menunggu persetujuan Super Admin…" (`KnowledgeController.php:201`), kotak "…butuh akses Kelola dari Super Admin." (`pengetahuan.tsx:327-328`), dan docblock kelas (`KnowledgeController.php:23-26`) masih menganggap hanya Super Admin yang bisa menerbitkan, sedangkan kode memakai `terbitkan_pengetahuan`.
- **P-7 · Terbitkan dan kembalikan tanpa pemeriksaan status.** `publish()` dan `reject()` tidak memeriksa status asal (`KnowledgeController.php:136-158`). Draf bisa langsung diterbitkan lewat permintaan langsung, dan artikel terbit bisa "dikembalikan".
- **P-8 · Peninjau tanpa `pengetahuan` Lihat.** `/admin/pengetahuan/tinjau` hanya meminta `terbitkan_pengetahuan` Kelola, tetapi tautan "Basis Pengetahuan" dan "Ubah sendiri" mengarah ke halaman yang meminta `pengetahuan` Lihat (`pengetahuan-tinjau.tsx:52,188`). Tanpa `pengetahuan` Kelola, "Ubah sendiri" membuka formulir hanya-baca.
- **P-9 · Langkah ketiga halaman dokumen tidak pernah aktif.** `step` hanya bernilai 0 atau 1 (`pengetahuan-dokumen.tsx:83`); setelah simpan, halaman berpindah ke Basis Pengetahuan sehingga "Simpan sebagai draf" tidak pernah disorot.
- **P-10 · FAQ publik disebut tetapi tidak ada.** Docblock `KnowledgeArticle.php:11-14` menyebut artikel terbit ditampilkan di FAQ publik, tetapi tidak ada kode publik yang membaca artikel selain asisten.

**Katalog Portal**

- **PT-1 · 404 dianggap "Dapat diakses".** `PortalHealthCheck` menganggap semua status di bawah 500 tersedia (`PortalHealthCheck.php:23`). Halaman layanan yang pindah alamat (404) tetap hijau, dan asisten tetap merujuk warga ke tautan yang rusak.
- **PT-2 · Rujukan petugas tidak diperiksa di server.** `ContactCenterController::refer()` hanya memeriksa portal aktif dan publik (`ContactCenterController.php:107-109`). Pembatasan "dilacak" (`AdminController.php:576`) dan "dapat diakses" (`chat.tsx:651`) hanya ada di UI.
- **PT-3 · "Cek" dengan hak Lihat mengubah perilaku AI.** Tombol "Cek" hanya butuh `portal` Lihat (`PortalController.php:122`) tetapi menulis `is_reachable`, yang langsung menentukan apakah asisten merujuk (`ReplyComposer.php:202`). Gangguan sesaat saat pengguna menekan "Cek" menghentikan rujukan sampai pemeriksaan jam berikutnya.
- **PT-4 · Portal publik tanpa pelacakan bisa ditampilkan walau putus.** Jalur jawaban `portal_tersedia` mengirim kartu portal tanpa memeriksa `is_reachable` (`ReplyComposer.php:138-144`); hanya widget yang membedakan tampilan (`live-chat-widget.tsx:625`). `PortalDirectory::publicPortals()` juga tidak menyaring ketersediaan.
- **PT-5 · Docblock tidak sesuai hak akses.** `PortalController.php:18-21` menyebut "hanya Super Admin yang mengubah", sedangkan kode memakai `portal` Kelola.
