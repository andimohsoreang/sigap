<?php

namespace App\Support;

use App\Models\Survey;

/**
 * Survei Kepuasan Pasca-Penanganan Pengaduan Contact Center Kementerian
 * Transmigrasi.
 *
 * Versi 3 memakai 9 unsur Survei Kepuasan Masyarakat (SKM) Permenpan RB
 * No. 14 Tahun 2017 beserta skala jawabannya (1–4), dengan kalimat yang
 * disesuaikan untuk layanan pengaduan. Indeks (IKM) = rata-rata 9 unsur × 25,
 * mutu A–D sesuai pedoman. Pertanyaan tambahan (kepuasan keseluruhan,
 * masalah teratasi, pakai lagi, saran) tidak masuk IKM.
 *
 * Teks di sini satu-satunya sumber: halaman survei, validasi, dan rekap
 * memakainya. Survei versi 2 (aspek buatan sendiri) tetap dapat dibaca lewat
 * {@see LEGACY_ASPECTS} tetapi tidak dihitung dalam IKM resmi.
 */
final class SurveyQuestionnaire
{
    public const VERSION = 3;

    /** Unsur U1–U9 Permenpan RB 14/2017 (urutan sesuai peraturan). */
    public const ASPECTS = [
        'persyaratan' => [
            'kode' => 'U1',
            'aspek' => 'Persyaratan',
            'pertanyaan' => 'Bagaimana pendapat Anda tentang kesesuaian persyaratan (data dan dokumen yang diminta) dengan pengaduan Anda?',
            'pilihan' => ['Tidak sesuai', 'Kurang sesuai', 'Sesuai', 'Sangat sesuai'],
        ],
        'prosedur' => [
            'kode' => 'U2',
            'aspek' => 'Sistem, mekanisme, dan prosedur',
            'pertanyaan' => 'Bagaimana pendapat Anda tentang kemudahan alur menyampaikan dan memantau pengaduan?',
            'pilihan' => ['Tidak mudah', 'Kurang mudah', 'Mudah', 'Sangat mudah'],
        ],
        'waktu' => [
            'kode' => 'U3',
            'aspek' => 'Waktu penyelesaian',
            'pertanyaan' => 'Bagaimana pendapat Anda tentang kecepatan waktu penanganan pengaduan sampai selesai?',
            'pilihan' => ['Tidak cepat', 'Kurang cepat', 'Cepat', 'Sangat cepat'],
        ],
        'biaya' => [
            'kode' => 'U4',
            'aspek' => 'Biaya/tarif',
            'pertanyaan' => 'Bagaimana pendapat Anda tentang biaya selama pengaduan Anda ditangani?',
            'pilihan' => ['Sangat mahal', 'Cukup mahal', 'Murah', 'Gratis'],
        ],
        'produk' => [
            'kode' => 'U5',
            'aspek' => 'Produk spesifikasi jenis pelayanan',
            'pertanyaan' => 'Bagaimana pendapat Anda tentang kesesuaian hasil penanganan dengan yang dijanjikan dalam standar layanan?',
            'pilihan' => ['Tidak sesuai', 'Kurang sesuai', 'Sesuai', 'Sangat sesuai'],
        ],
        'kompetensi' => [
            'kode' => 'U6',
            'aspek' => 'Kompetensi pelaksana',
            'pertanyaan' => 'Bagaimana pendapat Anda tentang kemampuan petugas dalam memahami dan menyelesaikan pengaduan Anda?',
            'pilihan' => ['Tidak kompeten', 'Kurang kompeten', 'Kompeten', 'Sangat kompeten'],
        ],
        'perilaku' => [
            'kode' => 'U7',
            'aspek' => 'Perilaku pelaksana',
            'pertanyaan' => 'Bagaimana pendapat Anda tentang kesopanan dan keramahan petugas?',
            'pilihan' => ['Tidak sopan dan ramah', 'Kurang sopan dan ramah', 'Sopan dan ramah', 'Sangat sopan dan ramah'],
        ],
        'pengaduan' => [
            'kode' => 'U8',
            'aspek' => 'Penanganan pengaduan, saran, dan masukan',
            'pertanyaan' => 'Bagaimana pendapat Anda tentang pengelolaan pengaduan, saran, dan masukan di Contact Center ini?',
            'pilihan' => ['Tidak ada', 'Ada tetapi tidak berfungsi', 'Berfungsi kurang maksimal', 'Dikelola dengan baik'],
        ],
        'sarana' => [
            'kode' => 'U9',
            'aspek' => 'Sarana dan prasarana',
            'pertanyaan' => 'Bagaimana pendapat Anda tentang kualitas sarana pengaduan (website, chat, dan kanal lainnya)?',
            'pilihan' => ['Buruk', 'Cukup', 'Baik', 'Sangat baik'],
        ],
    ];

