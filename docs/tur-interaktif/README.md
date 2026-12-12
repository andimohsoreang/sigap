# Plan Tur Interaktif Contact Center

Rencana panduan di dalam aplikasi (onboarding dan walkthrough interaktif) untuk semua peran: pengunjung, warga, pegawai, petugas, dan Super Admin. Isinya diambil dari kode yang berjalan sekarang, bukan dari halaman Panduan.

Status: **versi 1 sudah dibangun** (mesin tur, sambutan per peran, tur fitur, contoh kasus, tips). Kontraknya di [SPEC-TUR.md](SPEC-TUR.md). Mode latihan dengan data contoh belum dibuat.

## Cara membaca

| File | Isi | Untuk siapa |
|---|---|---|
| [00-aturan-penulisan.md](00-aturan-penulisan.md) | Jenis panduan, format, gaya bahasa, prinsip mode latihan | Semua |
| [01-publik-chat-tara.md](01-publik-chat-tara.md) | Chat TARA dari sisi warga, halaman rujukan warga | Tamu, warga |
| [02-publik-halaman.md](02-publik-halaman.md) | Beranda, aksesibilitas, formulir pengaduan, lacak, survei, katalog, peta | Tamu, warga |
| [03-akun-warga-pegawai.md](03-akun-warga-pegawai.md) | Daftar, verifikasi, masuk, lupa sandi, aktivasi, Portal Warga, formulir internal pegawai | Warga, pegawai |
| [04-admin-dasar-matriks.md](04-admin-dasar-matriks.md) | Model hak akses, 7 persona admin, tur sambutan admin, Pusat Panduan, Matriks, Sebaran Wilayah | Semua admin |
| [05-admin-pesan-masuk.md](05-admin-pesan-masuk.md) | Pesan Masuk (live chat) | Admin dengan Pesan Masuk |
| [06-admin-tiket-disposisi.md](06-admin-tiket-disposisi.md) | Manajemen Tiket, detail, tanggapan, status, disposisi, tinjau ulang, Input Manual, Tiket Internal | Admin dengan Tiket |
| [07-admin-rujukan-pengetahuan-portal.md](07-admin-rujukan-pengetahuan-portal.md) | Rujukan, Basis Pengetahuan, Katalog Portal | Admin terkait |
| [08-admin-konfigurasi.md](08-admin-konfigurasi.md) | Kanal, Pengaturan, Daftar Admin, Unit Kerja, Kesehatan AI, Log Aktivitas | Super Admin, admin konfigurasi |
| [09-arsitektur-teknis.md](09-arsitektur-teknis.md) | Cara membangun, menyimpan progres, mode latihan, pengujian, tahap kerja | Tim teknis |

Setiap file berisi fakta proses dari kode (dengan rujukan `file:baris`), tur langkah demi langkah, use case, daftar penanda `data-tour` yang perlu ditambahkan, dan temuan.

## Jumlah

| Jenis | Jumlah | Keterangan |
|---|---|---|
| Tur sambutan (`S-`) | 10 | 1 pengunjung, 1 chat, 1 warga, 7 per persona admin |
| Tur fitur (`F-`) | 67 | Per halaman atau bagian halaman |
| Latihan kasus (`L-`) | 75 | Use case nyata dengan langkah yang menunggu aksi |
| Tips sekali tampil (`T-`) | 98 | Muncul saat kondisi tertentu pertama kali terjadi |
| Penanda `data-tour` | sekitar 600 | Belum ada satu pun di kode |

## Peran yang ditangani

| Peran | Cara masuk | Tur yang didapat |
|---|---|---|
| Pengunjung tanpa akun | Tidak masuk | Kartu tawaran sambutan di Beranda, tur chat, formulir, lacak, survei, katalog, peta. Latihan tanpa data, tombol kirim diblokir |
| Warga berakun | NIK + kata sandi | Sambutan Portal Warga, tur akun dan portal, survei tiket milik akun |
| Pegawai | Tidak ada login. Peran `pegawai` di kode tidak pernah dipakai | Tur tamu di formulir internal |
| Super Admin | Username | Sambutan Super Admin, semua tur fitur, latihan, laporan pemakaian panduan |
| Petugas pemilah (cakupan semua, disposisi Kelola) | Username | Sambutan pemilah, tiket, disposisi, Pesan Masuk, rujukan |
| Petugas unit (cakupan unit) | Username | Sambutan petugas unit: Perlu diterima, Terima/Kembalikan, balas, status |
| Admin akses Lihat saja | Username | Sambutan pemantau: membaca Matriks dan tiket, tanpa langkah aksi |
| Admin spesialis (misal hanya Basis Pengetahuan) | Username | Sambutan sesuai fitur yang dimiliki |
| Admin tanpa akses fitur | Username | Satu layar penjelasan: minta Super Admin mengatur hak akses |

