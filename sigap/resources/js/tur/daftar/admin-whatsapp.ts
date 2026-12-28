import { WHATSAPP_MANUAL_AKTIF } from '@/lib/whatsapp-manual';
import type { KonteksTur, Tur } from '../types';

/**
 * Tur kanal WhatsApp manual (satu nomor Contact Center, impor ekspor chat,
 * link pendaftaran pelapor) dan status tiket Ditunda.
 */
// Tur WhatsApp hanya tampil selama kanal WhatsApp manual dinyalakan.
const kelolaPesan = (c: KonteksTur) => WHATSAPP_MANUAL_AKTIF && c.boleh('pesan_masuk', 'kelola');
const kelolaDetail = (c: KonteksTur) => WHATSAPP_MANUAL_AKTIF && (c.boleh('tiket', 'kelola') || c.boleh('tiket_internal', 'kelola'));

const DETAIL = /^\/admin\/tiket\/[^/]+$/;

export const TUR: Tur[] = [
    {
        kode: 'F-PESAN-WA',
        jenis: 'fitur',
        judul: 'Melayani warga lewat WhatsApp',
        ringkas: 'Catat chat WhatsApp, impor chat dari HP, minta data pelapor, lalu terbitkan tiket.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Pesan Masuk',
        untuk: kelolaPesan,
        halaman: '/admin/chat',
        langkah: [
            {
                sorot: 'pesan.catat-wa',
                // Tombol hanya tampil bila nomor WhatsApp Contact Center sudah diatur.
                opsional: true,
                judul: 'Catat chat WhatsApp',
                teks: 'Warga yang menghubungi nomor WhatsApp Contact Center dicatat di sini dengan nama dan nomornya. Sistem memberi kode rujukan, mis. CC-7K2M.',
            },
            {
                sorot: 'pesan.whatsapp',
                opsional: true,
                judul: 'Data WhatsApp warga',
                teks: 'Nomor, kode rujukan, dan status verifikasi warga. Tombol hijau membuka chat warga di WhatsApp perangkat Anda.',
            },
            {
                sorot: 'pesan.balas-wa',
                opsional: true,
                judul: 'Balas di WhatsApp, catat di sini',
                teks: 'Balasan ke warga diketik di WhatsApp, bukan di kolom ini. Setelah membalas, ekspor chat dari HP lalu impor supaya tercatat.',
            },
            {
                sorot: 'pesan.impor-wa',
                opsional: true,
                judul: 'Impor chat',
                teks: 'Unggah berkas ekspor (.txt atau .zip); foto dan PDF ikut tersimpan bila diekspor dengan media. Pesan lama otomatis dilewati.',
            },
            {
                sorot: 'pesan.pendaftaran',
                opsional: true,
                judul: 'Link pendaftaran pelapor',
                teks: 'Kirim link sekali pakai ke warga untuk mengisi nama, NIK, dan alamat sendiri. Setelah warga mengirim kode konfirmasi, cocokkan di sini.',
            },
            {
                sorot: 'pesan.aksi',
                opsional: true,
                judul: 'Terbitkan tiket',
                teks: 'Setelah nomor terverifikasi, terbitkan tiket dan disposisikan ke unit. Unit membalas dari nomor WhatsApp yang sama.',
            },
        ],
    },
    {
        kode: 'F-DETAIL-WA',
        jenis: 'fitur',
        judul: 'Tiket WhatsApp dan status Ditunda',
        ringkas: 'Kartu WhatsApp warga untuk unit, wajib impor, dan cara menunda tiket.',
        versi: 1,
        durasi: '2 menit',
        kelompok: 'Detail Tiket',
        untuk: kelolaDetail,
        halaman: DETAIL,
        mulai: null,
        petunjukBuka: 'Buka tiket yang sumbernya WhatsApp, lalu tekan tombol Panduan.',
        langkah: [
            {
                sorot: 'tiketdetail.whatsapp',
                opsional: true,
                judul: 'Kartu WhatsApp warga',
                teks: 'Nomor warga, kode rujukan, dan pesan pembuka siap salin. Buka chat warga di WhatsApp Contact Center pada perangkat tertaut unit.',
            },
            {
                sorot: 'tiketdetail.impor-wa',
                opsional: true,
                judul: 'Impor sebelum selesai',
                teks: 'Tiket WhatsApp baru bisa ditutup setelah chat terbaru diimpor. Impor setiap kali status berubah supaya riwayatnya lengkap.',
            },
            {
                sorot: 'tiketdetail.status-baru',
                opsional: true,
                judul: 'Tunda bila menunggu pihak lain',
                teks: 'Pilih Ditunda bila penanganan berhenti karena menunggu data atau pihak lain. Waktu selama ditunda tidak dihitung terlambat.',
            },
            {
                sorot: 'tiketdetail.isian-tunda',
                opsional: true,
                judul: 'Alasan dan perkiraan',
                teks: 'Isi alasan penundaan dan perkiraan tanggal dilanjutkan. Pelapor diberi tahu, dan Anda diingatkan bila tanggalnya lewat.',
            },
            {
                sorot: 'tiketdetail.tunda',
                opsional: true,
                judul: 'Tiket sedang ditunda',
                teks: 'Alasan dan perkiraan tampil di sini. Ubah status kembali ke Diproses untuk melanjutkan, tenggat SLA bergeser otomatis.',
            },
        ],
    },
];
