<?php

namespace App\Http\Controllers\Web;

use App\Enums\TicketStatus;
use App\Events\ChatTyping;
use App\Http\Controllers\Controller;
use App\Http\Requests\StartChatRequest;
use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\Referral;
use App\Models\Ticket;
use App\Modules\Assistant\Assistant;
use App\Modules\Assistant\CrisisAlert;
use App\Modules\ContactCenter\ChatService;
use App\Modules\ContactCenter\ContactCenterStats;
use App\Modules\ContactCenter\Events\CitizenMessageReceived;
use App\Modules\ContactCenter\ServiceHours;
use App\Modules\Referral\ReferralService;
use App\Services\ChatAttachmentService;
use App\Services\PublicChannels;
use App\Support\ChatSatisfaction;
use App\Support\ClientIp;
use App\Support\Live;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response as InertiaResponse;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Live chat publik & warga (PRD D5 — Reverb).
 *
 * - Warga login memakai akunnya (identitas dari akun, terverifikasi).
 * - Tamu WAJIB mengisi nama lebih dulu (POST /chat/mulai); percakapannya
 *   diikat ke guest_token di sesi. Tanpa identitas, kirim pesan ditolak 422.
 * - Tamu yang lalu login: riwayatnya digabung ke percakapan akunnya.
 * - Token tamu juga disimpan di cookie terenkripsi 30 hari (terpisah dari
 *   sesi 2 jam), jadi tamu yang kembali besoknya tetap melihat balasan
 *   petugas. Di perangkat lain, tamu dapat melanjutkan dengan nomor
 *   referensi + kontak yang ia tinggalkan (kapan saja lewat POST /chat/kontak).
 * - Bila asisten AI aktif (`services.ai.enabled`), percakapan baru dijawab
 *   AI lebih dulu dan diteruskan ke petugas bila perlu.
 */
class ChatController extends Controller
{
    public const SESSION_KEY = 'chat_guest_token';

    /** Cookie token tamu (dienkripsi middleware EncryptCookies, httpOnly). */
    public const COOKIE = 'sigap_chat_tamu';

    private const COOKIE_MINUTES = 60 * 24 * 30;

    /** Percobaan "lanjutkan di perangkat lain" yang gagal per IP per jam. */
    private const RESUME_ATTEMPTS = 6;

    /** Gagal per nomor referensi dari jaringan mana pun, per 24 jam (R4). */
    private const RESUME_ATTEMPTS_PER_REF = 10;

    public function __construct(
        private readonly ChatService $chat,
        private readonly Assistant $assistant,
        private readonly ServiceHours $hours,
        private readonly ReferralService $referrals,
    ) {}

    /**
     * GET /chat/pesan — status identitas + pesan (juga dipakai polling).
     * `?baca=1` saat widget terbuka menandai balasan petugas sudah dibaca.
     */
    public function index(Request $request): JsonResponse
    {
        $conversation = $this->current($request, createForUser: false);

        if ($conversation && $request->boolean('baca')) {
            $this->chat->markReadByParticipant($conversation);
        }

        $this->rememberGuest($request, $conversation);

        return response()->json([
            'conversation_id' => $conversation?->id,
            'identitas' => $this->identity($request, $conversation),
            'belum_dibaca' => (int) ($conversation?->unread_user ?? 0),
            'messages' => $conversation ? $this->chat->messages($conversation) : [],
            'asisten' => $this->assistantState($conversation),
            'panel' => $conversation ? $this->chat->participantPanel($conversation) : null,
            // Kanal pembaruan langsung (juga untuk tamu); hanya berisi tanda, bukan isi pesan.
            'kanal_live' => $conversation ? Live::channel('chat', $conversation->id) : null,
        ]);
    }