Tur dipilih otomatis dari hak akses yang sudah ada (`auth.user.fitur`), jadi tidak ada pengaturan tambahan per orang.

## Temuan yang sebaiknya diperbaiki sebelum tur dibuat

Tur akan mengajarkan alur yang ada sekarang. Kalau alurnya rusak, tur ikut mengajarkan yang rusak. Total ada sekitar 150 temuan di file 01–08. Di bawah ini yang paling penting. Yang bertanda ✔ sudah dicek langsung di kode. Sisanya laporan dari pembacaan kode dan perlu dicek ulang saat perbaikan.

### Prioritas 1: akses dan data warga

1. ✔ **Rujukan semua petugas terbuka untuk pemegang akses Lihat.** Cukup menambah `?milik=semua` di alamat (`ReferralController.php:45`). (07 · R-1)
2. **Pesan ke warga dari halaman Rujukan** tidak memeriksa penanggung jawab atau hak Pesan Masuk. (07 · R-2)
3. **Dokumen dan situs sumber langsung dipakai AI** tanpa persetujuan terbit, sehingga aturan dua orang untuk artikel terlewati. (07 · P-1)
4. **Tombol "Cek" portal dengan hak Lihat** bisa mengubah perilaku AI, dan halaman 404 dianggap "Dapat diakses". (07 · PT-1, PT-3)
5. **Catatan status yang disebut internal** ikut terkirim di notifikasi admin. (06 · 2)
6. ✔ **Balasan ke percakapan yang sudah ditutup tetap terkirim** (`AdminController.php:660`). Tiket juga masih bisa diterbitkan dari percakapan tertutup. (05 · 9, 10)

### Prioritas 2: warga tidak mendapat yang dijanjikan

7. ✔ **Tamu yang memilih privasi Rahasia tidak bisa melacak tiketnya sendiri.** Setelah kirim, ia melihat "Tiket Tidak Ditemukan" dan tidak bisa mengisi survei (`TicketService.php:203`). (02 · 2)
8. **Pesan baru setelah tiket terbit memutus kaitan tiket di chat**, sehingga ajakan survei tidak sampai ke chat itu. (01 · 1)
9. **Alasan penolakan tidak sampai ke pelapor** bila hanya ditulis di catatan status, padahal emailnya menyuruh cek balasan. (06 · 1)
10. **Ganti email di Portal Warga mengunci akun** yang daftar sendiri, tanpa peringatan. (03 · 3)
11. **Tiket yang dikirim sebelum punya akun** tidak pernah tersambung ke akun warga. (03 · 4)
12. **Pesan "akun dinonaktifkan"** tidak pernah tampil di halaman Masuk. (03 · 1)
13. **Persetujuan dan provinsi hanya dicek di layar**, tidak di server, baik di formulir maupun chat. (02 · 5, 6; 01 · 19)

### Prioritas 3: alur petugas yang membingungkan

