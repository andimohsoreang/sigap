<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Ticket;
use App\Models\Unit;
use App\Models\User;
use App\Modules\Access\Feature;
use App\Modules\Access\FeatureAccess;
use App\Modules\Access\Level;
use App\Services\DispositionService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;

/**
 * Disposisi tiket ke Unit Kerja (PRD-UNIT-KERJA F2) oleh petugas layanan, yaitu admin
 * dengan fitur Disposisi tingkat Kelola. Terima/kembalikan (F3) hanya oleh
 * anggota unit penerima dengan akses Kelola (TicketPolicy::respondDisposition).
 */
class DispositionController extends Controller
{
    public function __construct(private readonly DispositionService $dispositions) {}

    /** POST /admin/tiket/{ticket}/pindah-petugas — pindahkan ke rekan satu unit. */
    public function transfer(Request $request, Ticket $ticket): RedirectResponse
    {
        $this->authorize('update', $ticket);

        $data = $request->validate([
            'ke' => ['required', 'integer', Rule::exists('users', 'id')],
            'catatan' => ['required', 'string', 'max:1000'],
        ], ['catatan.required' => 'Tulis catatan singkat untuk rekan yang menerima tiket ini.'], ['ke' => 'rekan tujuan']);

        $to = User::query()->findOrFail($data['ke']);
        $this->dispositions->transferToColleague($ticket, $request->user(), $to, trim($data['catatan']));

        return back()->with('success', "Tiket dipindahkan ke {$to->name}.");
    }

    /** POST /admin/tiket/{ticket}/disposisi — disposisikan atau alihkan. */
    public function store(Request $request, Ticket $ticket): RedirectResponse
    {
        $this->requireFeature(Feature::Disposisi, Level::Kelola);
        $this->requireCoverage($request, $ticket);

        $data = $request->validate([
            'unit_id' => ['required', 'integer', Rule::exists('units', 'id')->where('is_active', true), Rule::in(array_column(Unit::dispositionOptions(), 'id'))],
            'catatan' => ['nullable', 'string', 'max:2000'],
            'tenggat' => ['nullable', 'date', 'after:now'],
        ], [
            'unit_id.required' => 'Pilih unit kerja.',
            'unit_id.exists' => 'Unit kerja tidak ditemukan atau sudah nonaktif.',
            'unit_id.in' => 'Pilih unit pelaksana. Unit induk menerima tiket dari unit di bawahnya.',
            'tenggat.after' => 'Tenggat harus setelah saat ini.',
        ]);

        $unit = Unit::query()->findOrFail($data['unit_id']);
        $redirected = $ticket->unit_id !== null;

        $this->dispositions->dispose(
            $ticket,
            $unit,
            $request->user(),
            $data['catatan'] ?? null,
            isset($data['tenggat']) ? Carbon::parse($data['tenggat']) : null,
        );

        return back()->with('success', $redirected
            ? "Disposisi dialihkan ke {$unit->displayName()}."
            : "Tiket didisposisikan ke {$unit->displayName()}.");
    }

    /** DELETE /admin/tiket/{ticket}/disposisi — tarik kembali. */
    public function destroy(Request $request, Ticket $ticket): RedirectResponse
    {
        $this->requireFeature(Feature::Disposisi, Level::Kelola);
        $this->requireCoverage($request, $ticket);

        $data = $request->validate(['alasan' => ['nullable', 'string', 'max:2000']]);
        $this->dispositions->withdraw($ticket, $request->user(), $data['alasan'] ?? null);

        return back()->with('success', 'Disposisi ditarik. Tiket kembali ke antrean belum didisposisi.');
    }

    /** POST /admin/tiket/{ticket}/disposisi/terima — petugas unit menerima tiket. */
    public function accept(Request $request, Ticket $ticket): RedirectResponse
    {
        $this->authorize('respondDisposition', $ticket);

        $this->dispositions->accept($ticket, $request->user());

        return back()->with('success', 'Tiket diterima. Anda kini penanggung jawabnya; silakan tanggapi pelapor.');
    }

    /** POST /admin/tiket/{ticket}/disposisi/kembalikan — bukan kewenangan unit. */
    public function giveBack(Request $request, Ticket $ticket): RedirectResponse
    {
        $this->authorize('respondDisposition', $ticket);

        $data = $request->validate(
            ['alasan' => ['required', 'string', 'min:5', 'max:2000']],
            ['alasan.required' => 'Tulis alasan pengembalian agar petugas layanan bisa meneruskan ke unit yang tepat.', 'alasan.min' => 'Alasan terlalu singkat.'],
        );
        $this->dispositions->giveBack($ticket, $request->user(), $data['alasan']);

        // Setelah dikembalikan, tiket keluar dari cakupan petugas unit.
        return $request->user()->can('view', $ticket->refresh())
            ? back()->with('success', 'Tiket dikembalikan ke antrean petugas layanan.')
            : redirect()->route('admin.tiket')->with('success', "Tiket {$ticket->ticket_no} dikembalikan ke antrean petugas layanan.");
    }

    /**
     * Admin bercakupan unit hanya boleh mendisposisikan atau menarik tiket yang
     * sudah berada dalam cakupannya. Tanpa ini, admin unit A bisa "menarik"
     * tiket unit B ke unitnya sendiri lalu membuka data pelapornya.
     */
    private function requireCoverage(Request $request, Ticket $ticket): void
    {
        abort_unless(FeatureAccess::coversTicket($request->user(), $ticket), 403);
    }
}
