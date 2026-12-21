<?php

namespace App\Http\Requests;

use App\Enums\TicketStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateTicketStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // otorisasi ditangani Policy
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'status' => ['required', Rule::in(TicketStatus::values())],
            // Alasan penolakan wajib: dikirim ke pelapor sebagai tanggapan.
            'note' => ['nullable', 'required_if:status,ditolak', 'string', 'max:1000'],
            // Ditunda: alasan dikirim ke pelapor; perkiraan tanggal untuk pengingat.
            'pause_reason' => ['nullable', 'required_if:status,ditunda', 'string', 'max:500'],
            'resume_eta' => ['nullable', 'required_if:status,ditunda', 'date', 'after_or_equal:today', 'before_or_equal:+180 days'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'status.in' => 'Status tidak valid. Pilihan: baru, verifikasi, diproses, ditunda, selesai, ditolak',
            'note.required_if' => 'Tulis alasan penolakan. Alasan ini dikirim ke pelapor.',
            'pause_reason.required_if' => 'Tulis alasan penundaan. Alasan ini dikirim ke pelapor.',
            'resume_eta.required_if' => 'Isi perkiraan tanggal tiket dilanjutkan.',
            'resume_eta.after_or_equal' => 'Perkiraan tanggal dilanjutkan tidak boleh sebelum hari ini.',
            'resume_eta.before_or_equal' => 'Perkiraan tanggal dilanjutkan paling lama 180 hari ke depan.',
        ];
    }
}
