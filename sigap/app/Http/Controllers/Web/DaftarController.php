<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Http\Requests\RegisterWargaRequest;
use App\Services\AccountService;
use Illuminate\Http\RedirectResponse;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Pendaftaran mandiri akun warga. Setelah daftar warga langsung masuk dan
 * diarahkan ke halaman verifikasi surel; Portal Warga terbuka setelah
 * tautan di surel diklik.
 */
class DaftarController extends Controller
{
    public function __construct(private readonly AccountService $accounts) {}

    public function create(): Response
    {
        return Inertia::render('public/daftar');
    }

    public function store(RegisterWargaRequest $request): RedirectResponse
    {
        $this->accounts->registerWarga($request->validated());
        $request->session()->regenerate();

        // Langsung masuk; kembali ke halaman asal (mis. formulir WBS) bila ada,
        // selain itu ke Portal Warga. Verifikasi surel diminta lewat ajakan di portal.
        return redirect()->intended(route('warga.portal', absolute: false))->with('success', 'Akun Anda sudah dibuat dan Anda sudah masuk. Buka tautan verifikasi yang kami kirim ke surel Anda.');
    }
}
