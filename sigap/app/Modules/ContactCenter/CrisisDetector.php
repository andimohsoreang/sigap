<?php

namespace App\Modules\ContactCenter;

/**
 * Pengenal pesan krisis: bencana alam, kejahatan, atau ancaman nyawa.
 *
 * Berbasis daftar kata (bukan model), sehingga berjalan sebelum TARA
 * menjawab, tetap jalan saat layanan AI terganggu, dan hasilnya bisa
 * dijelaskan. Lebih baik petugas menerima satu alert yang ternyata bukan
 * krisis daripada melewatkan warga yang nyawanya terancam; petugas bisa
 * menandai "Bukan krisis" dari Pesan Masuk.
 */
final class CrisisDetector
{
    public const LABELS = [
        'ancaman_nyawa' => 'Ancaman nyawa',
        'kejahatan' => 'Kejahatan',
        'bencana' => 'Bencana alam',
    ];

    /** Urutan = prioritas bila satu pesan memuat beberapa jenis. */
    private const PATTERNS = [
        'ancaman_nyawa' => [
            'bunuh diri', 'ingin mati', 'mau mati', 'pengen mati', 'mengakhiri hidup', 'akhiri hidup',
            'nyawa(nya)? terancam', 'terancam nyawa', 'mengancam nyawa', 'sekarat', 'tidak sadarkan diri', 'tak sadarkan diri',
            'luka parah', 'luka berat', 'pendarahan', 'korban jiwa', 'tewas', 'tenggelam', 'terjebak', 'tertimbun',
        ],
        'kejahatan' => [
            'dirampok', 'perampokan', 'pembunuhan', 'dibunuh', 'mau dibunuh', 'diancam', 'ancaman pembunuhan',
            'penganiayaan', 'dianiaya', 'dipukuli', 'pemerkosaan', 'diperkosa', 'pelecehan seksual', 'dilecehkan',
            'penculikan', 'diculik', 'dibacok', 'pembacokan', 'ditikam', 'penikaman', 'ditembak', 'penembakan',
            'dibegal', 'begal', 'kdrt', 'kekerasan dalam rumah tangga', 'perdagangan orang', 'penyekapan', 'disekap',
            'pembakaran rumah', 'dibakar massa', 'bentrok(an)? warga', 'tawuran',
        ],
        'bencana' => [
            'banjir', 'kebanjiran', 'banjir bandang', 'longsor', 'tanah longsor', 'gempa', 'gempa bumi', 'tsunami',
            'kebakaran', 'terbakar', 'gunung meletus', 'erupsi', 'puting beliung', 'angin kencang merobohkan',
            'rumah roboh', 'rumah hanyut', 'jembatan putus', 'bencana', 'pengungsi(an)?', 'mengungsi',
        ],
    ];

    /** Jenis krisis pertama yang cocok, atau null. */
    public static function detect(?string $text): ?string
    {
        $text = mb_strtolower(trim((string) $text));
        if ($text === '') {
            return null;
        }

        foreach (self::PATTERNS as $type => $words) {
            $regex = '/\b(?:'.implode('|', $words).')\b/u';
            if (preg_match($regex, $text) === 1) {
                return $type;
            }
        }

        return null;
    }

    public static function label(?string $type): ?string
    {
        return $type === null ? null : (self::LABELS[$type] ?? 'Krisis');
    }
}
