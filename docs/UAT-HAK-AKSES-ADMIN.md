# UAT — Hak akses fitur & hapus admin

> Dijalankan oleh pemilik proyek di cc-uji sebelum deploy ke produksi.
> Isi kolom **Hasil** dengan ✅ (benar) atau ❌ (salah), dan tulis catatan bila perlu.

| Field | Isi |
|---|---|
| Fitur | Checklist hak akses (Lihat/Kelola) per unit kerja dan per admin; nonaktifkan & hapus admin |
| Lokasi uji | cc-uji (bukan produksi) |
| Disiapkan | 11-12-2026, oleh tim |
| Dijalankan | <tanggal>, oleh pemilik proyek |

## 1. Cara kerjanya (ringkas)

- Ada **15 fitur** di checklist. Tiap fitur punya tingkat **Tidak**, **Lihat**, atau **Kelola**. Kelola sudah
  termasuk Lihat. Beberapa fitur hanya punya satu tingkat, misalnya Matriks (Lihat) atau Disposisi (Kelola).
- **Super Admin** selalu punya semua fitur. **Daftar Admin** dan **Unit Kerja** tetap khusus Super Admin dan tidak
  muncul di checklist. **Panduan Layanan** terbuka untuk semua petugas.
- Admin Kawasan memakai satu sumber hak akses, diperiksa berurutan:
  1. **Atur khusus** di Daftar Admin, bila diisi;
  2. kalau tidak, **Fitur bawaan** unit kerjanya, bila unitnya sudah diatur;
  3. kalau tidak, **Bawaan peran**, yaitu akses Admin Kawasan sebelum ada checklist.
- Setelah deploy, belum ada yang diatur, jadi **akses semua orang tetap sama seperti sekarang**.
- Akses diperiksa di server. Menu dan tombol yang disembunyikan tetap ditolak bila alamatnya dibuka langsung.
- Ada satu fitur tambahan, **Terbitkan Pengetahuan**: menyetujui, menerbitkan, dan menghapus artikel atau sumber.
  Dulu hanya Super Admin yang bisa; sekarang fitur ini bisa diberikan ke Admin Kawasan tertentu.

## 2. Sebelum mulai

- Siapkan dua akun uji: satu **Super Admin**, satu **Admin Kawasan** yang belum pernah dipakai bekerja. Kata
  sandinya diberikan terpisah dan tidak ditulis di file ini.
- Pakai dua browser, atau satu jendela biasa dan satu jendela penyamaran: Super Admin di satu sisi, Admin
  Kawasan di sisi lain.

## 3. Skenario

| # | Peran | Langkah | Yang harus terlihat | Hasil | Catatan |
|---|---|---|---|---|---|
| 1 | Admin Kawasan | Masuk, lalu lihat menu samping | Menu sama seperti sebelum fitur ini: Matriks, Tiket, Pesan Masuk, Rujukan, Input Manual, Basis Pengetahuan, Sebaran Wilayah, Panduan, Kanal, Katalog Portal, Pengaturan. Tiket Internal, Kesehatan AI, Log Aktivitas, Daftar Admin, dan Unit Kerja tidak ada. | | |
| 2 | Super Admin | Daftar Admin → kolom **Hak akses** | Super Admin: "Semua fitur". Admin Kawasan: "Bawaan peran · 10 fitur · 4 Kelola". | | |
| 3 | Super Admin | Klik "Bawaan peran" pada admin uji → pilih **Atur khusus** → klik **Kosongkan** → Katalog Portal = **Kelola**, Manajemen Tiket = **Lihat** → **Simpan hak akses** | Muncul "Hak akses khusus … disimpan". Kolom menjadi "Diatur khusus · 2 fitur · 1 Kelola". | | |
| 4 | Admin Kawasan | Muat ulang halaman | Menu hanya berisi Manajemen Tiket, Panduan Layanan, Katalog Portal. Membuka `/admin` langsung masuk ke Manajemen Tiket. | | |
| 5 | Admin Kawasan | Buka salah satu tiket | Tidak ada kotak tanggapan. Panel "Tindak lanjut" berisi "Anda hanya dapat melihat tiket ini…". Tombol **Input manual** di daftar tiket tidak ada. | | |
| 6 | Admin Kawasan | Ketik alamat `/admin/chat` di address bar | Halaman ditolak (kode 403, akses tidak diizinkan). | | |
| 7 | Admin Kawasan | Katalog Portal → ubah atau tambah portal | Bisa, karena tingkatnya Kelola. | | |
| 8 | Super Admin | Unit Kerja → pilih satu unit → **Fitur bawaan** → **Atur untuk unit ini** → beri Pesan Masuk = **Lihat** saja → Simpan. Lalu Daftar Admin → atur unit admin uji ke unit tersebut → Hak akses → **Ikuti unit kerja** → Simpan | Kolom Hak akses: "Ikut unit kerja · 1 fitur". | | |
| 9 | Admin Kawasan | Muat ulang, buka Pesan Masuk, pilih percakapan | Percakapan bisa dibaca. Tidak ada kotak balas, tombol Ambil, atau tombol tindak lanjut; muncul "Akses Anda hanya Lihat…". Angka merah belum-dibaca di akun Super Admin **tidak** hilang karena dibuka admin uji. | | |
| 10 | Super Admin | Unit Kerja → unit tadi → Fitur bawaan → **Bawaan peran** → Simpan | Admin uji kembali ke akses awal seperti skenario 1. | | |
| 11 | Super Admin | Daftar Admin → menu **⋯** admin uji → **Nonaktifkan akun** → Nonaktifkan | Status menjadi Nonaktif. Admin Kawasan di browser lain langsung keluar pada klik berikutnya dan tidak bisa masuk lagi. | | |
| 12 | Super Admin | Menu ⋯ admin uji → **Aktifkan kembali** | Admin uji bisa masuk lagi dengan sandi lama. | | |
| 13 | Super Admin | Menu ⋯ admin yang **sudah pernah bekerja** → **Hapus akun** | Dialog "… tidak bisa dihapus", berisi alasannya (riwayat tiket/chat/rujukan/log) dan tombol **Nonaktifkan saja**. Jangan klik Nonaktifkan untuk admin sungguhan. | | |
| 14 | Super Admin | Tambah admin baru (belum pernah masuk) → menu ⋯ → Hapus akun → **Hapus permanen** | Akun hilang dari daftar. | | |
| 15 | Super Admin | Menu ⋯ pada baris akun Anda sendiri | Hanya ada "Super Admin: semua fitur"; tidak ada Nonaktifkan atau Hapus. | | |
| 16 | Super Admin | Log Aktivitas | Ada catatan: ubah hak akses admin, ubah fitur bawaan unit, nonaktifkan, aktifkan, dan hapus admin. | | |
| 17 | Semua | Ulangi skenario 3 dan 9 di HP (atau mode ponsel) | Panel hak akses penuh selebar layar; pilihan Tidak/Lihat/Kelola mudah ditekan dan tidak terpotong. | | |

## 4. Keputusan pemilik proyek

- [ ] **Lulus**: boleh deploy.
- [ ] **Belum lulus**: perbaiki temuan, lalu UAT ulang.
