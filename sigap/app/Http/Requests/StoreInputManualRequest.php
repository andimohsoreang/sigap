<?php

namespace App\Http\Requests;

use App\Enums\TicketImpact;
use App\Enums\UserRole;
use App\Models\User;
use App\Support\Provinces;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Input manual tiket oleh petugas (kanal offline/medsos) — Web & API.
 */
class StoreInputManualRequest extends FormRequest
{
    /** Label sumber laporan untuk riwayat tiket (sama dengan SOURCE_LABEL di admin-format.ts). */
    public const SOURCE_LABELS = [
        'tatap_muka' => 'Datang langsung',
        'call_center' => 'Telepon call center',
        'surat' => 'Surat / pos',
        'live_chat' => 'Live chat Contact Center',
        'instagram' => 'Instagram',
        'x' => 'X / Twitter',
        'facebook' => 'Facebook',
        'tiktok' => 'TikTok',
    ];

    public function authorize(): bool
    {
        return true;
    }

    /**
     * A-11: kawasan admin kawasan dipaksa dari akunnya sebelum validasi,
     * sehingga form tidak perlu (dan tidak dapat) memilih kawasan lain.
     */
    protected function prepareForValidation(): void
    {
        $user = $this->user();

        if ($user instanceof User && $user->role === UserRole::AdminKawasan) {
            $this->merge(['region_id' => $user->region_id]);
        }
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'sumber_laporan' => ['required', Rule::in(array_keys(self::SOURCE_LABELS))],
            // Tiket dari percakapan contact center (nomor tiket dikirim balik ke chat).
            'percakapan_id' => ['nullable', 'integer', 'exists:chat_conversations,id'],
            'nik' => ['nullable', 'digits:16'],
            'nama' => ['required', 'string', 'max:150'],
            'telepon' => ['nullable', 'string', 'max:30'],
            // Surel pelapor (opsional): pelapor menerima nomor tiket, kode akses, dan perkembangannya.
            'email' => ['nullable', 'string', 'email:rfc', 'max:150'],
            'tautan' => ['nullable', 'url:http,https', 'max:500'],
            'judul' => ['required', 'string', 'max:255'],
            'uraian' => ['required', 'string', 'min:10'],
            // Salah satu wajib: provinsi (formulir baru) atau kawasan lama (API/klien lama).
            'region_id' => ['required_without:provinsi', 'nullable', 'integer', 'exists:regions,id'],
            // Wilayah pengaduan: provinsi (38, nama baku) + lokasi bebas (kabupaten/kawasan/desa).
            'provinsi' => ['required_without:region_id', 'nullable', 'string', Rule::in(Provinces::ALL)],
            'lokasi' => ['nullable', 'string', 'max:150'],
            'category_id' => ['required', 'integer', 'exists:categories,id'],
            'impact' => ['required', Rule::enum(TicketImpact::class)],
            'attachment' => ['nullable', 'file', 'mimes:jpg,jpeg,png,pdf', 'max:5120'],
        ];
    }

    /**
     * Data untuk TicketService::create (A-11).
     *
     * Admin kawasan SELALU memakai kawasannya sendiri (region_id kiriman
     * diabaikan) agar tidak dapat menerbitkan tiket ke kawasan lain.
     *
     * @return array<string, mixed>
     */
    public function ticketData(User $actor): array
    {
        $data = $this->validated();

        $regionId = $actor->role === UserRole::AdminKawasan
            ? $actor->region_id
            : ($data['region_id'] ?? null);

        return [
            'title' => $data['judul'],
            'description' => $data['uraian'],
            'impact' => $data['impact'],
            'region_id' => $regionId,
            'province' => $data['provinsi'] ?? null,
            'location' => $data['lokasi'] ?? null,
            'category_id' => $data['category_id'],
            'attachment' => $this->file('attachment'),
            'reporter_name' => $data['nama'],
            'reporter_nik' => $data['nik'] ?? null,
            'reporter_phone' => $data['telepon'] ?? null,
            'reporter_email' => filled($data['email'] ?? null) ? mb_strtolower(trim($data['email'])) : null,
            'source' => $data['sumber_laporan'],
            'source_url' => $data['tautan'] ?? null,
            // Admin penerima SELALU akun yang login (nilai kiriman klien diabaikan).
            'received_by' => $actor->name,
            'actor_id' => $actor->id,
            'history_note' => "Dicatat oleh {$actor->name} dari ".(self::SOURCE_LABELS[$data['sumber_laporan']] ?? $data['sumber_laporan']).'.',
        ];
    }
}
