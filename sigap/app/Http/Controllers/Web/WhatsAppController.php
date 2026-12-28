<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\ChatConversation;
use App\Modules\Access\Feature;
use App\Modules\Access\Level;
use App\Modules\ContactCenter\ReporterRegistration;
use App\Modules\WhatsApp\WhatsAppExport;
use App\Modules\WhatsApp\WhatsAppImporter;
use App\Modules\WhatsApp\WhatsAppNumber;
use App\Services\AuditService;
use App\Services\TicketConversationService;
use App\Support\WhatsAppSettings;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;

/**
 * Kanal WhatsApp manual: satu nomor WhatsApp Contact Center dibuka di
 * perangkat tertaut petugas dan unit. Sistem tidak mengirim pesan otomatis;
 * chat dicatat lewat impor berkas "Ekspor chat" dari WhatsApp.
 */
class WhatsAppController extends Controller
{
    public function __construct(
        private readonly WhatsAppImporter $importer,
        private readonly ReporterRegistration $registration,
        private readonly AuditService $audit,
    ) {}

    /** POST /admin/chat/whatsapp — catat percakapan WhatsApp baru dari warga. */
    public function store(Request $request): RedirectResponse
    {
        $this->requireFeature(Feature::PesanMasuk, Level::Kelola);
        // Kanal WhatsApp manual dinonaktifkan selama nomor Contact Center belum diatur.
        abort_if(WhatsAppSettings::number() === null, 403, 'Kanal WhatsApp belum diaktifkan. Atur nomor WhatsApp Contact Center di Pengaturan.');

        $data = $request->validate([
            'nama' => ['required', 'string', 'max:120'],
            'nomor' => ['required', 'string', 'max:30'],
        ], [], ['nomor' => 'nomor WhatsApp']);

        $number = WhatsAppNumber::normalize($data['nomor']);
        if ($number === null) {
            throw ValidationException::withMessages(['nomor' => 'Nomor WhatsApp tidak valid. Contoh: 0812 3456 7890.']);
        }
        $hash = WhatsAppNumber::hash($number);

        // Nomor yang masih punya percakapan WhatsApp terbuka: lanjutkan percakapan itu.
        $open = ChatConversation::query()
            ->where('channel', ChatConversation::CHANNEL_WHATSAPP)
            ->where('wa_hash', $hash)
            ->whereNull('closed_at')
            ->latest('id')
            ->first();
        if ($open !== null) {
            return redirect()->route('admin.chat', ['conversation' => $open->id])
                ->with('success', "Nomor ini sudah punya percakapan WhatsApp terbuka ({$open->kode}).");
        }

        $user = $request->user();
        $conversation = ChatConversation::query()->create([
            'guest_name' => trim($data['nama']),
            'guest_token' => null,
            'subject' => 'Pengaduan lewat WhatsApp',
            'handled_by' => ChatConversation::HANDLED_STAFF,
            'handoff_at' => now(),
            'handoff_reason' => 'whatsapp',
            'assigned_to' => $user->id,
            'last_message_at' => now(),
        ]);
        $conversation->forceFill([
            'channel' => ChatConversation::CHANNEL_WHATSAPP,
            'wa_number' => $number,
            'wa_hash' => $hash,
        ])->save();

        $this->audit->safe('chat.whatsapp_created', $conversation, "Percakapan WhatsApp {$conversation->kode} dicatat {$user->name} (".WhatsAppNumber::mask($number).').');

        return redirect()->route('admin.chat', ['conversation' => $conversation->id])
            ->with('success', "Percakapan WhatsApp {$conversation->kode} dicatat. Impor chat dari HP setelah membalas warga.");
    }

    /** POST /admin/chat/{conversation}/whatsapp/pratinjau — baca berkas ekspor tanpa menyimpan. */
    public function preview(Request $request, ChatConversation $conversation): JsonResponse
    {
        $this->authorizeHandler($request, $conversation);

        return response()->json($this->importer->preview($conversation, $this->export($request)));
    }

