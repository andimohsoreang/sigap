<?php

namespace App\Providers;

use App\Models\Ticket;
use App\Models\User;
use App\Policies\TicketPolicy;
use App\Policies\UserPolicy;
use App\Support\ClientIp;
use App\Support\Live;
use App\Support\Nik;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Mail\Markdown;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void {}

    public function boot(): void
    {
        // Teks dari warga (nama, kutipan aduan) di surel Markdown ditampilkan
        // apa adanya: `[teks](tautan)` tidak boleh berubah jadi tautan aktif
        // di surel resmi (celah phishing, laporan uji penetrasi S3).
        Markdown::withSecuredEncoding();

        // Uji email: alihkan semua surel ke satu kotak masuk (bukan produksi).
        if (! $this->app->isProduction() && filled($to = config('mail.always_to'))) {
            Mail::alwaysTo($to);
        }

        // D-01: produksi wajib punya NIK_HASH_KEY — gagal jelas saat boot
        // (request web/API), bukan diam-diam memakai APP_KEY. Perintah artisan
        // tetap jalan agar `config:cache`/`key:generate` dapat dipakai.
        if (! $this->app->runningInConsole()) {
            Nik::assertKeyConfigured();
        }

        Gate::policy(Ticket::class, TicketPolicy::class);
        Gate::policy(User::class, UserPolicy::class);

        Live::watch();

        // Rate limiter (PRD SEC-05). Semua kunci memakai ClientIp::key($request) (IPv6 per blok /64), dari $request->ip() yang
        // berisi IP klien asli karena nginx menulis ulang REMOTE_ADDR dari
        // CF-Connecting-IP (lihat DEPLOY.md §nginx) & TrustProxies hanya
        // mempercayai proxy di config('trustedproxy.proxies').

        // 'login' (web /masuk & API /auth/login): 5x/menit per identifier+IP
        // (menahan tebak sandi satu akun) dan 20x/menit per IP (menahan
        // credential stuffing lintas akun dari satu sumber), plus 30x/jam per
        // identifier dari IP mana pun (tebak sandi terdistribusi).
        RateLimiter::for('login', function (Request $request) {
            $identifier = mb_strtolower(trim((string) $request->input('identifier')));

            return [
                Limit::perMinute(5)->by('login:id:'.sha1($identifier).'|'.ClientIp::key($request)),
                Limit::perMinute(20)->by('login:ip:'.ClientIp::key($request)),
                // Per akun lintas IP: rem terakhir untuk tebak sandi terdistribusi.
                // Sengaja longgar (bukan 30/jam): batas ketat per akun membuat
                // siapa pun bisa mengunci admin asli selama sejam hanya dengan
                // 30 tebakan salah. Sandi admin wajib kuat, jadi 100/jam aman.
                Limit::perHour(100)->by('login:id:'.sha1($identifier)),
            ];
        });

        // Live chat punya limiter sendiri (tidak berbagi kuota dengan pengaduan).
        // Kunci per sesi + per IP: satu pengguna tidak menghabiskan kuota NAT kantor.
        $chatKey = fn (Request $request) => $request->user()?->id ?? $request->session()->getId();
        RateLimiter::for('chat', fn (Request $request) => [
            Limit::perMinute(20)->by('chat:s:'.$chatKey($request)),
            Limit::perMinute(60)->by('chat:ip:'.ClientIp::key($request)),
        ]);
        // Tanda "sedang mengetik": klien mengirim paling cepat tiap 3 detik.
        RateLimiter::for('chat-ketik', fn (Request $request) => [
            Limit::perMinute(30)->by('chat-ketik:s:'.$chatKey($request)),
            Limit::perMinute(240)->by('chat-ketik:ip:'.ClientIp::key($request)),
        ]);
        RateLimiter::for('chat-mulai', fn (Request $request) => Limit::perMinutes(10, 5)->by('chat-mulai:'.ClientIp::key($request)));
        RateLimiter::for('chat-baca', fn (Request $request) => [
            Limit::perMinute(60)->by('chat-baca:s:'.$chatKey($request)),
            Limit::perMinute(480)->by('chat-baca:ip:'.ClientIp::key($request)),
        ]);

        // 'pengaduan' membatasi spam tiket publik & survei (per IP asli).
        RateLimiter::for('pengaduan', fn (Request $request) => Limit::perMinutes(10, 10)->by('pengaduan:'.ClientIp::key($request)));

        // 'akun' membatasi daftar akun, lupa sandi & kirim ulang verifikasi
        // (anti-spam surel dan tebak NIK/surel terdaftar).
        // 'chat-lampiran': unggah foto/dokumen di chat (maks. 5 MB per file).
        RateLimiter::for('chat-lampiran', fn (Request $request) => [
            Limit::perMinute(6)->by('chat-lampiran:m:'.ClientIp::key($request)),
            Limit::perHour(30)->by('chat-lampiran:h:'.ClientIp::key($request)),
        ]);

        RateLimiter::for('akun', fn (Request $request) => [
            Limit::perMinutes(10, 5)->by('akun:'.$request->path().'|'.ClientIp::key($request)),
            Limit::perHour(30)->by('akun:ip:'.ClientIp::key($request)),
        ]);

        // 'lookup' membatasi pencarian nomor tiket publik (anti-enumerasi):
        // GET /lacak/{no}, GET /api/v1/tiket/{no}, dan rute survei.
        RateLimiter::for('lookup', fn (Request $request) => Limit::perMinute(30)->by('lookup:'.ClientIp::key($request)));

        // 'health' untuk /api/v1/health (monitor uptime cukup beberapa kali/menit).
        RateLimiter::for('health', fn (Request $request) => Limit::perMinute(60)->by('health:'.ClientIp::key($request)));
    }
}
