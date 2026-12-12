<?php

namespace App\Http\Requests;

use App\Http\Requests\Concerns\VerifiesRecaptcha;
use App\Modules\Wbs\WbsRules;
use App\Modules\Wbs\WbsValidation;
use App\Services\RecaptchaService;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;

/** Formulir publik Laporan WBS (POST /wbs). */
class WbsStoreRequest extends FormRequest
{
    use VerifiesRecaptcha;

    public function authorize(): bool
    {
        return true; // laporan WBS boleh tanpa login
    }

    protected function recaptchaAction(): string
    {
        return RecaptchaService::ACTION_WBS;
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
            'pernyataan' => ['accepted'],
            ...$this->recaptchaRules(),
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return WbsRules::messages();
    }

    /** Isian tidak disimpan ke sesi saat validasi gagal ({@see WbsValidation}). */
    protected function failedValidation(Validator $validator): never
    {
        throw WbsValidation::exception($validator, $this);
    }
}