    /** POST /admin/chat/{conversation}/whatsapp/tukar — betulkan warga di impor terakhir. */
    public function correctImport(Request $request, ChatConversation $conversation): RedirectResponse
    {
        $this->authorizeHandler($request, $conversation);
        $data = $request->validate(['warga' => ['required', 'string', 'max:80']]);

        $this->importer->correctLastImport($conversation, $data['warga'], $request->user());

        return back()->with('success', "Impor terakhir dibetulkan: pesan dari {$data['warga']} kini dicatat sebagai warga. Ringkasan asisten diperbarui sebentar lagi.");
    }

    /** POST /admin/chat/{conversation}/whatsapp/impor — simpan pesan baru dari ekspor chat. */
    public function import(Request $request, ChatConversation $conversation): RedirectResponse
    {
        $this->authorizeHandler($request, $conversation);
        $request->validate(['warga' => ['nullable', 'string', 'max:80']]);

        $export = $this->export($request);
        $result = $this->importer->import($conversation, $export, (string) $request->input('warga', ''), $request->user(), $request->file('berkas')?->getClientOriginalName());

        $media = $result['lampiran'] > 0 ? " {$result['lampiran']} foto/dokumen disimpan." : '';

        return back()->with('success', $result['ditambahkan'] > 0
            ? "{$result['ditambahkan']} pesan baru diimpor".($result['dilewati'] > 0 ? ", {$result['dilewati']} sudah ada sebelumnya" : '').'.'.$media.' Ringkasan asisten diperbarui sebentar lagi.'
            : ($result['lampiran_dilengkapi'] > 0
                ? "Tidak ada pesan baru. {$result['lampiran_dilengkapi']} pesan lama dilengkapi foto/dokumennya."
                : 'Tidak ada pesan baru. Semua pesan di berkas ini sudah pernah diimpor.'));
    }

    /** POST /admin/chat/{conversation}/pendaftaran — link pendaftaran pelapor sekali pakai. */
    public function registrationLink(Request $request, ChatConversation $conversation): JsonResponse
    {
        $this->authorizeHandler($request, $conversation);

        return response()->json($this->registration->createLink($conversation, $request->user()));
    }

    /** DELETE /admin/chat/{conversation}/pendaftaran */
    public function cancelRegistration(Request $request, ChatConversation $conversation): RedirectResponse
    {
        $this->authorizeHandler($request, $conversation);
        $this->registration->cancel($conversation, $request->user());

        return back()->with('success', 'Link pendaftaran dibatalkan.');
    }

    /** POST /admin/chat/{conversation}/pendaftaran/verifikasi — cocokkan kode dari WhatsApp warga. */
    public function verify(Request $request, ChatConversation $conversation): RedirectResponse
    {
        $this->authorizeHandler($request, $conversation);
        $data = $request->validate(['kode' => ['required', 'string', 'max:40']]);

        $key = 'wa-verifikasi:'.$conversation->id;
        if (RateLimiter::tooManyAttempts($key, 8)) {
            throw ValidationException::withMessages(['kode' => 'Terlalu banyak percobaan. Coba lagi dalam beberapa menit.']);
        }
        if (! $this->registration->verify($conversation, $data['kode'], $request->user())) {
            RateLimiter::hit($key, 600);
            throw ValidationException::withMessages(['kode' => 'Kode tidak cocok. Salin 4 karakter terakhir dari pesan konfirmasi warga.']);
        }
        RateLimiter::clear($key);

        return back()->with('success', 'Nomor WhatsApp terverifikasi.');
    }

    private function export(Request $request): WhatsAppExport
    {
        $request->validate([
            'berkas' => ['required', 'file', 'max:51200', 'mimes:txt,zip', 'mimetypes:text/plain,application/zip,application/x-zip-compressed,application/octet-stream'],
        ], ['berkas.mimes' => 'Pilih berkas .txt atau .zip hasil "Ekspor chat" WhatsApp.'], ['berkas' => 'berkas chat']);

        return WhatsAppExport::fromUpload($request->file('berkas'));
    }

    private function authorizeHandler(Request $request, ChatConversation $conversation): void
    {
        abort_unless(TicketConversationService::mayHandle($request->user(), $conversation), 403, 'Anda tidak menangani percakapan ini.');
        abort_unless($conversation->isWhatsApp(), 404);
    }
}
