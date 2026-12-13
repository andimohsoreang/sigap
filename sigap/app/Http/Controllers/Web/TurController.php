<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\TurProgres;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Tur interaktif (SPEC-TUR §5): simpan progres pengguna yang masuk dan
 * laporan pemakaian untuk Super Admin. Isi tur sepenuhnya di frontend.
 */
class TurController extends Controller
{
    /** Simpan progres satu tur (dipanggil di latar oleh mesin tur, tanpa kunjungan Inertia). */
    public function simpan(Request $request, string $kode): JsonResponse
    {
        $data = $request->validate([
            'versi' => ['required', 'integer', 'min:1', 'max:65535'],
            'status' => ['required', Rule::in(TurProgres::STATUS)],
            'langkah' => ['required', 'integer', 'min:0', 'max:200'],
        ]);

        TurProgres::query()->updateOrCreate(
            ['user_id' => $request->user()->id, 'kode' => $kode],
            $data,
        );

        return response()->json(['ok' => true]);
    }

    /**
     * Pemakaian panduan per tur: jumlah selesai, dilewati, berjalan, dan langkah
     * tempat orang paling sering berhenti. Hanya angka gabungan, tanpa identitas.
     */
    public function laporan(): JsonResponse
    {
        return response()->json(['tur' => TurProgres::pemakaian()]);
    }
}
