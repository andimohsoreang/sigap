<?php

namespace App\Http\Controllers\Web;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\User;
use App\Modules\Access\Feature;
use App\Modules\Access\Level;
use App\Modules\Assistant\CrisisAlert;
use App\Modules\ContactCenter\ChatService;
use App\Modules\ContactCenter\HandoverService;
use App\Modules\ContactCenter\ReporterRegistration;
use App\Modules\ContactCenter\StaffPresence;
use App\Services\AuditService;
use App\Services\ChatAttachmentService;
use App\Services\StaffRegistrationService;
use App\Services\TicketConversationService;
use App\Support\TicketFilters;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Aksi petugas di Kotak Masuk contact center: mengambil percakapan dan
 * menutupnya dengan satu hasil. Penerbitan tiket dari percakapan memakai
 * alur Input Manual (lihat AdminController::storeManual).
 *
 * Otorisasi mengikuti live chat (A-05): semua admin dapat menangani semua
 * percakapan karena warga belum memilih kawasan saat membuka chat.
 */
class ContactCenterController extends Controller
{
    /** Hasil yang dapat dipilih petugas saat menutup (tiket punya alurnya sendiri). */
    private const CLOSABLE = ['terjawab_petugas', 'lapor', 'wbs', 'tidak_selesai'];

    /** Percobaan nomor HP yang tidak cocok per akun per jam (pemulihan lewat chat). */
    private const RECOVERY_ATTEMPTS = 5;

    public function __construct(
        private readonly ChatService $chat,
        private readonly AuditService $audit,
        private readonly TicketConversationService $link,
        private readonly StaffRegistrationService $registrations,
        private readonly HandoverService $handover,
    ) {}

    /** POST /admin/chat/{conversation}/ambil — petugas mengambil alih (AI berhenti menjawab). */
    public function take(Request $request, ChatConversation $conversation): RedirectResponse
    {
        $this->requireFeature(Feature::PesanMasuk, Level::Kelola);
        $this->requireVisible($request, $conversation);

        // `dari` = penanggung jawab yang terlihat di layar petugas saat menekan Ambil.
        $seen = $request->validate(['dari' => ['nullable', 'integer']])['dari'] ?? null;
        if ($error = $this->chat->takeOverIf($conversation, $request->user()->id, $seen)) {
            return back()->with('error', $error);
        }
        $this->audit->safe('chat.taken', $conversation, "Percakapan #{$conversation->id} diambil {$request->user()->name}.");
        if ($conversation->crisis_flagged_at !== null && $conversation->crisis_acknowledged_at === null) {
            app(CrisisAlert::class)->acknowledge($conversation->refresh(), $request->user());
        }

        return back()->with('success', 'Percakapan Anda tangani.');
    }

    /**
     * POST /admin/chat/{conversation}/krisis — padamkan alert krisis: "Sudah
     * ditangani" (label KRITIS tetap) atau "Bukan krisis" (label dihapus).
     */
    public function crisis(Request $request, ChatConversation $conversation): RedirectResponse
    {
        $this->requireFeature(Feature::PesanMasuk, Level::Kelola);
        $this->requireVisible($request, $conversation);
        abort_if($conversation->crisis_flagged_at === null, 422, 'Percakapan ini tidak sedang ditandai krisis.');

        $notCrisis = $request->boolean('bukan');
        app(CrisisAlert::class)->acknowledge($conversation, $request->user(), $notCrisis);

        return back()->with('success', $notCrisis ? 'Label krisis dihapus.' : 'Alert krisis ditandai sudah ditangani.');
    }

    /** POST /admin/chat/{conversation}/teruskan — serahkan ke petugas lain dengan catatan. */
    public function transfer(Request $request, ChatConversation $conversation): RedirectResponse
    {
        $this->requireFeature(Feature::PesanMasuk, Level::Kelola);
        $this->requireVisible($request, $conversation);

        $data = $request->validate([
            'ke' => ['required', 'integer', Rule::exists('users', 'id')],
            'catatan' => ['required', 'string', 'max:500'],
            'dari' => ['nullable', 'integer'],
        ], ['catatan.required' => 'Tulis catatan singkat supaya rekan tidak perlu bertanya ulang ke warga.'], ['ke' => 'petugas tujuan']);

        $to = User::query()->findOrFail($data['ke']);
        $this->handover->transfer($conversation, $request->user(), $to, trim($data['catatan']), $data['dari'] ?? null);

        return back()->with('success', "Percakapan diteruskan ke {$to->name}.");
    }