    /**
     * Aspek kuesioner versi lama, hanya untuk menampilkan survei yang sudah
     * terkumpul. Versi 2 = aspek buatan sendiri sebelum 11-12-2026.
     *
     * @var array<int, array<string, array{aspek: string, pilihan: list<string>}>>
     */
    public const LEGACY_ASPECTS = [
        2 => [
            'kemudahan' => ['aspek' => 'Kemudahan menyampaikan', 'pilihan' => ['Tidak mudah', 'Kurang mudah', 'Mudah', 'Sangat mudah']],
            'konfirmasi' => ['aspek' => 'Konfirmasi penerimaan', 'pilihan' => ['Tidak menerima', 'Menerima, tetapi tidak jelas', 'Menerima dan jelas', 'Menerima, jelas, dan bisa dilacak']],
            'respons' => ['aspek' => 'Kecepatan respons awal', 'pilihan' => ['Tidak cepat', 'Kurang cepat', 'Cepat', 'Sangat cepat']],
            'penyelesaian' => ['aspek' => 'Waktu penyelesaian', 'pilihan' => ['Tidak cepat', 'Kurang cepat', 'Cepat', 'Sangat cepat']],
            'informasi' => ['aspek' => 'Kejelasan informasi', 'pilihan' => ['Tidak jelas', 'Kurang jelas', 'Jelas', 'Sangat jelas']],
            'kesesuaian' => ['aspek' => 'Kesesuaian hasil', 'pilihan' => ['Tidak sesuai', 'Kurang sesuai', 'Sesuai', 'Sangat sesuai']],
            'sikap' => ['aspek' => 'Sikap petugas', 'pilihan' => ['Tidak sopan dan ramah', 'Kurang sopan dan ramah', 'Sopan dan ramah', 'Sangat sopan dan ramah']],
            'kompetensi' => ['aspek' => 'Kompetensi petugas', 'pilihan' => ['Tidak kompeten', 'Kurang kompeten', 'Kompeten', 'Sangat kompeten']],
            'kerahasiaan' => ['aspek' => 'Kerahasiaan', 'pilihan' => ['Tidak aman', 'Kurang aman', 'Aman', 'Sangat aman']],
        ],
    ];

    /** Pertanyaan 10. */
    public const OVERALL = [
        'pertanyaan' => 'Secara keseluruhan, seberapa puas Anda dengan penanganan pengaduan ini?',
        'pilihan' => ['Sangat tidak puas', 'Tidak puas', 'Puas', 'Sangat puas'],
    ];

    /** Pertanyaan 11. Nilai "belum" dan "sebagian" membuka pilihan tinjau ulang. */
    public const RESOLVED = [
        'pertanyaan' => 'Apakah masalah Anda benar-benar teratasi?',
        'pilihan' => ['belum' => 'Belum teratasi', 'sebagian' => 'Sebagian teratasi', 'penuh' => 'Teratasi sepenuhnya'],
    ];

    public const UNRESOLVED = ['belum', 'sebagian'];

    /** Pertanyaan 12. */
    public const REUSE = [
        'pertanyaan' => 'Seberapa besar kemungkinan Anda menggunakan kembali Contact Center ini bila ada masalah layanan lagi?',
        'pilihan' => ['Tidak mungkin', 'Kurang mungkin', 'Mungkin', 'Sangat mungkin'],
    ];

    /** Pertanyaan 13–14 (opsional). */
    public const OPEN = [
        'good_feedback' => 'Apa yang sudah baik dari penanganan pengaduan Anda?',
        'improve_feedback' => 'Apa yang perlu kami perbaiki?',
    ];

