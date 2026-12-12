<?php

namespace App\Http\Controllers\Web\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\WbsAdminStoreRequest;
use App\Models\User;
use App\Models\WbsAttachment;
use App\Models\WbsReport;
use App\Modules\Access\Feature;
use App\Modules\Access\Level;
use App\Modules\Wbs\Wbs;
use App\Modules\Wbs\WbsPresenter;
use App\Modules\Wbs\WbsService;
use App\Modules\Wbs\WbsValidation;
use App\Services\AttachmentService;
use App\Services\AuditService;
use App\Support\Search;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Laporan WBS di panel admin, khusus pemegang fitur `wbs` (Inspektorat).
 * Super Admin tidak otomatis memegangnya.
 *
 * - Lihat: daftar, detail (identitas pelapor disamarkan), unduh bukti.
 * - Kelola: catat laporan, ubah status, pesan dan catatan, tetapkan penelaah,
 *   lihat identitas pelapor.
 * Setiap pembukaan detail dan unduhan bukti dicatat di Log Aktivitas, dengan
 * nomor laporan saja. Tidak ada rute hapus.
 */
class WbsController extends Controller
{
    private const TABS = [
        'diterima' => 'Diterima',
        'ditelaah' => 'Ditelaah',
        'ditindaklanjuti' => 'Ditindaklanjuti',
        'selesai' => 'Selesai',
        'semua' => 'Semua',
    ];

    private const PER_HALAMAN = 20;

    public function __construct(
        private readonly WbsService $wbs,
        private readonly AuditService $audit,
        private readonly AttachmentService $attachments,
    ) {}

    public function index(Request $request): Response
    {
        $this->requireFeature(Feature::Wbs, Level::Lihat);

        $tab = is_string($request->query('tab')) && isset(self::TABS[$request->query('tab')]) ? $request->query('tab') : 'diterima';
        $q = trim(mb_substr((string) $request->query('q', ''), 0, 100));
        $jenis = is_string($request->query('jenis')) && isset(Wbs::JENIS[$request->query('jenis')]) ? $request->query('jenis') : '';

        $filtered = fn (): Builder => Search::apply(WbsReport::query(), ['nomor', 'judul', 'terlapor_nama', 'terlapor_unit'], $q)
            ->when($jenis !== '', fn (Builder $b) => $b->where('jenis_pelanggaran', $jenis));

        $paginator = $this->applyTab($filtered(), $tab)
            ->with('penelaah:id,name')
            ->latest('id')
            ->paginate(self::PER_HALAMAN);

        return Inertia::render('admin/wbs', [
            'tab' => $tab,
            'q' => $q,
            'jenis' => $jenis,
            'tabs' => collect(self::TABS)->map(fn (string $label, string $key) => [
                'key' => $key,
                'label' => $label,
                'count' => $this->applyTab($filtered(), $key)->count(),
            ])->values()->all(),
            'jenis_opsi' => Wbs::opsi(Wbs::JENIS),
            'stats' => [
                'baru' => WbsReport::query()->where('status', Wbs::STATUS_DITERIMA)->count(),
                'berjalan' => WbsReport::query()->whereIn('status', [Wbs::STATUS_DITELAAH, Wbs::STATUS_DITINDAKLANJUTI])->count(),
                'selesai_bulan_ini' => WbsReport::query()->whereIn('status', Wbs::STATUS_AKHIR)
                    ->where('ditutup_at', '>=', now('Asia/Jakarta')->startOfMonth()->utc())->count(),
                'pesan_belum_dibaca' => WbsReport::query()->pesanBaru()->count(),
            ],
            'rows' => collect($paginator->items())->map(fn (WbsReport $r) => WbsPresenter::baris($r))->values()->all(),
            'pagination' => ['current' => $paginator->currentPage(), 'last' => $paginator->lastPage(), 'total' => $paginator->total()],
            'can_kelola' => $request->user()->canFeature(Feature::Wbs, Level::Kelola),
        ]);
    }

    /** Formulir pencatatan laporan dari kanal lain (surat, tatap muka, telepon, ...). */
    public function create(): Response
    {
        $this->requireFeature(Feature::Wbs, Level::Kelola);

        return Inertia::render('admin/wbs-baru', Wbs::formProps() + ['sumber' => Wbs::opsi(Wbs::sumberAdmin())]);
    }

