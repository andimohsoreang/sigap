<?php

use App\Http\Middleware\AuthenticateSession;
use App\Http\Middleware\EnsureFormulirPengaduanOpen;
use App\Http\Middleware\EnsurePortalVerified;
use App\Http\Middleware\EnsureRole;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\JsonRequestsAreAjax;
use App\Http\Middleware\RedirectLegacyHost;
use App\Http\Middleware\SecurityHeaders;
use App\Models\ActivityLog;
use App\Models\AiCall;
use App\Models\ChatConversation;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        channels: __DIR__.'/../routes/channels.php',
        health: '/up',
    )
    ->withSchedule(function (Schedule $schedule) {
        // Jam jadwal mengikuti WIB, bukan APP_TIMEZONE (di server bernilai UTC):
        // "Senin dini hari" dan "jam kerja" harus berarti waktu Jakarta.
        $wib = 'Asia/Jakarta';

        // TECH-SPEC §11.2: scheduler untuk sinkron kanal (stub) & EWS.
        $schedule->command('sigap:sync-channels')->dailyAt('06:00')->timezone($wib)->withoutOverlapping();
        // Rapat 16 Des 2026: SLA dicek tiap jam pada hari kerja (lewat tenggat + mendekati tenggat).
        $schedule->command('sigap:ews-check')->timezone($wib)->weekdays()->hourly()->between('7:00', '18:00')->withoutOverlapping();
        $schedule->command('sigap:pengingat-survei')->dailyAt('09:00')->timezone($wib)->withoutOverlapping();
        // Tiket Ditunda yang lewat perkiraan tanggal dilanjutkan: petugas diingatkan sekali.
        $schedule->command('cc:tunda-jatuh-tempo')->weekdays()->dailyAt('08:00')->timezone($wib)->withoutOverlapping();
        $schedule->command('sigap:pantau-rujukan')->timezone($wib)->weekdays()->hourly()->between('8:00', '17:00')->withoutOverlapping();
        // Warga belum membalas petugas melewati batas menit di Pengaturan (bawaan 15).
        $schedule->command('cc:warga-belum-membalas')->everyMinute()->withoutOverlapping();
        // Pembagian otomatis yang belum dibalas melewati batas menit: pindah ke petugas lain.
        $schedule->command('cc:ambil-kembali')->everyMinute()->withoutOverlapping();
        // Rapat 16 Des 2026: disposisi yang belum diterima unit dieskalasi (cek jam layanan di dalam).
        $schedule->command('cc:eskalasi-disposisi')->everyFifteenMinutes()->withoutOverlapping();
        $schedule->command('sigap:cek-portal')->hourly()->timezone($wib)->withoutOverlapping();
        // Artikel terbit yang lewat tanggal tinjau ulang: penulis diingatkan sekali per tanggal.
        $schedule->command('sigap:pengingat-tinjau-pengetahuan')->weekdays()->dailyAt('08:00')->timezone($wib)->withoutOverlapping();
        // Jawaban TARA macet di antrean `ai` → serah ke petugas (PRD-AI §13). Tiap 15 dtk
        // (schedule:work) agar warga diserahkan 90–105 dtk setelah pesan, bukan hingga 150 dtk.
        $schedule->command('sigap:ai-macet')->everyFifteenSeconds()->withoutOverlapping();
        // Kutipan Sumber Resmi mengikuti isi terbaru situs Kementerian.
        $schedule->command('sigap:sinkron-sumber')->weeklyOn(1, '02:00')->timezone($wib)->withoutOverlapping();
        // Uji kualitas TARA mingguan dengan model sungguhan; ringkasan ke Super Admin dan
        // riwayat Kesehatan AI (PRD-AI FR-AI-07/08). Di latar belakang agar sigap:ai-macet
        // (tiap 15 dtk) tidak tertahan ±2 menit. Tidak berjalan tanpa model sungguhan.
        $schedule->command('sigap:uji-asisten --min-pencarian=95 --min-klasifikasi=85 --maks-tanpa-sumber=0 --maks-p95=12 --simpan --laporkan')
            ->weeklyOn(1, '03:00')->timezone($wib)
            ->when(fn () => config('services.ai.enabled') && config('services.ai.driver') !== 'fake')
            ->runInBackground()->withoutOverlapping();

        // Retensi data (D-01): hapus percakapan tamu kedaluwarsa & log audit lama.
        $schedule->command('model:prune', [
            '--model' => [ChatConversation::class, ActivityLog::class, AiCall::class],
        ])->dailyAt('02:00')->timezone($wib)->withoutOverlapping();
    })
    ->withMiddleware(function (Middleware $middleware) {
        // Sanctum stateful: agar /api/v1 dapat memakai sesi cookie dari SPA
        // (PRD D1) sekaligus Bearer token untuk klien eksternal.
        $middleware->statefulApi();

        // N-03: Proxy tepercaya. Daftar IP/CIDR dibaca saat request dari
        // config('trustedproxy.proxies') (env TRUSTED_PROXIES, dipisah koma;
        // kosong = tidak ada proxy dipercaya; '*' sengaja ditolak) sehingga
        // tetap bekerja ketika `php artisan config:cache` aktif. Di produksi
        // nginx sudah menulis ulang REMOTE_ADDR dari CF-Connecting-IP
        // (real_ip), jadi cukup TRUSTED_PROXIES=127.0.0.1.
        $middleware->trustProxies(headers: Request::HEADER_X_FORWARDED_FOR
            | Request::HEADER_X_FORWARDED_HOST
            | Request::HEADER_X_FORWARDED_PORT
            | Request::HEADER_X_FORWARDED_PROTO);

        // fetch() yang meminta JSON tidak boleh tercatat sebagai halaman sebelumnya.
        $middleware->web(prepend: [JsonRequestsAreAjax::class]);

        $middleware->web(append: [
            // Sesi lain otomatis tidak sah ketika kata sandi diganti.
            AuthenticateSession::class,
            HandleInertiaRequests::class,
            AddLinkHeadersForPreloadedAssets::class,
        ]);

        // Domain lama (LEGACY_HOSTS) dialihkan ke APP_URL sebelum apa pun diproses.
        $middleware->prepend(RedirectLegacyHost::class);

        // Header keamanan (SEC-03) untuk SEMUA respons: web maupun API.
        $middleware->append(SecurityHeaders::class);

        // Tamu yang mengakses halaman terproteksi diarahkan ke /masuk.
        $middleware->redirectGuestsTo(fn () => route('masuk'));
        $middleware->redirectUsersTo(fn () => route('home'));

        $middleware->alias([
            'role' => EnsureRole::class,
            'portal.verified' => EnsurePortalVerified::class,
            'formulir.pengaduan' => EnsureFormulirPengaduanOpen::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        // API selalu menerima galat JSON (bukan halaman HTML).
        $exceptions->shouldRenderJsonWhen(fn (Request $r) => $r->is('api/*') || $r->expectsJson());

        // Rate limit pada form Inertia (mis. /masuk): kembalikan pesan validasi
        // alih-alih modal HTML 429. Permintaan non-Inertia/API tetap 429.
        $exceptions->render(function (ThrottleRequestsException $e, Request $request) {
            if (! $request->header('X-Inertia') || $request->isMethod('GET')) {
                return null;
            }

            $seconds = (int) ($e->getHeaders()['Retry-After'] ?? 60);
            $field = $request->has('identifier') ? 'identifier' : 'throttle';

            return back(303)
                ->withHeaders($e->getHeaders())
                ->withErrors([$field => "Terlalu banyak percobaan. Silakan coba lagi dalam {$seconds} detik."])
                ->withInput($request->except(['password', 'password_confirmation', 'attachment', 'recaptcha_token']));
        });
    })->create();
