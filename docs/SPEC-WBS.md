# Spesifikasi: Laporan WBS (Whistleblowing) dan jenis laporan di Input Manual

Status: sedang dikerjakan. Dokumen ini kontrak bersama antara backend dan frontend.

## 1. Tujuan

- Warga dan pegawai bisa melaporkan dugaan pelanggaran (korupsi, pungli, penyalahgunaan wewenang, dan sejenisnya) lewat formulir WBS di aplikasi ini, dengan data lengkap.
- Laporan WBS hanya ditangani **Inspektorat**: admin yang diberi fitur `wbs`. Admin lain, termasuk Super Admin, tidak melihat isi laporan.
- Input Manual punya pilihan **jenis laporan**.

## 2. Prinsip kerahasiaan (wajib)

1. Data WBS disimpan di tabel sendiri (`wbs_*`), **bukan** di `tickets`. Tidak ada kueri tiket, Matriks, peta, statistik, API, atau asisten AI yang menyentuh tabel ini.
2. Fitur `wbs` **tidak** otomatis dimiliki Super Admin (`FeatureAccess::everything()` mengecualikannya). Super Admin hanya bisa memberikannya ke unit atau admin lewat checklist hak akses, dan pemberian itu tercatat di Log Aktivitas.
3. Identitas pelapor (nama, NIK, email, telepon) dienkripsi di database dan hanya tampil untuk tingkat **Kelola**. Tingkat Lihat melihat "Disamarkan".
4. Kode akses pelapor disimpan sebagai hash. Kode asli hanya tampil sekali setelah laporan terkirim.
5. Notifikasi, email, dan Log Aktivitas **tidak pernah memuat isi laporan**, hanya nomor dan jenis kejadian.
6. Setiap kali detail laporan dibuka admin, dicatat di Log Aktivitas (`wbs.viewed`).
7. Lampiran disimpan di disk privat, diunduh hanya lewat rute admin ber-izin.
8. Laporan WBS tidak bisa dihapus dari panel.

## 3. Data

### `wbs_reports`
| Kolom | Tipe | Catatan |
|---|---|---|
| id | bigint | |
| nomor | string(20) unik | `WBS-YYMMDD-XXXXXX`, alfabet sama dengan nomor tiket |
| kode_hash | string | hash kode akses 10 karakter |
| jenis_pelanggaran | string(40) | lihat daftar di bawah |
| judul | string(150) | |
| uraian | text | kronologi |
| terlapor_nama | string(150) | |
| terlapor_jabatan | string(150) null | |
| terlapor_unit | string(150) null | |
| pihak_lain | string(500) null | |
| waktu_kejadian | date null | |
| waktu_keterangan | string(150) null | mis. "sekitar awal Maret 2026" |
| provinsi | string(60) null | |
| lokasi | string(255) | |
| masih_berlangsung | string(12) null | `ya`, `tidak`, `tidak_tahu` |
| nilai_kerugian | unsignedBigInteger null | rupiah |
| saksi | text null | |
| sudah_dilaporkan | string(500) null | pernah dilaporkan ke mana |
| keterangan_bukti | text null | |
| anonim | boolean | |
| pelapor_nama, pelapor_nik, pelapor_email, pelapor_telepon | text null | cast `encrypted` |
| pelapor_status | string(20) null | `pegawai`, `masyarakat`, `rekanan`, `lainnya` |
| status | string(24) | lihat alur |
| hasil | string(20) null | `terbukti`, `tidak_terbukti`, `dilimpahkan` |
| sumber | string(20) | `web`, `surat`, `tatap_muka`, `telepon`, `email`, `limpahan` |
| dicatat_oleh | fk users null | untuk input oleh admin |
| penelaah_id | fk users null | |
| pelapor_pesan_at | timestamp null | pesan terakhir dari pelapor |
| petugas_baca_at | timestamp null | terakhir dibuka admin |
| ditutup_at | timestamp null | |
| timestamps | | |

