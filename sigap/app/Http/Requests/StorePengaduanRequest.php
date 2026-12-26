<?php

namespace App\Http\Requests;

use App\Enums\TicketImpact;
use App\Enums\TicketVisibility;
use App\Enums\UserRole;
use App\Http\Requests\Concerns\VerifiesRecaptcha;
use App\Models\User;
use App\Services\RecaptchaService;
use App\Support\Coordinates;
use App\Support\Provinces;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePengaduanRequest extends FormRequest
{
    use VerifiesRecaptcha;

    public function authorize(): bool
    {
        return true; // laporan publik boleh tanpa login
    }

    protected function recaptchaAction(): string
    {
        return RecaptchaService::ACTION_PENGADUAN;
    }

    /** Id akun warga yang sedang login (hanya peran warga), atau null. */
    public function reporterId(?User $user): ?int
    {
        return $user !== null && $user->role === UserRole::Warga ? $user->id : null;
    }

    /**
     * Formulir web (bukan API lama): persetujuan Syarat & Kebijakan Privasi
     * dan provinsi wajib di server, bukan hanya di tampilan.
     */
    private function fromWebForm(): bool
    {
        return $this->routeIs('pengaduan.store', 'pengaduan.store.legacy');
    }

    /**
     * Warga yang sedang login melapor atas nama akunnya: NIK dan nama
     * diambil dari akun, bukan dari isian, agar tiket di akunnya selalu
     * ber-NIK sama.
     */
    protected function prepareForValidation(): void
    {
        $user = $this->user();

        if ($this->reporterId($user) === null) {
            return;
        }

        $this->merge(array_filter([
            'nik' => $user->nik,
            'nama' => $user->name,
        ], fn ($v) => is_string($v) && trim($v) !== ''));
    }

    /**
     * Koordinat "lat, lng" yang sudah tervalidasi (A-15).
     *
     * @return array{0: float|null, 1: float|null}
     */
    public function coordinates(): array
    {
        return Coordinates::parse($this->validated('koordinat'));
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'nik' => ['required', 'digits:16'],
            // Tamu: nama hanya huruf & tanda baca nama (sama dengan chat). Nama
            // ikut tercetak di surel resmi ke alamat yang diisi bebas, jadi tidak
            // boleh memuat tautan atau URL (uji penetrasi S3). Akun warga memakai
            // nama dari profilnya.
            'nama' => array_merge(['required', 'string', 'max:150'], $this->reporterId($this->user()) === null
                ? ["regex:/^[\\pL\\pM][\\pL\\pM .,'’-]*$/u"]
                : []),
            'email' => ['nullable', 'email', 'max:150'],
            'telepon' => ['nullable', 'string', 'max:30'],
            'judul' => ['required', 'string', 'max:255'],
            'uraian' => ['required', 'string', 'min:10'],
            'koordinat' => ['nullable', 'string', 'max:100', Coordinates::rule()],
            // Klien lama (API) boleh mengirim kawasan sebagai ganti provinsi.
            'region_id' => ['nullable', 'integer', 'exists:regions,id'],
            // Wilayah pengaduan: provinsi (38, nama baku) + lokasi bebas (kabupaten/kawasan/desa).
            // Formulir web mewajibkan provinsi; API lama boleh tanpa wilayah.
            'provinsi' => [$this->fromWebForm() ? 'required' : 'nullable', 'string', Rule::in(Provinces::ALL)],
            'lokasi' => ['nullable', 'string', 'max:150'],
            'category_id' => ['nullable', 'integer', 'exists:categories,id'],
            'impact' => ['required', Rule::enum(TicketImpact::class)],
            'visibility' => ['nullable', Rule::enum(TicketVisibility::class)],
            'attachment' => ['nullable', 'file', 'mimes:jpg,jpeg,png,pdf', 'max:5120'],
            ...($this->fromWebForm() ? ['agree' => ['accepted']] : []),
            ...$this->recaptchaRules(),
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'nik.required' => 'NIK wajib diisi.',
            'provinsi.required' => 'Pilih provinsi asal pengaduan.',
            'provinsi.in' => 'Pilih provinsi dari daftar.',
            'agree.accepted' => 'Centang pernyataan persetujuan Syarat & Ketentuan serta Kebijakan Privasi.',
            'nik.digits' => 'NIK harus 16 digit angka.',
            'nama.required' => 'Nama lengkap wajib diisi.',
            'nama.regex' => 'Nama hanya boleh berisi huruf, spasi, titik, koma, apostrof, dan tanda hubung.',
            'judul.required' => 'Judul laporan wajib diisi.',
            'uraian.required' => 'Uraian laporan wajib diisi.',
            'uraian.min' => 'Uraian aduan minimal 10 karakter.',
            'impact.required' => 'Tingkat dampak wajib dipilih.',
            'attachment.mimes' => 'Lampiran harus berupa JPG, PNG, atau PDF.',
            'attachment.max' => 'Ukuran lampiran maksimal 5 MB.',
        ];
    }
}
