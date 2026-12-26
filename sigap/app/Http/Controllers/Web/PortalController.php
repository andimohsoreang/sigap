<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Portal;
use App\Models\Referral;
use App\Modules\Access\Feature;
use App\Modules\Access\Level;
use App\Modules\Referral\PortalHealthCheck;
use App\Services\AuditService;
use App\Support\PublicUrl;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Katalog Portal: portal Kementerian Transmigrasi yang dapat dirujuk AI dan
 * petugas. Portal Lihat: melihat katalog dan mengecek tautan tanpa
 * menyimpan hasilnya. Portal Kelola: mengubah katalog dan menyimpan hasil cek.
 */
class PortalController extends Controller
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly PortalHealthCheck $health,
    ) {}

    public function index(Request $request): Response
    {
        $this->requireFeature(Feature::Portal, Level::Lihat);

        $portals = Portal::query()
            ->withCount([
                'referrals as rujukan_total',
                'referrals as rujukan_30' => fn ($q) => $q->where('created_at', '>=', now()->subDays(30)),
                'referrals as berhasil_30' => fn ($q) => $q->where('status', Referral::STATUS_DONE)->where('closed_at', '>=', now()->subDays(30)),
            ])
            ->orderBy('sort')
            ->orderBy('name')
            ->get();

        return Inertia::render('admin/portal', [
            'portals' => $portals->map(fn (Portal $p) => [
                'id' => $p->id,
                'code' => $p->code,
                'name' => $p->name,
                'url' => $p->url,
                'action_url' => $p->action_url,
                'action_label' => $p->action_label,
                'audience' => $p->audience,
                'purpose' => $p->purpose,
                'description' => $p->description,
                'keywords' => $p->keywords,
                'steps' => $p->steps,
                'prepare' => $p->prepare,
                'report_types' => $p->report_types,
                'proof_label' => $p->proof_label,
                'track_completion' => $p->track_completion,
                'managed_by' => $p->managed_by,
                'contact' => $p->contact,
                'is_active' => $p->is_active,
                'sort' => $p->sort,
                'is_reachable' => $p->is_reachable,
                'last_status' => $p->last_status,
                'last_checked_at' => $p->last_checked_at?->toIso8601String(),
                'rujukan_30' => $p->rujukan_30,
                'berhasil_30' => $p->berhasil_30,
                'blokir_hapus' => $this->deleteBlocker((int) $p->rujukan_total),
            ]),
            'can_edit' => $request->user()->canFeature(Feature::Portal, Level::Kelola),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $this->requireFeature(Feature::Portal, Level::Kelola);

        $portal = Portal::create($this->validated($request));
        $this->audit->safe('portal.created', null, "Portal {$portal->name} ditambahkan.");

        return back()->with('success', "Portal {$portal->name} ditambahkan.");
    }

    public function update(Request $request, Portal $portal): RedirectResponse
    {
        $this->requireFeature(Feature::Portal, Level::Kelola);

        $portal->update($this->validated($request, $portal));
        $this->audit->safe('portal.updated', null, "Portal {$portal->name} diperbarui.");

        return back()->with('success', "Portal {$portal->name} diperbarui.");
    }

    /**
     * DELETE /admin/portal/{portal}. Portal yang sudah dipakai merujuk warga
     * tidak bisa dihapus: riwayat rujukan (dan kode lacaknya) tetap menunjuk
     * ke portal itu. Untuk berhenti merujuk ke sana, nonaktifkan saja.
     */
    public function destroy(Portal $portal): RedirectResponse
    {
        $this->requireFeature(Feature::Portal, Level::Kelola);

        if ($reason = $this->deleteBlocker($portal->referrals()->count())) {
            return back()->with('error', "Portal {$portal->name} tidak bisa dihapus: {$reason}. Nonaktifkan saja agar riwayat rujukannya tetap utuh.");
        }

        $portal->delete();
        $this->audit->safe('portal.deleted', null, "Portal {$portal->name} dihapus.", ['code' => $portal->code]);

        return back()->with('success', "Portal {$portal->name} dihapus.");
    }

    /** Alasan portal tidak boleh dihapus; null bila belum pernah dipakai merujuk warga. */
    private function deleteBlocker(int $referrals): ?string
    {
        return $referrals > 0 ? "sudah dipakai untuk {$referrals} rujukan warga" : null;
    }

    /**
     * POST /admin/portal/{portal}/cek — cek tautan sekarang. Hasil hanya
     * disimpan oleh pemegang Portal Kelola; dengan Lihat hasilnya ditampilkan
     * saja. Status ini informasi: tautan portal tetap ditawarkan ke warga.
     */
    public function check(Request $request, Portal $portal): RedirectResponse
    {
        $this->requireFeature(Feature::Portal, Level::Lihat);

        $save = $request->user()->canFeature(Feature::Portal, Level::Kelola);
        [$reachable, $status] = $save ? [$this->health->check($portal), $portal->last_status] : $this->health->probe($portal);

        $http = $status !== null ? " (HTTP {$status})" : '';
        $note = $save ? '' : ' Hasil ini tidak disimpan.';

        return $reachable
            ? back()->with('success', "{$portal->name} dapat diakses{$http}.{$note}")
            : back()->with('error', "{$portal->name} tidak dapat diakses{$http}. Periksa alamat halaman layanannya.{$note}");
    }

    /** @return array<string, mixed> */
    private function validated(Request $request, ?Portal $portal = null): array
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:40', 'regex:/^[a-z0-9-]+$/', Rule::unique('portals', 'code')->ignore($portal?->id)],
            'name' => ['required', 'string', 'max:100'],
            'url' => ['required', 'url:https,http', 'max:500', self::publicHost()],
            'action_url' => ['nullable', 'url:https,http', 'max:500', self::publicHost()],
            'action_label' => ['nullable', 'string', 'max:60'],
            'audience' => ['required', Rule::in([Portal::AUDIENCE_PUBLIC, Portal::AUDIENCE_INTERNAL])],
            'purpose' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            'keywords' => ['nullable', 'string', 'max:500'],
            'steps' => ['nullable', 'string', 'max:3000'],
            'prepare' => ['nullable', 'string', 'max:2000'],
            'report_types' => ['nullable', 'string', 'max:5000', function (string $attribute, mixed $value, \Closure $fail): void {
                // NIK hanya diisi di portal resminya, tidak pernah lewat chat.
                if (preg_match('/^\s*-.*\b(NIK|nomor KTP|no\.? KTP)\b/imu', (string) $value)) {
                    $fail('Jangan meminta NIK atau nomor KTP lewat chat. Warga mengisinya langsung di portal tujuan; cantumkan di "Yang perlu disiapkan".');
                }
            }],
            'proof_label' => ['nullable', 'string', 'max:60'],
            'track_completion' => ['boolean'],
            'managed_by' => ['nullable', 'string', 'max:150'],
            'contact' => ['nullable', 'string', 'max:255'],
            'is_active' => ['boolean'],
            'sort' => ['nullable', 'integer', 'min:0', 'max:999'],
        ]);

        // Portal internal tidak pernah dipakai untuk rujukan warga.
        if ($data['audience'] === Portal::AUDIENCE_INTERNAL) {
            $data['track_completion'] = false;
        }
        $data['sort'] ??= 0;

        return $data;
    }

    /**
     * Tolak alamat internal yang jelas (IP privat, localhost, port non-web) saat
     * disimpan. Cek lengkap berbasis DNS dilakukan sebelum server menghubunginya
     * ({@see PublicUrl}, uji penetrasi R2).
     */
    private static function publicHost(): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail): void {
            $parts = parse_url((string) $value) ?: [];
            $host = trim(strtolower($parts['host'] ?? ''), '[].');
            $internalName = $host === 'localhost' || preg_match('/\.(localhost|local|internal|lan)$/', $host);
            $privateIp = filter_var($host, FILTER_VALIDATE_IP) && ! PublicUrl::isPublicIp($host);
            if ($internalName || $privateIp || isset($parts['user']) || ! in_array($parts['port'] ?? null, [null, 80, 443], true)) {
                $fail('Gunakan alamat situs publik (http/https), bukan alamat jaringan internal.');
            }
        };
    }
}