### `wbs_events`
`id, wbs_report_id, jenis, status_dari, status_ke, isi (text null), user_id (null), created_at`

`jenis`: `dibuat`, `status`, `catatan_internal`, `pesan_petugas`, `pesan_pelapor`, `penelaah`.

### `wbs_attachments`
`id, wbs_report_id, wbs_event_id (null), path, nama_asli, mime, ukuran, timestamps`

### Jenis pelanggaran
| value | label |
|---|---|
| korupsi | Korupsi, suap, atau gratifikasi |
| pungli | Pungutan liar |
| wewenang | Penyalahgunaan wewenang atau jabatan |
| benturan | Benturan kepentingan |
| pengadaan | Pelanggaran pengadaan barang/jasa |
| keuangan | Penyimpangan keuangan atau aset negara |
| etik | Pelanggaran kode etik atau disiplin pegawai |
| lainnya | Lainnya |

### Alur status
| value | label | boleh pindah ke |
|---|---|---|
| diterima | Diterima | ditelaah, tidak_ditindaklanjuti |
| ditelaah | Ditelaah | ditindaklanjuti, tidak_ditindaklanjuti |
| ditindaklanjuti | Ditindaklanjuti | selesai, tidak_ditindaklanjuti |
| selesai | Selesai | (akhir) |
| tidak_ditindaklanjuti | Tidak dapat ditindaklanjuti | (akhir) |

- `selesai` wajib `hasil` dan `catatan`.
- `tidak_ditindaklanjuti` wajib `catatan` (alasan).
- Pilihan "Sampaikan catatan ini ke pelapor" (`sampaikan`: boolean). Bila dicentang, catatan juga dicatat sebagai `pesan_petugas`.
- Label status selalu tampil ke pelapor; `hasil` tidak ditampilkan ke pelapor kecuali disampaikan lewat pesan.

## 4. Fitur dan hak akses

`Feature::Wbs = 'wbs'`, label "Laporan WBS", kelompok `kerja`, url `/admin/wbs`.

| Tingkat | Arti |
|---|---|
| Lihat | Daftar dan detail laporan WBS, identitas pelapor disamarkan |
| Kelola | Telaah, ubah status, balas pelapor, catat laporan, lihat identitas pelapor |

Tidak termasuk bawaan Admin Kawasan dan tidak termasuk "semua fitur" Super Admin.

## 5. Rute dan props (Inertia)

### Publik

**GET `/wbs`** → `public/wbs-form`
```ts
{
  jenis: { value: string; label: string }[];
  units: string[];                 // nama unit aktif + 'Lainnya / tidak tahu'
  provinsi: string[];
  status_pelapor: { value: string; label: string }[];
  maks_berkas: 5; maks_mb: 5;
}
```

**POST `/wbs`** (multipart, throttle `pengaduan`, reCAPTCHA aksi `wbs`)
| field | aturan |
|---|---|
| jenis_pelanggaran | wajib, dari daftar |
| judul | wajib, 10–150 |
| terlapor_nama | wajib, maks 150 |
| terlapor_jabatan, terlapor_unit | opsional, maks 150 |
| pihak_lain | opsional, maks 500 |
| uraian | wajib, 50–10000 |
| waktu_kejadian | opsional, tanggal, tidak boleh di masa depan |
| waktu_keterangan | opsional, maks 150; salah satu dari dua isian waktu wajib |
| provinsi | opsional, dari daftar |
| lokasi | wajib, maks 255 |
| masih_berlangsung | opsional: ya, tidak, tidak_tahu |
| nilai_kerugian | opsional, bilangan bulat ≥ 0 |
| saksi | opsional, maks 1000 |
| sudah_dilaporkan | opsional, maks 500 |
| bukti[] | 0–5 berkas, jpg/jpeg/png/pdf, maks 5 MB per berkas dan total 10 MB sekali kirim (selaras batas unggah server) |
| keterangan_bukti | opsional, maks 1000 |
| anonim | boolean |
| pelapor_nama | wajib bila tidak anonim, maks 150 |
| pelapor_status | opsional, dari daftar |
| pelapor_nik | opsional, 16 digit |
| pelapor_email | opsional, email (boleh diisi juga saat anonim, hanya untuk kabar) |
| pelapor_telepon | opsional, 8–20 digit |
| pernyataan | wajib dicentang |

