<?php

namespace App\Http\Controllers\Web\Admin;

use App\Http\Controllers\Controller;
use App\Models\LatihanHasil;
use App\Models\TurProgres;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Halaman Tour (khusus Super Admin): roadmap latihan per peran, use case per
 * fitur dari skenario berhasil sampai gagal, dan pemakaian tur. Isi roadmap dan
 * use case ada di frontend (resources/js/tur/latihan); server menyimpan hasil
 * uji tiap skenario dan angka pemakaian tur.
 */
class TourController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('admin/tour', [
            'hasil' => (object) LatihanHasil::peta(),
            'pemakaian' => TurProgres::pemakaian(),
        ]);
    }

    /** Tandai satu skenario lulus atau gagal; `hasil` kosong menghapus tandanya. */
    public function simpanHasil(Request $request, string $kode): RedirectResponse
    {
        $data = $request->validate([
            'hasil' => ['nullable', Rule::in(LatihanHasil::HASIL)],
            'catatan' => ['nullable', 'string', 'max:500'],
        ], [
            'catatan.max' => 'Catatan paling banyak 500 karakter.',
        ]);

        if (($data['hasil'] ?? null) === null) {
            LatihanHasil::query()->where('kode', $kode)->delete();

            return back();
        }

        LatihanHasil::query()->updateOrCreate(['kode' => $kode], [
            'hasil' => $data['hasil'],
            'catatan' => filled($data['catatan'] ?? null) ? trim((string) $data['catatan']) : null,
            'user_id' => $request->user()->id,
            'nama_penguji' => $request->user()->name,
        ]);

        return back();
    }
}
