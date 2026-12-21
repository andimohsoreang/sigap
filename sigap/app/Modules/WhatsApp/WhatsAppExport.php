<?php

namespace App\Modules\WhatsApp;

use App\Modules\ContactCenter\ReferenceCode;
use Carbon\CarbonImmutable;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;

/**
 * Membaca berkas "Ekspor chat" WhatsApp: `.txt`, atau `.zip` berisi `.txt`
 * (dan, bila diekspor "Sertakan media", foto/dokumen yang dikirim di chat). Format Android ("19/12/26 14.12 - Nama: pesan") dan iPhone
 * ("[19/12/26 14.12.05] Nama: pesan") dikenali, termasuk jam 12 jam (AM/PM),
 * pesan beberapa baris, dan tanda arah teks tersembunyi.
 *
 * Hasilnya hanya data; tidak ada yang disimpan di sini.
 */
final class WhatsAppExport
{
    /** Batas isi teks (5 MB) dan jumlah pesan per impor. */
    public const MAX_BYTES = 5 * 1024 * 1024;

    public const MAX_MESSAGES = 5000;

    private const ANDROID = '/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4}),?\s+(\d{1,2})[.:](\d{2})(?:[.:](\d{2}))?\s*([AaPp]\.?\s?[Mm]\.?)?\s+-\s+(.*)$/u';

    private const IOS = '/^\[(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4}),?\s+(\d{1,2})[.:](\d{2})(?:[.:](\d{2}))?\s*([AaPp]\.?\s?[Mm]\.?)?\]\s+(.*)$/u';

    /** Batas satu berkas media di dalam .zip dan jumlah media per impor. */
    public const MAX_MEDIA_BYTES = 16 * 1024 * 1024;

    public const MAX_MEDIA = 50;

    /** Media yang disimpan; video, suara, dan lainnya hanya dicatat. */
    public const MEDIA_EXT = ['jpg', 'jpeg', 'png', 'webp', 'pdf'];

    /** Android: "IMG-20261219-WA0003.jpg (file terlampir)", keterangan foto di baris berikutnya. */
    private const ANDROID_FILE = '/^(?<f>[^\n<>\/\\\\]{1,200}?\.[A-Za-z0-9]{2,5}) \((?:file terlampir|file attached|berkas terlampir)\)[ \t]*\n?/u';

    /** iPhone: "<attached: 00000012-PHOTO-2026-12-19-09-15-02.jpg>". */
    private const IOS_FILE = '/<(?:attached|terlampir|lampiran):\s*(?<f>[^<>\n\/\\\\]{1,200})>/iu';

    /** Penanda media yang tidak ikut diekspor (bahasa Indonesia & Inggris). */
    private const MEDIA = '/^(<Media tidak disertakan>|<Media omitted>|(gambar|video|audio|stiker|dokumen|GIF|image|sticker|document) (tidak disertakan|omitted))$/iu';

    /**
     * @param  list<array{at: CarbonImmutable, sender: string, body: string, media: ?string, omitted: bool}>  $messages
     *                                                                                                                   `media` = nama berkas yang dirujuk pesan; `omitted` = media tidak ikut diekspor.
     * @param  array<string, int>  $participants  nama → jumlah pesan
     * @param  list<string>  $codes  kode rujukan CC-XXXX yang disebut
     * @param  ?string  $archive  path .zip unggahan (hanya selama request)
     * @param  array<string, int>  $archiveMedia  nama berkas (basename) → indeks entri di .zip
     */
    public function __construct(
        public readonly array $messages,
        public readonly array $participants,
        public readonly array $codes,
        public readonly ?string $archive = null,
        public readonly array $archiveMedia = [],
    ) {}

    /** Baca berkas unggahan (.txt / .zip). */
    public static function fromUpload(UploadedFile $file, string $timezone = 'Asia/Jakarta'): self
    {
        $name = strtolower((string) $file->getClientOriginalName());
        $path = (string) $file->getRealPath();

        if (str_ends_with($name, '.zip')) {
            [$text, $media] = self::readZip($path);
            $parsed = self::parse($text, $timezone);

            return new self($parsed->messages, $parsed->participants, $parsed->codes, $path, $media);
        }

        if ($file->getSize() > self::MAX_BYTES) {
            throw ValidationException::withMessages(['berkas' => 'Berkas teks terlalu besar (maksimal 5 MB).']);
        }

        return self::parse((string) file_get_contents($path), $timezone);
    }