    /** Profil tambahan (opsional, boleh dikosongkan). */
    public const PROFILE = [
        'gender' => [
            'label' => 'Jenis kelamin',
            'pilihan' => ['l' => 'Laki-laki', 'p' => 'Perempuan'],
        ],
        'age_group' => [
            'label' => 'Kelompok usia',
            'pilihan' => ['<20' => 'Di bawah 20 tahun', '20-29' => '20–29 tahun', '30-39' => '30–39 tahun', '40-49' => '40–49 tahun', '50-59' => '50–59 tahun', '60+' => '60 tahun ke atas'],
        ],
        'education' => [
            'label' => 'Pendidikan terakhir',
            'pilihan' => ['sd' => 'SD/sederajat', 'smp' => 'SMP/sederajat', 'sma' => 'SMA/SMK/sederajat', 'diploma' => 'D1–D3', 's1' => 'D4/S1', 'pascasarjana' => 'S2/S3'],
        ],
        'occupation' => [
            'label' => 'Pekerjaan',
            'pilihan' => [
                'pns' => 'PNS/TNI/Polri',
                'swasta' => 'Pegawai swasta',
                'wiraswasta' => 'Wiraswasta/usahawan',
                'petani' => 'Petani/pekebun/peternak',
                'nelayan' => 'Nelayan',
                'pelajar' => 'Pelajar/mahasiswa',
                'rumah-tangga' => 'Mengurus rumah tangga',
                'lainnya' => 'Lainnya',
            ],
        ],
    ];

    /** Kategori mutu pedoman SKM: [batas bawah indeks, huruf, keterangan]. */
    private const GRADES = [
        [88.31, 'A', 'Sangat baik'],
        [76.61, 'B', 'Baik'],
        [65.00, 'C', 'Kurang baik'],
        [25.00, 'D', 'Tidak baik'],
    ];

    /**
     * Indeks ringkas 25–100: rata-rata jawaban aspek (1–4) dikali 25.
     *
     * @param  array<string, int|string>  $answers
     */
    public static function index(array $answers): ?float
    {
        $values = array_map('intval', array_values(array_intersect_key($answers, self::ASPECTS)));

        return $values === [] ? null : round(array_sum($values) / count($values) * 25, 2);
    }

    /** @return array{huruf: string, mutu: string}|null */
    public static function grade(?float $index): ?array
    {
        if ($index === null) {
            return null;
        }

        foreach (self::GRADES as [$min, $letter, $label]) {
            if ($index >= $min) {
                return ['huruf' => $letter, 'mutu' => $label];
            }
        }

        return ['huruf' => 'D', 'mutu' => 'Tidak baik'];
    }

    /**
     * IKM untuk halaman Data Terbuka: per tahun (tahun berjalan dan tahun
     * sebelumnya), dari survei 9 unsur resmi pada tiket publik, beserta
     * rata-rata per unsur tahun terbaru yang punya responden.
     *
     * @return array{tahun: list<array{tahun: int, indeks: float|null, mutu: array{huruf: string, mutu: string}|null, responden: int}>, unsur: list<array{kode: string, aspek: string, rata: float|null}>, unsur_tahun: int|null}
     */
    public static function publicSummary(): array
    {
        $year = (int) now()->year;
        $years = [];
        $latest = null;

        foreach ([$year, $year - 1] as $y) {
            $surveys = Survey::query()
                ->where('version', self::VERSION)
                ->whereBetween('created_at', [now()->setDate($y, 1, 1)->startOfDay(), now()->setDate($y, 12, 31)->endOfDay()])
                ->whereHas('ticket', fn ($q) => $q->where('is_internal', false))
                ->get(['answers', 'skm_index']);

            if ($surveys->isEmpty() && $y !== $year) {
                continue;
            }
            $index = $surveys->isEmpty() ? null : round((float) $surveys->avg(fn (Survey $s) => (float) $s->skm_index), 2);
            $years[] = ['tahun' => $y, 'indeks' => $index, 'mutu' => self::grade($index), 'responden' => $surveys->count()];
            if ($latest === null && $surveys->isNotEmpty()) {
                $latest = [$y, $surveys];
            }
        }

        return [
            'tahun' => $years,
            'unsur_tahun' => $latest[0] ?? null,
            'unsur' => collect(self::ASPECTS)->map(fn (array $q, string $key) => [
                'kode' => $q['kode'],
                'aspek' => $q['aspek'],
                'rata' => $latest === null ? null : round((float) $latest[1]->avg(fn (Survey $s) => (int) ($s->answers[$key] ?? 0)), 2),
            ])->values()->all(),
        ];
    }