    /**
     * POST /admin/kehadiran — detak petugas di panel. Mengembalikan rekan lain
     * yang sedang membuka percakapan yang sama (penanda tabrakan).
     */
    public function presence(Request $request, StaffPresence $presence): JsonResponse
    {
        $this->requireFeature(Feature::PesanMasuk, Level::Lihat);

        $data = $request->validate([
            'percakapan' => ['nullable', 'integer'],
            'tinggalkan' => ['nullable', 'integer'],
        ]);
        if (isset($data['tinggalkan'])) {
            $presence->leave($request->user(), (int) $data['tinggalkan']);
        }

        return response()->json(['lain' => $presence->beat($request->user(), isset($data['percakapan']) ? (int) $data['percakapan'] : null)]);
    }

    /** GET /admin/petugas-layanan — rekan untuk dialog Istirahat (beban kerja + status). */
    public function staff(Request $request): JsonResponse
    {
        $this->requireFeature(Feature::PesanMasuk, Level::Kelola);
        $me = $request->user();

        return response()->json([
            'petugas' => $this->handover->staff()->reject(fn (array $s) => $s['id'] === $me->id)->values(),
            'dipegang' => ChatConversation::query()->whereNull('closed_at')->where('assigned_to', $me->id)
                ->where('handled_by', ChatConversation::HANDLED_STAFF)
                ->whereDoesntHave('ticket', fn ($t) => $t->whereIn('status', TicketFilters::openStatuses()))
                ->count(),
        ]);
    }

    /**
     * POST /admin/status-layanan — "Sedang Melayani" atau "Istirahat". Saat
     * istirahat, percakapan yang dipegang dialihkan (lihat HandoverService).
     */
    public function serving(Request $request): RedirectResponse
    {
        $this->requireFeature(Feature::PesanMasuk, Level::Kelola);

        $data = $request->validate([
            'melayani' => ['required', 'boolean'],
            'alihkan' => ['nullable', Rule::in(['otomatis', 'pilih', 'antrean'])],
            'ke' => ['nullable', 'integer', Rule::exists('users', 'id')],
        ]);
        $user = $request->user();
        $serving = (bool) $data['melayani'];
        $to = isset($data['ke']) ? User::query()->find($data['ke']) : null;
        $result = $this->handover->setServing($user, $serving, $data['alihkan'] ?? 'otomatis', $to);

        if ($serving) {
            return back()->with('success', 'Status Anda: Sedang Melayani.');
        }
        $parts = array_filter([
            $result['dialihkan'] ? "{$result['dialihkan']} percakapan dialihkan ke rekan" : null,
            $result['antrean'] ? "{$result['antrean']} kembali ke antrean" : null,
        ]);

        return back()->with('success', 'Status Anda: Istirahat.'.($parts ? ' '.ucfirst(implode(', ', $parts)).'.' : ''));
    }

    /** POST /admin/chat/{conversation}/tutup — tutup dengan hasil. */
    public function close(Request $request, ChatConversation $conversation): RedirectResponse
    {
        $this->requireFeature(Feature::PesanMasuk, Level::Kelola);
        $this->requireVisible($request, $conversation);

        $data = $request->validate(['hasil' => ['required', Rule::in(self::CLOSABLE)]]);

        $notice = match ($data['hasil']) {
            'lapor' => 'Petugas menyarankan laporan Anda disampaikan melalui SP4N-LAPOR! (www.lapor.go.id) karena juga menyangkut instansi lain. Anda dapat memakai ringkasan percakapan ini saat melapor.',
            'wbs' => 'Untuk dugaan pungutan liar, penyalahgunaan wewenang, atau pelanggaran lain oleh pegawai Kementerian Transmigrasi, sampaikan lewat formulir Laporan WBS: '.url('/wbs').'. Laporan hanya ditangani Inspektorat dan Anda dapat melapor tanpa menyebut nama.',
            'terjawab_petugas' => 'Percakapan ditutup oleh petugas. Tulis pesan baru bila masih ada yang ingin ditanyakan.',
            'tidak_selesai' => 'Percakapan ini kami tutup karena belum ada balasan dari Anda. Bila masih perlu bantuan, tulis pesan baru di sini.',
            default => null,
        };
        // Dikunci: bila dua petugas menutup bersamaan, hanya yang pertama yang
        // mengirim pemberitahuan ke warga dan mencatat hasilnya.
        $closed = $this->chat->locked($conversation, function (ChatConversation $c) use ($notice, $data, $request): bool {
            // Bertiket: percakapan ditutup lewat tiketnya, bukan dengan hasil lain.
            if ($c->isClosed() || $c->hasOpenTicket()) {
                return false;
            }
            if ($notice !== null) {
                $this->chat->send($c, $notice, 'system', null, ['kind' => 'ditutup', 'hasil' => $data['hasil']]);
            }
            $this->chat->close($c, $data['hasil'], $request->user()->id);

            return true;
        });
        if (! $closed) {
            return back()->with('error', self::alreadyClosed($conversation));
        }
        $this->audit->safe('chat.closed', $conversation, "Percakapan #{$conversation->id} ditutup: ".ChatConversation::OUTCOMES[$data['hasil']].'.');

        return back()->with('success', 'Percakapan ditutup: '.ChatConversation::OUTCOMES[$data['hasil']].'.');
    }

