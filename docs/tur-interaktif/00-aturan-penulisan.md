# Tur Interaktif: aturan penulisan plan per fitur

Dokumen ini dipakai bersama oleh semua penulis bagian plan tur interaktif, supaya setiap bagian punya format, istilah, dan nada yang sama.

## Sumber kebenaran

- Ambil **hanya dari kode**: controller, service, model, enum, job, notifikasi, middleware, halaman `resources/js/pages/**`, komponen `resources/js/components/**`, `routes/web.php`, `routes/console.php`.
- **Jangan** pakai `resources/js/pages/public/panduan.tsx` atau isi `docs/` lama sebagai sumber. Isinya belum lengkap dan sebagian sudah tidak sesuai.
- Tulis label tombol, tab, dan pesan **persis** seperti di kode, dalam tanda kutip. Sertakan rujukan `file:baris` untuk elemen dan aturan penting.
- Kalau kode dan tampilan tidak konsisten (misalnya tombol muncul tetapi server menolak), catat di bagian "Temuan".

## Jenis panduan

| Jenis | Kode | Kapan muncul | Isi |
|---|---|---|---|
| Tur sambutan | `S-` | Sekali, saat pertama kali masuk sesuai peran | 5–7 langkah, kenalan dengan tata letak dan hal pertama yang perlu dikerjakan |
| Tur fitur | `F-` | Ditawarkan (bukan dipaksa) saat pertama membuka halaman fitur; bisa diulang dari Pusat Panduan | Langkah per bagian halaman |
| Latihan kasus | `L-` | Dari Pusat Panduan, dipilih sendiri | Use case nyata. Langkah menunggu pengguna benar-benar melakukan aksi, memakai data latihan yang tidak memengaruhi data asli |
| Tips sekali tampil | `T-` | Saat kondisi tertentu pertama kali terjadi (misal tab "Dikembalikan unit" pertama kali muncul) | Satu popover kecil |

Penanda elemen yang disorot memakai atribut `data-tour="<halaman>.<elemen>"`, contoh `data-tour="tiket.tab-lewat-sla"`. Tulis di mana atribut perlu ditambahkan (`file:baris`).

## Format satu tur

```
### F-TIKET-01 · Nama tur

- **Untuk:** peran + hak akses minimum (kunci fitur dan tingkat, misal `tiket` Lihat), cakupan tiket bila relevan
- **Halaman:** /admin/tiket
- **Muncul:** otomatis/ditawarkan/Pusat Panduan, dan syaratnya
- **Tujuan:** satu kalimat
- **Butuh data:** data apa yang harus ada agar langkah bisa menyorot sesuatu; apa yang ditampilkan kalau kosong

| No | Sorot (`data-tour`) | Judul popover | Teks popover | Lanjut saat |
|---|---|---|---|---|
| 1 | `tiket.tabs` (tiket.tsx:195) | Pilih tampilan | Teks maksimal 2 kalimat. | Klik "Lanjut" / pengguna mengklik tab X |

- **Varian:** perbedaan langkah untuk Lihat vs Kelola, cakupan unit vs semua, Super Admin, layar HP
- **Selesai kalau:** kriteria tur dianggap selesai
```

## Format use case (latihan kasus)

```
### L-TIKET-01 · Judul kasus

- **Situasi:** cerita singkat, siapa melapor apa, lewat kanal mana
- **Pemeran:** peran + hak akses
- **Alur nyata di sistem:** langkah demi langkah, termasuk apa yang terjadi di belakang (status berubah, email ke pelapor, notifikasi ke admin, SLA, log aktivitas), dengan rujukan kode
- **Langkah tur:** tabel seperti di atas, kolom "Lanjut saat" berisi aksi yang ditunggu
- **Data latihan:** data contoh yang perlu disiapkan, dan apa yang TIDAK boleh terjadi saat latihan (email sungguhan, notifikasi ke petugas lain, masuk statistik)
- **Kesalahan yang sering terjadi:** dan bagaimana tur mencegahnya
- **Hasil yang terlihat:** apa yang dilihat pengguna di akhir
```

## Nada tulisan popover

- Bahasa Indonesia biasa dan sopan, sapaan "Anda". Kalimat pendek, langsung ke aksi.
- Maksimal 2 kalimat per popover, sekitar 200 karakter.
- **Jangan** pakai tanda pisah panjang (—), emoji, tanda seru beruntun, kata berlebihan ("canggih", "mudah sekali", "dunia", "perjalanan Anda"), atau pembuka seperti "Mari kita...", "Yuk...", "Selamat datang di era...".
- Sebut nama tombol persis seperti di layar, dalam tanda kutip.
- Contoh baik: "Tab ini berisi tiket yang sudah lewat tenggat. Kerjakan yang paling atas lebih dulu."
- Contoh buruk: "Di sinilah keajaiban terjadi — semua tiket penting Anda terkumpul dengan rapi!"

## Mode latihan (dipakai oleh semua latihan kasus)

Latihan kasus berjalan di atas **data latihan**: tiket, percakapan, dan rujukan contoh yang dibuat khusus untuk satu pengguna yang sedang berlatih. Rancangan teknisnya ada di `09-arsitektur-teknis.md`. Prinsip yang harus dipegang setiap use case:

- Data latihan hanya terlihat oleh pengguna yang membuatnya, diberi label "Latihan" di layar.
- Tidak mengirim email, WhatsApp, atau notifikasi ke siapa pun, tidak memanggil AI berbayar (jawaban AI diganti teks contoh), tidak masuk Matriks, IKM, SLA, atau Sebaran Wilayah.
- Tetap tercatat di Log Aktivitas dengan tanda latihan, supaya bisa diaudit.
- Dihapus otomatis setelah latihan selesai atau 24 jam.

Untuk halaman publik (tamu dan warga), latihan tidak membuat data. Langkah yang akan mengirim data diganti dengan penjelasan, atau formulir diisi contoh dan tombol kirim dinonaktifkan selama tur.
