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
            'nip' => ['required', 'string', 'max:30'],
            'nama' => ['required', 'string', 'max:150'],
            'unit' => ['required', 'string', Rule::in(self::units())],
            'kontak' => ['required', 'string', 'max:30'],
            'kategori' => ['required', 'string', Rule::in(self::CATEGORIES)],
            'urgensi' => ['required', Rule::in(['Rendah', 'Sedang', 'Tinggi', 'Kritis'])],
            'lokasi' => ['required', 'string', 'max:150'],
            'deskripsi' => ['required', 'string', 'min:10'],
            'attachment' => ['nullable', 'file', 'mimes:jpg,jpeg,png,pdf', 'max:5120'],
            ...$this->recaptchaRules(),
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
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
}
