# UAT Survei Kepuasan (SKM)

Acuan: Permenpan RB No. 14 Tahun 2017. Survei memakai 9 unsur resmi (U1–U9),
skala 1–4, IKM = rata-rata × 25. Pertanyaan tambahan (kepuasan keseluruhan,
masalah teratasi, pakai lagi, saran) tidak masuk IKM.

| No | Peran | Langkah | Hasil yang diharapkan | Lulus? | Catatan |
|----|-------|---------|-----------------------|--------|---------|
| 1 | Warga | Buka Lacak Tiket untuk tiket berstatus Selesai, klik "Isi Survei Kepuasan" | Muncul 9 pertanyaan berlabel U1–U9 (Persyaratan sampai Sarana prasarana), plus jenis kelamin, usia, dan pekerjaan (opsional). | | |
| 2 | Warga | Kirim survei tanpa menjawab satu pertanyaan | Muncul pesan "Pilih satu jawaban untuk pertanyaan ini."; survei belum tersimpan. | | |
| 3 | Petugas | Ubah status tiket yang dibuat dari chat menjadi Selesai | Di chat warga muncul pesan "Pengaduan … sudah selesai ditangani" dengan tombol "Isi survei kepuasan". | | |
| 4 | Warga | Tanya status tiket Selesai yang belum disurvei di chat TARA | Kartu status tiket menampilkan tombol "Isi survei kepuasan". | | |
| 5 | Warga | Akhiri chat yang tidak menghasilkan tiket | Muncul satu pertanyaan "Seberapa puas Anda dengan layanan chat ini?" dengan 4 pilihan. | | |
| 6 | Warga | Pilih "Puas" | Kartu berubah menjadi "Terima kasih. Penilaian Anda: Puas."; tidak bisa dijawab ulang. | | |
| 7 | Petugas | Tutup chat tanpa tiket dari Kotak Masuk | Warga menerima kartu kepuasan; di utas petugas terlihat jawaban warga (atau "Belum dijawab warga."). | | |
| 8 | Petugas | Tutup chat dengan hasil "Tiket" | Kartu kepuasan chat tidak muncul (warga disurvei lewat tiketnya). | | |
| 9 | Admin | Buka Matriks | Kartu IKM menampilkan U1–U9, kepuasan chat tanpa tiket (tidak masuk IKM), dan jumlah survei versi lama yang tidak dihitung. | | |
| 10 | Admin | Buka detail tiket yang disurvei dengan kuesioner lama | Tertulis "Kuesioner versi lama …, tidak dihitung dalam IKM." | | |
| 11 | Admin | Buka Matriks Rekapitulasi | Ada kartu "Indeks Kepuasan Masyarakat (IKM)": IKM periode, IKM per tahun, mutu (A–D), jumlah responden, dan nilai per unsur. | | |