    /**
     * GET /chat/belum-dibaca — ringkasan ringan untuk lencana dan toast di
     * halaman publik: jumlah balasan petugas yang belum dibuka dan cuplikan
     * pesan terakhirnya. Tidak menandai pesan sebagai dibaca.
     */
    public function unread(Request $request): JsonResponse
    {
        $user = $request->user();
        $conversation = $user
            ? ChatConversation::query()->where('user_id', $user->id)->first()
            : $this->chat->forGuest($this->guestToken($request));

        $last = null;
        if ($conversation && $conversation->unread_user > 0) {
            $last = ChatMessage::query()
                ->where('conversation_id', $conversation->id)
                ->where('sender_type', 'admin')
                ->with('sender:id,name')
                ->latest('id')
                ->first(['id', 'body', 'sender_id', 'conversation_id']);
        }

        // Tiket selesai yang belum disurvei: pop-up pengingat survei kepuasan.
        $pendingSurvey = Ticket::query()
            ->where('status', TicketStatus::Selesai)
            ->whereDoesntHave('survey')
            ->when(
                $user,
                fn ($q) => $q->where('reporter_id', $user->id),
                fn ($q) => $q->whereNull('reporter_id')->whereKey($conversation?->ticket_id ?? 0),
            )
            ->latest('resolved_at')
            ->limit(3)
            ->get(['id', 'ticket_no', 'title', 'lookup_token', 'is_internal', 'visibility', 'reporter_id'])
            ->map(fn (Ticket $t) => ['nomor' => $t->ticket_no, 'judul' => Str::limit((string) $t->title, 80), 'url' => $t->surveyUrl()])
            ->values();

        return response()->json([
            'survei_tertunda' => $pendingSurvey,
            'ada_percakapan' => $conversation !== null && ChatMessage::query()->where('conversation_id', $conversation->id)->exists(),
            'belum_dibaca' => (int) ($conversation?->unread_user ?? 0),
            // Tanda pembaruan langsung untuk lencana Chat TARA (hanya tanda, bukan isi pesan).
            'kanal_live' => $conversation ? Live::channel('chat', $conversation->id) : null,
            'terakhir' => $last ? [
                'id' => $last->id,
                'dari' => $last->sender?->name ?? 'Petugas',
                'cuplikan' => Str::limit((string) $last->body, 90),
            ] : null,
        ]);
    }

    /** POST /chat/mulai — tamu mengisi nama sebelum chat. */
    public function start(StartChatRequest $request): JsonResponse
    {
        if ($request->user()) {
            // Warga login: kartu Kenalan hanya menanyakan asal provinsi/lokasi.
            $conversation = $this->current($request, true);
            if ($conversation && $request->filled('provinsi')) {
                $this->chat->fillOrigin($conversation, $request->validated('provinsi'), $request->validated('lokasi'));
                $conversation->save();
            }

            return response()->json(['identitas' => $this->identity($request, $conversation)]);
        }

        $token = $this->guestToken($request) ?? (string) Str::uuid();
        $request->session()->put(self::SESSION_KEY, $token);

        $conversation = $this->chat->startGuest($token, $request->validated('nama'), $request->validated('provinsi'), $request->validated('lokasi'));
        $this->rememberGuest($request, $conversation);

        return response()->json([
            'conversation_id' => $conversation->id,
            'identitas' => $this->identity($request, $conversation),
        ], 201);
    }

    /** POST /chat/pesan — kirim pesan. */
    /**
     * POST /chat/mengetik — tanda warga sedang mengetik untuk petugas.
     *
     * Tidak membuat percakapan baru dan tidak menyimpan apa pun. Bila siaran
     * gagal (Reverb mati), diam saja: fitur ini hanya pelengkap.
     */
    public function typing(Request $request): Response
    {
        $conversation = $this->current($request, createForUser: false);

        if ($conversation && ! $conversation->isClosed()) {
            rescue(fn () => ChatTyping::dispatch($conversation->id), report: false);
        }

        return response()->noContent();
    }