    /**
     * @return array{0: string, 1: array<string, int>}
     */
    private static function readZip(string $path): array
    {
        $zip = new \ZipArchive;
        if ($zip->open($path) !== true) {
            throw ValidationException::withMessages(['berkas' => 'Berkas .zip tidak bisa dibuka. Ekspor ulang chat dari WhatsApp.']);
        }

        try {
            $best = null;
            $media = [];
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $stat = $zip->statIndex($i);
                $entry = (string) ($stat['name'] ?? '');
                if (str_contains($entry, '..') || str_ends_with($entry, '/')) {
                    continue;
                }
                if (! str_ends_with(strtolower($entry), '.txt')) {
                    // Media dicatat dulu; isinya baru dibaca saat impor.
                    $media[basename($entry)] = $i;

                    continue;
                }
                if (($stat['size'] ?? 0) > self::MAX_BYTES) {
                    throw ValidationException::withMessages(['berkas' => 'Isi chat terlalu besar (maksimal 5 MB teks).']);
                }
                // iPhone menamai berkasnya _chat.txt; Android "Chat WhatsApp dengan ….txt".
                if ($best === null || str_ends_with($entry, '_chat.txt')) {
                    $best = $i;
                }
            }
            if ($best === null) {
                throw ValidationException::withMessages(['berkas' => 'Tidak ada berkas chat (.txt) di dalam .zip.']);
            }

            return [(string) $zip->getFromIndex($best), $media];
        } finally {
            $zip->close();
        }
    }

    /** Apakah berkas media yang dirujuk pesan ada di .zip dan jenisnya disimpan. */
    public function hasMedia(?string $file): bool
    {
        return $file !== null && isset($this->archiveMedia[$file]) && self::storable($file);
    }

    public static function storable(string $file): bool
    {
        return in_array(strtolower(pathinfo($file, PATHINFO_EXTENSION)), self::MEDIA_EXT, true);
    }

    /** Isi berkas media dari .zip, atau null bila tidak ada/terlalu besar. */
    public function readMedia(string $file): ?string
    {
        if (! $this->hasMedia($file) || $this->archive === null) {
            return null;
        }
        $zip = new \ZipArchive;
        if ($zip->open($this->archive) !== true) {
            return null;
        }
        try {
            $index = $this->archiveMedia[$file];
            if ((int) ($zip->statIndex($index)['size'] ?? PHP_INT_MAX) > self::MAX_MEDIA_BYTES) {
                return null;
            }
            $bytes = $zip->getFromIndex($index);

            return is_string($bytes) && $bytes !== '' ? $bytes : null;
        } finally {
            $zip->close();
        }
    }

    /** Teks pesan untuk ditampilkan ketika medianya tidak tersimpan. */
    public static function missingMediaNote(?string $file): string
    {
        if ($file === null || self::storable($file)) {
            return '[Lampiran tidak ikut diekspor]';
        }

        return '[Video, suara, atau berkas lain tidak disimpan. Hanya foto dan PDF yang disimpan.]';
    }

    public static function parse(string $text, string $timezone = 'Asia/Jakarta'): self
    {
        // BOM & tanda arah teks (iPhone menyisipkan U+200E di awal baris).
        $text = str_replace(["\u{FEFF}", "\u{200E}", "\u{200F}", "\u{202A}", "\u{202C}"], '', $text);
        $text = str_replace(["\u{202F}", "\u{00A0}"], ' ', $text);
        $lines = preg_split('/\r\n|\r|\n/', $text) ?: [];

        $raw = [];
        $current = null;
        foreach ($lines as $line) {
            if (preg_match(self::IOS, $line, $m) === 1 || preg_match(self::ANDROID, $line, $m) === 1) {
                if ($current !== null) {
                    $raw[] = $current;
                }
                $current = ['d' => [(int) $m[1], (int) $m[2], (int) $m[3]], 't' => [(int) $m[4], (int) $m[5], (int) ($m[6] ?? 0), $m[7] ?? ''], 'rest' => $m[8]];

                continue;
            }
            // Baris lanjutan dari pesan sebelumnya.
            if ($current !== null) {
                $current['rest'] .= "\n".$line;
            }
        }
        if ($current !== null) {
            $raw[] = $current;
        }

        if ($raw === []) {
            throw ValidationException::withMessages(['berkas' => 'Format chat tidak dikenali. Pakai "Ekspor chat" di WhatsApp lalu pilih "Tanpa media".']);
        }
        if (count($raw) > self::MAX_MESSAGES) {
            throw ValidationException::withMessages(['berkas' => 'Chat terlalu panjang (lebih dari '.self::MAX_MESSAGES.' pesan). Ekspor chat satu warga saja.']);
        }

        $dayFirst = self::dayFirst($raw);
        $messages = [];
        $participants = [];
        $codes = [];

        foreach ($raw as $r) {
            // Baris sistem ("Pesan dan panggilan terenkripsi …") tidak punya "Nama: ".
            $pos = mb_strpos($r['rest'], ': ');
            if ($pos === false) {
                continue;
            }
            $sender = trim(mb_substr($r['rest'], 0, $pos));
            $body = trim(mb_substr($r['rest'], $pos + 2));
            $media = null;
            $omitted = false;
            if (preg_match(self::MEDIA, $body) === 1) {
                $omitted = true;
                $body = '';
            } elseif (preg_match(self::ANDROID_FILE, $body, $f) === 1) {
                $media = trim($f['f']);
                $body = trim(substr($body, strlen($f[0])));
            } elseif (preg_match(self::IOS_FILE, $body, $f) === 1) {
                $media = trim($f['f']);
                $body = trim(str_replace($f[0], '', $body));
            }
            if ($sender === '' || mb_strlen($sender) > 80 || ($body === '' && $media === null && ! $omitted)) {
                continue;
            }
            $at = self::timestamp($r['d'], $r['t'], $dayFirst, $timezone);
            if ($at === null) {
                continue;
            }

            $messages[] = ['at' => $at, 'sender' => $sender, 'body' => mb_substr($body, 0, 4000), 'media' => $media, 'omitted' => $omitted];
            $participants[$sender] = ($participants[$sender] ?? 0) + 1;
            array_push($codes, ...ReferenceCode::find($body));
        }

        if ($messages === []) {
            throw ValidationException::withMessages(['berkas' => 'Tidak ada pesan yang bisa dibaca di berkas ini.']);
        }

        return new self($messages, $participants, array_values(array_unique($codes)));
    }

    /**
     * Urutan tanggal: hari/bulan (Indonesia) atau bulan/hari (ekspor berbahasa
     * Inggris AS). Ditentukan dari angka yang melebihi 12; bawaan hari dulu.
     *
     * @param  list<array{d: array{int,int,int}}>  $raw
     */
    private static function dayFirst(array $raw): bool
    {
        foreach ($raw as $r) {
            if ($r['d'][0] > 12) {
                return true;
            }
            if ($r['d'][1] > 12) {
                return false;
            }
        }

        return true;
    }

    /**
     * @param  array{int,int,int}  $d
     * @param  array{int,int,int,string}  $t
     */
    private static function timestamp(array $d, array $t, bool $dayFirst, string $timezone): ?CarbonImmutable
    {
        [$a, $b, $year] = $d;
        [$day, $month] = $dayFirst ? [$a, $b] : [$b, $a];
        $year = $year < 100 ? 2000 + $year : $year;
        [$hour, $minute, $second, $meridiem] = $t;
        $meridiem = strtolower(str_replace(['.', ' '], '', $meridiem));
        if ($meridiem === 'pm' && $hour < 12) {
            $hour += 12;
        } elseif ($meridiem === 'am' && $hour === 12) {
            $hour = 0;
        }
        if (! checkdate($month, $day, $year) || $hour > 23 || $minute > 59 || $second > 59) {
            return null;
        }

        return CarbonImmutable::create($year, $month, $day, $hour, $minute, $second, $timezone)?->utc();
    }

    /**
     * Kunci pesan untuk mencegah dobel saat ekspor yang sama/berikutnya diimpor
     * lagi. Pesan identik pada menit yang sama dibedakan urutannya.
     *
     * @return list<string>
     */
    public function keys(): array
    {
        $seen = [];
        $keys = [];
        foreach ($this->messages as $m) {
            // Pesan media dikunci tanpa keterangannya: ekspor "Tanpa media" dan
            // "Sertakan media" menulis pesan yang sama secara berbeda.
            $body = $m['media'] !== null || $m['omitted'] ? '[lampiran]' : preg_replace('/\s+/u', ' ', $m['body']);
            $base = $m['at']->format('Y-m-d H:i').'|'.$m['sender'].'|'.$body;
            $n = $seen[$base] = ($seen[$base] ?? 0) + 1;
            $keys[] = sha1($base.'|'.$n);
        }

        return $keys;
    }
}