14. **"Terima disposisi di atas dulu" muncul tanpa tombol Terima** untuk petugas unit yang hanya punya akses Lihat. (06 · 3)
15. **Petugas unit kehilangan semua hak** begitu tiket Selesai atau Ditolak. (06 · 4)
16. **Alihkan dan Tarik tidak melepas nama Petugas lama**, dan unit lama tidak diberi tahu. (06 · 5, 6)
17. **AI dimatikan berarti tidak ada tombol tindak lanjut di Pesan Masuk.** Petugas hanya bisa membalas. (05 · 1)
18. **Nama penanggung jawab percakapan tidak tampil**, tetapi tombol "Ambil percakapan" muncul di percakapan petugas lain. (05 · 3)
19. **Membuka Pesan Masuk otomatis menandai percakapan teratas sudah dibaca.** (05 · 4)
20. **Petugas unit melihat angka nasional** di kartu chat, IKM tahunan, dan "tanpa tiket" di Matriks, tanpa keterangan. (04 · 1)
21. **Tautan ke halaman yang tidak boleh dibuka** tetap tampil di Matriks dan Sebaran Wilayah. (04 · 2)
22. **Admin cakupan unit tanpa unit kerja** melihat semua halaman kosong tanpa penjelasan. (04 · 21)
23. **Tidak bisa mengatur ulang kata sandi admin lain**, dan menonaktifkan admin tidak memindahkan pekerjaannya. (08 · 10, 11)

### Prioritas 4: pengaturan yang tidak berpengaruh dan teks yang tidak sesuai

24. **Pengaturan yang disimpan tapi tidak dipakai di mana pun:** "Batas Waktu Respon Awal", "Otomatisasi Disposisi Tiket", dan PIC notifikasi internal. SLA per dampak juga tidak bisa diatur dari panel. (08 · 1–4)
25. **Integrasi kanal nasional masih tiruan** tetapi tampil "berhasil" dengan angka tetap 950 dan 30. (08 · 7)
26. **Janji waktu tidak seragam:** sapaan chat menulis 7 hari kerja, formulir menulis 5 hari, kode memakai 120 jam dan SLA sampai 14 hari kerja. (01 · 7; 02 · 11)
27. **Kebijakan Privasi dan teks Maklumat** tidak sesuai pilihan privasi dan kuesioner yang berlaku. (02 · 4, 7)
28. **Nama berkas transkrip** masih `transkrip-sigap-…txt`. (01 · 9)
29. **Semua admin selain Super Admin berlabel "Admin Kawasan"** di menu akun, termasuk petugas unit. (04 · 8)
30. **Formulir pengaduan publik** tidak ditautkan dari Beranda maupun Katalog. (02 · 1)

## Keputusan yang perlu lu ambil

| No | Keputusan | Rekomendasi gua |
|---|---|---|
| 1 | Perbaiki temuan dulu atau langsung bikin tur? | Perbaiki Prioritas 1 dan 2 dulu (sekitar 3–4 hari), lalu tur. Prioritas 3 dan 4 dikerjakan bersamaan dengan tur halaman terkait |
| 2 | Mode latihan (tahap 3, 6–8 hari, mengubah banyak tabel) | Kerjakan tahap 0–2 dulu: tur penjelasan tanpa data latihan. Putuskan mode latihan setelah lu coba tur fiturnya |
| 3 | Tur sambutan di halaman publik muncul otomatis atau ditawarkan? | Ditawarkan lewat kartu kecil. Overlay otomatis di Beranda mengganggu warga yang datang untuk bertanya |
| 4 | Peran `pegawai` yang tidak pernah dipakai | Hapus dari kode setelah dipastikan tidak ada akun dengan peran itu di database |
| 5 | Halaman `/panduan` yang tertinggal | Dibangun ulang dari data tur yang sama, supaya isinya tidak pernah beda lagi |
| 6 | Pengaturan yang tidak berpengaruh | Sembunyikan dulu dari panel, jangan disambungkan sebelum ada kebutuhan jelas |

## Tahap kerja

Rincian ada di [09-arsitektur-teknis.md](09-arsitektur-teknis.md#11-tahap-kerja).

| Tahap | Isi | Perkiraan |
|---|---|---|
| 0 | Fondasi: provider tur, popover, Pusat Panduan, simpan progres, tes penanda | 4–5 hari |
| 1 | Petugas harian: sambutan per persona, Matriks, Tiket, Detail, Pesan Masuk, Rujukan, Input Manual | 5–6 hari |
| 2 | Publik dan warga | 4–5 hari |
| 3 | Mode latihan dan latihan kasus admin | 6–8 hari |
| 4 | Konfigurasi, laporan pemakaian, halaman Panduan dari data tur | 4–5 hari |

Setiap tahap ditutup dengan UAT oleh lu dan tidak dideploy tanpa persetujuan.