    public function store(WbsAdminStoreRequest $request): RedirectResponse
    {
        $this->requireFeature(Feature::Wbs, Level::Kelola);

        $data = $request->validated();
        [$report, $kode] = $this->wbs->create(
            $data,
            array_values(array_filter((array) $request->file('bukti', []))),
            $data['sumber'],
            $request->user(),
        );
        $this->audit->safe('wbs.created', $report, "Laporan WBS {$report->nomor} dicatat petugas.");

        // Kode akses tampil sekali di detail, untuk diberikan ke pelapor.
        return redirect()->route('admin.wbs.show', $report->nomor)
            ->with('wbs_kode', $kode)
            ->with('success', "Laporan WBS {$report->nomor} dicatat.");
    }

    public function show(Request $request, string $nomor): \Symfony\Component\HttpFoundation\Response
    {
        $this->requireFeature(Feature::Wbs, Level::Lihat);

        $report = $this->find($nomor);
        $kelola = $request->user()->canFeature(Feature::Wbs, Level::Kelola);

        $this->audit->safe('wbs.viewed', $report, "Laporan WBS {$report->nomor} dibuka.");
        // Hanya pemegang Kelola yang menandai pesan pelapor terbaca.
        if ($kelola) {
            $this->wbs->markRead($report);
        }

        $response = Inertia::render('admin/wbs-detail', [
            'laporan' => WbsPresenter::detail($report, $kelola),
            'can_kelola' => $kelola,
            'transisi' => Wbs::transisi((string) $report->status),
            'hasil_opsi' => Wbs::opsi(Wbs::HASIL),
            'penelaah_opsi' => $kelola
                ? $this->wbs->pemegang()->map(fn (User $u) => ['id' => $u->id, 'name' => $u->name])->values()->all()
                : [],
            'kode_baru' => $kelola ? $request->session()->get('wbs_kode') : null,
        ])->toResponse($request);
        $response->headers->set('Cache-Control', 'no-store, private');

        return $response;
    }

    public function updateStatus(Request $request, string $nomor): RedirectResponse
    {
        $this->requireFeature(Feature::Wbs, Level::Kelola);

        $report = $this->find($nomor);
        $tujuan = Wbs::TRANSISI[$report->status] ?? [];

        $data = WbsValidation::run($request, [
            'status' => ['required', 'string', Rule::in($tujuan)],
            'catatan' => [Rule::requiredIf(fn () => Wbs::akhir((string) $request->input('status'))), 'nullable', 'string', 'min:5', 'max:5000'],
            'hasil' => [Rule::requiredIf(fn () => $request->input('status') === Wbs::STATUS_SELESAI), 'nullable', 'string', Rule::in(array_keys(Wbs::HASIL))],
            'sampaikan' => ['nullable', 'boolean'],
        ], [
            'status.required' => 'Pilih status tujuan.',
            'status.in' => $tujuan === []
                ? 'Laporan ini sudah ditutup. Statusnya tidak dapat diubah lagi.'
                : 'Status '.$report->statusLabel().' hanya dapat diubah menjadi '.implode(' atau ', array_map(fn (string $s) => Wbs::STATUS[$s], $tujuan)).'.',
            'catatan.required' => 'Catatan wajib diisi untuk menutup laporan.',
            'catatan.min' => 'Catatan minimal 5 karakter.',
            'catatan.max' => 'Catatan maksimal 5.000 karakter.',
            'hasil.required' => 'Pilih hasil penanganan.',
            'hasil.in' => 'Pilih hasil penanganan dari daftar.',
        ]);

        try {
            $this->wbs->changeStatus(
                $report,
                $request->user(),
                $data['status'],
                $data['catatan'] ?? null,
                $data['hasil'] ?? null,
                (bool) ($data['sampaikan'] ?? false),
            );
        } catch (\DomainException $e) {
            WbsValidation::fail($request, ['status' => $e->getMessage()]);
        }
        $this->audit->safe('wbs.status_changed', $report, "Status laporan WBS {$report->nomor} diubah menjadi ".Wbs::STATUS[$data['status']].'.');

        return back()->with('success', 'Status laporan diperbarui.');
    }

