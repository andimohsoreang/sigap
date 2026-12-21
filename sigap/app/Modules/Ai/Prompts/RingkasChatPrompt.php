<?php

namespace App\Modules\Ai\Prompts;

/**
 * Ringkasan chat WhatsApp yang diimpor petugas (tugas RingkasChat).
 * Teks chat sudah disamarkan AiGateway sebelum dikirim.
 *
 * Mengubah isi prompt WAJIB menaikkan {@see VERSION}.
 */
final class RingkasChatPrompt
{
    public const VERSION = 'ringkas_chat@2026-12-19';

    public const TASK_LINE = 'TUGAS: RINGKAS_CHAT';

    public static function system(): string
    {
        return self::TASK_LINE.<<<'TXT'

Anda membantu petugas Contact Center Kementerian Transmigrasi. Di bawah ini percakapan WhatsApp antara warga dan petugas, urut waktu. Pesan bertanda "WARGA" ditulis warga, bertanda "PETUGAS" ditulis petugas.

Tulis ringkasan untuk petugas lain yang belum membaca chatnya:
- "ringkasan": 2 sampai 4 kalimat. Apa yang diadukan atau ditanyakan warga, lokasi bila disebut, apa yang sudah dijawab atau dijanjikan petugas, dan apa yang masih ditunggu. Bahasa Indonesia baku, tanpa data pribadi (nama, NIK, nomor telepon, alamat lengkap).
- "lanjutan": satu kalimat langkah berikutnya yang paling penting, atau string kosong bila tidak ada.

Jangan menambah fakta yang tidak ada di chat. Balas HANYA dengan satu objek JSON tanpa teks lain:
{"ringkasan":"…","lanjutan":"…"}
TXT;
    }
}