    public function store(Request $request): JsonResponse
    {
        $request->merge(['body' => trim((string) $request->input('body'))]);
        $data = $request->validate(['body' => ['required', 'string', 'max:2000']]);

        $conversation = $this->current($request, createForUser: true);

        if (! $conversation || (! $request->user() && ! $conversation->guest_name)) {
            return response()->json([
                'message' => 'Isi nama Anda terlebih dahulu untuk memulai chat.',
                'code' => 'identity_required',
            ], 422);
        }

        $this->assistant->reopenIfClosed($conversation);

        $message = $this->chat->send(
            $conversation,
            $data['body'],
            $request->user() ? 'user' : 'guest',
            $request->user()?->id,
        );

        // Jalur cepat tetap sinkron (tanpa model): kode bukti rujukan, nomor
        // tiket, percakapan yang sedang dipegang petugas. Selebihnya, bila
        // AI_ASYNC aktif, jawaban TARA disiapkan di antrean `ai` dan dikirim
        // lewat Reverb/polling — warga tidak menunggu model (PRD-AI FR-AI-04).
        // Alert krisis (bencana, kejahatan, ancaman nyawa): TARA tidak menjawab
        // sendiri; percakapan langsung diteruskan ke petugas dan alert menyala.
        $crisis = app(CrisisAlert::class)->inspect($conversation, $message);
        $captured = $crisis === null ? $this->referrals->captureFromChat($conversation, $data['body']) : null;
        if ($crisis !== null) {
            $replies = $crisis;
        } elseif ($captured !== null) {
            $replies = [$captured];
        } elseif (config('services.ai.async') && $this->assistant->needsModel($conversation, $message)) {
            $conversation->forceFill(['ai_pending_at' => now()])->save();
            CitizenMessageReceived::dispatch($conversation->id, $message->id);
            $replies = [];
        } else {
            $replies = $this->assistant->respond($conversation, $message, $request->user());
        }

        $this->rememberGuest($request, $conversation);

        return response()->json([
            'ok' => true,
            'conversation_id' => $conversation->id,
            'message' => ChatService::present($message),
            'balasan' => array_map(ChatService::present(...), $replies),
            'asisten' => $this->assistantState($conversation->refresh()),
        ], 201);
    }

    /** POST /chat/petugas — warga meminta berbicara dengan petugas. */
    public function handoff(Request $request): JsonResponse
    {
        $conversation = $this->current($request, createForUser: true);

        if (! $conversation || (! $request->user() && ! $conversation->guest_name)) {
            return response()->json(['message' => 'Isi nama Anda terlebih dahulu untuk memulai chat.', 'code' => 'identity_required'], 422);
        }

        $replies = $this->assistant->handoff($conversation, 'diminta');

        return response()->json([
            'balasan' => array_map(ChatService::present(...), $replies),
            'asisten' => $this->assistantState($conversation->refresh()),
        ]);
    }

    /**
     * POST /chat/kontak — kontak WhatsApp/surel. Di luar jam layanan dipakai
     * petugas untuk menghubungi; kapan saja juga menjadi pasangan nomor
     * referensi untuk "Lanjutkan chat dari HP lain".
     */
    public function contact(Request $request): JsonResponse
    {
        $data = $request->validate([
            'kontak' => ['required', 'string', 'max:100', function (string $attribute, mixed $value, \Closure $fail): void {
                $value = trim((string) $value);
                $phone = preg_match('/^(\+?62|0)8[\d\s.-]{7,15}$/', $value) === 1;
                if (! $phone && filter_var($value, FILTER_VALIDATE_EMAIL) === false) {
                    $fail('Masukkan nomor WhatsApp (08…) atau alamat surel yang valid.');
                }
            }],
        ]);

        $conversation = $this->current($request, createForUser: false);
        if (! $conversation || (! $request->user() && ! $conversation->guest_name)) {
            return response()->json(['message' => 'Mulai chat terlebih dahulu.', 'code' => 'identity_required'], 422);
        }

        $contact = trim($data['kontak']);
        $conversation->forceFill([
            'contact' => $contact,
            'resume_contact' => $contact,
            'reference' => $conversation->reference ?? $this->chat->newReference(),
        ])->save();

        $withStaff = ! $conversation->isWithAssistant() && ! $conversation->isClosed();
        $body = match (true) {
            $withStaff && ! $this->hours->isOpen() => 'Terima kasih. Petugas akan menghubungi Anda melalui kontak tersebut pada hari kerja berikutnya.',
            $request->user() !== null => 'Kontak tersimpan. Petugas dapat menghubungi Anda melalui kontak tersebut.',
            default => 'Kontak tersimpan. Untuk melanjutkan chat ini di HP lain, pilih "Lanjutkan chat dari HP lain", lalu isi nomor referensi dan kontak ini.',
        };

        $message = $this->chat->send($conversation, $body, 'system', null, [
            'kind' => 'kontak_tersimpan',
            'referensi' => $conversation->reference,
        ]);
        if ($withStaff) {
            $this->chat->notifyStaff($conversation);
        }

        return response()->json([
            'balasan' => [ChatService::present($message)],
            'asisten' => $this->assistantState($conversation->refresh()),
        ]);
    }

