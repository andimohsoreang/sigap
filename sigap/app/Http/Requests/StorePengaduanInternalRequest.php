<?php

namespace App\Http\Requests;

use App\Http\Requests\Concerns\VerifiesRecaptcha;
use App\Models\Unit;
use App\Services\RecaptchaService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePengaduanInternalRequest extends FormRequest
{
    use VerifiesRecaptcha;

    /** Kategori gangguan yang ditampilkan di formulir internal. */
    public const CATEGORIES = ['Internet / Jaringan', 'Listrik', 'Perangkat / Hardware', 'Aplikasi / Software', 'Fasilitas Kantor', 'Lainnya'];

    /**
     * Unit tujuan pengaduan internal per eselon I: kode unit => nama tampil.
     * Tiket langsung didisposisikan ke unit yang dipilih pegawai.
     */
    public const TUJUAN = [
        'Sekretariat Jenderal' => [
            'SETJEN-UMUM' => 'Biro Umum dan Layanan Pengadaan',
            'PUS-DATIN' => 'Pusat Data dan Informasi (Pusdatin)',
        ],
        'Ditjen PPKTrans' => ['PPKT-SET' => 'Sekretariat Ditjen PPKTrans'],
        'Ditjen PEPMT' => ['PEPMT-SET' => 'Sekretariat Ditjen PEPMT'],
        'Inspektorat Jenderal' => ['ITJEN-SET' => 'Sekretariat Inspektorat Jenderal'],
    ];

    /**
     * Pilihan unit tujuan yang aktif, dikelompokkan per eselon I.
     *
     * @return list<array{grup: string, opsi: list<array{id: int, nama: string}>}>
     */
    public static function tujuan(): array
    {
        $codes = array_merge(...array_map('array_keys', array_values(self::TUJUAN)));
        $ids = Unit::query()->where('is_active', true)->whereIn('code', $codes)->pluck('id', 'code');

        $groups = [];
        foreach (self::TUJUAN as $grup => $units) {
            $opsi = [];
            foreach ($units as $code => $nama) {
                if (isset($ids[$code])) {
                    $opsi[] = ['id' => (int) $ids[$code], 'nama' => $nama];
                }
            }
            if ($opsi !== []) {
                $groups[] = ['grup' => $grup, 'opsi' => $opsi];
            }
        }

        return $groups;
    }

    /** @return list<int> */
    public static function tujuanIds(): array
    {
        return array_merge([], ...array_map(fn (array $g) => array_column($g['opsi'], 'id'), self::tujuan()));
    }

    /**
     * Pilihan unit/bagian: master Unit Kerja aktif (urutan pohon) + "Lainnya".
     *
     * @return list<string>
     */
    public static function units(): array
    {
        return [...array_column(Unit::activeTree(), 'name'), 'Lainnya'];
    }

    protected function recaptchaAction(): string
    {
        return RecaptchaService::ACTION_PENGADUAN_INTERNAL;
    }

    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            ...self::fieldRules(),
            ...$this->tujuanRules(),
            ...$this->recaptchaRules(),
        ];
    }

    /**
     * Aturan isian laporan internal. Dipakai formulir publik dan Input Manual
     * jenis "Internal pegawai" ({@see StoreInputManualRequest}).
     *
     * @return array<string, mixed>
     */
    public static function fieldRules(): array
    {
        return [
            'nip' => ['required', 'string', 'max:30'],
            'nama' => ['required', 'string', 'max:150'],
            'unit' => ['required', 'string', Rule::in(self::units())],
            'kontak' => ['required', 'string', 'max:30'],
            'kategori' => ['required', 'string', Rule::in(self::CATEGORIES)],
            'urgensi' => ['required', Rule::in(['Rendah', 'Sedang', 'Tinggi', 'Kritis'])],
            'lokasi' => ['required', 'string', 'max:150'],
            'deskripsi' => ['required', 'string', 'min:10'],
            'attachment' => ['nullable', 'file', 'mimes:jpg,jpeg,png,pdf', 'max:5120'],
        ];
    }

    /**
     * Unit tujuan wajib di formulir web selama master unit tujuan tersedia.
     * API v1 belum mengenal unit tujuan: tiketnya tetap lewat petugas layanan.
     *
     * @return array<string, mixed>
     */
    private function tujuanRules(): array
    {
        if ($this->is('api/*')) {
            return [];
        }
        $ids = self::tujuanIds();

        return ['tujuan' => $ids === [] ? ['nullable'] : ['required', 'integer', Rule::in($ids)]];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return self::fieldMessages() + [
            'tujuan.required' => 'Pilih unit tujuan pengaduan.',
            'tujuan.integer' => 'Pilih unit tujuan dari daftar.',
            'tujuan.in' => 'Pilih unit tujuan dari daftar.',
        ];
    }

    /** @return array<string, string> */
    public static function fieldMessages(): array
    {
        return [
            'nip.required' => 'NIP / ID pegawai wajib diisi.',
            'unit.required' => 'Unit / bagian wajib dipilih.',
            'unit.in' => 'Pilih unit / bagian dari daftar.',
            'kategori.required' => 'Kategori gangguan wajib dipilih.',
            'kategori.in' => 'Pilih kategori gangguan dari daftar.',
            'urgensi.required' => 'Tingkat urgensi wajib dipilih.',
            'lokasi.required' => 'Lokasi / ruangan wajib diisi.',
            'deskripsi.min' => 'Deskripsi masalah minimal 10 karakter.',
        ];
    }

    /** Petakan urgensi internal ke tingkat dampak publik. */
    public function impact(): string
    {
        return strtolower($this->validated('urgensi'));
    }

    /**
     * Data tiket internal untuk TicketService::create dari isian tervalidasi
     * (A-12: NIP, unit & lokasi ikut disimpan). Lampiran ditambahkan pemanggil.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public static function ticketData(array $data): array
    {
        return [
            'title' => 'Pengaduan internal ('.$data['urgensi'].') — '.$data['kategori'],
            'description' => $data['deskripsi'],
            'impact' => strtolower($data['urgensi']),
            'is_internal' => true,
            'reporter_name' => $data['nama'],
            'reporter_phone' => $data['kontak'],
            'reporter_nip' => $data['nip'],
            'reporter_unit' => $data['unit'],
            'location' => $data['lokasi'],
        ];
    }
}
