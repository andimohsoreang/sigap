<?php

namespace App\Http\Controllers\Web;

use App\Enums\TicketImpact;
use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Portal;
use App\Models\SocialReport;
use App\Modules\Access\Feature;
use App\Modules\Access\Level;
use App\Services\AttachmentService;
use App\Services\AuditService;
use App\Services\TicketService;
use App\Support\Provinces;
use App\Support\Search;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Pengaduan Media Sosial: petugas (Humas) mencatat aduan yang masuk lewat
 * akun media sosial Kementerian, lalu menentukan tindak lanjutnya. Rekapnya
 * menggantikan spreadsheet manual.
 */
class SocialReportController extends Controller
{
    /** Zona waktu rekap: batas bulan dan jam di CSV mengikuti WIB. */
    private const ZONA = 'Asia/Jakarta';

    public function __construct(
        private readonly TicketService $tickets,
        private readonly AttachmentService $attachments,
        private readonly AuditService $audit,
    ) {}

    public function index(Request $request): Response
    {
        $this->requireFeature(Feature::Medsos);

        $filters = [
            'platform' => array_key_exists((string) $request->query('platform'), SocialReport::PLATFORMS) ? (string) $request->query('platform') : null,
            'tindak' => array_key_exists((string) $request->query('tindak'), SocialReport::ACTIONS) ? (string) $request->query('tindak') : null,
            'bulan' => preg_match('/^\d{4}-\d{2}$/', (string) $request->query('bulan')) ? (string) $request->query('bulan') : null,
            'q' => trim((string) $request->query('q')),
        ];

        $base = $this->filtered($filters, withPlatform: false, withAction: false);

        $perPlatform = (clone $base)->select('platform', DB::raw('count(*) as n'))->groupBy('platform')->pluck('n', 'platform');
        $perAction = (clone $base)->when($filters['platform'], fn (Builder $q, string $p) => $q->where('platform', $p))
            ->select('action', DB::raw('count(*) as n'))->groupBy('action')->pluck('n', 'action');

        $reports = $this->filtered($filters)
            ->with(['category:id,name', 'ticket:id,ticket_no,status', 'portal:id,name', 'recorder:id,name'])
            ->orderByDesc('posted_at')->orderByDesc('id')
            ->paginate(15)->withQueryString()
            ->through(fn (SocialReport $r) => $this->row($r));

        return Inertia::render('admin/medsos', [
            'reports' => $reports,
            'filters' => $filters,
            'platforms' => $this->options(SocialReport::PLATFORMS),
            'actions' => $this->options(SocialReport::ACTIONS),
            'stats' => [
                'total' => (int) $perPlatform->sum(),
                'per_platform' => collect(SocialReport::PLATFORMS)->map(fn (string $_, string $k) => (int) ($perPlatform[$k] ?? 0)),
                'per_tindak' => collect(SocialReport::ACTIONS)->map(fn (string $_, string $k) => (int) ($perAction[$k] ?? 0)),
            ],
            'bisa_kelola' => $request->user()->canFeature(Feature::Medsos, Level::Kelola),
        ]);
    }

