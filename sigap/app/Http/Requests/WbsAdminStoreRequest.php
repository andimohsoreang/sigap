<?php

namespace App\Http\Requests;

use App\Modules\Access\Feature;
use App\Modules\Access\FeatureAccess;
use App\Modules\Access\Level;
use App\Modules\Wbs\Wbs;
use App\Modules\Wbs\WbsRules;
use App\Modules\Wbs\WbsValidation;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Laporan WBS yang dicatat admin dari kanal lain (POST /admin/wbs):
 * isian sama dengan formulir publik ditambah sumber, tanpa reCAPTCHA dan
 * tanpa pernyataan.
 */
class WbsAdminStoreRequest extends FormRequest
{
    public function authorize(): bool
    {
        return FeatureAccess::allows($this->user(), Feature::Wbs, Level::Kelola);
    }

    protected function prepareForValidation(): void
    {
        $this->merge(WbsRules::rapikan($this->all()));
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            ...WbsRules::laporan($this->boolean('anonim')),
            'sumber' => ['required', 'string', Rule::in(array_keys(Wbs::sumberAdmin()))],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            ...WbsRules::messages(),
            'pelapor_nama.required' => 'Nama pelapor wajib diisi, atau tandai laporan sebagai anonim.',
        ];
    }

    /** Isian tidak disimpan ke sesi saat validasi gagal ({@see WbsValidation}). */
    protected function failedValidation(Validator $validator): never
    {
        throw WbsValidation::exception($validator, $this);
    }
}