    /** POST /chat/pesan/{message}/nilai — warga menilai jawaban asisten. */
    public function feedback(Request $request, ChatMessage $message): JsonResponse
    {
        $data = $request->validate(['membantu' => ['required', 'boolean']]);

        $conversation = $this->current($request, createForUser: false);
        abort_unless(
            $conversation && $message->conversation_id === $conversation->id
                && $message->sender_type === 'ai' && $message->kind() === 'jawaban',
            404,
        );

        $this->assistant->recordFeedback($message, (bool) $data['membantu']);

        return response()->json(['message' => ChatService::present($message->refresh())]);
    }

    /**
     * GET /chat — halaman Chat TARA layar penuh. Percakapan dimuat lewat
     * /chat/pesan (sama dengan widget), jadi riwayatnya satu.
     */
    public function page(): InertiaResponse
    {
        $median = Cache::remember('chat:median-respons', now()->addMinutes(10), fn () => app(ContactCenterStats::class)->overview()['tunggu_median_menit'] ?? null);

        return Inertia::render('public/chat', [
            'layanan' => [
                'ai_aktif' => Assistant::enabled(),
                'jam_label' => $this->hours->label(),
                'petugas_tersedia' => $this->hours->isOpen(),
                'tutup_pukul' => str_replace(':', '.', (string) config('services.ai.service_hours.end')),
                'median_menit' => $median !== null ? (int) round($median) : null,
            ],
            // Tombol kanal lain di chat (SP4N-LAPOR!, Hotline WA, form internal) ikut Pengaturan.
            'kanal' => PublicChannels::get(),
        ]);
    }