    public function create(Request $request): Response
    {
        $this->requireFeature(Feature::Medsos, Level::Kelola);

        return Inertia::render('admin/medsos-baru', [
            'platforms' => $this->options(SocialReport::PLATFORMS),
            'categories' => Category::query()->where('is_active', true)->orderBy('id')->get(['id', 'name']),
            'portals' => Portal::query()->where('is_active', true)->orderBy('sort')->orderBy('name')->get(['id', 'name', 'purpose']),
            'impacts' => collect([TicketImpact::Kritis, TicketImpact::Tinggi, TicketImpact::Sedang, TicketImpact::Rendah])
                ->map(fn (TicketImpact $i) => ['value' => $i->value, 'label' => $i->label(), 'respons_jam' => $i->responseHours(), 'selesai_hari' => $i->resolveDays()])->all(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $user = $request->user();
        $this->requireFeature(Feature::Medsos, Level::Kelola);

        $data = $request->validate([
            'platform' => ['required', Rule::in(array_keys(SocialReport::PLATFORMS))],
            'akun' => ['required', 'string', 'max:120'],
            'tautan' => ['nullable', 'url:http,https', 'max:500'],
            'waktu_posting' => ['required', 'date', 'before_or_equal:now'],
            'judul' => ['required', 'string', 'max:255'],
            'isi' => ['required', 'string', 'min:10'],
            'category_id' => ['required', 'integer', Rule::exists('categories', 'id')->where('is_active', true)],
            'provinsi' => ['nullable', 'string', Rule::in(Provinces::ALL)],
            'lokasi' => ['nullable', 'string', 'max:150'],
            'nama' => ['nullable', 'string', 'max:150'],
            'telepon' => ['nullable', 'string', 'max:30'],
            'tangkapan' => ['nullable', 'file', 'mimes:jpg,jpeg,png,pdf', 'max:5120'],
            'tindak_lanjut' => ['required', Rule::in(array_keys(SocialReport::ACTIONS))],
            'impact' => ['required_if:tindak_lanjut,tiket', 'nullable', Rule::enum(TicketImpact::class)],
            'portal_id' => ['required_if:tindak_lanjut,rujuk', 'nullable', 'integer', Rule::exists('portals', 'id')->where('is_active', true)],
            'catatan' => ['required_if:tindak_lanjut,dijawab', 'nullable', 'string', 'max:2000'],
        ], [
            'akun.required' => 'Tulis nama akun pengadu, misalnya @warga_sp2.',
            'waktu_posting.before_or_equal' => 'Waktu postingan tidak boleh di masa depan.',
            'impact.required_if' => 'Pilih dampak agar tiket punya batas waktu (SLA).',
            'portal_id.required_if' => 'Pilih portal tujuan rujukan.',
            'catatan.required_if' => 'Tulis jawaban yang sudah diposting di media sosial.',
            'category_id.required' => 'Pilih kategori aduan.',
        ]);

        $platform = SocialReport::PLATFORMS[$data['platform']];
        $akun = trim($data['akun']);
        $path = $this->attachments->store($request->file('tangkapan'), 'medsos');

        $report = DB::transaction(function () use ($data, $user, $platform, $akun, $path) {
            $ticket = null;
            if ($data['tindak_lanjut'] === SocialReport::ACTION_TIKET) {
                $ticket = $this->tickets->create([
                    'title' => $data['judul'],
                    'description' => $data['isi'],
                    'impact' => $data['impact'],
                    'province' => $data['provinsi'] ?? null,
                    'location' => $data['lokasi'] ?? null,
                    'category_id' => $data['category_id'],
                    'reporter_name' => filled($data['nama'] ?? null) ? $data['nama'] : $akun,
                    'reporter_phone' => $data['telepon'] ?? null,
                    'source' => $data['platform'],
                    'source_url' => $data['tautan'] ?? null,
                    'attachment_path' => $path,
                    'received_by' => $user->name,
                    'actor_id' => $user->id,
                    'history_note' => "Dicatat oleh {$user->name} dari {$platform} ({$akun}).",
                ]);
            }

            return SocialReport::query()->create([
                'platform' => $data['platform'],
                'account' => $akun,
                'post_url' => $data['tautan'] ?? null,
                'posted_at' => Carbon::parse($data['waktu_posting'])->utc(),
                'title' => $data['judul'],
                'content' => $data['isi'],
                'category_id' => $data['category_id'],
                'province' => $data['provinsi'] ?? null,
                'location' => $data['lokasi'] ?? null,
                'reporter_name' => $data['nama'] ?? null,
                'reporter_phone' => $data['telepon'] ?? null,
                'screenshot_path' => $path,
                'action' => $data['tindak_lanjut'],
                'ticket_id' => $ticket?->id,
                'portal_id' => $data['tindak_lanjut'] === SocialReport::ACTION_RUJUK ? $data['portal_id'] : null,
                'action_note' => $data['tindak_lanjut'] === 'tiket' ? null : ($data['catatan'] ?? null),
                'recorded_by' => $user->id,
            ]);
        });

        $report->load('ticket:id,ticket_no', 'portal:id,name');
        $hasil = match ($report->action) {
            SocialReport::ACTION_TIKET => "dan diterbitkan sebagai tiket {$report->ticket?->ticket_no}",
            SocialReport::ACTION_RUJUK => "dan dirujuk ke {$report->portal?->name}",
            default => 'sebagai sudah dijawab di media sosial',
        };
        $this->audit->safe('medsos.recorded', $report, "Aduan {$platform} dari {$akun} dicatat {$hasil}.");

        if ($report->ticket !== null && $user->can('view', $report->ticket)) {
            return redirect()->route('admin.tiket.show', $report->ticket->ticket_no)
                ->with('success', "Aduan {$platform} dicatat dan tiket {$report->ticket->ticket_no} diterbitkan.");
        }

        return redirect()->route('admin.medsos')->with('success', "Aduan {$platform} dari {$akun} dicatat {$hasil}.");
    }

    /** Tangkapan layar postingan (hanya pemegang fitur). */
    public function screenshot(Request $request, SocialReport $report): mixed
    {
        $this->requireFeature(Feature::Medsos);

        $file = $this->attachments->file($report->screenshot_path);
        abort_if($file === null, 404);

        return response()->file($file->getPathname());
    }

    /** Rekap CSV sesuai filter, pengganti spreadsheet manual. */
    public function export(Request $request): StreamedResponse
    {
        $this->requireFeature(Feature::Medsos);

        $filters = [
            'platform' => array_key_exists((string) $request->query('platform'), SocialReport::PLATFORMS) ? (string) $request->query('platform') : null,
            'tindak' => array_key_exists((string) $request->query('tindak'), SocialReport::ACTIONS) ? (string) $request->query('tindak') : null,
            'bulan' => preg_match('/^\d{4}-\d{2}$/', (string) $request->query('bulan')) ? (string) $request->query('bulan') : null,
            'q' => trim((string) $request->query('q')),
        ];
        $query = $this->filtered($filters)->with(['category:id,name', 'ticket:id,ticket_no', 'portal:id,name', 'recorder:id,name'])->orderBy('posted_at');

        $this->audit->safe('medsos.exported', null, 'Rekap aduan media sosial diunduh.');

        return response()->streamDownload(function () use ($query) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Waktu posting (WIB)', 'Platform', 'Akun', 'Tautan', 'Judul', 'Isi', 'Kategori', 'Provinsi', 'Lokasi', 'Tindak lanjut', 'Nomor tiket', 'Portal rujukan', 'Catatan', 'Dicatat oleh', 'Dicatat pada (WIB)']);
            $query->chunk(200, function ($rows) use ($out) {
                foreach ($rows as $r) {
                    fputcsv($out, array_map(self::sel(...), [
                        $r->posted_at?->copy()->setTimezone(self::ZONA)->format('Y-m-d H:i'),
                        SocialReport::PLATFORMS[$r->platform] ?? $r->platform,
                        $r->account,
                        $r->post_url,
                        $r->title,
                        $r->content,
                        $r->category?->name,
                        $r->province,
                        $r->location,
                        SocialReport::ACTIONS[$r->action] ?? $r->action,
                        $r->ticket?->ticket_no,
                        $r->portal?->name,
                        $r->action_note,
                        $r->recorder?->name,
                        $r->created_at?->copy()->setTimezone(self::ZONA)->format('Y-m-d H:i'),
                    ]));
                }
            });
            fclose($out);
        }, 'rekap-aduan-media-sosial-'.now()->format('Ymd').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /** Teks dari media sosial tidak boleh dibaca Excel sebagai rumus (=, +, -, @). */
    private static function sel(?string $v): string
    {
        return $v !== null && preg_match('/^[=+\-@\t\r]/', $v) ? "'".$v : (string) $v;
    }

    /**
     * @param  array{platform: ?string, tindak: ?string, bulan: ?string, q: string}  $f
     * @return Builder<SocialReport>
     */
    private function filtered(array $f, bool $withPlatform = true, bool $withAction = true): Builder
    {
        return SocialReport::query()
            ->when($withPlatform && $f['platform'], fn (Builder $q) => $q->where('platform', $f['platform']))
            ->when($withAction && $f['tindak'], fn (Builder $q) => $q->where('action', $f['tindak']))
            ->when($f['bulan'], function (Builder $q) use ($f) {
                $start = Carbon::createFromFormat('Y-m-d', $f['bulan'].'-01', self::ZONA)->startOfMonth();
                $q->whereBetween('posted_at', [$start->copy()->utc(), $start->copy()->endOfMonth()->utc()]);
            })
            ->when($f['q'] !== '', fn (Builder $q) => Search::apply($q, ['account', 'title', 'content'], $f['q']));
    }

    /** @return array<string, mixed> */
    private function row(SocialReport $r): array
    {
        return [
            'id' => $r->id,
            'platform' => $r->platform,
            'platform_label' => SocialReport::PLATFORMS[$r->platform] ?? $r->platform,
            'akun' => $r->account,
            'tautan' => $r->post_url,
            'waktu_posting' => $r->posted_at?->toIso8601String(),
            'judul' => $r->title,
            'isi' => $r->content,
            'kategori' => $r->category?->name,
            'wilayah' => collect([$r->location, $r->province])->filter()->implode(', ') ?: null,
            'tindak' => $r->action,
            'tindak_label' => SocialReport::ACTIONS[$r->action] ?? $r->action,
            'tiket' => $r->ticket ? ['nomor' => $r->ticket->ticket_no, 'status' => $r->ticket->status?->label()] : null,
            'portal' => $r->portal?->name,
            'catatan' => $r->action_note,
            'tangkapan' => $r->screenshot_path ? route('admin.medsos.tangkapan', $r->id) : null,
            'petugas' => $r->recorder?->name,
        ];
    }

    /**
     * @param  array<string, string>  $labels
     * @return list<array{value: string, label: string}>
     */
    private function options(array $labels): array
    {
        return collect($labels)->map(fn (string $label, string $value) => ['value' => $value, 'label' => $label])->values()->all();
    }
}
