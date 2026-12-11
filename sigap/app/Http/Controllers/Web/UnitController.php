<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Ticket;
use App\Models\TicketDisposition;
use App\Models\Unit;
use App\Models\User;
use App\Modules\Access\FeatureAccess;
use App\Services\AuditService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Master Unit Kerja (PRD-UNIT-KERJA F1), khusus Super Admin. Unit yang belum
 * dipakai boleh dihapus; unit yang punya sub-unit, petugas, atau tiket hanya
 * dinonaktifkan agar riwayat tiket dan akun petugas tetap merujuk unitnya.
 */
class UnitController extends Controller
{
    public function __construct(private readonly AuditService $audit) {}

    public function index(): Response
    {
        $this->authorize('manageAdmins', User::class);

        $units = Unit::query()
            // Satu aturan hitung dengan penghalang hapus: semua akun yang
            // terhubung, termasuk yang nonaktif.
            ->withCount(['users as petugas', 'users as petugas_aktif' => fn ($q) => $q->where('is_active', true)])
            ->orderBy('sort')
            ->orderBy('name')
            ->get();

        $byParent = $units->groupBy(fn (Unit $u) => $u->parent_id ?? 0);
        $blockers = $this->deleteBlockers();
        $rows = [];
        $walk = function (int $parent, int $depth) use (&$walk, &$rows, $byParent, $blockers): void {
            foreach ($byParent[$parent] ?? [] as $unit) {
                $rows[] = [
                    'id' => $unit->id,
                    'code' => $unit->code,
                    'name' => $unit->name,
                    'short_name' => $unit->short_name,
                    'parent_id' => $unit->parent_id,
                    'level' => $unit->level,
                    'email' => $unit->email,
                    'is_active' => $unit->is_active,
                    'sort' => $unit->sort,
                    'depth' => $depth,
                    'petugas' => (int) $unit->petugas,
                    'petugas_aktif' => (int) $unit->petugas_aktif,
                    'anak' => count($byParent[$unit->id] ?? []),
                    'blokir_hapus' => $blockers[$unit->id] ?? null,
                    // Fitur bawaan admin di unit ini; null = mengikuti akses bawaan peran.
                    'fitur' => $unit->fitur === null ? null : (object) FeatureAccess::normalize($unit->fitur),
                    'cakupan_tiket' => $unit->cakupan_tiket ?? FeatureAccess::SCOPE_ALL,
                ];
                $walk($unit->id, $depth + 1);
            }
        };
        $walk(0, 0);

        return Inertia::render('admin/unit-kerja', [
            'units' => $rows,
            'levels' => collect(Unit::LEVELS)->map(fn (string $label, string $value) => ['value' => $value, 'label' => $label])->values(),
            'katalog' => FeatureAccess::catalog(),
            'bawaan_peran' => (object) FeatureAccess::normalize(FeatureAccess::ADMIN_KAWASAN_DEFAULT),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $this->authorize('manageAdmins', User::class);

        $unit = Unit::create($this->validated($request));
        $this->audit->safe('unit.created', null, "Unit kerja {$unit->name} ditambahkan.", ['code' => $unit->code]);

        return back()->with('success', "Unit {$unit->displayName()} ditambahkan.");
    }

    public function update(Request $request, Unit $unit): RedirectResponse
    {
        $this->authorize('manageAdmins', User::class);

        $data = $this->validated($request, $unit);
        $wasActive = $unit->is_active;
        $unit->update($data);

        $action = match (true) {
            $wasActive && ! $unit->is_active => 'unit.deactivated',
            ! $wasActive && $unit->is_active => 'unit.activated',
            default => 'unit.updated',
        };
        $this->audit->safe($action, null, "Unit kerja {$unit->name} diperbarui.", ['code' => $unit->code]);

        return back()->with('success', "Unit {$unit->displayName()} diperbarui.");
    }

    /**
     * PUT /admin/unit-kerja/{unit}/akses — fitur bawaan admin di unit ini.
     * Admin dengan hak akses "Atur khusus" tidak terpengaruh.
     */
    public function updateAccess(Request $request, Unit $unit): RedirectResponse
    {
        $this->authorize('manageAdmins', User::class);

        $data = $request->validate([
            'mode' => ['required', Rule::in(['bawaan', 'atur'])],
            'fitur' => FeatureAccess::checklistRules(),
            'cakupan_tiket' => ['nullable', Rule::in([FeatureAccess::SCOPE_ALL, FeatureAccess::SCOPE_UNIT])],
        ]);
        $fitur = $data['mode'] === 'atur' ? FeatureAccess::normalize($data['fitur'] ?? []) : null;
        $cakupan = $data['cakupan_tiket'] ?? FeatureAccess::SCOPE_ALL;

        $unit->forceFill(['fitur' => $fitur, 'cakupan_tiket' => $cakupan])->save();
        $this->audit->safe('unit.access_updated', null, "Fitur bawaan unit {$unit->name} diubah: ".($fitur === null ? 'mengikuti akses bawaan peran' : 'diatur').'; cakupan tiket: '.($cakupan === FeatureAccess::SCOPE_UNIT ? 'tiket unit ini saja.' : 'semua tiket.'), ['code' => $unit->code, 'fitur' => $fitur, 'cakupan_tiket' => $cakupan]);

        return back()->with('success', $fitur === null ? "Unit {$unit->displayName()} kini memakai akses bawaan peran." : "Fitur bawaan unit {$unit->displayName()} disimpan.");
    }

    public function destroy(Unit $unit): RedirectResponse
    {
        $this->authorize('manageAdmins', User::class);

        if ($reason = $this->deleteBlockers()[$unit->id] ?? null) {
            return back()->with('error', "Unit {$unit->displayName()} tidak bisa dihapus: {$reason}. Nonaktifkan saja agar riwayatnya tetap utuh.");
        }

        $unit->delete();
        $this->audit->safe('unit.deleted', null, "Unit kerja {$unit->name} dihapus.", ['code' => $unit->code]);

        return back()->with('success', "Unit {$unit->displayName()} dihapus.");
    }

    /**
     * Alasan unit tidak boleh dihapus, per id unit. Unit tanpa entri di sini
     * belum dirujuk apa pun dan aman dihapus.
     *
     * @return array<int, string>
     */
    private function deleteBlockers(): array
    {
        $reasons = [];
        $mark = function (iterable $ids, string $reason) use (&$reasons): void {
            foreach ($ids as $id) {
                $reasons[(int) $id] ??= $reason;
            }
        };

        $mark(Unit::query()->whereNotNull('parent_id')->distinct()->pluck('parent_id'), 'masih punya sub-unit');
        $mark(User::query()->whereNotNull('unit_id')->distinct()->pluck('unit_id'), 'masih ada petugas di unit ini');
        $mark(Ticket::withTrashed()->whereNotNull('unit_id')->distinct()->pluck('unit_id'), 'sudah dipakai di tiket');
        $mark(Ticket::withTrashed()->whereNotNull('reporter_unit_id')->distinct()->pluck('reporter_unit_id'), 'sudah dipakai di tiket');
        $mark(TicketDisposition::query()->distinct()->pluck('unit_id'), 'sudah dipakai di tiket');

        return $reasons;
    }

    /** @return array<string, mixed> */
    private function validated(Request $request, ?Unit $unit = null): array
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:30', 'regex:/^[A-Z0-9-]+$/', Rule::unique('units', 'code')->ignore($unit?->id)],
            'name' => ['required', 'string', 'max:200'],
            'short_name' => ['nullable', 'string', 'max:60'],
            'parent_id' => ['nullable', 'integer', 'exists:units,id'],
            'level' => ['required', Rule::in(array_keys(Unit::LEVELS))],
            'email' => ['nullable', 'email', 'max:150'],
            'is_active' => ['boolean'],
            'sort' => ['nullable', 'integer', 'min:0', 'max:999'],
        ], [
            'code.regex' => 'Kode hanya huruf besar, angka, dan tanda hubung (mis. SETJEN-HUKUM).',
            'code.unique' => 'Kode unit sudah dipakai.',
        ]);

        if ($unit !== null && isset($data['parent_id']) && in_array((int) $data['parent_id'], $unit->selfAndDescendantIds(), true)) {
            throw ValidationException::withMessages(['parent_id' => 'Induk tidak boleh unit ini sendiri atau unit di bawahnya.']);
        }

        $data['email'] = isset($data['email']) ? mb_strtolower(trim($data['email'])) : null;
        $data['sort'] ??= 0;

        return $data;
    }
}