    /**
     * POST /admin/chat/{conversation}/tutup-tanpa-balasan — warga tidak
     * membalas: percakapan (dan tiketnya bila ada) selesai dengan catatan.
     */
    public function closeUnanswered(Request $request, ChatConversation $conversation): RedirectResponse
    {
        $this->authorizeHandler($request->user(), $conversation);

        $request->merge(['catatan' => trim((string) $request->input('catatan'))]);
        $data = $request->validate(['catatan' => ['required', 'string', 'min:5', 'max:1000']], [
            'catatan.required' => 'Catatan wajib diisi, mis. sudah berapa kali warga diingatkan.',
            'catatan.min' => 'Catatan terlalu singkat.',
        ]);

        if (! $this->link->closeUnanswered($conversation, $request->user(), $data['catatan'])) {
            return back()->with('error', self::alreadyClosed($conversation));
        }
        $this->audit->safe('chat.closed', $conversation, "Percakapan #{$conversation->id} ditutup: warga tidak membalas. Catatan: {$data['catatan']}");

        return back()->with('success', 'Percakapan ditutup karena warga tidak membalas. Catatan tersimpan.');
    }

    /** POST /admin/chat/{conversation}/ingatkan — ingatkan warga yang belum membalas. */
    public function nudge(Request $request, ChatConversation $conversation): RedirectResponse
    {
        $user = $request->user();
        $this->authorizeHandler($user, $conversation);
        $data = $request->validate(['pesan' => ['nullable', 'string', 'max:500']]);

        $sent = $this->chat->locked($conversation, function (ChatConversation $c) use ($user, $data): bool {
            if ($c->isClosed()) {
                return false;
            }
            if ($c->isWithAssistant() || $c->assigned_to === null) {
                $this->chat->takeOver($c, $user->id);
            }
            $this->chat->nudgeCitizen($c, $user->id, $data['pesan'] ?? null);

            return true;
        });

        return $sent
            ? back()->with('success', 'Pengingat terkirim ke chat warga.')
            : back()->with('error', self::alreadyClosed($conversation));
    }

    private function authorizeHandler(User $user, ChatConversation $conversation): void
    {
        abort_unless(TicketConversationService::mayHandle($user, $conversation), 403, 'Anda tidak menangani percakapan ini.');
    }

    /**
     * POST /admin/chat/{conversation}/akun — daftarkan akun warga untuk
     * penanya (tamu) setelah masalahnya dijawab. Tautan "buat kata sandi"
     * dikirim ke chat yang sama; warga tidak perlu surel atau formulir.
     */
    public function register(Request $request, ChatConversation $conversation): RedirectResponse
    {
        $this->requireFeature(Feature::PesanMasuk, Level::Kelola);
        $this->requireVisible($request, $conversation);

        $request->merge([
            'nik' => preg_replace('/\D/', '', (string) $request->input('nik')),
            'nama' => trim((string) $request->input('nama')),
            'telepon' => trim((string) $request->input('telepon')) ?: null,
            'email' => AdminController::normalizeEmail($request->input('email')),
        ]);

        $data = $request->validate([
            'nik' => ['required', 'digits:16', function (string $attribute, mixed $value, \Closure $fail): void {
                if (User::findByNik((string) $value)) {
                    $fail('NIK ini sudah punya akun. Minta warga masuk dengan NIK-nya, atau memakai menu Lupa Kata Sandi.');
                }
            }],
            'nama' => ['required', 'string', 'min:2', 'max:150'],
            'telepon' => ['nullable', 'string', 'max:30', 'regex:/^(\+?62|0)8[\d\s.-]{7,15}$/'],
            'email' => ['nullable', 'email', 'max:150', 'unique:users,email'],
            'konfirmasi' => ['accepted'],
        ], [
            'nik.required' => 'NIK wajib diisi.',
            'nik.digits' => 'NIK harus 16 digit angka.',
            'nama.required' => 'Nama sesuai KTP wajib diisi.',
            'telepon.regex' => 'Nomor HP harus diawali 08 atau 62.',
            'email.email' => 'Format surel tidak valid.',
            'email.unique' => 'Surel ini sudah dipakai akun lain.',
            'konfirmasi.accepted' => 'Centang konfirmasi bahwa identitas sudah dicek dan warga setuju datanya diolah.',
        ]);

        if ($conversation->user_id !== null) {
            return back()->with('error', 'Penanya sudah masuk dengan akun warga.');
        }
        if ($existing = $this->registrations->accountFor($conversation)) {
            return back()->with('error', "Percakapan ini sudah terhubung ke akun {$existing->name}. Gunakan \"Kirim ulang tautan\" bila warga belum membuat kata sandi.");
        }

        $user = $this->registrations->registerFromConversation($conversation, $data, $request->user());

        return back()->with('success', "Akun {$user->name} dibuat. Tautan untuk membuat kata sandi sudah dikirim ke chat warga.");
    }