    /** POST /chat/lampiran — kirim foto/dokumen (jpg, png, webp, pdf; maks. 5 MB). */
    public function uploadAttachment(Request $request, ChatAttachmentService $files): JsonResponse
    {
        $data = $request->validate([
            'lampiran' => ['required', 'file', 'max:'.ChatAttachmentService::MAX_KB, 'mimes:jpg,jpeg,png,webp,pdf'],
            'body' => ['nullable', 'string', 'max:1000'],
        ], [
            'lampiran.required' => 'Pilih foto atau dokumen terlebih dahulu.',
            'lampiran.max' => 'Ukuran file maksimal 5 MB.',
            'lampiran.mimes' => 'Hanya foto (JPG, PNG, WEBP) atau PDF yang bisa dikirim.',
        ]);

        $conversation = $this->current($request, createForUser: true);
        if (! $conversation || (! $request->user() && ! $conversation->guest_name)) {
            return response()->json(['message' => 'Isi nama Anda terlebih dahulu untuk memulai chat.', 'code' => 'identity_required'], 422);
        }

        try {
            $stored = $files->store($data['lampiran'], $conversation->id);
        } catch (\InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage(), 'errors' => ['lampiran' => [$e->getMessage()]]], 422);
        }

        $this->assistant->reopenIfClosed($conversation);
        $messages = $this->chat->sendAttachment($conversation, $stored, $data['body'] ?? null, $request->user() ? 'user' : 'guest', $request->user()?->id);
        $this->rememberGuest($request, $conversation);

        return response()->json([
            'message' => ChatService::present($messages[0]),
            'balasan' => array_map(ChatService::present(...), array_slice($messages, 1)),
            'asisten' => $this->assistantState($conversation->refresh()),
        ], 201);
    }

    /** GET /chat/lampiran/{message} — lampiran di percakapan milik penanya sendiri. */
    public function showAttachment(Request $request, ChatMessage $message, ChatAttachmentService $files): BinaryFileResponse
    {
        $conversation = $this->current($request, createForUser: false);
        abort_unless($conversation && $message->conversation_id === $conversation->id, 404);

        return self::serveAttachment($message, $files);
    }

    /**
     * POST /chat/rujukan/{message}/isian — warga melengkapi data yang diminta
     * formulir portal tujuan sebelum membuka portalnya.
     */
    public function referralForm(Request $request, ChatMessage $message): JsonResponse
    {
        $conversation = $this->current($request, createForUser: false);
        $form = ChatService::referralForm($message);
        abort_unless($conversation && $message->conversation_id === $conversation->id && $form !== null, 404);

        if ($form['status'] !== 'menunggu') {
            return response()->json(['message' => 'Data di kartu ini sudah dikirim.'], 422);
        }
        $referral = Referral::query()->open()->with(['portal', 'assignee', 'ticket'])
            ->where('conversation_id', $conversation->id)->where('code', $message->meta['rujukan']['kode'] ?? '')->first();
        if ($referral === null) {
            return response()->json(['message' => 'Rujukan ini sudah ditutup. Tulis pesan di chat bila masih perlu bantuan.'], 422);
        }

        $rules = $names = [];
        foreach ($form['kolom'] as $i => $field) {
            $rules["jawaban.{$i}"] = [$field['wajib'] ? 'required' : 'nullable', 'string', 'max:1000'];
            $names["jawaban.{$i}"] = $field['label'];
        }
        $data = $request->validate(['jawaban' => ['required', 'array']] + $rules, ['required' => ':attribute wajib diisi.'], $names);

        $reply = $this->referrals->answerCard($referral, $conversation, $message, $data['jawaban'], $request->user() ? 'user' : 'guest', $request->user()?->id);

        return response()->json([
            'kartu' => ChatService::present($message->refresh()),
            'message' => ChatService::present($reply),
            'panel' => $this->chat->participantPanel($conversation->refresh()),
        ]);
    }

    /** POST /chat/kepuasan/{message} — jawaban kartu kepuasan chat (1–4). */
    public function satisfaction(Request $request, ChatMessage $message): JsonResponse
    {
        $data = $request->validate(['nilai' => ['required', 'integer', 'between:1,4']]);

        $conversation = $this->current($request, createForUser: false);
        abort_unless($conversation && $message->conversation_id === $conversation->id && $message->kind() === ChatSatisfaction::KIND, 404);

        if (! $this->chat->answerSatisfaction($conversation, $message, (int) $data['nilai'])) {
            return response()->json(['message' => 'Penilaian ini sudah Anda kirim.'], 422);
        }

        return response()->json(['message' => ChatService::present($message->refresh())]);
    }

    /** Sajikan lampiran dengan header aman (dipakai juga panel petugas). */
    public static function serveAttachment(ChatMessage $message, ChatAttachmentService $files): BinaryFileResponse
    {
        $a = $message->meta['lampiran'] ?? null;
        $full = is_array($a) && ! empty($a['path']) ? $files->absolutePath($a['path']) : null;
        abort_unless($full !== null, 404);

        $mime = (string) ($a['mime'] ?? 'application/octet-stream');
        $disposition = str_starts_with($mime, 'image/') ? 'inline' : 'attachment';

        return response()->file($full, [
            'Content-Type' => $mime,
            'Content-Disposition' => $disposition.'; filename="'.ChatAttachmentService::safeName((string) ($a['nama'] ?? 'lampiran'), pathinfo($full, PATHINFO_EXTENSION)).'"',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
            'Cache-Control' => 'private, max-age=3600',
        ]);
    }

    /** POST /chat/akhiri — penanya mengakhiri percakapan (riwayat tetap tersimpan). */
    public function end(Request $request): JsonResponse
    {
        $conversation = $this->current($request, createForUser: false);
        if (! $conversation) {
            return response()->json(['message' => 'Belum ada percakapan.'], 422);
        }

        $message = $this->chat->endByParticipant($conversation, $request->user()?->id);
        // Sesi tanpa tiket: tanya kepuasan singkat.
        $card = $message && ! $this->chat->hasSessionTicket($conversation) ? $this->chat->askSatisfaction($conversation) : null;

        return response()->json([
            'balasan' => array_map(fn ($m) => ChatService::present($m), array_values(array_filter([$message, $card]))),
            'asisten' => $this->assistantState($conversation->refresh()),
            'panel' => $this->chat->participantPanel($conversation),
        ]);
    }

    /** GET /chat/transkrip — unduh transkrip percakapan sendiri (teks). */
    public function transcript(Request $request): Response
    {
        $conversation = $this->current($request, createForUser: false);
        abort_unless($conversation !== null, 404);

        $name = 'transkrip-contact-center-'.($conversation->reference ?? $conversation->id).'.txt';

        return response($this->chat->transcript($conversation), 200, [
            'Content-Type' => 'text/plain; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$name.'"',
            'Cache-Control' => 'no-store',
        ]);
    }

    /**
     * POST /chat/lanjutkan — tamu melanjutkan percakapan di perangkat lain
     * dengan nomor referensi + nomor WhatsApp/surel yang ia tinggalkan.
     */
    public function resume(Request $request): JsonResponse
    {
        if ($request->user()) {
            return response()->json(['message' => 'Anda sudah masuk; riwayat chat mengikuti akun Anda.'], 422);
        }

        $data = $request->validate([
            'referensi' => ['required', 'string', 'max:40'],
            'kontak' => ['required', 'string', 'max:100'],
        ], [
            'referensi.required' => 'Isi nomor referensi (REF-…) yang tertera di chat sebelumnya.',
            'kontak.required' => 'Isi nomor WhatsApp atau surel yang Anda tinggalkan di chat.',
        ]);

        $reference = strtoupper(trim($data['referensi']));

        // Dua penghitung: per jaringan, dan per nomor referensi dari jaringan mana
        // pun, agar tebakan kontak lewat banyak IP tetap berhenti (uji penetrasi R4).
        $key = 'lanjut-chat:'.ClientIp::key($request);
        $refKey = 'lanjut-chat:ref:'.sha1($reference);
        foreach ([[$key, self::RESUME_ATTEMPTS], [$refKey, self::RESUME_ATTEMPTS_PER_REF]] as [$k, $max]) {
            if (RateLimiter::tooManyAttempts($k, $max)) {
                return response()->json(['message' => 'Terlalu banyak percobaan. Coba lagi dalam '.(int) ceil(RateLimiter::availableIn($k) / 60).' menit.'], 429);
            }
        }

        $conversation = ChatConversation::query()
            ->where('reference', $reference)
            ->whereNull('user_id')
            ->whereNotNull('guest_token')
            ->first();

        // Kontak untuk melanjutkan tetap berlaku walau percakapan sudah dibuka lagi.
        $stored = (string) ($conversation?->resume_contact ?? $conversation?->contact);
        if (! $conversation || ! self::sameContact($data['kontak'], $stored)) {
            RateLimiter::hit($key, 3600);
            RateLimiter::hit($refKey, 86400);

            return response()->json([
                'message' => 'Nomor referensi dan kontak tidak cocok. Periksa lagi, atau mulai chat baru dan sebutkan nomor referensi lama Anda.',
            ], 422);
        }

        RateLimiter::clear($key);
        RateLimiter::clear($refKey);
        $request->session()->put(self::SESSION_KEY, $conversation->guest_token);
        $request->session()->regenerate();
        $this->rememberGuest($request, $conversation);

        return response()->json(['ok' => true, 'conversation_id' => $conversation->id]);
    }

    /** Token tamu dari sesi, atau dari cookie 30 hari bila sesi sudah habis. */
    private function guestToken(Request $request): ?string
    {
        $token = $request->session()->get(self::SESSION_KEY);
        if ($token) {
            return $token;
        }

        $cookie = $request->cookie(self::COOKIE);
        if (is_string($cookie) && Str::isUuid($cookie)) {
            $request->session()->put(self::SESSION_KEY, $cookie);

            return $cookie;
        }

        return null;
    }

    /** Perpanjang cookie tamu 30 hari setiap kali percakapannya dipakai. */
    private function rememberGuest(Request $request, ?ChatConversation $conversation): void
    {
        if ($request->user() || ! $conversation?->guest_token) {
            return;
        }

        Cookie::queue(cookie(self::COOKIE, $conversation->guest_token, self::COOKIE_MINUTES, httpOnly: true, sameSite: 'lax'));
    }

    /** Bandingkan kontak tanpa memedulikan format (08…/62…/+62, huruf besar surel). */
    private static function sameContact(string $given, string $stored): bool
    {
        $norm = function (string $v): string {
            $v = trim(mb_strtolower($v));
            if (str_contains($v, '@')) {
                return $v;
            }
            $d = preg_replace('/\D/', '', $v);

            return str_starts_with($d, '62') ? '0'.substr($d, 2) : $d;
        };

        $a = $norm($given);

        return $a !== '' && $stored !== '' && hash_equals($norm($stored), $a);
    }

    /** @return array<string, mixed> */
    private function assistantState(?ChatConversation $conversation): array
    {
        return [
            'aktif' => Assistant::enabled(),
            'mode' => $conversation === null ? ChatService::initialHandler() : $conversation->handled_by,
            'jam_layanan' => $this->hours->label(),
            'petugas_tersedia' => $this->hours->isOpen(),
            'referensi' => $conversation?->reference,
            // TARA sedang menyiapkan jawaban di antrean `ai`.
            'mengetik' => $conversation?->ai_pending_at !== null,
            'butuh_kontak' => $this->needsContact($conversation),
        ];
    }

    /**
     * Di luar jam layanan, percakapan yang menunggu petugas dan belum punya
     * kontak meminta kontak: setelah diteruskan TARA, atau (AI mati / dipegang
     * petugas sejak awal) setelah penanya menulis pesan.
     */
    private function needsContact(?ChatConversation $conversation): bool
    {
        if ($conversation === null || $conversation->isWithAssistant() || $conversation->isClosed()
            || $conversation->contact !== null || $this->hours->isOpen()) {
            return false;
        }

        return $conversation->handoff_at !== null
            || $conversation->messages()->getQuery()->whereIn('sender_type', ['user', 'guest'])->exists();
    }

    private function current(Request $request, bool $createForUser): ?ChatConversation
    {
        $token = $this->guestToken($request);

        if ($user = $request->user()) {
            if ($token) {
                $this->chat->adoptGuestConversation($token, $user->id);
                $request->session()->forget(self::SESSION_KEY);
                Cookie::queue(Cookie::forget(self::COOKIE));
            }

            return $createForUser
                ? $this->chat->forUser($user->id)
                : ChatConversation::query()->where('user_id', $user->id)->first();
        }

        return $this->chat->forGuest($token);
    }

    /** @return array{nama: string, tipe: string, provinsi: ?string, lokasi: ?string}|null */
    private function identity(Request $request, ?ChatConversation $conversation): ?array
    {
        $origin = ['provinsi' => $conversation?->province, 'lokasi' => $conversation?->location];

        if ($user = $request->user()) {
            return ['nama' => $user->name, 'tipe' => 'warga', ...$origin];
        }

        return $conversation?->guest_name
            ? ['nama' => $conversation->guest_name, 'tipe' => 'tamu', ...$origin]
            : null;
    }
}
