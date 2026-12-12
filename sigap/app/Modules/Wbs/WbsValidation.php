<?php

namespace App\Modules\Wbs;

use Illuminate\Contracts\Validation\Validator as ValidatorContract;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

/**
 * Validasi isian WBS tanpa menyimpan isian ke sesi.
 *
 * Validasi bawaan Laravel menaruh seluruh isian ("old input") di sesi saat
 * gagal. Untuk WBS itu berarti isi laporan, identitas pelapor, atau kode
 * akses ikut tersimpan di penyimpanan sesi. Halaman Inertia tidak memerlukan
 * "old input" (isian tetap ada di peramban), jadi hanya pesan galat yang
 * dikirim balik.
 */
final class WbsValidation
{
    /**
     * @param  array<string, mixed>  $rules
     * @param  array<string, string>  $messages
     * @param  array<string, string>  $attributes
     * @return array<string, mixed>
     */
    public static function run(Request $request, array $rules, array $messages = [], array $attributes = []): array
    {
        $validator = Validator::make($request->all(), $rules, $messages, $attributes);

        if ($validator->fails()) {
            throw self::exception($validator, $request);
        }

        return $validator->validated();
    }

    /** @param  array<string, string>  $errors  field => pesan */
    public static function fail(Request $request, array $errors): never
    {
        throw self::exception(ValidationException::withMessages($errors)->validator, $request);
    }

    public static function exception(ValidatorContract $validator, Request $request): ValidationException
    {
        if ($request->expectsJson()) {
            return new ValidationException($validator);
        }

        return new ValidationException($validator, redirect()->back()->withErrors($validator->errors()));
    }
}
