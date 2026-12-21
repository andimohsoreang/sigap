<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\QuickReply;
use App\Modules\Access\Feature;
use App\Modules\Access\Level;
use App\Services\AuditService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Balasan cepat di Pesan Masuk. Daftarnya dipakai bersama, jadi hanya admin
 * dengan akses Kelola Pesan Masuk yang dapat mengubahnya.
 */
class QuickReplyController extends Controller
{
    public function __construct(private readonly AuditService $audit) {}

    public function store(Request $request): RedirectResponse
    {
        $this->requireFeature(Feature::PesanMasuk, Level::Kelola);
        $data = $this->validated($request);
        if (QuickReply::query()->count() >= QuickReply::MAX) {
            throw ValidationException::withMessages(['label' => 'Paling banyak '.QuickReply::MAX.' balasan cepat. Hapus yang jarang dipakai dulu.']);
        }

        $reply = QuickReply::query()->create($data + [
            'sort_order' => (int) QuickReply::query()->max('sort_order') + 1,
            'updated_by' => $request->user()->id,
        ]);
        $this->audit->safe('balasan_cepat.dibuat', $reply, "Balasan cepat \"{$reply->label}\" ditambahkan.");

        return back()->with('success', 'Balasan cepat ditambahkan.');
    }

    public function update(Request $request, QuickReply $quickReply): RedirectResponse
    {
        $this->requireFeature(Feature::PesanMasuk, Level::Kelola);
        $quickReply->update($this->validated($request) + ['updated_by' => $request->user()->id]);
        $this->audit->safe('balasan_cepat.diubah', $quickReply, "Balasan cepat \"{$quickReply->label}\" diubah.");

        return back()->with('success', 'Balasan cepat disimpan.');
    }

    public function destroy(QuickReply $quickReply): RedirectResponse
    {
        $this->requireFeature(Feature::PesanMasuk, Level::Kelola);
        $label = $quickReply->label;
        $quickReply->delete();
        $this->audit->safe('balasan_cepat.dihapus', null, "Balasan cepat \"{$label}\" dihapus.");

        return back()->with('success', 'Balasan cepat dihapus.');
    }

    /** POST /admin/chat/balasan-cepat/urutan — urutan baru berupa daftar id. */
    public function reorder(Request $request): RedirectResponse
    {
        $this->requireFeature(Feature::PesanMasuk, Level::Kelola);
        $ids = $request->validate(['urutan' => ['required', 'array', 'max:'.QuickReply::MAX], 'urutan.*' => ['integer', 'distinct']])['urutan'];

        DB::transaction(function () use ($ids) {
            foreach (array_values($ids) as $i => $id) {
                QuickReply::query()->whereKey($id)->update(['sort_order' => $i + 1]);
            }
        });

        return back();
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'label' => ['required', 'string', 'max:40'],
            'body' => ['required', 'string', 'max:1000'],
        ], [], ['label' => 'nama tombol', 'body' => 'isi balasan']);
    }
}