    /** Pesan ke pelapor (terlihat di Pantau) atau catatan internal. */
    public function message(Request $request, string $nomor): RedirectResponse
    {
        $this->requireFeature(Feature::Wbs, Level::Kelola);

        $report = $this->find($nomor);
        $data = WbsValidation::run($request, [
            'isi' => ['required', 'string', 'min:5', 'max:5000'],
            'tujuan' => ['required', Rule::in(['pelapor', 'internal'])],
        ], [
            'isi.required' => 'Pesan wajib diisi.',
            'isi.min' => 'Pesan minimal 5 karakter.',
            'isi.max' => 'Pesan maksimal 5.000 karakter.',
            'tujuan.required' => 'Pilih tujuan pesan.',
            'tujuan.in' => 'Pilih tujuan pesan: pelapor atau catatan internal.',
        ]);

        if ($data['tujuan'] === 'pelapor') {
            $this->wbs->message($report, $request->user(), $data['isi']);
            $this->audit->safe('wbs.message_sent', $report, "Pesan ke pelapor dikirim pada laporan WBS {$report->nomor}.");

            return back()->with('success', 'Pesan terkirim. Pelapor dapat membacanya di halaman Pantau Laporan.');
        }

        $this->wbs->note($report, $request->user(), $data['isi']);
        $this->audit->safe('wbs.note_added', $report, "Catatan internal ditambahkan pada laporan WBS {$report->nomor}.");

        return back()->with('success', 'Catatan internal disimpan.');
    }

    /** Tetapkan atau lepas penelaah; hanya admin aktif pemegang fitur WBS. */
    public function assign(Request $request, string $nomor): RedirectResponse
    {
        $this->requireFeature(Feature::Wbs, Level::Kelola);

        $report = $this->find($nomor);
        $data = WbsValidation::run($request, ['user_id' => ['nullable', 'integer']], ['user_id.integer' => 'Pilih penelaah dari daftar.']);

        $penelaah = null;
        if (($data['user_id'] ?? null) !== null) {
            $penelaah = $this->wbs->pemegang()->firstWhere('id', (int) $data['user_id']);
            if ($penelaah === null) {
                WbsValidation::fail($request, ['user_id' => 'Penelaah harus admin aktif yang memegang fitur Laporan WBS.']);
            }
        }

        if ($report->penelaah_id === $penelaah?->id) {
            return back();
        }

        $this->wbs->assign($report, $request->user(), $penelaah);
        $this->audit->safe('wbs.assigned', $report, $penelaah
            ? "Penelaah laporan WBS {$report->nomor} ditetapkan: {$penelaah->name}."
            : "Penelaah laporan WBS {$report->nomor} dilepas.");

        return back()->with('success', $penelaah ? "Penelaah ditetapkan: {$penelaah->name}." : 'Penelaah dilepas.');
    }

    /** Unduh berkas bukti; berkas harus milik laporan pada alamat ini. */
    public function attachment(string $nomor, string $attachment): mixed
    {
        $this->requireFeature(Feature::Wbs, Level::Lihat);

        $report = $this->find($nomor);
        $berkas = ctype_digit($attachment)
            ? WbsAttachment::query()->where('wbs_report_id', $report->id)->whereKey((int) $attachment)->first()
            : null;
        abort_if($berkas === null, 404);

        $file = $this->attachments->file($berkas->path);
        abort_if($file === null, 404);

        $this->audit->safe('wbs.attachment_downloaded', $report, "Bukti laporan WBS {$report->nomor} diunduh.");

        return response()->download($file->getPathname(), $berkas->namaUnduhan(), [
            'Content-Type' => $berkas->mime,
            'Cache-Control' => 'no-store, private',
        ]);
    }

    /** Dicari setelah pemeriksaan fitur, agar tanpa fitur selalu 403 (bukan 404). */
    private function find(string $nomor): WbsReport
    {
        return WbsReport::query()->where('nomor', WbsReport::normalizeNo($nomor))->firstOrFail();
    }

    private function applyTab(Builder $query, string $tab): Builder
    {
        return match ($tab) {
            'semua' => $query,
            'selesai' => $query->whereIn('status', Wbs::STATUS_AKHIR),
            default => $query->where('status', $tab),
        };
    }
}