    /**
     * POST /admin/chat/{conversation}/akun/pulihkan — warga lupa kata sandi.
     * Petugas menanyakan NIK dan nomor HP terdaftar lewat chat; bila cocok,
     * tautan "buat kata sandi baru" dikirim ke chat. Akun tanpa nomor HP
     * memerlukan catatan cara petugas mencocokkan identitas.
     */
    public function recover(Request $request, ChatConversation $conversation): RedirectResponse
    {
        $this->requireFeature(Feature::PesanMasuk, Level::Kelola);
        $this->requireVisible($request, $conversation);

        $request->merge([
            'nik' => preg_replace('/\D/', '', (string) $request->input('nik')),
            'telepon' => trim((string) $request->input('telepon')) ?: null,
            'catatan' => trim((string) $request->input('catatan')) ?: null,
        ]);

        $data = $request->validate([
            'nik' => ['required', 'digits:16'],
            'telepon' => ['nullable', 'string', 'max:30'],
            'catatan' => ['nullable', 'string', 'max:300'],
            'konfirmasi' => ['accepted'],
        ], [
            'nik.required' => 'NIK wajib diisi.',
            'nik.digits' => 'NIK harus 16 digit angka.',
            'konfirmasi.accepted' => 'Centang konfirmasi bahwa Anda sudah mencocokkan identitas warga.',
        ]);

        if ($conversation->user_id !== null) {
            return back()->with('error', 'Penanya sedang masuk dengan akunnya, jadi tidak perlu pemulihan.');
        }
        if ($this->registrations->resendable($conversation)) {
            return back()->with('error', 'Tautan untuk percakapan ini masih menunggu dipakai. Gunakan "Kirim ulang tautan" bila perlu.');
        }

        $user = User::findByNik($data['nik']);
        if (! $user || $user->role !== UserRole::Warga) {
            throw ValidationException::withMessages(['nik' => 'NIK ini belum punya akun warga. Gunakan "Daftarkan akun".']);
        }
        if (! $user->is_active) {
            throw ValidationException::withMessages(['nik' => 'Akun ini dinonaktifkan. Hubungi super admin.']);
        }

        // Batasi tebakan nomor HP per akun, siapa pun petugasnya.
        $key = 'pemulihan-chat:'.$user->id;
        if (RateLimiter::tooManyAttempts($key, self::RECOVERY_ATTEMPTS)) {
            $minutes = (int) ceil(RateLimiter::availableIn($key) / 60);
            throw ValidationException::withMessages(['telepon' => "Terlalu banyak percobaan yang tidak cocok untuk akun ini. Coba lagi dalam {$minutes} menit."]);
        }

        $note = null;
        if ($user->phone) {
            if (empty($data['telepon'])) {
                throw ValidationException::withMessages(['telepon' => 'Tanyakan nomor HP yang didaftarkan warga, lalu isi di sini.']);
            }
            if (! self::samePhone($data['telepon'], $user->phone)) {
                RateLimiter::hit($key, 3600);
                $this->audit->safe('account.recovery_failed', $user, "Pemulihan akun {$user->name} lewat chat ditolak: nomor HP tidak cocok.", ['conversation_id' => $conversation->id]);

                throw ValidationException::withMessages(['telepon' => 'Nomor HP tidak cocok dengan yang terdaftar. Tanyakan lagi ke warga, jangan sebutkan nomornya.']);
            }
        } else {
            $note = $data['catatan'] ?? null;
            if ($note === null || mb_strlen($note) < 10) {
                throw ValidationException::withMessages(['catatan' => 'Akun ini tidak punya nomor HP. Tuliskan cara Anda mencocokkan identitas warga (mis. foto KTP, panggilan video, datang ke kantor).']);
            }
        }

        RateLimiter::clear($key);
        $this->registrations->sendRecovery($user, $conversation, $request->user(), $note);

        return back()->with('success', "Tautan untuk membuat kata sandi baru akun {$user->name} sudah dikirim ke chat warga.");
    }

