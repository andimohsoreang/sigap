<?php

namespace App\Http\Middleware;

use App\Models\ChatConversation;
use App\Models\Referral;
use App\Models\TurProgres;
use App\Modules\Access\Feature;
use App\Modules\Access\FeatureAccess;
use App\Modules\Assistant\CrisisAlert;
use App\Modules\Wbs\WbsService;
use App\Services\Notifications\AdminNotifications;
use App\Services\Notifications\WebPush;
use App\Support\WhatsAppSettings;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /** Jumlah antrean "Menunggu petugas" yang ditampilkan di sidebar. */
    public const WAITING_SHOWN = 5;

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();

        return array_merge(parent::share($request), [
            'name' => config('app.name'),
            'app' => [
                'brand' => 'Contact Center',
                'tagline' => 'Inisiatif Gerak Aksi, Penyelesaian Tuntas',
                'ministry' => 'Kementerian Transmigrasi Republik Indonesia',
            ],
            'auth' => [
                'user' => $user ? [
                    'id' => $user->id,
                    'name' => $user->name,
                    'username' => $user->username,
                    'role' => $user->role?->value,
                    'is_admin' => $user->isAdmin(),
                    // Status petugas layanan: Sedang Melayani / Istirahat.
                    'melayani' => $user->isAdmin() ? (bool) $user->is_serving : null,
                    // Hak akses fitur panel (fitur => lihat|kelola) untuk menu & tombol.
                    'fitur' => $user->isAdmin() ? (object) FeatureAccess::grants($user) : null,
                    // Cakupan tiket (semua|unit) & unit kerja: label peran, penanda
                    // "Nasional", dan peringatan akun unit tanpa unit kerja.
                    'cakupan_tiket' => $user->isAdmin() ? FeatureAccess::ticketScope($user) : null,
                    'unit' => $user->isAdmin() && $user->workUnit ? $user->workUnit->displayName() : null,
                ] : null,
            ],
            // Badge merah "Kotak Masuk" di sidebar admin (diperbarui live via Reverb).
            // Kunci publik Web Push; null bila belum dikonfigurasi di server.
            'push_vapid' => fn () => $user?->isAdmin() ? WebPush::publicKey() : null,
            'chat_unread' => fn () => $user?->canFeature(Feature::PesanMasuk) ? ChatConversation::unreadForAdmins($user) : null,
            // Daftar "Menunggu petugas" di sidebar admin (paling lama menunggu dulu).
            // Satu baris lebih dari yang ditampilkan: tanda "5+" saat antrean lebih panjang.
            // Akun unit tidak memegang antrean chat baru: antrean milik petugas layanan.
            'chat_waiting' => fn () => $user?->canFeature(Feature::PesanMasuk) ? (FeatureAccess::ticketUnitIds($user) === null ? ChatConversation::waitingForStaff(self::WAITING_SHOWN + 1) : []) : null,
            // Alert krisis yang belum ditangani (banner merah di panel petugas layanan).
            'krisis' => fn () => $user?->isAdmin() ? CrisisAlert::open($user) : [],
            // Riwayat lonceng notifikasi (tersimpan, bertahan saat pindah halaman).
            'notifikasi' => fn () => $user?->isAdmin() ? AdminNotifications::summary($user) : null,
            // Rujukan milik admin ini yang perlu tindakan (badge menu Rujukan).
            'rujukan_perlu' => fn () => $user?->canFeature(Feature::Rujukan) ? Referral::query()->needsAction()->where('assigned_to', $user->id)->count() : null,
            // Laporan WBS yang perlu perhatian (baru, atau ada pesan pelapor yang belum
            // dibuka). Hanya untuk pemegang fitur `wbs`; null untuk semua yang lain.
            'wbs_baru' => fn () => $user?->canFeature(Feature::Wbs) ? WbsService::perluPerhatian() : null,
            // Progres tur interaktif (kode => status, versi, langkah); null untuk tamu,
            // yang menyimpannya di peramban. Objek agar peta kosong tetap {} di JSON.
            'tur' => fn () => $user ? (object) TurProgres::petaUntuk($user) : null,
            // reCAPTCHA v3 (SEC-10): hanya site key publik; kosong = lewati (lokal).
            'recaptcha' => [
                'site_key' => config('services.recaptcha.site_key') ?: null,
            ],
            // Asisten AI contact center: beranda menampilkan kotak tanya bila aktif.
            'assistant' => [
                'enabled' => (bool) config('services.ai.enabled'),
                'service_hours' => (string) config('services.ai.service_hours.label'),
            ],
            // Nomor WhatsApp Contact Center (null = tombol WhatsApp disembunyikan).
            'whatsapp' => fn () => ($number = WhatsAppSettings::number()) ? [
                'nomor' => $number,
                'url' => WhatsAppSettings::link('Halo Contact Center Kementerian Transmigrasi, saya ingin bertanya/mengadu.'),
            ] : null,
            'flash' => [
                'status' => fn () => $request->session()->get('status'),
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
            ],
        ]);
    }
}
