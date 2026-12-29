<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Permintaan fetch() yang meminta JSON (polling chat, saran tiket, dan
 * sejenisnya) diperlakukan sebagai AJAX. Tanpa ini Laravel mencatat alamat
 * JSON itu sebagai "halaman sebelumnya", sehingga formulir yang gagal
 * validasi dikembalikan ke alamat JSON dan Inertia menampilkan galat.
 */
class JsonRequestsAreAjax
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->headers->has('X-Requested-With')
            && ! $request->headers->has('X-Inertia')
            && $request->wantsJson()) {
            $request->headers->set('X-Requested-With', 'XMLHttpRequest');
        }

        return $next($request);
    }
}
