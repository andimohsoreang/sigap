<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\ChatConversation;
use App\Models\User;
use App\Modules\ContactCenter\ReporterRegistration;
use App\Modules\WhatsApp\WhatsAppNumber;
use App\Services\StaffRegistrationService;
use App\Support\WhatsAppSettings;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Halaman publik data pelapor (/data-pelapor/{token}). Link sekali pakai
 * dikirim petugas lewat chat web atau WhatsApp; warga mengisi nama, NIK, dan
 * alamatnya sendiri sehingga data pribadi tidak lewat isi chat.
 */
class ReporterDataController extends Controller
{
    public function __construct(
        private readonly ReporterRegistration $registration,
        private readonly StaffRegistrationService $accounts,
    ) {}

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
            // Sama dengan pendaftaran akun dan WBS: diawali 08 atau 62, total 10 sampai 15 digit.
            'telepon' => ['nullable', 'string', 'max:20', 'regex:/^[0-9+ ()-]+$/', function (string $attribute, mixed $value, \Closure $fail): void {
                if (! preg_match('/^(?:62|0)8\d{8,12}$/', preg_replace('/\D/', '', (string) $value))) {
                    $fail('Nomor HP diawali 08 atau 62, berisi 10 sampai 15 digit.');
                }
            }],
            'tanggal_lahir' => ['required', 'date', 'before:today', 'after:1900-01-01'],
            'jenis_kelamin' => ['required', Rule::in(array_keys(ReporterRegistration::JENIS_KELAMIN))],
            'pendidikan' => ['required', Rule::in(array_keys(ReporterRegistration::PENDIDIKAN))],
            'pekerjaan' => ['required', 'string', 'max:80'],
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
            'tanggal_lahir.before' => 'Tanggal lahir harus sebelum hari ini.',
        ], [
            'tanggal_lahir' => 'tanggal lahir',
            'jenis_kelamin' => 'jenis kelamin',
            'pendidikan' => 'pendidikan terakhir',
            'nama' => 'nama lengkap',
            'kabupaten' => 'kabupaten/kota',
            'hubungan' => 'hubungan dengan transmigrasi',
        ]);

        $conversation = $this->registration->submit($conversation, $data);

        // Chat web: warga langsung punya akun dan masuk, sehingga laporan
        // berikutnya tidak perlu mengisi formulir lagi. Hanya di perangkat yang
        // sama dengan chat tamunya (token formulir + cookie chat cocok).
        $akun = null;
        if (! $conversation->isWhatsApp()) {
            if ($viewer = $request->user()) {
                if ($viewer->id === $conversation->user_id) {
                    $this->accounts->fillDemographics($viewer, $data);
                }
            } elseif ($this->sameDevice($request, $conversation)) {
                $user = $this->accounts->registerFromReporterData($conversation, $data);
                if ($user !== null) {
                    Auth::login($user);
                    $request->session()->forget(ChatController::SESSION_KEY);
                    $request->session()->regenerate();
                    $akun = 'dibuat';
                } elseif (User::findByNik((string) $data['nik']) !== null) {
                    $akun = 'sudah_ada';
                }
            }
        }

        return Inertia::render('public/pendaftaran', $this->formProps($conversation->refresh(), $token) + ['akun' => $akun]);
    }

    /** Formulir dibuka di browser yang sama dengan chat tamu pemilik percakapan. */
    private function sameDevice(Request $request, ChatConversation $conversation): bool
    {
        $token = $request->session()->get(ChatController::SESSION_KEY) ?? $request->cookie(ChatController::COOKIE);

        return is_string($token) && $conversation->guest_token !== null && hash_equals($conversation->guest_token, $token);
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
            'awal' => $this->initial($conversation),
            'pendidikan' => collect(ReporterRegistration::PENDIDIKAN)->map(fn (string $label, string $value) => ['value' => $value, 'label' => $label])->values(),
            'pekerjaan' => ReporterRegistration::PEKERJAAN,
            'hubungan' => collect(ReporterRegistration::HUBUNGAN)->map(fn (string $label, string $value) => ['value' => $value, 'label' => $label])->values(),
            // WhatsApp, setelah warga mengisi: pesan konfirmasi untuk dikirim ke WhatsApp.
            'konfirmasi' => $whatsapp && $state === 'dipakai' ? [
                'pesan' => $this->registration->confirmationText($conversation),
                'url' => $waCc ? 'https://wa.me/'.WhatsAppNumber::normalize($waCc).'?text='.rawurlencode($this->registration->confirmationText($conversation)) : null,
            ] : null,
        ];
    }

    /**
     * Isian awal formulir. Warga yang sudah punya akun mendapat data dirinya
     * kembali (tanpa NIK), sehingga cukup memeriksa dan mengirim.
     *
     * @return array<string, mixed>
     */
    private function initial(ChatConversation $conversation): array
    {
        $user = $conversation->user;
        if ($user === null) {
            return ['nama' => $conversation->guest_name];
        }

        return array_filter([
            'nama' => $user->name,
            'surel' => $user->email,
            'telepon' => $user->phone,
            'tanggal_lahir' => $user->birth_date?->toDateString(),
            'jenis_kelamin' => $user->gender,
            'pendidikan' => $user->education,
            'pekerjaan' => $user->occupation,
        ], fn ($v) => filled($v));
    }
}
