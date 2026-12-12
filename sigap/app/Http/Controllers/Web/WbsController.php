<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Http\Requests\WbsStoreRequest;
use App\Models\ActivityLog;
use App\Models\WbsReport;
use App\Modules\Wbs\Wbs;
use App\Modules\Wbs\WbsPresenter;
use App\Modules\Wbs\WbsRules;
use App\Modules\Wbs\WbsService;
use App\Modules\Wbs\WbsValidation;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Log;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/**
 * Laporan WBS sisi publik: formulir, tanda terima sekali tampil, dan halaman
 * Pantau Laporan (nomor + kode akses).
 *
 * Tidak ada data pelapor yang dicatat di luar laporannya sendiri: tidak ada
 * tautan ke akun yang sedang login, dan Log Aktivitas untuk laporan publik
 * ditulis tanpa alamat IP maupun peramban.
 */
class WbsController extends Controller
{
    /** Kunci sesi Pantau: hanya id laporan yang sudah lolos nomor + kode. */
    public const SESI = 'wbs_pantau';

    private const SESI_WAKTU = 'wbs_pantau_at';

    /** Sesi Pantau berakhir setelah sekian menit tanpa kegiatan. */
    private const SESI_MENIT = 30;

    private const SALAH = 'Nomor laporan atau kode akses tidak cocok.';

    public function __construct(private readonly WbsService $wbs) {}

    public function create(): \Inertia\Response
    {
        return Inertia::render('public/wbs-form', Wbs::formProps());
    }

    public function store(WbsStoreRequest $request): RedirectResponse
    {
        [$report, $kode] = $this->wbs->create($request->validated(), $this->files($request));

        // Sengaja tanpa AuditService: ia mencatat IP, peramban, dan akun yang
        // sedang login, yang bisa membuka identitas pelapor.
        try {
            ActivityLog::create(['action' => 'wbs.created', 'description' => "Laporan WBS {$report->nomor} diterima lewat formulir web."]);
        } catch (\Throwable $e) {
            Log::warning('Audit log gagal: '.$e->getMessage());
        }

        return redirect()->route('wbs.terkirim')->with('wbs_terkirim', ['nomor' => $report->nomor, 'kode' => $kode]);
    }

    /** Tanda terima: nomor dan kode akses, tampil sekali dari flash sesi. */
    public function terkirim(Request $request): Response
    {
        $terkirim = $request->session()->get('wbs_terkirim');

        if (! is_array($terkirim) || ! isset($terkirim['nomor'], $terkirim['kode'])) {
            return redirect()->route('wbs.form');
        }

        return $this->rahasia($request, Inertia::render('public/wbs-terkirim', [
            'nomor' => (string) $terkirim['nomor'],
            'kode' => (string) $terkirim['kode'],
        ]));
    }

    public function pantau(Request $request): Response
    {
        $report = $this->laporanSesi($request);

        return $this->rahasia($request, Inertia::render('public/wbs-pantau', [
            'laporan' => $report ? WbsPresenter::pantau($report) : null,
        ]));
    }

    /** POST /wbs/pantau: periksa nomor + kode, lalu simpan id laporan di sesi. */
    public function masuk(Request $request): RedirectResponse
    {
        $data = WbsValidation::run($request, [
            'nomor' => ['required', 'string', 'max:40'],
            'kode' => ['required', 'string', 'max:40'],
        ], [
            'nomor.required' => 'Nomor laporan wajib diisi.',
            'kode.required' => 'Kode akses wajib diisi.',
            'nomor.max' => self::SALAH,
            'kode.max' => self::SALAH,
        ]);

        $report = $this->wbs->findByAccess($data['nomor'], $data['kode']);

        if ($report === null) {
            // Nomor salah dan kode salah dijawab sama.
            WbsValidation::fail($request, ['nomor' => self::SALAH]);
        }

        $request->session()->regenerate();
        $request->session()->put([self::SESI => $report->id, self::SESI_WAKTU => now()->timestamp]);

        return redirect()->route('wbs.pantau');
    }

    /** POST /wbs/pantau/pesan: tambahan informasi dari pelapor. */
    public function pesan(Request $request): RedirectResponse
    {
        $report = $this->laporanSesi($request);

        if ($report === null) {
            return redirect()->route('wbs.pantau')->with('error', 'Sesi pantau berakhir. Masukkan kembali nomor laporan dan kode akses Anda.');
        }
        if ($report->ditutup()) {
            WbsValidation::fail($request, ['isi' => 'Laporan ini sudah ditutup. Tambahan informasi tidak dapat dikirim lagi.']);
        }

        $data = WbsValidation::run($request, [
            'isi' => ['required', 'string', 'min:10', 'max:5000'],
            ...WbsRules::berkas(Wbs::MAKS_BERKAS_PESAN),
        ], WbsRules::messages());

        try {
            $this->wbs->reporterMessage($report, $data['isi'], $this->files($request));
        } catch (\DomainException $e) {
            WbsValidation::fail($request, ['isi' => $e->getMessage()]);
        }

        return redirect()->route('wbs.pantau')->with('success', 'Tambahan informasi terkirim.');
    }

    /** POST /wbs/pantau/keluar: hapus sesi pantau. */
    public function keluar(Request $request): RedirectResponse
    {
        $request->session()->forget([self::SESI, self::SESI_WAKTU]);

        return redirect()->route('wbs.pantau');
    }

    /** Laporan yang sedang dipantau di sesi ini, atau null bila belum/berakhir. */
    private function laporanSesi(Request $request): ?WbsReport
    {
        $session = $request->session();
        $id = $session->get(self::SESI);
        $terakhir = (int) $session->get(self::SESI_WAKTU, 0);

        if (! is_int($id) || $terakhir < now()->subMinutes(self::SESI_MENIT)->timestamp) {
            $session->forget([self::SESI, self::SESI_WAKTU]);

            return null;
        }

        $report = WbsReport::query()->find($id);
        if ($report === null) {
            $session->forget([self::SESI, self::SESI_WAKTU]);

            return null;
        }
        $session->put(self::SESI_WAKTU, now()->timestamp);

        return $report;
    }

    /** @return list<UploadedFile> */
    private function files(Request $request): array
    {
        return array_values(array_filter((array) $request->file('bukti', [])));
    }

    /** Halaman berisi kode atau isi laporan: jangan disimpan peramban atau perantara. */
    private function rahasia(Request $request, \Inertia\Response $page): Response
    {
        $response = $page->toResponse($request);
        $response->headers->set('Cache-Control', 'no-store, private');
        $response->headers->set('Referrer-Policy', 'no-referrer');

        return $response;
    }
}
