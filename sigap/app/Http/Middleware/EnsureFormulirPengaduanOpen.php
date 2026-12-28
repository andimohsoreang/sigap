<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Formulir Pengaduan masyarakat (/pengaduan/baru) dapat ditutup: selama
 * ditutup, pengaduan masyarakat disampaikan lewat Chat TARA. Saklarnya
 * `contact_center.formulir_pengaduan` (env FORMULIR_PENGADUAN_AKTIF).
 */
class EnsureFormulirPengaduanOpen
{
    public const PESAN = 'Pengaduan masyarakat sekarang disampaikan lewat Chat TARA. Ceritakan keluhan Anda di sini, petugas layanan akan membantu.';

    public function handle(Request $request, Closure $next): Response
    {
        if (config('contact_center.formulir_pengaduan')) {
            return $next($request);
        }

        return $request->expectsJson()
            ? response()->json(['message' => self::PESAN, 'code' => 'formulir_ditutup'], 410)
            : redirect('/chat')->with('status', self::PESAN);
    }
}