Berhasil → redirect ke **GET `/wbs/terkirim`** → `public/wbs-terkirim` `{ nomor: string; kode: string }` (dari flash sesi; tanpa flash diarahkan ke `/wbs`).

**GET `/wbs/pantau`** → `public/wbs-pantau`
```ts
{
  laporan: null | {
    nomor: string; judul: string; jenis: string;      // label jenis
    status: { value: string; label: string };
    dibuat: string; diperbarui: string;                // ISO
    langkah: { label: string; selesai: boolean; aktif: boolean }[];
    riwayat: {
      id: number; waktu: string;
      jenis: 'dibuat' | 'status' | 'pesan_petugas' | 'pesan_pelapor';
      judul: string; isi: string | null;
      berkas: { nama: string }[];                      // nama saja, tanpa tautan unduh
    }[];
    boleh_kirim: boolean;                              // false bila status akhir
  };
}
```
**POST `/wbs/pantau`** `{ nomor, kode }` (throttle `lookup`) → simpan nomor di sesi, redirect ke GET. Salah → galat validasi umum "Nomor laporan atau kode akses tidak cocok." pada field `nomor`.
**POST `/wbs/pantau/pesan`** `{ isi (10–5000), bukti[] (0–3) }` → tambah `pesan_pelapor`.
**POST `/wbs/pantau/keluar`** → hapus sesi pantau.

### Admin (middleware fitur `wbs`)

**GET `/admin/wbs`** → `admin/wbs`
```ts
{
  tab: string; q: string; jenis: string;
  tabs: { key: 'diterima'|'ditelaah'|'ditindaklanjuti'|'selesai'|'semua'; label: string; count: number }[];
  jenis_opsi: { value: string; label: string }[];
  stats: { baru: number; berjalan: number; selesai_bulan_ini: number; pesan_belum_dibaca: number };
  rows: {
    nomor: string; judul: string; jenis: string;
    status: { value: string; label: string };
    terlapor: string; terlapor_unit: string | null;
    anonim: boolean; sumber: string;                   // label sumber
    dibuat: string; penelaah: string | null;
    pesan_baru: boolean;
  }[];
  pagination: { current: number; last: number; total: number };
  can_kelola: boolean;
}
```
Tab "selesai" memuat `selesai` dan `tidak_ditindaklanjuti`.

**GET `/admin/wbs/baru`** (Kelola) → `admin/wbs-baru` props seperti form publik + `sumber: {value,label}[]` (tanpa `web`).
**POST `/admin/wbs`** (Kelola) → field sama dengan form publik + `sumber`; tanpa reCAPTCHA dan `pernyataan`. Redirect ke detail dengan flash `wbs_kode` (kode akses, tampil sekali, untuk diberikan ke pelapor).