    /** Definisi untuk halaman survei (Inertia). @return array<string, mixed> */
    public static function forPage(): array
    {
        $choices = fn (array $labels) => array_map(fn (string $label, int $i) => ['value' => $i + 1, 'label' => $label], $labels, array_keys($labels));
        $keyed = fn (array $labels) => array_map(fn (string $value, string $label) => ['value' => $value, 'label' => $label], array_keys($labels), $labels);

        return [
            'aspek' => array_map(
                fn (string $key, array $q) => ['key' => $key, 'kode' => $q['kode'], 'aspek' => $q['aspek'], 'pertanyaan' => $q['pertanyaan'], 'pilihan' => $choices($q['pilihan'])],
                array_keys(self::ASPECTS),
                self::ASPECTS,
            ),
            'keseluruhan' => ['pertanyaan' => self::OVERALL['pertanyaan'], 'pilihan' => $choices(self::OVERALL['pilihan'])],
            'teratasi' => ['pertanyaan' => self::RESOLVED['pertanyaan'], 'pilihan' => $keyed(self::RESOLVED['pilihan'])],
            'kembali' => ['pertanyaan' => self::REUSE['pertanyaan'], 'pilihan' => $choices(self::REUSE['pilihan'])],
            'terbuka' => array_map(fn (string $key, string $q) => ['key' => $key, 'pertanyaan' => $q], array_keys(self::OPEN), self::OPEN),
            'profil' => array_map(
                fn (string $key, array $p) => ['key' => $key, 'label' => $p['label'], 'pilihan' => $keyed($p['pilihan'])],
                array_keys(self::PROFILE),
                self::PROFILE,
            ),
        ];
    }

    /** Label jawaban survei untuk detail tiket admin. @return array<string, mixed> */
    public static function describe(Survey $survey): array
    {
        if ($survey->version < 2) {
            return ['versi' => 1, 'rating' => $survey->rating, 'komentar' => $survey->comment, 'dikirim' => $survey->created_at?->toIso8601String()];
        }

        $answers = $survey->answers ?? [];
        $label = fn (array $labels, ?int $value) => $value !== null ? ($labels[$value - 1] ?? null) : null;
        $aspects = self::LEGACY_ASPECTS[$survey->version] ?? self::ASPECTS;
        $official = $survey->version >= self::VERSION;

        return [
            'versi' => $survey->version,
            // Versi lama: indeks tetap ditampilkan, tetapi bukan IKM 9 unsur resmi.
            'resmi' => $official,
            'indeks' => $survey->skm_index !== null ? (float) $survey->skm_index : null,
            'mutu' => self::grade($survey->skm_index !== null ? (float) $survey->skm_index : null),
            'aspek' => array_map(
                fn (string $key, array $q) => [
                    'kode' => $q['kode'] ?? null,
                    'aspek' => $q['aspek'],
                    'nilai' => $answers[$key] ?? null,
                    'jawaban' => $label($q['pilihan'], $answers[$key] ?? null),
                ],
                array_keys($aspects),
                $aspects,
            ),
            'keseluruhan' => ['nilai' => $survey->overall, 'jawaban' => $label(self::OVERALL['pilihan'], $survey->overall)],
            'teratasi' => self::RESOLVED['pilihan'][$survey->resolved] ?? null,
            'kembali' => ['nilai' => $survey->reuse, 'jawaban' => $label(self::REUSE['pilihan'], $survey->reuse)],
            'baik' => $survey->good_feedback,
            'perbaikan' => $survey->improve_feedback,
            'profil' => array_filter([
                self::PROFILE['gender']['label'] => self::PROFILE['gender']['pilihan'][$survey->gender] ?? null,
                self::PROFILE['age_group']['label'] => self::PROFILE['age_group']['pilihan'][$survey->age_group] ?? null,
                self::PROFILE['education']['label'] => self::PROFILE['education']['pilihan'][$survey->education] ?? null,
                self::PROFILE['occupation']['label'] => self::PROFILE['occupation']['pilihan'][$survey->occupation] ?? null,
            ]),
            'dikirim' => $survey->created_at?->toIso8601String(),
        ];
    }
}