    /** POST /admin/chat/{conversation}/akun/kirim-ulang — tautan baru bila warga belum memakai tautan sebelumnya. */
    public function resendActivation(Request $request, ChatConversation $conversation): RedirectResponse
    {
        $this->requireFeature(Feature::PesanMasuk, Level::Kelola);
        $this->requireVisible($request, $conversation);

        $previous = $this->registrations->resendable($conversation);
        if (! $previous) {
            return back()->with('error', 'Tidak ada tautan yang menunggu dipakai di percakapan ini.');
        }

        $this->registrations->resend($previous, $conversation, $request->user());

        return back()->with('success', 'Tautan baru dikirim ke chat warga. Tautan sebelumnya tidak berlaku lagi.');
    }

    /** Bandingkan nomor HP tanpa memedulikan format (08…, 62…, +62…, spasi, titik). */
    private static function samePhone(string $given, string $registered): bool
    {
        $normalize = function (string $phone): string {
            $digits = preg_replace('/\D/', '', $phone);

            return str_starts_with($digits, '62') ? '0'.substr($digits, 2) : $digits;
        };

        $given = $normalize($given);

        return $given !== '' && hash_equals($normalize($registered), $given);
    }

    /**
     * POST /admin/chat/{conversation}/data-pelapor — kirim kartu "Isi data
     * pelapor" ke chat web warga. Warga mengisi nama, NIK, dan alamatnya
     * sendiri di halaman data pelapor; WhatsApp memakai link pendaftaran.
     */
    public function requestReporterData(Request $request, ChatConversation $conversation, ReporterRegistration $registration): RedirectResponse
    {
        $this->requireFeature(Feature::PesanMasuk, Level::Kelola);
        $this->requireVisible($request, $conversation);
        abort_if($conversation->isWhatsApp(), 422, 'Percakapan WhatsApp memakai link pendaftaran.');
        $user = $request->user();

        // Sama seperti membalas: percakapan tertutup ditolak, dan mengirim
        // kartu ke percakapan AI / tanpa penanggung jawab berarti mengambil alih.
        $tookOver = $this->chat->locked($conversation, function (ChatConversation $c) use ($user, $registration): ?bool {
            if ($c->isClosed()) {
                return null;
            }
            $take = $c->isWithAssistant() || $c->assigned_to === null;
            if ($take) {
                $this->chat->takeOver($c, $user->id);
            }
            $registration->sendToChat($c, $user);

            return $take;
        });
        if ($tookOver === null) {
            return back()->with('error', self::alreadyClosed($conversation));
        }
        if ($tookOver) {
            $this->audit->safe('chat.taken', $conversation, "Percakapan #{$conversation->id} diambil {$user->name} dengan mengirim formulir data pelapor.");
        }

        return back()->with('success', 'Formulir data pelapor dikirim ke chat warga.');
    }

    /** GET /admin/chat/lampiran/{message} — petugas melihat lampiran chat. */
    public function attachment(ChatMessage $message, ChatAttachmentService $files): BinaryFileResponse
    {
        $conversation = ChatConversation::query()->findOrFail($message->conversation_id);
        abort_unless(TicketConversationService::mayView(request()->user(), $conversation), 403);

        return ChatController::serveAttachment($message, $files);
    }

    /** Pesan untuk petugas yang kalah cepat menutup/merujuk percakapan. */
    private static function alreadyClosed(ChatConversation $conversation): string
    {
        if (! $conversation->isClosed() && $conversation->hasOpenTicket()) {
            return "Percakapan ini terhubung ke tiket {$conversation->ticket->ticket_no} yang masih berjalan. Selesaikan tiketnya, percakapan ikut ditutup.";
        }
        $by = $conversation->closed_by ? User::query()->whereKey($conversation->closed_by)->value('name') : null;

        return 'Percakapan sudah ditutup'.($by ? " oleh {$by}" : '').'.';
    }

    /** Akun unit hanya boleh bertindak atas percakapan yang tiketnya sudah sampai ke unitnya. */
    private function requireVisible(Request $request, ChatConversation $conversation): void
    {
        abort_unless(TicketConversationService::mayView($request->user(), $conversation), 404);
    }
}