**GET `/admin/wbs/{nomor}`** → `admin/wbs-detail`
```ts
{
  laporan: {
    nomor: string; judul: string;
    jenis: { value: string; label: string };
    status: { value: string; label: string };
    hasil: { value: string; label: string } | null;
    sumber: string; dibuat: string; diperbarui: string; ditutup: string | null;
    uraian: string;
    terlapor: { nama: string; jabatan: string | null; unit: string | null; pihak_lain: string | null };
    kejadian: {
      waktu: string | null; waktu_keterangan: string | null;
      provinsi: string | null; lokasi: string;
      masih_berlangsung: string | null;                // label
      nilai_kerugian: number | null; saksi: string | null; sudah_dilaporkan: string | null;
    };
    bukti: { id: number; nama: string; ukuran: number; url: string }[];
    keterangan_bukti: string | null;
    pelapor: {
      anonim: boolean; disamarkan: boolean;            // true untuk tingkat Lihat
      nama: string | null; status: string | null; nik: string | null;
      email: string | null; telepon: string | null;
    };
    penelaah: { id: number; name: string } | null;
    riwayat: {
      id: number; waktu: string;
      jenis: 'dibuat'|'status'|'catatan_internal'|'pesan_petugas'|'pesan_pelapor'|'penelaah';
      judul: string; isi: string | null; oleh: string | null;
      berkas: { id: number; nama: string; url: string }[];
    }[];
  };
  can_kelola: boolean;
  transisi: { value: string; label: string }[];
  hasil_opsi: { value: string; label: string }[];
  penelaah_opsi: { id: number; name: string }[];
  kode_baru: string | null;                            // flash wbs_kode
}
```
**POST `/admin/wbs/{nomor}/status`** `{ status, catatan?, hasil?, sampaikan? }` (Kelola)
**POST `/admin/wbs/{nomor}/pesan`** `{ isi (5–5000), tujuan: 'pelapor' | 'internal' }` (Kelola)
**POST `/admin/wbs/{nomor}/penelaah`** `{ user_id | null }` (Kelola; hanya admin aktif berfitur `wbs`)
**GET `/admin/wbs/{nomor}/bukti/{attachment}`** → unduh (Lihat)

## 6. Notifikasi dan log

| Kejadian | Penerima | Isi |
|---|---|---|
| Laporan baru | admin aktif berfitur `wbs` | "Laporan WBS baru {nomor}" |
| Pesan dari pelapor | penelaah, atau semua pemegang `wbs` bila belum ada penelaah | "Pelapor mengirim tambahan informasi pada {nomor}" |
| Status berubah atau pesan dari petugas | email pelapor, bila diisi | "Ada pembaruan pada laporan WBS Anda. Buka halaman Pantau Laporan dengan nomor dan kode akses Anda." Tanpa isi, tanpa kode |

Log Aktivitas: `wbs.created`, `wbs.viewed`, `wbs.status_changed`, `wbs.message_sent`, `wbs.note_added`, `wbs.assigned`, `wbs.attachment_downloaded`. Deskripsi hanya memuat nomor.

## 7. Tempat yang ikut diarahkan ke formulir WBS

- Pesan Masuk, aksi "Rujuk ke Inspektorat": pesan ke warga berisi tautan `/wbs`.
- Katalog: kartu "Lapor Pelanggaran (WBS)".
- Formulir internal pegawai, kotak "Pelanggaran atau etik?".
- Footer publik: "Lapor Pelanggaran (WBS)".

## 8. Input Manual: jenis laporan

Pilihan di paling atas formulir:

| value | label | Perilaku |
|---|---|---|
| pengaduan | Pengaduan masyarakat | Seperti sekarang |
| lapor | Aduan dari SP4N-LAPOR | Sumber otomatis `lapor`, isian wajib "Nomor tracking LAPOR" (`external_ref`, maks 60). Pilihan sumber laporan disembunyikan |
| internal | Internal pegawai | Butuh `tiket_internal` Kelola. Isian seperti formulir internal (NIP, nama, unit, kontak, kategori gangguan, urgensi, lokasi, deskripsi). Menjadi tiket internal |
| wbs | Laporan WBS | Tidak ada isian. Dengan `wbs` Kelola: tombol "Catat laporan WBS" ke `/admin/wbs/baru`. Tanpa itu: penjelasan bahwa laporan WBS hanya dicatat Inspektorat, tautan formulir WBS publik, dan tombol salin |

- Kolom baru `tickets.external_ref` (string 60, null). Tampil di detail tiket sebagai "Nomor tracking LAPOR".
- `TicketIntake`: kanal baru `lapor` ("SP4N-LAPOR") untuk `source = 'lapor'`, pintu masuk input manual.
- Props `admin/input-manual` bertambah: `jenis_opsi: {value,label,boleh:boolean}[]`, `internal: { units: string[]; categories: string[] } | null`, `wbs: { boleh_catat: boolean; url_publik: string }`.
