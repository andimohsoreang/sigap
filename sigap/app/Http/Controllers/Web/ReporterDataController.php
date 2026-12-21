<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\ChatConversation;
use App\Modules\ContactCenter\ReporterRegistration;
use App\Modules\WhatsApp\WhatsAppNumber;
use App\Support\WhatsAppSettings;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Halaman publik data pelapor (/data-pelapor/{token}). Link sekali pakai
 * dikirim petugas lewat chat web atau WhatsApp; warga mengisi nama, NIK, dan
 * alamatnya sendiri sehingga data pribadi tidak lewat isi chat.
 */
class ReporterDataController extends Controller
{
    public function __construct(private readonly ReporterRegistration $registration) {}

    /** GET /data-pelapor/{token} — halaman pendaftaran data pelapor untuk warga. */
    public function form(string $token): Response
    {
        $conversation = $this->registration->find($token);

        return Inertia::render('public/pendaftaran', $this->formProps($conversation, $token));
    }

    /** POST /data-pelapor/{token} */
    public function submit(Request $request, string $token): Response|RedirectResponse
    {
        $conversation = $this->registration->find($token);
        if ($conversation === null || $this->registration->state($conversation) !== 'aktif') {
            return redirect('/data-pelapor/'.$token);
        }

        $request->merge(['nik' => preg_replace('/\D/', '', (string) $request->input('nik'))]);
        $data = $request->validate([
            'nama' => ['required', 'string', 'min:3', 'max:120'],
            'nik' => ['required', 'digits:16'],
            'surel' => ['nullable', 'email', 'max:120'],
            'telepon' => ['nullable', 'string', 'max:20', 'regex:/^[0-9+ ()-]{8,20}$/'],
            'provinsi' => ['required', 'string', 'max:80'],
            'kabupaten' => ['required', 'string', 'max:80'],
            'kecamatan' => ['nullable', 'string', 'max:80'],
            'desa' => ['nullable', 'string', 'max:80'],
            'alamat' => ['nullable', 'string', 'max:300'],
            'hubungan' => ['required', 'in:'.implode(',', array_keys(ReporterRegistration::HUBUNGAN))],
            'kawasan' => ['nullable', 'required_if:hubungan,transmigran,eks_transmigran', 'string', 'max:120'],
            'tahun_penempatan' => ['nullable', 'integer', 'min:1950', 'max:'.now()->year],
            'setuju' => ['accepted'],
        ], [
            'nik.digits' => 'NIK harus 16 angka.',
            'telepon.regex' => 'Tulis nomor HP dengan angka saja, misalnya 0812 3456 7890.',
            'kawasan.required_if' => 'Isi nama kawasan atau UPT tempat Anda ditempatkan.',
            'setuju.accepted' => 'Centang persetujuan penggunaan data untuk melanjutkan.',
        ], [
            'nama' => 'nama lengkap',
            'kabupaten' => 'kabupaten/kota',
            'hubungan' => 'hubungan dengan transmigrasi',
        ]);

        $conversation = $this->registration->submit($conversation, $data);

        return Inertia::render('public/pendaftaran', $this->formProps($conversation, $token));
    }

    /** @return array<string, mixed> */
    private function formProps(?ChatConversation $conversation, string $token): array
    {
        if ($conversation === null) {
            return ['status' => 'tidak_dikenal', 'token' => $token, 'wa_cc' => WhatsAppSettings::number()];
        }

        $state = $this->registration->state($conversation);
        $whatsapp = $conversation->isWhatsApp();
        $number = $conversation->wa_number;
        $waCc = WhatsAppSettings::number();

        return [
            'status' => $state,
            'token' => $token,
            'kanal' => $whatsapp ? 'whatsapp' : 'web',
            'kode' => $conversation->kode,
            'petugas' => $conversation->registrationCreator?->name,
            'berlaku_sampai' => $conversation->reg_expires_at?->toIso8601String(),
            'nomor_tersamar' => $whatsapp && $number ? WhatsAppNumber::maskDisplay($number) : null,
            'wa_cc' => $waCc,
            // Isian awal dari chat: nama yang dipakai warga.
            'awal' => ['nama' => $conversation->user?->name ?? $conversation->guest_name],
            'hubungan' => collect(ReporterRegistration::HUBUNGAN)->map(fn (string $label, string $value) => ['value' => $value, 'label' => $label])->values(),
            // WhatsApp, setelah warga mengisi: pesan konfirmasi untuk dikirim ke WhatsApp.
            'konfirmasi' => $whatsapp && $state === 'dipakai' ? [
                'pesan' => $this->registration->confirmationText($conversation),
                'url' => $waCc ? 'https://wa.me/'.WhatsAppNumber::normalize($waCc).'?text='.rawurlencode($this->registration->confirmationText($conversation)) : null,
            ] : null,
        ];
    }
}
