<?php

namespace App\Http\Controllers\Web;

use App\Console\Commands\EwsCheckCommand;
use App\Enums\TicketImpact;
use App\Enums\TicketStatus;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreInputManualRequest;
use App\Http\Requests\StorePengaduanInternalRequest;
use App\Http\Requests\UpdateTicketStatusRequest;
use App\Models\AccountActivation;
use App\Models\ActivityLog;
use App\Models\Category;
use App\Models\Channel;
use App\Models\ChannelSyncLog;
use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\Portal;
use App\Models\QuickReply;
use App\Models\Referral;
use App\Models\Region;
use App\Models\Setting;
use App\Models\Ticket;
use App\Models\TicketDisposition;
use App\Models\Unit;
use App\Models\User;
use App\Modules\Access\AdminFootprint;
use App\Modules\Access\AdminHandover;
use App\Modules\Access\Feature;
use App\Modules\Access\FeatureAccess;
use App\Modules\Access\Level;
use App\Modules\Assistant\Assistant;
use App\Modules\Assistant\CrisisAlert;
use App\Modules\Assistant\TicketSuggester;
use App\Modules\ContactCenter\ChatService;
use App\Modules\ContactCenter\ContactCenterStats;
use App\Modules\ContactCenter\CrisisDetector;
use App\Modules\ContactCenter\HandoverService;
use App\Modules\ContactCenter\ReporterRegistration;
use App\Modules\Referral\ReferralService;
use App\Modules\WhatsApp\WhatsAppNumber;
use App\Modules\WhatsApp\WhatsAppPresenter;
use App\Services\AccountService;
use App\Services\AttachmentService;
use App\Services\AuditService;
use App\Services\Channels\ChannelAdapterManager;
use App\Services\DispositionEscalation;
use App\Services\DispositionService;
use App\Services\DuplicateTicketFinder;
use App\Services\MatrixService;
use App\Services\PublicChannels;
use App\Services\StaffRegistrationService;
use App\Services\StatsService;
use App\Services\TicketConversationService;
use App\Services\TicketService;
use App\Support\ChatSatisfaction;
use App\Support\Search;
use App\Support\SurveyQuestionnaire;
use App\Support\TicketFilters;
use App\Support\TicketIntake;
use App\Support\WhatsAppSettings;
use App\Support\XlsxWriter;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Panel admin Contact Center (Inertia). Memakai Service/Request yang SAMA dengan
 * /api/v1/admin (PRD D1) dan scoping peran yang SAMA (SEC-07).
 */
class AdminController extends Controller
{
    public function __construct(
        private readonly TicketService $tickets,
        private readonly ChannelAdapterManager $adapters,
        private readonly AttachmentService $attachments,
        private readonly ChatService $chat,
        private readonly AuditService $audit,
        private readonly StatsService $stats,
        private readonly AccountService $accounts,
        private readonly ContactCenterStats $contactCenterStats,
        private readonly StaffRegistrationService $registrations,
        private readonly ReferralService $referrals,
        private readonly DispositionService $dispositions,
    ) {}

    /* --------------------------- Matriks Rekap --------------------------- */

    public function matriks(Request $request, MatrixService $matrix): Response|RedirectResponse
    {
        // Beranda panel: admin tanpa fitur Matriks dibawa ke fitur pertama yang ia punya.
        if (! $request->user()->canFeature(Feature::Matriks)) {
            $home = FeatureAccess::home($request->user());

            return $home !== null
                ? redirect($home)
                : redirect('/admin/pengaturan')->with('error', 'Akun Anda belum diberi akses fitur apa pun. Hubungi Super Admin.');
        }

        $user = $request->user();
        $periode = TicketFilters::periode($request, defaultCurrentMonth: true);
        $sumbu = array_key_exists($request->string('sumbu')->toString(), MatrixService::SUMBU)
            ? $request->string('sumbu')->toString()
            : 'kanal';

        // Matriks = rekap pengaduan publik, sama dengan isi Manajemen Tiket;
        // tiket internal pegawai direkap di halaman Tiket Internal.
        // Daftar tiket: cakupan peran + periode + seluruh saringan tabel.
        $query = $this->scopedTickets(Ticket::query())
            ->public()
            ->with(['category', 'region', 'channel', 'assignee', 'unit:id,name,short_name']);

        TicketFilters::apply($query, $request, $periode);

        $perPage = min(max($request->integer('per_page', 10), 1), 100);
        if (! $this->applySorting($query, $request, $this->ticketSortMap())) {
            $this->defaultOrder($query);
        }
        $paginator = $query->paginate($perPage)->withQueryString();

        // Rekap: cakupan peran + saringan klik (provinsi, kanal, kategori, petugas, data pelapor).
        // Periode diterapkan MatrixService; status hanya menyaring daftar tiket.
        $scope = $this->matriksScope($request);

        $range = TicketFilters::range($periode);

        return Inertia::render('admin/matriks', [
            'tickets' => [
                'data' => collect($paginator->items())->map(fn (Ticket $t) => $this->ticketRow($t)),
                'meta' => $this->paginationMeta($paginator),
            ],
            // D-05: agregat SQL (tanpa memuat semua tiket).
            'rekap' => $matrix->build($scope, $range, $sumbu),
            'periode' => [
                'value' => $periode,
                'label' => $range ? TicketFilters::monthLabel($range[0]) : 'Semua waktu',
                'bulan_berjalan' => $periode === now()->format('Y-m'),
            ],
            'filters' => TicketFilters::props($request, $periode) + ['sumbu' => $sumbu],
            'chips' => TicketFilters::chips($request, $periode),
            'options' => $this->formOptions() + [
                'months' => $matrix->months($this->scopedTickets(Ticket::query())->public(), $periode),
            ],
            // Tanpa fitur Manajemen Tiket semua angka tiket kosong; layar menjelaskannya.
            'akses_tiket' => $user->canFeature(Feature::Tiket),
        ]);
    }

    /** Tiket rekap Matriks: cakupan peran + saringan klik, tanpa periode dan status. */
    private function matriksScope(Request $request): Builder
    {
        $province = $request->filled('provinsi') ? $request->string('provinsi')->toString() : null;

        return $this->scopedTickets(Ticket::query())
            ->public()
            ->when($request->filled('region_id'), fn ($q) => $q->where('region_id', $request->integer('region_id')))
            ->when($province, fn ($q) => TicketFilters::applyProvince($q, $province))
            ->when($request->filled('kanal'), fn ($q) => TicketIntake::applyKanal($q, $request->string('kanal')->toString()))
            ->when($request->filled('category_id'), fn ($q) => $q->where('category_id', $request->integer('category_id')))
            ->when($request->filled('petugas'), fn ($q) => $request->string('petugas')->toString() === 'none'
                ? $q->whereNull('assignee_id')
                : $q->where('assignee_id', $request->integer('petugas')))
            ->tap(fn ($q) => TicketFilters::applyDemographics($q, $request));
    }

    /**
     * Unduh seluruh rekap Matriks (CSV) sesuai periode dan saringan halaman:
     * angka utama, rekap per kanal/kategori/provinsi/petugas, dampak, dan
     * data pelapor. Hanya angka agregat, tanpa identitas pelapor.
     */
    public function matriksCsv(Request $request, MatrixService $matrix): StreamedResponse
    {
        $this->requireFeature(Feature::Matriks, Level::Lihat);

        $periode = TicketFilters::periode($request, defaultCurrentMonth: true);
        $range = TicketFilters::range($periode);
        $data = $matrix->exportData($this->matriksScope($request), $range);
        $saringan = collect(TicketFilters::chips($request, $periode))->pluck('label')->implode('; ');

        $this->audit->safe('matriks.diunduh', null, 'Rekap Matriks diunduh.');

        $angka = fn (int|float|null $n) => $n === null ? '-' : str_replace('.', ',', (string) $n);
        $persen = fn (int $n, int $dari) => $dari > 0 ? str_replace('.', ',', (string) round($n / $dari * 100, 1)).'%' : '0%';
        $status = collect(TicketStatus::cases());

        return response()->streamDownload(function () use ($data, $range, $saringan, $angka, $persen, $status) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            $t = $data['total'];

            fputcsv($out, ['Rekap Matriks Contact Center Kementerian Transmigrasi']);
            fputcsv($out, ['Periode', $range ? TicketFilters::monthLabel($range[0]) : 'Semua waktu']);
            fputcsv($out, ['Saringan', $saringan !== '' ? $saringan : 'Tidak ada']);
            fputcsv($out, ['Diunduh', now()->setTimezone('Asia/Jakarta')->format('d-m-Y H:i').' WIB']);
            fputcsv($out, []);

            fputcsv($out, ['ANGKA UTAMA']);
            fputcsv($out, ['Laporan masuk', $t['total']]);
            fputcsv($out, ['Jumlah pelapor (per orang)', $t['pelapor']]);
            fputcsv($out, ['Tiket berjalan', $t['counts']['baru'] + $t['counts']['verifikasi'] + $t['counts']['diproses'] + $t['counts']['ditunda']]);
            fputcsv($out, ['Lewat tenggat SLA', $t['ews']]);
            fputcsv($out, ['Selesai tepat waktu', $t['sla_pct'] === null ? '-' : $angka($t['sla_pct']).'%', "{$t['tepat']} dari {$t['selesai_sla']} tiket selesai"]);
            fputcsv($out, ['Rata-rata respons pertama (jam)', $angka($data['respons_jam'])]);
            fputcsv($out, ['Rata-rata lama penyelesaian (hari)', $angka($data['penyelesaian_hari'])]);

            $kolom = ['Pelapor', 'Laporan', ...$status->map(fn (TicketStatus $s) => $s->label())->values()->all(), 'Lewat tenggat', 'SLA tepat waktu'];
            $baris = fn (string $nama, array $m) => [
                $nama, $m['pelapor'], $m['total'],
                ...$status->map(fn (TicketStatus $s) => $m['counts'][$s->value] ?? 0)->values()->all(),
                $m['ews'], $m['sla_pct'] === null ? '-' : $angka($m['sla_pct']).'%',
            ];

            foreach ($data['rekap'] as $judul => $rows) {
                fputcsv($out, []);
                fputcsv($out, ['REKAP PER '.mb_strtoupper($judul)]);
                fputcsv($out, [$judul, ...$kolom]);
                foreach ($rows as $row) {
                    fputcsv($out, $baris($row['label'], $row));
                }
                fputcsv($out, $baris('Total', $t));
            }

            fputcsv($out, []);
            fputcsv($out, ['TINGKAT DAMPAK']);
            fputcsv($out, ['Dampak', 'Target', 'Tiket', 'Berjalan', 'Lewat tenggat', 'Selesai tepat waktu']);
            foreach ($data['dampak'] as $d) {
                fputcsv($out, [$d['label'], $d['target'], $d['tiket'], $d['berjalan'], $d['lewat'], "{$d['tepat']} dari {$d['selesai']}"]);
            }

            $demo = $data['demografi'];
            fputcsv($out, []);
            fputcsv($out, ['DATA PELAPOR', 'dibaca dari NIK yang diisi pelapor, tidak dicek ke Dukcapil; '.$demo['dari_nik'].' dari '.$demo['total'].' pelapor punya NIK terbaca']);
            fputcsv($out, ['Bagian', 'Kelompok', 'Jumlah pelapor', 'Persen']);
            foreach (['jenis_kelamin' => 'Jenis kelamin', 'usia' => 'Kelompok usia'] as $key => $bagian) {
                foreach ($demo[$key] as $row) {
                    fputcsv($out, [$bagian, $row['label'], $row['total'], $persen($row['total'], $demo['total'])]);
                }
            }
            fclose($out);
        }, 'rekap-matriks-'.($range ? $range[0]->format('Y-m') : 'semua').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /**
     * Unduh seluruh rekap Matriks sebagai Excel (.xlsx), isi sama dengan CSV
     * tetapi tiap bagian di sheet sendiri dengan judul kolom dan baris total.
     * Hanya angka agregat, tanpa identitas pelapor.
     */
    public function matriksXlsx(Request $request, MatrixService $matrix): \Illuminate\Http\Response
    {
        $this->requireFeature(Feature::Matriks, Level::Lihat);

        $periode = TicketFilters::periode($request, defaultCurrentMonth: true);
        $range = TicketFilters::range($periode);
        $data = $matrix->exportData($this->matriksScope($request), $range);
        $saringan = collect(TicketFilters::chips($request, $periode))->pluck('label')->implode('; ');

        $this->audit->safe('matriks.diunduh', null, 'Rekap Matriks diunduh (Excel).');

        $t = $data['total'];
        $pct = fn (int|float|null $p) => $p === null ? '-' : $p / 100;
        $status = collect(TicketStatus::cases());
        $periodeLabel = $range ? TicketFilters::monthLabel($range[0]) : 'Semua waktu';
        $x = new XlsxWriter;
        $P = XlsxWriter::PERSEN;
        $D = XlsxWriter::DESIMAL;

        $x->sheet('Ringkasan')->widths([38, 18, 40])
            ->row(['Rekap Matriks Contact Center Kementerian Transmigrasi'], XlsxWriter::JUDUL, 3)
            ->row(['Periode', $periodeLabel])
            ->row(['Saringan', $saringan !== '' ? $saringan : 'Tidak ada'])
            ->row(['Diunduh', now()->setTimezone('Asia/Jakarta')->format('d-m-Y H:i').' WIB'])
            ->blank()
            ->row(['Angka utama', 'Nilai', 'Keterangan'], XlsxWriter::KEPALA)
            ->row(['Laporan masuk', $t['total']])
            ->row(['Jumlah pelapor', $t['pelapor'], 'dihitung per orang'])
            ->row(['Tiket berjalan', $t['counts']['baru'] + $t['counts']['verifikasi'] + $t['counts']['diproses'] + $t['counts']['ditunda']])
            ->row(['Lewat tenggat SLA', $t['ews']])
            ->row(['Selesai tepat waktu', [$pct($t['sla_pct']), $P], "{$t['tepat']} dari {$t['selesai_sla']} tiket selesai"])
            ->row(['Rata-rata respons pertama (jam)', [$data['respons_jam'] ?? '-', $D]])
            ->row(['Rata-rata lama penyelesaian (hari)', [$data['penyelesaian_hari'] ?? '-', $D]])
            ->blank()
            ->row(['Hanya angka agregat, tanpa identitas pelapor. Rincian per kanal, kategori, provinsi, petugas, dampak, dan data pelapor ada di sheet berikutnya.'], XlsxWriter::REDUP, 3);

        $kolom = ['Pelapor', 'Laporan', ...$status->map(fn (TicketStatus $s) => $s->label())->values()->all(), 'Lewat tenggat', 'SLA tepat waktu'];
        $baris = fn (string $nama, array $m, bool $total = false) => [
            [$nama, $total ? XlsxWriter::TOTAL : XlsxWriter::NORMAL],
            ...array_map(fn ($v) => [$v, $total ? XlsxWriter::TOTAL : XlsxWriter::NORMAL], [
                $m['pelapor'], $m['total'],
                ...$status->map(fn (TicketStatus $s) => $m['counts'][$s->value] ?? 0)->values()->all(),
                $m['ews'],
            ]),
            [$pct($m['sla_pct']), $total ? XlsxWriter::TOTAL_PERSEN : $P],
        ];
        foreach ($data['rekap'] as $judul => $rows) {
            $x->sheet('Per '.mb_strtolower($judul))
                ->widths([34, 10, 10, ...array_fill(0, $status->count(), 12), 13, 15])
                ->row(['Rekap per '.mb_strtolower($judul).' · '.$periodeLabel], XlsxWriter::JUDUL, 4)
                ->row([$judul, ...$kolom], XlsxWriter::KEPALA)
                ->freezeRows(2);
            foreach ($rows as $row) {
                $x->row($baris($row['label'], $row));
            }
            $x->row($baris('Total', $t, true));
        }

        $x->sheet('Dampak')->widths([18, 16, 10, 12, 14, 22])
            ->row(['Tingkat dampak · '.$periodeLabel], XlsxWriter::JUDUL, 4)
            ->row(['Dampak', 'Target', 'Tiket', 'Berjalan', 'Lewat tenggat', 'Selesai tepat waktu'], XlsxWriter::KEPALA)
            ->freezeRows(2);
        foreach ($data['dampak'] as $d) {
            $x->row([$d['label'], $d['target'], $d['tiket'], $d['berjalan'], $d['lewat'], "{$d['tepat']} dari {$d['selesai']}"]);
        }

        $demo = $data['demografi'];
        $x->sheet('Data pelapor')->widths([18, 20, 16, 12])
            ->row(['Data pelapor · '.$periodeLabel], XlsxWriter::JUDUL, 4)
            ->row(["Dibaca dari NIK yang diisi pelapor, tidak dicek ke Dukcapil. {$demo['dari_nik']} dari {$demo['total']} pelapor punya NIK terbaca."], XlsxWriter::REDUP, 4)
            ->row(['Bagian', 'Kelompok', 'Jumlah pelapor', 'Persen'], XlsxWriter::KEPALA);
        foreach (['jenis_kelamin' => 'Jenis kelamin', 'usia' => 'Kelompok usia'] as $key => $bagian) {
            foreach ($demo[$key] as $row) {
                $x->row([$bagian, $row['label'], $row['total'], [$demo['total'] > 0 ? $row['total'] / $demo['total'] : 0, $P]]);
            }
        }

        $nama = 'rekap-matriks-'.($range ? $range[0]->format('Y-m') : 'semua').'.xlsx';

        return response($x->build(), 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => 'attachment; filename="'.$nama.'"',
            'Cache-Control' => 'no-store',
        ]);
    }

    /** Unduh rekap data pelapor (jenis kelamin dan usia) sesuai periode dan saringan Matriks. */
    public function matriksDemografiCsv(Request $request, MatrixService $matrix): StreamedResponse
    {
        $this->requireFeature(Feature::Matriks, Level::Lihat);

        $periode = TicketFilters::periode($request, defaultCurrentMonth: true);
        $range = TicketFilters::range($periode);
        $data = $matrix->demographicsFor($this->matriksScope($request), $range);
        $saringan = collect(TicketFilters::chips($request, $periode))->pluck('label')->implode('; ');

        $this->audit->safe('matriks.demografi_diunduh', null, 'Rekap data pelapor Matriks diunduh.');

        return response()->streamDownload(function () use ($data, $range, $saringan) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Rekap data pelapor Contact Center Kementerian Transmigrasi']);
            fputcsv($out, ['Periode', $range ? TicketFilters::monthLabel($range[0]) : 'Semua waktu']);
            fputcsv($out, ['Saringan', $saringan !== '' ? $saringan : 'Tidak ada']);
            fputcsv($out, ['Jumlah pelapor', $data['total'], 'dihitung per orang']);
            fputcsv($out, ['Pelapor dengan NIK terbaca', $data['dari_nik'], 'jenis kelamin dan usia dibaca dari NIK yang diisi pelapor, tidak dicek ke Dukcapil']);
            fputcsv($out, []);
            fputcsv($out, ['Bagian', 'Kelompok', 'Jumlah pelapor', 'Persen']);
            foreach (['jenis_kelamin' => 'Jenis kelamin', 'usia' => 'Kelompok usia'] as $key => $bagian) {
                foreach ($data[$key] as $row) {
                    $pct = $data['total'] > 0 ? round($row['total'] / $data['total'] * 100, 1) : 0;
                    fputcsv($out, [$bagian, $row['label'], $row['total'], str_replace('.', ',', (string) $pct).'%']);
                }
            }
            fclose($out);
        }, 'rekap-data-pelapor-'.($range ? $range[0]->format('Y-m') : 'semua').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /* -------------------------- Manajemen Tiket ------------------------- */

    public function tickets(Request $request): Response
    {
        $this->requireFeature(Feature::Tiket, Level::Lihat);

        $query = $this->scopedTickets(Ticket::query())
            ->public()
            ->with(['category', 'region', 'channel', 'assignee', 'unit:id,name,short_name', 'waitingDisposition.unit:id,name,short_name']);

        // Periode opsional (mis. dari klik sel Matriks Rekapitulasi).
        $periode = TicketFilters::periode($request);
        TicketFilters::apply($query, $request, $periode);

        // Tab petugas layanan: disposisi aktif yang melewati tenggat unit.
        $disposisiLewat = $request->string('disposisi')->toString() === 'lewat';
        if ($disposisiLewat) {
            DispositionService::scopeOverdue($query->whereIn('status', TicketFilters::openStatuses()));
        }

        $perPage = min(max($request->integer('per_page', 15), 1), 100);
        if (! $this->applySorting($query, $request, $this->ticketSortMap())) {
            $this->defaultOrder($query);
        }
        $paginator = $query->paginate($perPage)->withQueryString();

        return Inertia::render('admin/tiket', [
            'tickets' => [
                'data' => collect($paginator->items())->map(fn (Ticket $t) => $this->ticketRow($t)),
                'meta' => $this->paginationMeta($paginator),
            ],
            'filters' => TicketFilters::props($request, $periode) + ['disposisi' => $disposisiLewat ? 'lewat' : ''],
            'chips' => TicketFilters::chips($request, $periode),
            'statuses' => collect(TicketStatus::cases())->mapWithKeys(fn (TicketStatus $s) => [$s->value => $s->label()]),
            'impacts' => collect(TicketImpact::cases())->mapWithKeys(fn (TicketImpact $i) => [$i->value => $i->label()]),
            // Jumlah per tab cepat (cakupan peran, tanpa saringan lain).
            'tab_counts' => $this->ticketTabCounts(),
            // Cakupan tiket admin: "unit" = petugas bidang (tab Perlu diterima).
            'cakupan' => FeatureAccess::ticketScope($request->user()),
        ]);
    }

    /** @return array<string, int> */
    private function ticketTabCounts(): array
    {
        $base = fn () => $this->scopedTickets(Ticket::query())->public();
        $open = TicketFilters::openStatuses();

        return [
            'semua' => $base()->count(),
            'aktif' => $base()->whereIn('status', $open)->count(),
            // Ditunda tidak dihitung lewat SLA.
            'ews' => $base()->whereIn('status', TicketFilters::slaRunningStatuses())->whereNotNull('sla_due_at')->where('sla_due_at', '<', now())->count(),
            'sla_segera' => $base()->whereIn('status', TicketFilters::slaRunningStatuses())->whereBetween('sla_due_at', [now(), now()->addHours(max(1, EwsCheckCommand::warningHours()))])->count(),
            'tunda_lewat' => $base()->pausedOverdue()->count(),
            'belum' => $base()->whereIn('status', $open)->whereNull('assignee_id')->count(),
            'belum_disposisi' => $base()->whereIn('status', $open)->whereNull('unit_id')->count(),
            'dikembalikan' => $base()->whereIn('status', $open)->returnedByUnit()->count(),
            'perlu_diterima' => $base()->whereIn('status', $open)->awaitingAcceptance()->count(),
            'disposisi_lewat' => DispositionService::scopeOverdue($base()->whereIn('status', $open))->count(),
            'selesai' => $base()->where('status', TicketStatus::Selesai->value)->count(),
            'tinjau' => $base()->needsReview()->count(),
        ];
    }

    public function showTicket(Ticket $ticket): Response
    {
        $this->authorize('view', $ticket);

        $ticket->load(['category', 'region', 'channel', 'assignee', 'unit', 'histories.actor', 'replies.author', 'dispositions.unit', 'dispositions.assigner', 'dispositions.closer', 'dispositions.acceptor', 'survey', 'reviewer']);
        $canDispose = request()->user()->canFeature(Feature::Disposisi, Level::Kelola);
        $aktif = $ticket->dispositions->first(fn (TicketDisposition $d) => $d->isActive());
        $canRespond = $aktif !== null && request()->user()->can('respondDisposition', $ticket);
        $open = $ticket->status instanceof TicketStatus && $ticket->status->isOpen();

        return Inertia::render('admin/tiket-detail', [
            'ticket' => $this->ticketDetail($ticket),
            'statuses' => collect(TicketStatus::cases())->mapWithKeys(fn (TicketStatus $s) => [$s->value => $s->label()]),
            // Akses Lihat saja: formulir tanggapan, status, dan tinjau ulang disembunyikan.
            'boleh_kelola' => request()->user()->can('update', $ticket),
            // Petugas unit pada tiket unitnya yang sudah ditutup: catatan internal
            // tetap boleh, dan tinjau ulang (tandai ditinjau / buka kembali).
            'boleh_catat' => request()->user()->can('note', $ticket),
            'boleh_tinjau' => request()->user()->can('review', $ticket),
            // Pindahkan ke rekan satu unit: tiket terbuka yang disposisinya sudah diterima.
            'pindah_petugas' => $open && $aktif?->status === TicketDisposition::STATUS_ACCEPTED && request()->user()->can('update', $ticket)
                ? ['rekan' => app(DispositionService::class)->colleagues($ticket)]
                : null,
            // Disposisi ke Unit Kerja: butuh fitur Disposisi (Kelola).
            'disposisi' => [
                'boleh_ubah' => $canDispose,
                // Petugas unit: Terima (bila menunggu) / Kembalikan (selama aktif).
                'boleh_terima' => $canRespond && $aktif->status === TicketDisposition::STATUS_WAITING,
                'boleh_kembalikan' => $canRespond,
                // Petugas unit baru bisa menanggapi setelah menerima.
                'perlu_terima' => ! $canDispose && FeatureAccess::ticketScope(request()->user()) === FeatureAccess::SCOPE_UNIT
                    && $aktif?->status === TicketDisposition::STATUS_WAITING,
                'diterima_oleh' => $aktif?->acceptor?->name,
                'unit_options' => $canDispose ? Unit::dispositionOptions() : [],
                'riwayat' => $ticket->dispositions->map(fn (TicketDisposition $d) => [
                    'id' => $d->id,
                    'unit' => $d->unit?->name,
                    'status' => $d->status,
                    'status_label' => $d->label(),
                    'aktif' => $d->isActive(),
                    'catatan' => $d->note,
                    'tenggat' => $d->due_at?->toIso8601String(),
                    // Disposisi berjalan yang melewati tenggat unit.
                    'lewat_tenggat' => $open && $d->isActive() && $d->due_at !== null && $d->due_at->isPast(),
                    'oleh' => $d->assigner?->name,
                    'pada' => $d->created_at?->toIso8601String(),
                    'ditutup_oleh' => $d->closer?->name,
                    'ditutup_pada' => $d->closed_at?->toIso8601String(),
                    'alasan' => $d->return_reason,
                ])->values(),
            ],
            'duplikat' => $this->duplicateInfo($ticket, $open),
            'chat' => $this->ticketChat($ticket),
            // Kartu WhatsApp: nomor warga, pesan siap salin, kabar status (nomor tersembunyi bila identitas pelapor dirahasiakan).
            'whatsapp' => $ticket->hidesReporterFrom(request()->user()) ? null : app(WhatsAppPresenter::class)->ticketCard($ticket, request()->user()),
            'rujukan' => $this->ticketReferrals($ticket),
            'survei' => $ticket->survey ? SurveyQuestionnaire::describe($ticket->survey) : null,
            'tinjau' => $ticket->review_requested_at === null ? null : [
                'perlu' => $ticket->needsReview(),
                'alasan' => Ticket::REVIEW_REASONS[$ticket->review_reason] ?? null,
                'diminta' => $ticket->review_requested_at->toIso8601String(),
                'ditinjau' => $ticket->reviewed_at?->toIso8601String(),
                'oleh' => $ticket->reviewer?->name,
            ],
        ]);
    }

    /**
     * Percakapan asal tiket, agar petugas unit mengawal warga langsung dari
     * halaman tiket tanpa perlu akses Pesan Masuk.
     *
     * @return array<string, mixed>|null
     */
    private function ticketChat(Ticket $ticket): ?array
    {
        $user = request()->user();
        $conversation = ChatConversation::query()->with(['user', 'assignee:id,name'])->where('ticket_id', $ticket->id)->latest('id')->first();
        if ($conversation === null) {
            return null;
        }
        $conversation->setRelation('ticket', $ticket);
        if (! TicketConversationService::mayView($user, $conversation)) {
            return null;
        }
        // Satu warga satu utas: hanya sesi tempat tiket ini dibuat yang ditampilkan,
        // bukan obrolan lain sebelum atau sesudahnya.
        $reopened = $conversation->reopened_at;
        $movedOn = $reopened !== null && $ticket->created_at?->lessThan($reopened);
        $session = $reopened === null ? null : fn ($q) => $q->where('created_at', $movedOn ? '<' : '>=', $reopened);
        if (! $movedOn) {
            $this->markReadIfHandler($user, $conversation);
        }

        return [
            'id' => $conversation->id,
            'nama' => $conversation->participantName(),
            'ditutup' => $movedOn || ($conversation->isClosed() && ! $conversation->hasOpenTicket()),
            'petugas' => $conversation->assignee?->name,
            'boleh_balas' => ! $movedOn && TicketConversationService::mayHandle($user, $conversation),
            'boleh_tutup' => ! $movedOn && ! $conversation->isClosed() && $user->can('update', $ticket),
            'tunggu_warga' => $movedOn ? null : self::waitingInfo($conversation),
            'pengingat_teks' => ChatService::NUDGE_TEXT,
            'messages' => $this->threadMessages($conversation, $session),
        ];
    }

    /** @return list<array<string, mixed>> */
    private function ticketReferrals(Ticket $ticket): array
    {
        return Referral::query()->with('portal:id,name,proof_label')->where('ticket_id', $ticket->id)->latest('id')->get()
            ->map(fn (Referral $r) => [
                'kode' => $r->code,
                'portal' => $r->portal?->name,
                'jenis' => $r->report_type,
                'status' => $r->status,
                'status_label' => $r->label(),
                'bukti' => $r->external_ref,
                'bukti_label' => $r->portal?->proof_label ?: 'Nomor bukti',
                'ringkasan' => $r->summary,
                'url' => request()->user()->canFeature(Feature::Rujukan) ? '/admin/rujukan?milik=semua&tab=semua&rujukan='.$r->code : null,
            ])->all();
    }

    /** Tautkan tiket sebagai aduan duplikat dari tiket lain, lalu tutup. */
    public function linkDuplicate(Request $request, Ticket $ticket): RedirectResponse
    {
        $this->authorize('update', $ticket);

        $data = $request->validate([
            'induk' => ['required', 'string', 'max:40'],
            'note' => ['nullable', 'string', 'max:1000'],
        ], [
            'induk.required' => 'Pilih atau tulis nomor tiket induk.',
        ]);

        $parent = $this->scopedTickets(Ticket::query())
            ->where('ticket_no', mb_strtoupper(trim($data['induk'])))
            ->first();
        if ($parent === null) {
            return back()->withErrors(['induk' => 'Tiket induk tidak ditemukan atau tidak bisa Anda buka.']);
        }

        $this->tickets->linkDuplicate($ticket, $parent, $request->user(), $data['note'] ?? null);

        $this->audit->safe('ticket.duplicate_linked', $ticket, "Tiket {$ticket->ticket_no} ditautkan sebagai duplikat.", [
            'induk' => $ticket->duplicateOf()->value('ticket_no'),
        ]);

        return back()->with('success', 'Tiket ditautkan sebagai aduan duplikat dan ditutup.');
    }

    /** Lepas tautan duplikat; tiket dibuka kembali untuk diverifikasi. */
    public function unlinkDuplicate(Request $request, Ticket $ticket): RedirectResponse
    {
        $this->authorize('update', $ticket);

        $this->tickets->unlinkDuplicate($ticket, $request->user());
        $this->audit->safe('ticket.duplicate_unlinked', $ticket, "Tautan duplikat tiket {$ticket->ticket_no} dilepas.");

        return back()->with('success', 'Tautan duplikat dilepas. Tiket dibuka kembali untuk diverifikasi.');
    }

    /** Tutup permintaan tinjau ulang dari survei tanpa membuka kembali tiket. */
    public function markReviewed(Request $request, Ticket $ticket): RedirectResponse
    {
        // Petugas unit yang menangani tiket tertutup juga boleh (TicketPolicy::review).
        if ($request->user()->cannot('review', $ticket)) {
            $this->authorize('update', $ticket);
        }

        if (! $ticket->needsReview()) {
            return back()->with('error', 'Tiket ini tidak sedang menunggu tinjau ulang.');
        }

        $data = $request->validate(['note' => ['nullable', 'string', 'max:1000']]);
        $ticket->forceFill(['reviewed_at' => now(), 'reviewed_by' => $request->user()->id])->save();

        if (filled($data['note'] ?? null)) {
            $this->tickets->reply($ticket, $data['note'], $request->user(), false);
        }

        $this->audit->safe('ticket.reviewed', $ticket, "Tinjau ulang tiket {$ticket->ticket_no} ditutup tanpa membuka kembali tiket.");

        return back()->with('success', 'Tinjau ulang ditandai selesai.');
    }

    public function updateStatus(UpdateTicketStatusRequest $request, Ticket $ticket): RedirectResponse
    {
        // Tinjau ulang: petugas unit yang menangani tiket tertutup boleh membukanya
        // kembali (dari Selesai/Ditolak hanya transisi buka kembali yang diizinkan).
        if ($request->user()->cannot('review', $ticket)) {
            $this->authorize('update', $ticket);
        }

        $this->tickets->changeStatus(
            $ticket,
            TicketStatus::from($request->validated('status')),
            $request->user(),
            $request->validated('note'),
            ['reason' => $request->validated('pause_reason'), 'eta' => $request->validated('resume_eta')],
        );

        $this->audit->safe('ticket.status_changed', $ticket, "Status tiket {$ticket->ticket_no} diubah.", [
            'status' => $request->validated('status'),
        ]);

        return back()->with('success', 'Status tiket diperbarui.');
    }

    public function reply(Request $request, Ticket $ticket): RedirectResponse
    {
        // Catatan internal juga boleh oleh petugas unit pada tiket unitnya yang
        // sudah ditutup (TicketPolicy::note); balasan ke pelapor tetap butuh `reply`.
        $isPublic = $request->boolean('is_public', true);
        if ($isPublic || $request->user()->cannot('note', $ticket)) {
            $this->authorize('reply', $ticket);
        }

        $data = $request->validate([
            'body' => ['required', 'string', 'max:5000'],
            'is_public' => ['nullable', 'boolean'],
        ]);

        $this->tickets->reply($ticket, $data['body'], $request->user(), $isPublic);

        $this->audit->safe('ticket.replied', $ticket, "Tanggapan pada tiket {$ticket->ticket_no}.");

        return back()->with('success', $isPublic ? 'Tanggapan terkirim.' : 'Catatan internal disimpan.');
    }

    /** Unduh lampiran tiket (SEC-09) — hanya petugas ter-otorisasi. */
    public function attachment(Ticket $ticket): mixed
    {
        $this->authorize('view', $ticket);

        $file = $this->attachments->file($ticket->attachment_path);
        abort_if($file === null, 404);

        $this->audit->safe('ticket.attachment_downloaded', $ticket, "Lampiran tiket {$ticket->ticket_no} diunduh.");

        return response()->download($file->getPathname(), basename($ticket->attachment_path));
    }

    /* --------------------------- Tiket Internal -------------------------- */

    /** Tiket internal pegawai: admin dengan fitur Tiket Internal (TicketPolicy::viewInternal). */
    public function internal(Request $request): Response
    {
        $this->authorize('viewInternal', Ticket::class);

        $query = $this->scopedTickets(Ticket::query())->internal()->with(['category', 'assignee:id,name', 'unit:id,name,short_name']);

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }
        if ($request->filled('q')) {
            Search::apply($query, ['title', 'ticket_no', 'reporter_name', 'reporter_unit'], $request->string('q')->toString());
        }

        $perPage = min(max($request->integer('per_page', 15), 1), 100);
        if (! $this->applySorting($query, $request, $this->ticketSortMap())) {
            $this->defaultOrder($query);
        }
        $paginator = $query->paginate($perPage)->withQueryString();

        $base = $this->scopedTickets(Ticket::query())->internal();

        $topCategory = (clone $base)
            ->select('category_id', DB::raw('count(*) as total'))
            ->whereNotNull('category_id')
            ->groupBy('category_id')
            ->orderByDesc('total')
            ->with('category')
            ->first();

        return Inertia::render('admin/internal', [
            'tickets' => [
                'data' => collect($paginator->items())->map(fn (Ticket $t) => [
                    'nomor' => $t->ticket_no,
                    'judul' => $t->title,
                    'nama' => $this->hidesReporter($t) ? Ticket::maskName($t->reporter_name) : $t->reporter_name,
                    'kontak' => $this->hidesReporter($t) ? self::maskPhone($t->reporter_phone) : $t->reporter_phone,
                    'nip' => $t->reporter_nip,
                    'unit' => $t->reporter_unit,
                    'lokasi' => $t->location,
                    'kategori' => $t->category?->name,
                    'urgensi' => $t->impact?->label(),
                    'impact' => $t->impact?->value,
                    'status' => $t->status?->value,
                    'status_label' => $t->status?->label(),
                    'petugas' => $t->assignee?->name,
                    'created_at' => $t->created_at?->toIso8601String(),
                    'tenggat_sla' => $t->sla_due_at?->toIso8601String(),
                    'overdue' => $t->isOverdue(),
                ]),
                'meta' => $this->paginationMeta($paginator),
            ],
            'stats' => [
                'today' => $this->stats->todayCount($base),
                'this_month' => $this->stats->thisMonthCount($base),
                'top_category' => $topCategory?->category?->name ?? '—',
                'avg_resolution_hours' => $this->stats->averageResolutionHours($base),
                'berjalan' => (clone $base)->whereIn('status', TicketFilters::openStatuses())->count(),
                'ews' => (clone $base)->whereIn('status', TicketFilters::openStatuses())->whereNotNull('sla_due_at')->where('sla_due_at', '<', now())->count(),
            ],
            'filters' => [
                'q' => $request->string('q')->toString(),
                'status' => $request->string('status')->toString(),
                'sort' => $request->string('sort')->toString(),
            ],
            'statuses' => collect(TicketStatus::cases())->mapWithKeys(fn (TicketStatus $s) => [$s->value => $s->label()]),
        ]);
    }

    /* --------------------------- Input Manual ---------------------------- */

    public function inputManualForm(Request $request): Response|RedirectResponse
    {
        $this->authorize('create', Ticket::class);

        $user = $request->user();
        $conversation = $request->integer('percakapan')
            ? ChatConversation::query()->with('user')->find($request->integer('percakapan'))
            : null;
        // Isi percakapan memuat identitas warga: hanya petugas yang boleh membacanya.
        abort_if($conversation !== null && ! TicketConversationService::mayView($user, $conversation), 403);

        // Percakapan yang sudah jadi tiket atau sudah ditutup tidak bisa diterbitkan lagi.
        if ($conversation !== null && ($refusal = $this->conversationTicketRefusal($conversation))) {
            return redirect()->route('admin.chat', ['conversation' => $conversation->id])->with('error', $refusal);
        }

        $bolehInternal = StoreInputManualRequest::mayRecordInternal($user);

        return Inertia::render('admin/input-manual', [
            'options' => $this->formOptions(),
            // Jenis laporan (SPEC-WBS §8). Jenis yang tidak boleh dipakai tetap tampil.
            'jenis_opsi' => StoreInputManualRequest::jenisOptions($user),
            // Pilihan formulir internal pegawai, hanya untuk yang boleh mencatatnya.
            'internal' => $bolehInternal ? [
                'units' => StorePengaduanInternalRequest::units(),
                'categories' => StorePengaduanInternalRequest::CATEGORIES,
            ] : null,
            // Laporan WBS tidak dicatat di sini: pemegang fitur WBS (Kelola) diarahkan
            // ke formulirnya, admin lain mendapat tautan formulir publik untuk pelapor.
            'wbs' => [
                'boleh_catat' => $user->canFeature(Feature::Wbs, Level::Kelola),
                'url_publik' => url('/wbs'),
            ],
            // Tiket dari percakapan contact center: formulir diisi dari ringkasan AI.
            'prefill' => $conversation ? $this->ticketPrefill($conversation) : null,
            // Target SLA per dampak (Pedoman Layanan) untuk panduan petugas di formulir.
            'impacts' => collect([TicketImpact::Kritis, TicketImpact::Tinggi, TicketImpact::Sedang, TicketImpact::Rendah])->map(fn (TicketImpact $i) => [
                'value' => $i->value,
                'label' => $i->label(),
                'respons_jam' => $i->responseHours(),
                'selesai_hari' => $i->resolveDays(),
            ])->all(),
        ]);
    }

    public function storeManual(StoreInputManualRequest $request): RedirectResponse
    {
        $this->authorize('create', Ticket::class);

        $conversationId = $request->validated('percakapan_id');
        if (! $conversationId) {
            // A-11: admin kawasan dipaksa ke kawasannya; lampiran & sumber disimpan.
            // Jenis "Internal pegawai" menjadi tiket internal (izin dicek di request).
            $ticket = $this->tickets->create($request->ticketData($request->user()));
            $this->audit->safe('ticket.created_manual', $ticket, "Tiket {$ticket->ticket_no} dibuat lewat input manual.");

            // Langsung ke tiket barunya (kode akses bisa disalin untuk pelapor);
            // petugas tanpa akses melihat tiket itu kembali ke formulir kosong.
            return ($request->user()->can('view', $ticket)
                ? redirect()->route('admin.tiket.show', $ticket->ticket_no)
                : redirect()->route('admin.input-manual'))
                ->with('success', "Tiket {$ticket->ticket_no} berhasil diterbitkan dari input manual.");
        }

        // Dari chat: percakapan dikunci dulu, baru tiket dibuat. Dua petugas
        // yang menekan "Terbitkan tiket" bersamaan (atau dari halaman lama)
        // tidak menghasilkan tiket ganda untuk satu aduan.
        $conversation = ChatConversation::query()->findOrFail($conversationId);
        $user = $request->user();
        abort_unless(TicketConversationService::mayView($user, $conversation), 403);
        $portal = $request->validated('portal') ? Portal::query()->where('code', $request->validated('portal'))->firstOrFail() : null;
        $reportType = $request->validated('jenis_rujukan');
        if ($portal !== null && $portal->reportTypeList() !== [] && $portal->reportType($reportType) === null) {
            throw ValidationException::withMessages(['jenis_rujukan' => 'Pilih jenis laporan agar warga tahu data yang harus diisi.']);
        }
        $unit = $request->validated('unit_id') ? Unit::query()->findOrFail($request->validated('unit_id')) : null;
        if ($unit !== null) {
            $this->requireFeature(Feature::Disposisi, Level::Kelola);
        }

        $ticket = $this->chat->locked($conversation, function (ChatConversation $conversation) use ($request, $user, $portal, $reportType): Ticket|string {
            if ($refusal = $this->conversationTicketRefusal($conversation)) {
                return $refusal;
            }

            // NIK, surel, dan nomor HP dari formulir data pelapor yang diisi warga.
            $data = $request->ticketData($user);
            $profile = $conversation->reporter_profile ?? [];
            $data['reporter_nik'] = $data['reporter_nik'] ?? ($profile['nik'] ?? null);
            $data['reporter_email'] = $data['reporter_email'] ?? ($profile['surel'] ?? null);
            $data['reporter_phone'] = $data['reporter_phone'] ?? ($profile['telepon'] ?? null);
            // Alert krisis (bencana, kejahatan, ancaman nyawa): tiket otomatis berdampak Kritis.
            if ($conversation->crisis_flagged_at !== null) {
                $data['impact'] = TicketImpact::Kritis->value;
            }
            if ($conversation->isWhatsApp()) {
                $data['source'] = 'whatsapp';
                $data['history_note'] = "Dicatat oleh {$user->name} dari WhatsApp Contact Center ({$conversation->kode}).";
                $data['reporter_phone'] = $data['reporter_phone'] ?? ($conversation->wa_number ? WhatsAppNumber::display($conversation->wa_number) : null);
            }

            // Petugas sudah memeriksa percakapannya, jadi tiket tidak mulai dari "Menunggu".
            $ticket = $this->tickets->create($data + ($portal !== null
                ? ['status' => TicketStatus::Diproses, 'status_note' => "Diverifikasi {$user->name} dari percakapan, dirujuk ke {$portal->name}."]
                : ['status' => TicketStatus::Verifikasi, 'status_note' => "Diverifikasi {$user->name} dari percakapan."]));
            $this->audit->safe('ticket.created_manual', $ticket, "Tiket {$ticket->ticket_no} dibuat lewat input manual.");

            // Penanya yang sudah punya akun (login, atau didaftarkan petugas
            // dari percakapan ini) tercatat sebagai pelapor tiket.
            if ($account = $this->registrations->accountFor($conversation)) {
                $this->registrations->linkTicket($ticket, $account);
            }

            // Percakapan tetap terbuka dan dikawal sampai tiketnya selesai.
            $this->referrals->closeForConversation($conversation, $user, "Dilanjutkan dengan tiket {$ticket->ticket_no}.");
            if ($conversation->isWithAssistant() || $conversation->assigned_to === null) {
                $this->chat->takeOver($conversation, $user->id);
            }
            $conversation->forceFill(['ticket_id' => $ticket->id, 'suggested_portal' => null])->save();
            $conversation->setRelation('ticket', $ticket);

            $this->chat->send($conversation, "Tiket {$ticket->ticket_no} telah diterbitkan untuk laporan Anda. Petugas mengawal laporan ini sampai selesai; tanyakan perkembangannya di chat ini atau di halaman Lacak Tiket.", 'system', null, [
                'kind' => 'tiket_terbit',
                'tiket' => ['nomor' => $ticket->ticket_no, 'url' => '/lacak/'.$ticket->ticket_no],
            ]);

            if ($portal !== null) {
                $referral = $this->referrals->create($portal, $conversation, $conversation->ai_summary ?? $ticket->title, $user, $ticket, $reportType);
                $this->referrals->sendCard($referral->load(['portal', 'assignee', 'ticket']), $conversation, $request->validated('catatan_warga'));
                $this->audit->safe('chat.referred', $conversation, "Percakapan #{$conversation->id} dirujuk ke {$portal->name} ({$referral->code}).");
            }
            $this->chat->markReadByAdmin($conversation);

            return $ticket;
        });

        if (is_string($ticket)) {
            return redirect()
                ->route('admin.chat', ['conversation' => $conversation->id])
                ->with('error', $ticket);
        }

        if ($unit !== null) {
            $this->dispositions->dispose($ticket, $unit, $user, $request->validated('catatan_disposisi'));
        }

        return redirect()
            ->route('admin.chat', ['conversation' => $conversation->id])
            ->with('success', "Tiket {$ticket->ticket_no} diterbitkan"
                .($portal !== null ? ", warga dirujuk ke {$portal->name}" : '')
                .($unit !== null ? ", didisposisikan ke {$unit->displayName()}" : '').'.');
    }

    /** Alasan tiket tidak boleh diterbitkan dari percakapan ini, atau null bila boleh. */
    private function conversationTicketRefusal(ChatConversation $conversation): ?string
    {
        // Tiket lama yang sudah selesai tidak menghalangi laporan baru di percakapan yang sama.
        if ($conversation->hasOpenTicket() || ($conversation->isClosed() && $conversation->ticket_id !== null)) {
            return "Percakapan ini sudah jadi tiket {$conversation->ticket?->ticket_no}; tiket tidak diterbitkan dua kali.";
        }

        if ($conversation->isClosed()) {
            return 'Percakapan ini sudah ditutup, jadi tiket tidak bisa diterbitkan darinya. Bila laporan perlu ditindaklanjuti, catat lewat Input Manual tanpa percakapan.';
        }

        return null;
    }

    /** @return array<string, mixed> */
    private function ticketPrefill(ChatConversation $conversation): array
    {
        $summary = trim((string) $conversation->ai_summary);
        $wargaMessages = $conversation->messages()->getQuery()
            ->whereIn('sender_type', ['user', 'guest'])
            ->reorder('id')
            ->limit(10)
            ->pluck('body')
            ->implode("\n- ");
        $contact = (string) $conversation->contact;

        return [
            'percakapan_id' => $conversation->id,
            'referensi' => $conversation->reference,
            'nama' => $conversation->participantName(),
            'telepon' => preg_match('/^[\d\s.+-]+$/', $contact) ? $contact : ($conversation->isWhatsApp() ? '+'.$conversation->wa_number : ''),
            // Asal pengaduan dari kartu Kenalan di chat.
            'provinsi' => $conversation->province,
            'lokasi' => $conversation->location,
            'judul' => Str::limit($summary !== '' ? Str::before($summary, '.') : 'Aduan dari live chat', 120, ''),
            'uraian' => trim(($summary !== '' ? "Ringkasan asisten: {$summary}\n\n" : '').($conversation->isWhatsApp() ? 'Pesan warga di WhatsApp' : 'Pesan warga di live chat').":\n- {$wargaMessages}"),
        ];
    }

    /* ------------------------------ Chat --------------------------------- */

    /**
     * Live chat panel admin.
     *
     * Catatan otorisasi (A-05): percakapan chat TIDAK terikat kawasan (warga
     * dan tamu belum memilih kawasan saat membuka chat), sehingga SEMUA admin —
     * super admin maupun admin kawasan — dapat melihat & membalas semua
     * percakapan. Ini perilaku yang disengaja; kanal broadcast `chat.{id}`
     * mengikuti aturan yang sama (routes/channels.php).
     */
    public function chat(Request $request): Response
    {
        $this->requireFeature(Feature::PesanMasuk, Level::Lihat);

        // Tab Kotak Masuk. Percakapan petugas yang terbuka dibagi dua: pesan
        // terakhir warga belum dibalas ("menunggu") dan sudah dibalas petugas.
        $staffOpen = fn ($q) => $q->whereNull('closed_at')->where('handled_by', ChatConversation::HANDLED_STAFF);
        $openTicket = fn ($t) => $t->whereIn('status', TicketFilters::openStatuses());
        $noTicket = fn ($q) => $q->whereDoesntHave('ticket', $openTicket);
        // Percakapan bertiket kembali ke "menunggu" hanya bila warga menulis dan belum ada petugas unit yang memegang.
        $unhandled = fn ($q) => $q->where(fn ($w) => $w->whereDoesntHave('ticket', $openTicket)
            ->orWhere(fn ($o) => $o->where('unread_admin', '>', 0)->whereHas('ticket', fn ($t) => $t->whereNull('assignee_id'))));
        $tabs = [
            'menunggu' => fn ($q) => $unhandled($staffOpen($q))->whereNot(fn ($w) => self::answeredByStaff($w)),
            'dibalas' => fn ($q) => self::answeredByStaff($noTicket($staffOpen($q))),
            // Sudah jadi tiket dan masih dikawal sampai selesai.
            'tiket' => fn ($q) => $q->whereNull('closed_at')->withOpenTicket(),
            'ai' => fn ($q) => $q->whereNull('closed_at')->where('handled_by', ChatConversation::HANDLED_AI),
            'selesai' => fn ($q) => $q->whereNotNull('closed_at'),
            'semua' => fn ($q) => $q,
        ];
        // Akun unit hanya melihat percakapan yang tiketnya sudah sampai ke unitnya.
        $viewer = $request->user();
        $tabs = array_map(fn (\Closure $scope) => fn ($q) => $scope($q->visibleTo($viewer)), $tabs);
        $tab = $request->string('tab')->toString();
        if (! array_key_exists($tab, $tabs)) {
            $tab = 'menunggu';
        }
        // Pencarian di server: nama, isi pesan, ringkasan, atau nomor REF.
        $search = Str::limit(trim($request->string('q')->toString()), 100, '');
        $filtered = fn ($q) => $search === '' ? $q : self::searchConversations($q, $search);
        $scoped = fn () => $filtered($tabs[$tab](ChatConversation::query()));

        // Tidak memilih percakapan otomatis: membuka halaman tidak boleh
        // menandai pesan dibaca sebelum petugas benar-benar membukanya.
        $activeId = $request->integer('conversation') ?: null;

        // Tandai dibaca DULU, baru susun daftar — agar badge percakapan aktif
        // langsung hilang pada respons yang sama (bukan menunggu reload).
        if ($activeId && ($conversation = ChatConversation::query()->visibleTo($viewer)->find($activeId))) {
            $this->markReadIfHandler($request->user(), $conversation);
        } else {
            $activeId = null;
        }

        $conversations = $scoped()
            // Pesan terakhir saja; relasi `messages` berurutan naik, jadi urutannya dibalik dulu.
            ->with(['user', 'assignee:id,name', 'ticket:id,ticket_no,status,assignee_id', 'messages' => fn ($q) => $q->reorder('id', 'desc')->limit(1)])
            // Alert krisis yang belum ditangani selalu paling atas.
            ->orderByRaw('CASE WHEN crisis_flagged_at IS NOT NULL AND crisis_acknowledged_at IS NULL AND closed_at IS NULL THEN 0 ELSE 1 END')
            // "Perlu dibalas": yang paling lama menunggu di atas; tab lain terbaru di atas.
            ->orderBy('last_message_at', $tab === 'menunggu' ? 'asc' : 'desc')
            ->limit(100)
            ->get();
        $reminderMinutes = ChatService::citizenReminderMinutes();
        // Status tiap baris memakai aturan tab yang sama, cukup satu kueri untuk seluruh daftar.
        $waitingIds = $conversations->isEmpty() ? collect() : $tabs['menunggu'](ChatConversation::query())
            ->whereIn('id', $conversations->modelKeys())
            ->pluck('id')
            ->flip();
        $conversations = $conversations
            ->map(fn (ChatConversation $c) => [
                'status' => match (true) {
                    $c->closed_at !== null => 'selesai',
                    $c->hasOpenTicket() => 'tiket',
                    $c->handled_by === ChatConversation::HANDLED_AI => 'ai',
                    $waitingIds->has($c->id) => 'menunggu',
                    default => 'dibalas',
                },
                'id' => $c->id,
                'nama' => $c->participantName(),
                'inisial' => mb_strtoupper(mb_substr($c->participantName(), 0, 1)),
                'tipe' => $c->user_id ? 'warga' : 'tamu',
                'kanal' => $c->channel ?? 'web',
                'kode' => $c->kode,
                'subjek' => $c->subject,
                'cuplikan' => $c->ai_summary ?? $c->messages->first()?->body,
                'krisis' => $c->crisis_flagged_at !== null ? [
                    'jenis' => CrisisDetector::label($c->crisis_type),
                    'aktif' => $c->crisis_acknowledged_at === null && $c->closed_at === null,
                ] : null,
                'unread' => $c->unread_admin,
                'last_message_at' => $c->last_message_at?->toIso8601String(),
                'mode' => $c->handled_by,
                'alasan' => self::HANDOFF_REASONS[$c->handoff_reason] ?? null,
                'diteruskan_at' => $c->handoff_at?->toIso8601String(),
                'hasil' => $c->outcome ? ChatConversation::OUTCOMES[$c->outcome] ?? $c->outcome : null,
                'referensi' => $c->reference,
                'butuh_dihubungi' => $c->contact !== null && $c->closed_at === null,
                'petugas' => $c->assignee?->name,
                'tiket' => $c->hasOpenTicket() ? $c->ticket->ticket_no : null,
                'tunggu_warga' => self::waitingInfo($c, withPortal: false, limit: $reminderMinutes),
            ]);

        return Inertia::render('admin/chat', [
            'conversations' => $conversations,
            'active' => $activeId ? $this->conversationThread((int) $activeId) : null,
            'tab' => $tab,
            // Saat mencari, jumlah per tab ikut tersaring agar hasil di tab lain terlihat.
            'tab_counts' => collect($tabs)->map(fn ($scope) => $filtered($scope(ChatConversation::query()))->count()),
            // Warga yang paling lama menunggu dibalas, untuk tombol "Tangani berikutnya".
            'berikutnya' => self::nextWaiting($tabs['menunggu']),
            'balasan_cepat' => QuickReply::ordered()->get(['id', 'label', 'body']),
            // Petugas layanan untuk "Teruskan ke petugas lain" (beban kerja + status).
            'petugas_layanan' => fn () => app(HandoverService::class)->staff(),
            'cari' => $search,
            'ai_enabled' => Assistant::enabled(),
            'kpi' => Assistant::enabled() ? $this->contactCenterStats->overview() : null,
            'outcomes' => collect(ChatConversation::OUTCOMES)->only(['terjawab_petugas', 'lapor', 'wbs']),
            // Pilihan untuk "Terbitkan tiket" langsung dari Kotak Masuk.
            'ticket_options' => [
                'kategori' => Category::query()->orderBy('name')->get(['id', 'name']),
                'dampak' => collect(TicketImpact::cases())->map(fn (TicketImpact $i) => [
                    'value' => $i->value,
                    'label' => $i->label(),
                    'hari' => $i->resolveDays(),
                ]),
            ],
            // Portal tujuan rujukan yang dilacak sampai warga berhasil (menu "Rujuk ke portal").
            // Selalu dapat dipilih; hasil cek ketersediaan hanya keterangan.
            'portal_rujukan' => Portal::query()->publicActive()->where('track_completion', true)->orderBy('sort')->get()
                ->map(fn (Portal $p) => [
                    'kode' => $p->code,
                    'nama' => $p->name,
                    'kegunaan' => $p->purpose,
                    'url' => $p->destination(),
                    'tersedia' => $p->is_reachable,
                    // Jenis laporan dan data yang nanti diisi warga di chat.
                    'jenis' => $p->reportTypeList(),
                ]),
            // Tujuan disposisi; kosong bila petugas tidak punya akses Disposisi.
            'unit_options' => $request->user()->canFeature(Feature::Disposisi, Level::Kelola) ? Unit::dispositionOptions() : [],
            'pengingat_teks' => ChatService::NUDGE_TEXT,
        ]);
    }

    /**
     * Status "warga belum membalas"; null bila tidak sedang menunggu warga.
     *
     * @return array{sejak: string, lewat: bool, diingatkan: string|null, batas_menit: int, portal: string|null}|null
     */
    private static function waitingInfo(ChatConversation $c, bool $withPortal = true, ?int $limit = null): ?array
    {
        if ($c->isClosed() || $c->waiting_citizen_since === null) {
            return null;
        }
        // Daftar mengirim batasnya sekali, bukan dibaca ulang per percakapan.
        $limit ??= ChatService::citizenReminderMinutes();

        return [
            'sejak' => $c->waiting_citizen_since->toIso8601String(),
            'lewat' => $c->waiting_citizen_since->lessThanOrEqualTo(now()->subMinutes($limit)),
            'diingatkan' => $c->citizen_nudged_at?->toIso8601String(),
            'batas_menit' => $limit,
            // Datanya sudah diisi: yang ditunggu tinggal laporannya di portal.
            'portal' => $withPortal ? self::awaitedPortal($c) : null,
        ];
    }

    /** Portal tempat warga sedang ditunggu melapor; null bila yang ditunggu balasan chat. */
    private static function awaitedPortal(ChatConversation $c): ?string
    {
        if (! in_array($c->messages()->reorder('id', 'desc')->value('sender_type'), ['user', 'guest'], true)) {
            return null;
        }

        return $c->referrals()->open()->latest('id')->first()?->portal?->name;
    }

    /**
     * Percakapan yang pesan terakhir warganya sudah dibalas petugas: ada pesan
     * petugas yang tidak disusul pesan warga.
     */
    /** Percakapan "menunggu" yang paling lama belum dibalas. */
    private static function nextWaiting(callable $waiting): ?array
    {
        $c = $waiting(ChatConversation::query())
            ->with(['user:id,name', 'assignee:id,name'])
            ->orderBy('last_message_at')
            ->first();

        return $c ? [
            'id' => $c->id,
            'nama' => $c->participantName(),
            'sejak' => $c->last_message_at?->toIso8601String(),
            'alasan' => self::HANDOFF_REASONS[$c->handoff_reason] ?? null,
            'petugas_id' => $c->assignee_id,
            'petugas' => $c->assignee?->name,
        ] : null;
    }

    private static function answeredByStaff($query)
    {
        return $query->whereExists(fn ($staff) => $staff->from('chat_messages as balas')
            ->whereColumn('balas.conversation_id', 'chat_conversations.id')
            ->where('balas.sender_type', 'admin')
            ->whereNotExists(fn ($later) => $later->from('chat_messages as susul')
                ->whereColumn('susul.conversation_id', 'balas.conversation_id')
                ->whereIn('susul.sender_type', ['user', 'guest'])
                ->whereColumn('susul.id', '>', 'balas.id')));
    }

    /** Cari percakapan berdasarkan nama penanya, nomor REF, ringkasan, atau isi pesan. */
    private static function searchConversations($query, string $term)
    {
        return $query->where(fn ($w) => $w
            ->where(fn ($own) => Search::apply($own, ['chat_conversations.guest_name', 'chat_conversations.reference', 'chat_conversations.ai_summary'], $term))
            ->orWhereHas('user', fn ($user) => Search::apply($user, ['users.name'], $term))
            ->orWhereExists(fn ($message) => Search::apply(
                $message->from('chat_messages as cari')->whereColumn('cari.conversation_id', 'chat_conversations.id'),
                ['cari.body'],
                $term,
            )));
    }

    /** Label alasan percakapan diteruskan ke petugas. */
    private const HANDOFF_REASONS = [
        'aduan' => 'Aduan',
        'pribadi' => 'Hak pribadi',
        'diminta' => 'Diminta warga',
        'kompleks' => 'Pertanyaan kompleks',
        'sumber_berbeda' => 'Sumber resmi berbeda',
        'angka_tanpa_dasar' => 'Angka jawaban tanpa dasar sumber',
        'ai_gagal' => 'AI gagal menjawab',
        'diambil_petugas' => 'Diambil petugas',
        'rujukan' => 'Kendala rujukan',
        'portal_gangguan' => 'Portal tujuan gangguan',
        'darurat' => 'Alert krisis',
    ];

    /**
     * GET /admin/chat/{id}/saran-tiket — isian tiket yang disarankan dari
     * percakapan (kawasan, kategori, dampak, judul, uraian). Petugas tetap
     * memeriksa dan menerbitkan sendiri.
     */
    public function ticketSuggestion(Request $request, ChatConversation $conversation, TicketSuggester $suggester): JsonResponse
    {
        $this->requireFeature(Feature::PesanMasuk, Level::Kelola);
        abort_unless(TicketConversationService::mayView($request->user(), $conversation), 404);

        // Disimpan per percakapan; dihitung ulang bila warga menulis pesan baru.
        $suggestion = $suggester->cached($conversation);
        if ($conversation->crisis_flagged_at !== null) {
            $suggestion['impact'] = TicketImpact::Kritis->value;
        }
        $contact = (string) $conversation->contact;
        $account = $this->registrations->accountFor($conversation);

        return response()->json($suggestion + [
            'nama' => $account?->name ?? $conversation->reporter_profile['nama'] ?? $conversation->participantName(),
            'telepon' => $account?->phone ?? ($conversation->wa_number ? WhatsAppNumber::display($conversation->wa_number) : (preg_match('/^[\d\s.+-]+$/', $contact) ? $contact : '')),
            // Asal pengaduan dari kartu Kenalan warga (bukan tebakan AI).
            'provinsi' => $conversation->province,
            'lokasi' => $conversation->location,
        ]);
    }

    /** POST /admin/chat/{id}/baca — dipanggil saat pesan baru masuk ke utas yang sedang dibuka. */
    public function readChat(ChatConversation $conversation): JsonResponse
    {
        abort_unless(TicketConversationService::mayView(request()->user(), $conversation), 403);

        $this->markReadIfHandler(request()->user(), $conversation);

        return response()->json(['total' => ChatConversation::unreadForAdmins(request()->user())]);
    }

    /**
     * Penghitung belum-dibaca dipakai bersama semua petugas. Admin yang hanya
     * boleh Lihat (tidak bisa membalas) tidak menghapus tanda merahnya, agar
     * pesan warga tidak terlewat oleh petugas yang menangani.
     */
    private function markReadIfHandler(User $user, ChatConversation $conversation): void
    {
        if (TicketConversationService::mayHandle($user, $conversation)) {
            $this->chat->markReadByAdmin($conversation);
        }
    }

    /** GET /admin/chat/belum-dibaca — fallback polling badge sidebar bila WebSocket mati. */
    public function chatUnread(): JsonResponse
    {
        $this->requireFeature(Feature::PesanMasuk, Level::Lihat);

        return response()->json(['total' => ChatConversation::unreadForAdmins(request()->user())]);
    }

    public function sendChat(Request $request, ChatConversation $conversation): RedirectResponse
    {
        abort_unless(TicketConversationService::mayHandle($request->user(), $conversation), 403, 'Anda tidak menangani percakapan ini.');

        $request->merge(['body' => trim((string) $request->input('body'))]);
        $data = $request->validate(['body' => ['required', 'string', 'max:2000']]);

        $user = $request->user();

        // Dikunci dan memakai data terbaru: percakapan yang baru saja ditutup
        // tidak menerima balasan. Membalas percakapan yang masih dijawab AI
        // atau belum punya penanggung jawab = mengambil alih (AI berhenti).
        // Bila petugas lain baru saja mengambilnya, balasan tetap terkirim
        // tetapi penanggung jawab tidak direbut.
        $tookOver = $this->chat->locked($conversation, function (ChatConversation $c) use ($data, $user): bool|string|null {
            // Warga mengakhiri chat padahal tiketnya masih berjalan: petugas tetap bisa menghubungi.
            if ($c->isClosed() && $c->hasOpenTicket()) {
                $this->chat->resume($c);
            }
            if ($c->isClosed()) {
                return null;
            }
            // Satu percakapan satu penanggung jawab: rekan lain ambil alih dulu,
            // supaya warga tidak menerima dua jawaban. Percakapan bertiket diurus
            // petugas tiketnya (unit memandu chat sampai selesai).
            if (! $c->isWithAssistant() && $c->assigned_to !== null && $c->assigned_to !== $user->id && ! $c->hasOpenTicket()) {
                return 'terkunci';
            }
            $take = $c->isWithAssistant() || $c->assigned_to === null;
            if ($take) {
                $this->chat->takeOver($c, $user->id);
            }
            $this->chat->send($c, $data['body'], 'admin', $user->id);

            return $take;
        });
        if ($tookOver === null) {
            return back()->with('error', 'Percakapan sudah ditutup.');
        }
        if ($tookOver === 'terkunci') {
            $name = $conversation->fresh()->assignee?->name ?? 'petugas lain';

            return back()->with('error', "Percakapan ini sedang ditangani {$name}. Ambil alih dulu bila Anda perlu membalas.");
        }
        if ($tookOver) {
            $this->audit->safe('chat.taken', $conversation, "Percakapan #{$conversation->id} diambil {$user->name} dengan membalas.");
        }
        // Membalas berarti sudah membaca.
        $this->chat->markReadByAdmin($conversation);
        // Membalas warga yang krisis berarti alertnya sudah ditangani.
        $conversation->refresh();
        if ($conversation->crisis_flagged_at !== null && $conversation->crisis_acknowledged_at === null) {
            app(CrisisAlert::class)->acknowledge($conversation, $user);
        }

        return back()->with('success', 'Balasan terkirim.');
    }

    /* --------------------------- Daftar Admin ---------------------------- */

    public function admins(Request $request): Response
    {
        $this->authorize('manageAdmins', User::class);

        $admins = User::query()
            ->whereIn('role', UserRole::adminValues())
            ->with(['region', 'workUnit:id,name,short_name,fitur,is_active'])
            ->orderBy('id')
            ->get();
        $blockers = AdminFootprint::blockers($admins->pluck('id')->all());
        $openWork = AdminHandover::counts($admins->pluck('id')->all());

        return Inertia::render('admin/admins', [
            'admins' => $admins
                ->map(fn (User $u) => [
                    'id' => $u->id,
                    'nama' => $u->name,
                    'inisial' => mb_strtoupper(mb_substr($u->name, 0, 1)),
                    'nip' => $u->username,
                    'email' => $u->email,
                    'wilayah' => $u->region?->name ?? 'Pusat',
                    'unit_id' => $u->unit_id,
                    'unit' => $u->workUnit?->displayName(),
                    // Unit nonaktif tidak ada di pilihan, jadi namanya dikirim terpisah.
                    'unit_aktif' => $u->workUnit?->is_active ?? true,
                    'pekerjaan_terbuka' => $openWork[$u->id] ?? ['chat' => 0, 'rujukan' => 0, 'tiket' => 0],
                    'role' => $u->role?->label(),
                    'role_value' => $u->role?->value,
                    'status' => $u->is_active ? 'Aktif' : 'Nonaktif',
                    'saya' => $u->id === $request->user()->id,
                    'blokir_hapus' => $blockers[$u->id] ?? null,
                    'akses' => [
                        'sumber' => FeatureAccess::source($u),
                        'fitur' => (object) FeatureAccess::grants($u),
                        'khusus' => $u->fitur === null ? null : (object) FeatureAccess::normalize($u->fitur),
                        'unit' => $u->workUnit?->fitur === null ? null : (object) FeatureAccess::normalize($u->workUnit->fitur),
                        'cakupan' => FeatureAccess::ticketScope($u),
                        'cakupan_khusus' => $u->cakupan_tiket,
                        'cakupan_unit' => $u->workUnit?->cakupan_tiket ?? FeatureAccess::SCOPE_ALL,
                    ],
                ]),
            'katalog' => FeatureAccess::catalog(),
            'bawaan_peran' => (object) FeatureAccess::normalize(FeatureAccess::ADMIN_KAWASAN_DEFAULT),
            'roles' => collect([UserRole::AdminKawasan, UserRole::SuperAdmin])
                ->map(fn (UserRole $r) => ['value' => $r->value, 'label' => $r->label()]),
            'units' => Unit::activeTree(),
            // Kata sandi sementara hasil "Atur ulang kata sandi": hanya tampil sekali.
            'sandi_sementara' => $request->session()->get('sandi_sementara'),
        ]);
    }

    public function storeAdmin(Request $request): RedirectResponse
    {
        $this->authorize('manageAdmins', User::class);

        $data = $request->validate(self::adminRules($request), self::adminMessages());

        $created = User::create([
            'name' => $data['name'],
            'username' => $data['nip'],
            'email' => self::normalizeEmail($data['email'] ?? null),
            'role' => UserRole::from($data['role']),
            'region_id' => $data['region_id'] ?? null,
            'unit_id' => $data['unit_id'] ?? null,
            'password' => $data['password'],
            'is_active' => true,
        ]);

        $this->audit->safe('admin.created', $created, "Akun admin {$data['name']} ({$data['nip']}) dibuat.", [
            'role' => $data['role'],
        ]);

        return back()->with('success', 'Admin baru berhasil disimpan.');
    }

    /**
     * Super admin mengisi/mengganti surel petugas lain agar petugas menerima
     * notifikasi surel (tiket baru, status, EWS, rujukan). Kosong = hapus surel.
     */
    public function updateAdminEmail(Request $request, User $petugas): RedirectResponse
    {
        $this->authorize('manageAdmins', User::class);
        abort_unless($petugas->isAdmin(), 404);

        $data = $request->validate([
            'email' => ['nullable', 'email', 'max:150', Rule::unique('users', 'email')->ignore($petugas->id)],
        ], self::emailMessages());

        $email = self::normalizeEmail($data['email'] ?? null);

        if ($email !== $petugas->email) {
            $petugas->forceFill(['email' => $email])->save();
            $this->audit->safe('admin.email_updated', $petugas, "Surel admin {$petugas->name} ({$petugas->username}) diperbarui.");
        }

        return back()->with('success', $email ? "Email {$petugas->name} disimpan." : "Email {$petugas->name} dihapus.");
    }

    /**
     * PUT /admin/petugas/{petugas} — Super Admin mengubah nama, NIP, dan peran
     * admin lain. Super Admin tidak bisa menurunkan perannya sendiri, dan
     * Super Admin aktif terakhir tidak bisa diturunkan.
     */
    public function updateAdmin(Request $request, User $petugas): RedirectResponse
    {
        $this->authorize('manageAdmins', User::class);
        abort_unless($petugas->isAdmin(), 404);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'nip' => ['required', 'string', 'max:50', Rule::unique('users', 'username')->ignore($petugas->id)],
            'role' => ['required', Rule::in(UserRole::adminValues())],
        ], ['nip.unique' => 'NIP sudah dipakai akun lain.']);

        $role = UserRole::from($data['role']);
        if ($petugas->isSuperAdmin() && $role !== UserRole::SuperAdmin) {
            if ($request->user()->is($petugas)) {
                return back()->with('error', 'Anda tidak bisa menurunkan peran Anda sendiri. Minta Super Admin lain melakukannya.');
            }
            if ($error = $this->adminRemovalGuard($request->user(), $petugas, 'menurunkan peran')) {
                return back()->with('error', $error);
            }
        }

        $before = ['name' => $petugas->name, 'nip' => $petugas->username, 'role' => $petugas->role?->value];
        $after = ['name' => $data['name'], 'nip' => $data['nip'], 'role' => $role->value];
        $changed = array_keys(array_diff_assoc($after, $before));
        if ($changed === []) {
            return back()->with('success', 'Tidak ada perubahan.');
        }

        $petugas->forceFill(['name' => $data['name'], 'username' => $data['nip'], 'role' => $role])->save();
        $this->audit->safe('admin.updated', $petugas, "Data admin {$before['name']} ({$before['nip']}) diubah: ".implode(', ', array_map(fn (string $f) => ['name' => 'nama', 'nip' => 'NIP', 'role' => 'peran'][$f], $changed)).'.', [
            'fields' => $changed,
            'sebelum' => array_intersect_key($before, array_flip($changed)),
            'sesudah' => array_intersect_key($after, array_flip($changed)),
        ]);

        return back()->with('success', "Data {$petugas->name} disimpan.");
    }

    /**
     * PUT /admin/petugas/{petugas}/sandi — Super Admin mengatur ulang kata
     * sandi admin lain. Sistem membuat kata sandi sementara yang ditampilkan
     * sekali kepada Super Admin (surel produksi belum tentu tersedia), lalu
     * semua sesi akun itu diputus.
     */
    public function resetAdminPassword(Request $request, User $petugas): RedirectResponse
    {
        $this->authorize('manageAdmins', User::class);
        abort_unless($petugas->isAdmin(), 404);

        if ($request->user()->is($petugas)) {
            return back()->with('error', 'Ganti kata sandi Anda sendiri lewat Pengaturan, tab Profil saya.');
        }

        $password = self::temporaryPassword();
        $petugas->forceFill(['password' => $password])->save();
        self::signOutEverywhere($petugas);
        $this->audit->safe('admin.password_reset', $petugas, "Kata sandi admin {$petugas->name} ({$petugas->username}) diatur ulang oleh Super Admin.");

        return back()
            ->with('success', "Kata sandi {$petugas->name} diatur ulang.")
            ->with('sandi_sementara', ['id' => $petugas->id, 'nama' => $petugas->name, 'sandi' => $password]);
    }

    /** Kata sandi sementara yang memenuhi kebijakan admin (A-18), tanpa huruf yang mirip. */
    private static function temporaryPassword(): string
    {
        $sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789'];
        $chars = array_map(fn (string $set) => $set[random_int(0, strlen($set) - 1)], $sets);
        $all = implode('', $sets);
        while (count($chars) < 14) {
            $chars[] = $all[random_int(0, strlen($all) - 1)];
        }
        for ($i = count($chars) - 1; $i > 0; $i--) {
            $j = random_int(0, $i);
            [$chars[$i], $chars[$j]] = [$chars[$j], $chars[$i]];
        }

        return implode('', $chars);
    }

    /** Super admin menetapkan Unit Kerja petugas (PRD-UNIT-KERJA F1). Kosong = tanpa unit. */
    public function updateAdminUnit(Request $request, User $petugas): RedirectResponse
    {
        $this->authorize('manageAdmins', User::class);
        abort_unless($petugas->isAdmin(), 404);

        $data = $request->validate(['unit_id' => self::unitRule()]);
        $unitId = $data['unit_id'] ?? null;

        if ($unitId !== $petugas->unit_id) {
            $petugas->forceFill(['unit_id' => $unitId])->save();
            $unit = $petugas->workUnit()->first()?->name ?? 'tanpa unit';
            $this->audit->safe('admin.unit_updated', $petugas, "Unit kerja admin {$petugas->name} ({$petugas->username}) diubah ke {$unit}.");
        }

        // Hak akses "Atur khusus" tidak ikut berubah saat unit diganti.
        $note = $petugas->fitur !== null && ! $petugas->isSuperAdmin()
            ? ' Hak aksesnya diatur khusus, jadi fitur dan cakupan tiketnya tidak berubah.'
            : '';

        return back()->with('success', "Unit kerja {$petugas->name} disimpan.{$note}");
    }

    /**
     * PUT /admin/petugas/{petugas}/status — nonaktifkan atau aktifkan akun
     * admin. Akun nonaktif langsung keluar dari semua perangkat. Bila masih
     * memegang chat, rujukan, atau tiket terbuka, `pengganti` wajib: id admin
     * aktif penerima, atau "antrean" agar pekerjaan kembali tanpa penanggung jawab.
     */
    public function updateAdminStatus(Request $request, User $petugas): RedirectResponse
    {
        $this->authorize('manageAdmins', User::class);
        abort_unless($petugas->isAdmin(), 404);
        $aktif = (bool) $request->validate(['aktif' => ['required', 'boolean']])['aktif'];

        if (! $aktif && ($error = $this->adminRemovalGuard($request->user(), $petugas, 'menonaktifkan'))) {
            return back()->with('error', $error);
        }
        if ($aktif === $petugas->is_active) {
            return back();
        }

        $replacement = null;
        $hasWork = ! $aktif && array_sum(AdminHandover::counts([$petugas->id])[$petugas->id]) > 0;
        if ($hasWork) {
            $choice = $request->validate([
                'pengganti' => ['required', function (string $attribute, mixed $value, \Closure $fail) use ($petugas) {
                    if ($value === 'antrean') {
                        return;
                    }
                    $valid = filter_var($value, FILTER_VALIDATE_INT) !== false && (int) $value !== $petugas->id
                        && User::query()->whereKey((int) $value)->where('is_active', true)->whereIn('role', UserRole::adminValues())->exists();
                    if (! $valid) {
                        $fail('Pilih petugas aktif lain, atau kembalikan pekerjaan ke antrean.');
                    }
                }],
            ], ['pengganti.required' => 'Pilih petugas pengganti, atau kembalikan pekerjaan ke antrean.'])['pengganti'];
            $replacement = $choice === 'antrean' ? null : User::find((int) $choice);
        }

        $moved = null;
        DB::transaction(function () use ($petugas, $aktif, $hasWork, $replacement, &$moved) {
            if ($hasWork) {
                $moved = AdminHandover::transfer($petugas, $replacement);
            }
            $petugas->forceFill(['is_active' => $aktif])->save();
        });
        if (! $aktif) {
            self::signOutEverywhere($petugas);
        }
        $this->audit->safe($aktif ? 'admin.activated' : 'admin.deactivated', $petugas, ($aktif ? 'Akun admin diaktifkan: ' : 'Akun admin dinonaktifkan: ')."{$petugas->name} ({$petugas->username}).");

        $handover = '';
        if ($moved !== null) {
            $parts = array_filter([
                $moved['chat'] ? "{$moved['chat']} chat" : null,
                $moved['rujukan'] ? "{$moved['rujukan']} rujukan" : null,
                $moved['tiket'] ? "{$moved['tiket']} tiket" : null,
            ]);
            $target = $replacement ? "ke {$replacement->name}" : 'ke antrean';
            $handover = ' '.implode(', ', $parts)." dialihkan {$target}.";
            $this->audit->safe('admin.work_handed_over', $petugas, "Pekerjaan terbuka {$petugas->name} ({$petugas->username}) dialihkan {$target}: ".implode(', ', $parts).'.', [
                ...$moved,
                'pengganti_id' => $replacement?->id,
            ]);
        }

        return back()->with('success', $aktif ? "{$petugas->name} diaktifkan kembali." : "{$petugas->name} dinonaktifkan dan sudah dikeluarkan dari semua perangkat.{$handover}");
    }

    /**
     * DELETE /admin/petugas/{petugas}. Hanya admin tanpa jejak kerja yang
     * boleh dihapus; selebihnya dinonaktifkan agar riwayat tetap bernama.
     */
    public function destroyAdmin(Request $request, User $petugas): RedirectResponse
    {
        $this->authorize('manageAdmins', User::class);
        abort_unless($petugas->isAdmin(), 404);

        if ($error = $this->adminRemovalGuard($request->user(), $petugas, 'menghapus')) {
            return back()->with('error', $error);
        }
        if ($reason = AdminFootprint::blockers([$petugas->id])[$petugas->id] ?? null) {
            return back()->with('error', "{$petugas->name} tidak bisa dihapus: {$reason}. Nonaktifkan saja agar riwayatnya tetap tercatat atas namanya.");
        }

        self::signOutEverywhere($petugas);
        $petugas->delete();
        $this->audit->safe('admin.deleted', null, "Akun admin {$petugas->name} ({$petugas->username}) dihapus.", ['nip' => $petugas->username, 'role' => $petugas->role?->value]);

        return back()->with('success', "Akun {$petugas->name} dihapus.");
    }

    /**
     * PUT /admin/petugas/{petugas}/akses — hak akses fitur admin: ikuti unit
     * kerja, atau checklist khusus. Super Admin selalu punya semua fitur.
     */
    public function updateAdminAccess(Request $request, User $petugas): RedirectResponse
    {
        $this->authorize('manageAdmins', User::class);
        abort_unless($petugas->isAdmin(), 404);
        if ($petugas->isSuperAdmin()) {
            return back()->with('error', 'Super Admin selalu punya semua fitur; hak aksesnya tidak perlu diatur.');
        }

        $data = $request->validate([
            'mode' => ['required', Rule::in(['unit', 'khusus'])],
            'fitur' => FeatureAccess::checklistRules(),
            'cakupan_tiket' => ['nullable', Rule::in([FeatureAccess::SCOPE_ALL, FeatureAccess::SCOPE_UNIT])],
        ]);
        $fitur = $data['mode'] === 'khusus' ? FeatureAccess::normalize($data['fitur'] ?? []) : null;
        $cakupan = $fitur === null ? null : ($data['cakupan_tiket'] ?? FeatureAccess::SCOPE_ALL);

        $petugas->forceFill(['fitur' => $fitur, 'cakupan_tiket' => $cakupan])->save();
        $this->audit->safe('admin.access_updated', $petugas, "Hak akses {$petugas->name} ({$petugas->username}) diubah: ".($fitur === null ? 'mengikuti unit kerja.' : 'diatur khusus.'), ['fitur' => $fitur]);

        return back()->with('success', $fitur === null ? "Hak akses {$petugas->name} kini mengikuti unit kerjanya." : "Hak akses khusus {$petugas->name} disimpan.");
    }

    /** Alasan admin tidak boleh dinonaktifkan/dihapus; null bila boleh. */
    private function adminRemovalGuard(User $actor, User $target, string $action): ?string
    {
        if ($actor->is($target)) {
            return "Anda tidak bisa {$action} akun Anda sendiri.";
        }
        $lastSuper = $target->isSuperAdmin() && $target->is_active
            && User::query()->where('role', UserRole::SuperAdmin->value)->where('is_active', true)->count() <= 1;

        return $lastSuper ? "Tidak bisa {$action} Super Admin aktif terakhir; panel admin akan terkunci." : null;
    }

    /** Putus semua sesi web, token API, dan "ingat saya" milik akun. */
    private static function signOutEverywhere(User $user): void
    {
        if (config('session.driver') === 'database') {
            DB::table(config('session.table', 'sessions'))->where('user_id', $user->id)->delete();
        }
        $user->tokens()->delete();
        $user->forceFill(['remember_token' => Str::random(60)])->saveQuietly();
    }

    /**
     * Unit Kerja yang boleh dipilih: hanya unit aktif.
     *
     * @return array<int, mixed>
     */
    public static function unitRule(): array
    {
        return ['nullable', 'integer', Rule::exists('units', 'id')->where('is_active', true)];
    }

    /** Surel disimpan huruf kecil; string kosong menjadi null. */
    public static function normalizeEmail(?string $email): ?string
    {
        $email = mb_strtolower(trim((string) $email));

        return $email === '' ? null : $email;
    }

    /** @return array<string, string> */
    public static function emailMessages(): array
    {
        return [
            'email.email' => 'Format email tidak valid.',
            'email.unique' => 'Email sudah dipakai akun lain.',
        ];
    }

    /**
     * Aturan validasi akun admin baru — dipakai juga oleh API (MasterController).
     *
     * A-05: admin kawasan WAJIB memiliki kawasan. A-18: kata sandi minimal 12
     * karakter dengan huruf besar, huruf kecil & angka.
     *
     * @return array<string, mixed>
     */
    public static function adminRules(Request $request): array
    {
        return [
            'name' => ['required', 'string', 'max:150'],
            'nip' => ['required', 'string', 'max:50', 'unique:users,username'],
            // Opsional, tetapi tanpa surel petugas hanya menerima notifikasi lonceng.
            'email' => ['nullable', 'email', 'max:150', 'unique:users,email'],
            'role' => ['required', Rule::in(UserRole::adminValues())],
            // Sejak 31-10-2026 wilayah berasal dari pengaduan; kawasan tugas tidak membatasi akses.
            'region_id' => ['nullable', 'integer', 'exists:regions,id'],
            'unit_id' => self::unitRule(),
            'password' => ['required', 'string', self::adminPasswordRule()],
        ];
    }

    /** @return array<string, string> */
    public static function adminMessages(): array
    {
        return [
            ...self::emailMessages(),
            'unit_id.exists' => 'Unit kerja tidak ditemukan atau sudah nonaktif.',
        ];
    }

    public static function adminPasswordRule(): Password
    {
        return Password::min(12)->mixedCase()->numbers();
    }

    /** Log aktivitas admin (PRD SEC-08). Terbuka bagi admin yang diberi fitur Log Aktivitas. */
    public function activityLog(Request $request): Response
    {
        $this->requireFeature(Feature::LogAktivitas, Level::Lihat);

        $query = ActivityLog::query()->with('user');
        // Jejak WBS (nomor laporan, status, petugas) hanya untuk yang berhak WBS (uji penetrasi R8).
        $hideWbs = ! FeatureAccess::allows($request->user(), Feature::Wbs, Level::Lihat);
        if ($hideWbs) {
            $query->where('action', 'not like', 'wbs.%');
        }

        if ($request->filled('action')) {
            $query->where('action', $request->string('action'));
        }
        if ($request->filled('q')) {
            Search::apply($query, ['username', 'description'], $request->string('q')->toString());
        }

        $perPage = min(max($request->integer('per_page', 20), 1), 100);
        if (! $this->applySorting($query, $request, [
            'created_at' => 'created_at',
            'username' => 'username',
            'action' => 'action',
        ])) {
            $this->defaultOrder($query);
        }
        $paginator = $query->paginate($perPage)->withQueryString();

        return Inertia::render('admin/log-aktivitas', [
            'logs' => [
                'data' => collect($paginator->items())->map(fn (ActivityLog $l) => [
                    'id' => $l->id,
                    'username' => $l->username ?? $l->user?->name ?? 'Sistem',
                    'action' => $l->action,
                    'description' => $l->description,
                    'ip_address' => $l->ip_address,
                    'created_at' => $l->created_at?->toIso8601String(),
                ]),
                'meta' => $this->paginationMeta($paginator),
            ],
            'filters' => [
                'action' => $request->string('action')->toString(),
                'q' => $request->string('q')->toString(),
                'sort' => $request->string('sort')->toString(),
            ],
            'actions' => ActivityLog::query()->when($hideWbs, fn ($q) => $q->where('action', 'not like', 'wbs.%'))
                ->select('action')->distinct()->orderBy('action')->pluck('action'),
        ]);
    }

    /* --------------------------- Data Kawasan ---------------------------- */

    /**
     * Sebaran Wilayah (menggantikan direktori kawasan, 31-10-2026): provinsi &
     * lokasi diambil dari pengaduan publik yang masuk (pilihan warga di
     * formulir/chat), hanya untuk dibaca. Periode sama dengan Matriks (bawaan
     * bulan berjalan). Klik provinsi membuka Manajemen Tiket tersaring.
     */
    public function kawasan(Request $request, MatrixService $matrix): Response
    {
        $this->requireFeature(Feature::Wilayah, Level::Lihat);

        $periode = TicketFilters::periode($request, defaultCurrentMonth: true);
        $range = TicketFilters::range($periode);
        $scope = $this->scopedTickets(Ticket::query())->public()
            ->when($range, fn ($q) => $q->whereBetween('created_at', $range));
        $done = TicketStatus::Selesai->value;
        $open = "'".implode("', '", TicketFilters::openStatuses())."'";
        $now = now();

        $provinces = (clone $scope)->toBase()
            ->selectRaw("province, COUNT(*) as total, SUM(CASE WHEN status IN ({$open}) THEN 1 ELSE 0 END) as berjalan, SUM(CASE WHEN status = '{$done}' THEN 1 ELSE 0 END) as selesai, SUM(CASE WHEN status IN ({$open}) AND sla_due_at IS NOT NULL AND sla_due_at < ? THEN 1 ELSE 0 END) as ews, MAX(created_at) as terakhir", [$now])
            ->groupBy('province')
            ->get();

        $locations = (clone $scope)->toBase()
            ->whereNotNull('province')->whereNotNull('location')->where('location', '!=', '')
            ->selectRaw('province, location, COUNT(*) as total')
            ->groupBy('province', 'location')
            ->get()
            ->groupBy('province');

        $rows = $provinces->map(fn (object $r) => [
            'provinsi' => $r->province,
            'total' => (int) $r->total,
            'berjalan' => (int) $r->berjalan,
            'selesai' => (int) $r->selesai,
            'ews' => (int) $r->ews,
            'terakhir' => $r->terakhir ? Carbon::parse($r->terakhir)->toIso8601String() : null,
            'lokasi' => $r->province === null ? [] : ($locations[$r->province] ?? collect())
                ->sortByDesc('total')->take(5)
                ->map(fn (object $l) => ['nama' => (string) $l->location, 'total' => (int) $l->total])->values()->all(),
        ])->sortByDesc('total')->values();

        return Inertia::render('admin/sebaran-wilayah', [
            'rows' => $rows->whereNotNull('provinsi')->values(),
            'tanpa_provinsi' => (int) ($rows->firstWhere('provinsi', null)['total'] ?? 0),
            'total' => (int) $rows->sum('total'),
            'periode' => [
                'value' => $periode,
                'label' => $range ? TicketFilters::monthLabel($range[0]) : 'Semua waktu',
            ],
            'months' => $matrix->months($this->scopedTickets(Ticket::query())->public(), $periode),
        ]);
    }

    public function storeRegion(Request $request): RedirectResponse
    {
        $this->requireFeature(Feature::Wilayah, Level::Kelola);

        Region::create($request->validate([
            'code' => ['required', 'string', 'max:30', 'unique:regions,code'],
            'name' => ['required', 'string', 'max:150'],
            'province' => ['nullable', 'string', 'max:100'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'infrastructure_status' => ['nullable', 'string', 'max:50'],
            'kk_count' => ['nullable', 'integer', 'min:0'],
        ]));

        $this->audit->safe('region.created', null, "Kawasan {$request->input('name')} ditambahkan.");

        return back()->with('success', 'Kawasan baru berhasil ditambahkan.');
    }

    public function updateRegion(Request $request, Region $region): RedirectResponse
    {
        // Kelola Wilayah: semua kawasan; Lihat: hanya kawasan tugasnya sendiri (UserPolicy).
        $this->authorize('updateRegion', [User::class, $region]);

        $region->update($request->validate([
            'code' => ['sometimes', 'string', 'max:30', Rule::unique('regions', 'code')->ignore($region->id)],
            'name' => ['sometimes', 'string', 'max:150'],
            'province' => ['nullable', 'string', 'max:100'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'infrastructure_status' => ['nullable', 'string', 'max:50'],
            'kk_count' => ['nullable', 'integer', 'min:0'],
        ]));

        $this->audit->safe('region.updated', $region, "Kawasan {$region->name} diperbarui.");

        return back()->with('success', 'Data kawasan diperbarui.');
    }

    public function destroyRegion(Region $region): RedirectResponse
    {
        $this->requireFeature(Feature::Wilayah, Level::Kelola);

        $region->delete();

        $this->audit->safe('region.deleted', null, "Kawasan {$region->name} dihapus.");

        return back()->with('success', 'Kawasan dihapus.');
    }

    /* --------------------------- Manajemen Kanal ------------------------- */

    public function kanal(): Response
    {
        $this->requireFeature(Feature::Kanal, Level::Lihat);

        return Inertia::render('admin/kanal', [
            'channels' => Channel::query()->orderBy('id')->get()->map(fn (Channel $c) => [
                'id' => $c->id,
                'type' => $c->type?->value,
                'type_label' => $c->type?->label(),
                'name' => $c->name,
                'account_name' => $c->account_name,
                'url' => $c->url,
                'status' => $c->status,
                'last_synced_at' => $c->last_synced_at?->toIso8601String(),
            ]),
            'integrations' => collect($this->adapters->keys())->map(fn (string $key) => [
                'key' => $key,
                'label' => $key === 'wbs' ? 'Whistleblowing System' : 'SP4N-LAPOR!',
            ]),
            // Adapter masih uji coba: angkanya data contoh, bukan tiket yang ditarik.
            'logs' => ChannelSyncLog::query()->latest()->limit(50)->get([
                'channel', 'pulled_count', 'status', 'message', 'created_at',
            ])->map(fn (ChannelSyncLog $l) => [
                ...$l->only(['channel', 'pulled_count', 'status', 'message']),
                'created_at' => $l->created_at?->toIso8601String(),
                'contoh' => str_starts_with((string) $l->message, 'STUB'),
            ]),
            'can_edit' => request()->user()->canFeature(Feature::Kanal, Level::Kelola),
        ]);
    }

    public function storeChannel(Request $request): RedirectResponse
    {
        $this->requireFeature(Feature::Kanal, Level::Kelola);

        // Sama dengan isian wajib di dialog: media sosial butuh platform dan
        // tautan akun; kantor butuh penanggung jawab. Kanal nasional dan
        // internal tidak ditambahkan dari layar ini.
        Channel::create($request->validate([
            'type' => ['required', Rule::in(['sosmed', 'kantor'])],
            'name' => ['required', 'string', 'max:120'],
            'account_name' => ['required', 'string', 'max:120'],
            'url' => ['required_if:type,sosmed', 'nullable', 'url:http,https', 'max:500'],
            'status' => ['nullable', 'string', 'max:30'],
        ], [
            'type.in' => 'Pilih jenis kanal: media sosial atau kantor pengaduan.',
            'name.required' => 'Nama kanal wajib diisi.',
            'account_name.required' => $request->input('type') === 'kantor' ? 'Penanggung jawab (PIC) wajib diisi.' : 'Pilih platform.',
            'url.required_if' => 'Tautan akun wajib diisi.',
            'url.url' => 'Tautan harus diawali http:// atau https://.',
        ]));

        $this->audit->safe('channel.created', null, "Kanal {$request->input('name')} ditambahkan.");

        return back()->with('success', 'Kanal berhasil ditambahkan.');
    }

    public function syncChannel(Request $request, string $channel): RedirectResponse
    {
        $this->requireFeature(Feature::Kanal, Level::Kelola);

        if (! in_array(strtolower($channel), $this->adapters->keys(), true)) {
            return back()->with('error', 'Kanal integrasi tidak dikenal.');
        }

        $result = $this->adapters->for($channel)->sync();

        Channel::query()
            ->where('name', 'like', '%'.($channel === 'wbs' ? 'Whistle' : 'SP4N').'%')
            ->update(['last_synced_at' => now()]);

        if ($result->stub) {
            $this->audit->safe('channel.synced', null, "Uji coba sinkronisasi kanal {$channel} dijalankan (data contoh, tidak ada tiket ditarik).");

            return back()->with('success', 'Uji coba sinkronisasi dijalankan. Integrasi belum tersambung, jadi tidak ada tiket yang ditarik.');
        }

        $this->audit->safe('channel.synced', null, "Sinkronisasi kanal {$channel} ({$result->pulledCount} data).");

        return back()->with('success', "Sinkronisasi {$channel} selesai ({$result->pulledCount} data).");
    }

    /* ----------------------------- Pengaturan ---------------------------- */

    /**
     * Pengaturan. Tab "Profil saya" terbuka untuk setiap admin; isi lainnya
     * hanya dikirim bila admin punya fitur Pengaturan.
     */
    public function pengaturan(): Response
    {
        $this->authorize('viewAny', Ticket::class);
        $user = request()->user();

        if (! $user->canFeature(Feature::Pengaturan)) {
            return Inertia::render('admin/pengaturan', [
                'settings' => null,
                'categories' => [],
                'kanal_publik' => null,
                'can_view' => false,
                'can_edit' => false,
                'profil' => ['email' => $user->email],
            ]);
        }

        // "Batas Waktu Respon Awal", "Otomatisasi Disposisi", dan PIC notifikasi
        // internal tidak dipakai di mana pun, jadi tidak ditampilkan (nilainya tetap tersimpan).
        return Inertia::render('admin/pengaturan', [
            'settings' => [
                'ews_enabled' => (bool) Setting::get('ews_enabled', true),
                'ews_warning_hours' => EwsCheckCommand::warningHours(),
                'citizen_reminder_minutes' => ChatService::citizenReminderMinutes(),
                'chat_auto_assign' => HandoverService::autoAssignEnabled(),
                'chat_reclaim_minutes' => HandoverService::reclaimMinutes(),
                'disposition_escalation_hours' => DispositionEscalation::hours(),
                'whatsapp_cc_number' => WhatsAppSettings::number() ?? '',
                'whatsapp_cc_account' => WhatsAppSettings::accountName() ?? '',
            ],
            // Tenggat SLA berasal dari tingkat dampak tiket (hanya dibaca).
            'sla_dampak' => collect(TicketImpact::cases())->reverse()->values()->map(fn (TicketImpact $i) => [
                'dampak' => $i->label(),
                'respons_jam' => $i->responseHours(),
                'selesai_hari' => $i->resolveDays(),
            ]),
            'categories' => Category::query()->withCount('tickets')->orderBy('id')->get(['id', 'name', 'slug', 'sla_days'])
                ->map(fn (Category $c) => [
                    'id' => $c->id,
                    'name' => $c->name,
                    'slug' => $c->slug,
                    'sla_days' => $c->sla_days,
                    'tiket' => (int) $c->tickets_count,
                ]),
            'kanal_publik' => PublicChannels::get(),
            'can_view' => true,
            'can_edit' => $user->canFeature(Feature::Pengaturan, Level::Kelola),
            'profil' => ['email' => $user->email],
        ]);
    }

    public function updatePengaturan(Request $request): RedirectResponse
    {
        $this->requireFeature(Feature::Pengaturan, Level::Kelola);

        $data = $request->validate([
            'sla_response_minutes' => ['nullable', 'integer', 'min:1'],
            'ews_enabled' => ['nullable', 'boolean'],
            'ews_warning_hours' => ['nullable', 'integer', 'min:0', 'max:168'],
            'citizen_reminder_minutes' => ['nullable', 'integer', 'min:1', 'max:1440'],
            'chat_auto_assign' => ['nullable', 'boolean'],
            'chat_reclaim_minutes' => ['nullable', 'integer', 'min:0', 'max:120'],
            'disposition_escalation_hours' => ['nullable', 'integer', 'min:0', 'max:72'],
            'whatsapp_cc_account' => ['sometimes', 'nullable', 'string', 'max:80'],
            'whatsapp_cc_number' => ['sometimes', 'nullable', 'string', 'max:30', function (string $attribute, mixed $value, \Closure $fail): void {
                if (filled($value) && WhatsAppNumber::normalize((string) $value) === null) {
                    $fail('Nomor WhatsApp tidak valid. Contoh: 0812-3456-7890.');
                }
            }],
            'auto_disposition' => ['nullable', 'boolean'],
            'notification' => ['nullable', 'array'],
            'notification.pic_email' => ['nullable', 'email'],
            'notification.pic_phone' => ['nullable', 'string', 'max:30'],
        ]);

        if (isset($data['notification'])) {
            // PRD D10: WhatsApp selalu nonaktif pada fase ini.
            $data['notification']['whatsapp_enabled'] = false;
            Setting::put('notification', $data['notification']);
            unset($data['notification']);
        }

        // Nomor WhatsApp boleh dikosongkan (tombol WhatsApp disembunyikan).
        if (array_key_exists('whatsapp_cc_account', $data)) {
            $account = mb_substr(trim((string) $data['whatsapp_cc_account']), 0, 80);
            if ($account !== (WhatsAppSettings::accountName() ?? '')) {
                // Diisi admin: bukan lagi hasil tebakan impor.
                WhatsAppSettings::rememberAccountName($account);
            }
            unset($data['whatsapp_cc_account']);
        }
        if (array_key_exists('whatsapp_cc_number', $data)) {
            Setting::put(WhatsAppSettings::KEY, trim((string) $data['whatsapp_cc_number']));
            unset($data['whatsapp_cc_number']);
        }

        foreach (array_filter($data, fn ($v) => $v !== null) as $key => $value) {
            Setting::put($key, $value);
        }

        $this->audit->safe('settings.updated', null, 'Pengaturan sistem diperbarui.', [
            'keys' => array_keys($data),
        ]);

        return back()->with('success', 'Pengaturan disimpan.');
    }

    /** Kanal resmi lain di beranda publik (Social Media, Kantor, tautan langsung). */
    public function updateKanalPublik(Request $request): RedirectResponse
    {
        $this->requireFeature(Feature::Pengaturan, Level::Kelola);

        PublicChannels::put($request->validate(PublicChannels::rules()));

        $this->audit->safe('settings.updated', null, 'Kanal resmi di beranda publik diperbarui.', [
            'keys' => [PublicChannels::KEY],
        ]);

        return back()->with('success', 'Kanal beranda disimpan.');
    }

    /**
     * Profil admin sendiri (nama & kata sandi) — semua peran admin.
     *
     * Ganti kata sandi wajib `current_password` + konfirmasi dan mengikuti
     * kebijakan kata sandi admin (A-18). Sesi/token lain dicabut (D-02).
     */
    public function updateOwnProfile(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();

        // Mengganti surel juga butuh sandi saat ini: surel dipakai untuk atur ulang
        // sandi, jadi sesi yang tertinggal terbuka tidak boleh bisa mengambil alih
        // akun lewat surel baru (uji penetrasi R7).
        $emailChanging = $request->exists('email')
            && self::normalizeEmail($request->input('email')) !== $user->email;

        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['nullable', 'email', 'max:150', Rule::unique('users', 'email')->ignore($user->id)],
            'current_password' => [$emailChanging ? 'required' : 'nullable', 'required_with:password', 'string', 'current_password:web'],
            'password' => ['nullable', 'string', 'confirmed', self::adminPasswordRule()],
        ], [
            'current_password.required_with' => 'Masukkan kata sandi saat ini untuk mengganti kata sandi.',
            'current_password.required' => 'Masukkan kata sandi saat ini untuk mengganti surel.',
            'current_password.current_password' => 'Kata sandi saat ini tidak sesuai.',
            'password.confirmed' => 'Konfirmasi kata sandi tidak cocok.',
            ...self::emailMessages(),
        ]);

        // Surel hanya diubah bila field-nya dikirim (kosong = hapus surel).
        $email = $request->exists('email') ? self::normalizeEmail($data['email'] ?? null) : $user->email;
        $fields = array_keys(array_filter([
            'name' => $data['name'] !== $user->name,
            'email' => $email !== $user->email,
        ]));

        if ($fields !== []) {
            $user->forceFill(['name' => $data['name'], 'email' => $email])->save();
            $this->audit->safe('account.profile_updated', $user, 'Profil admin diperbarui.', ['fields' => $fields]);
        }

        if (! empty($data['password'])) {
            $this->accounts->updateProfile($user, ['password' => $data['password']], $request->session()->getId());
        }

        return back()->with('success', 'Profil berhasil diperbarui.');
    }

    public function storeCategory(Request $request): RedirectResponse
    {
        $this->requireFeature(Feature::Pengaturan, Level::Kelola);

        $request->merge(['name' => trim((string) $request->input('name')), 'slug' => Str::slug((string) $request->input('name'))]);
        $data = $request->validate([
            // Kolom name & slug varchar(100) dan unik.
            'name' => ['required', 'string', 'max:100', Rule::unique('categories', 'name')],
            'slug' => [Rule::unique('categories', 'slug')],
            'sla_days' => self::categorySlaRule(),
        ], [
            ...self::categoryMessages(),
            'slug.unique' => 'Nama kategori sudah dipakai.',
        ]);

        Category::create([
            'name' => $data['name'],
            'slug' => $data['slug'],
            'sla_days' => $data['sla_days'] ?? null,
            'is_active' => true,
        ]);

        $this->audit->safe('category.created', null, "Kategori {$data['name']} ditambahkan.");

        return back()->with('success', 'Kategori ditambahkan.');
    }

    /** PUT /admin/kategori/{category} — batas penyelesaian kategori (kosong = ikut dampak). */
    public function updateCategory(Request $request, Category $category): RedirectResponse
    {
        $this->requireFeature(Feature::Pengaturan, Level::Kelola);

        $data = $request->validate(['sla_days' => self::categorySlaRule()], self::categoryMessages());
        $days = $data['sla_days'] ?? null;

        if ($days !== $category->sla_days) {
            $category->forceFill(['sla_days' => $days])->save();
            $this->audit->safe('category.updated', null, "Batas penyelesaian kategori {$category->name} diubah ke ".($days === null ? 'mengikuti tingkat dampak.' : "{$days} hari kerja."), ['sla_days' => $days]);
        }

        return back()->with('success', "Kategori {$category->name} disimpan.");
    }

    /** @return array<int, string> */
    private static function categorySlaRule(): array
    {
        return ['nullable', 'integer', 'min:1', 'max:60'];
    }

    /** @return array<string, string> */
    private static function categoryMessages(): array
    {
        return [
            'name.required' => 'Nama kategori wajib diisi.',
            'name.max' => 'Nama kategori paling banyak 100 karakter.',
            'name.unique' => 'Nama kategori sudah dipakai.',
            'sla_days.integer' => 'Batas penyelesaian harus berupa angka hari kerja.',
            'sla_days.min' => 'Batas penyelesaian minimal 1 hari kerja.',
            'sla_days.max' => 'Batas penyelesaian paling lama 60 hari kerja.',
        ];
    }

    public function destroyCategory(Category $category): RedirectResponse
    {
        $this->requireFeature(Feature::Pengaturan, Level::Kelola);

        $category->delete();

        $this->audit->safe('category.deleted', null, "Kategori {$category->name} dihapus.");

        return back()->with('success', 'Kategori dihapus.');
    }

    /* ------------------------------ Helpers ------------------------------ */

    private function scopedTickets($query)
    {
        return $query->visibleTo(request()->user());
    }

    /**
     * Terapkan sorting dari query `sort=kolom:arah` (SEC: hanya kolom
     * pada whitelist $map yang diterima, mencegah injeksi nama kolom).
     *
     * @param  array<string, string>  $map  peta kunci-sort => nama kolom DB
     * @return bool true bila sorting diterapkan
     */
    private function applySorting($query, Request $request, array $map): bool
    {
        $sort = $request->string('sort')->toString();
        if ($sort === '') {
            return false;
        }

        $parts = explode(':', $sort, 2);
        $key = $parts[0];
        $dir = ($parts[1] ?? 'asc') === 'desc' ? 'desc' : 'asc';

        if (! isset($map[$key])) {
            return false;
        }

        $query->orderBy($map[$key], $dir);

        return true;
    }

    /** Urutkan default (terbaru) bila tidak ada sorting eksplisit. */
    private function defaultOrder($query): void
    {
        $query->latest();
    }

    /** Kolom tiket yang boleh dipakai untuk sorting server-side. */
    private function ticketSortMap(): array
    {
        return [
            'nomor' => 'ticket_no',
            'judul' => 'title',
            'pelapor' => 'reporter_name',
            'nama' => 'reporter_name',
            'status' => 'status',
            'prioritas' => 'priority',
            'impact' => 'impact',
            'urgensi' => 'impact',
            'kategori' => 'category_id',
            'kawasan' => 'province',
            'created_at' => 'created_at',
            'tenggat_sla' => 'sla_due_at',
            'overdue' => 'sla_due_at',
        ];
    }

    /** @return array<string, mixed> */
    private function formOptions(): array
    {
        return [
            'regions' => Region::query()->where('is_active', true)->orderBy('id')->get(['id', 'name', 'province']),
            'categories' => Category::query()->where('is_active', true)->orderBy('id')->get(['id', 'name']),
        ];
    }

    /**
     * Identitas pelapor Anonim/Rahasia disamarkan untuk admin yang hanya
     * punya akses Lihat; yang menangani tiket (Kelola) melihat lengkap.
     * NIK selalu disamarkan untuk semua admin.
     */
    private function hidesReporter(Ticket $t): bool
    {
        return $t->hidesReporterFrom(request()->user());
    }

    private static function maskPhone(?string $phone): ?string
    {
        $phone = trim((string) $phone);
        $len = mb_strlen($phone);

        return $phone === '' ? null : ($len <= 4 ? str_repeat('*', $len) : mb_substr($phone, 0, 2).str_repeat('*', $len - 4).mb_substr($phone, -2));
    }

    private static function maskEmail(?string $email): ?string
    {
        $email = trim((string) $email);
        if ($email === '') {
            return null;
        }
        [$local, $domain] = array_pad(explode('@', $email, 2), 2, '');

        return mb_substr($local, 0, 1).'***'.($domain !== '' ? '@'.$domain : '');
    }

    /** @return array<string, mixed> */
    /** @return array{sejak: string, jam: int, unit: string|null, lewat: bool}|null */
    private function waitingLabel(Ticket $t): ?array
    {
        if (! $t->relationLoaded('waitingDisposition') || ! ($d = $t->waitingDisposition) || ! $d->created_at) {
            return null;
        }
        $limit = DispositionEscalation::hours();
        $hours = (int) floor($d->created_at->diffInMinutes(now(), true) / 60);

        return [
            'sejak' => $d->created_at->toIso8601String(),
            'jam' => $hours,
            'unit' => $d->relationLoaded('unit') ? $d->unit?->displayName() : null,
            'lewat' => $limit > 0 && $hours >= $limit,
        ];
    }

    private function ticketRow(Ticket $t): array
    {
        return [
            'nomor' => $t->ticket_no,
            'judul' => $t->title,
            'pelapor' => $this->hidesReporter($t) ? Ticket::maskName($t->reporter_name) : $t->reporter_name,
            'status' => $t->status?->value,
            'status_label' => $t->status?->label(),
            'prioritas' => $t->priority?->value,
            'impact' => $t->impact?->value,
            'impact_label' => $t->impact?->label(),
            'kategori' => $t->category?->name,
            'kawasan' => $t->wilayahLabel(),
            'provinsi' => $t->province,
            'petugas' => $t->relationLoaded('assignee') ? $t->assignee?->name : null,
            'unit_penangan' => $t->relationLoaded('unit') ? $t->unit?->displayName() : null,
            'is_internal' => (bool) $t->is_internal,
            'created_at' => $t->created_at?->toIso8601String(),
            'tenggat_sla' => $t->sla_due_at?->toIso8601String(),
            'overdue' => $t->isOverdue(),
            // Disposisi yang belum diterima unit: sejak kapan, dan apakah sudah lewat batas eskalasi.
            'belum_diterima' => $this->waitingLabel($t),
            // Ditunda: alasan, perkiraan dilanjutkan, dan apakah sudah jatuh tempo.
            'tunda' => $t->status === TicketStatus::Ditunda ? [
                'alasan' => $t->pause_reason,
                'sejak' => $t->paused_at?->toIso8601String(),
                'perkiraan' => $t->resume_eta?->toDateString(),
                'lewat' => $t->isPauseOverdue(),
            ] : null,
        ];
    }

    /**
     * Tautan duplikat dan saran aduan serupa untuk halaman detail tiket.
     *
     * @return array<string, mixed>
     */
    private function duplicateInfo(Ticket $ticket, bool $open): array
    {
        $user = request()->user();
        $ringkas = fn (Ticket $t) => [
            'nomor' => $t->ticket_no,
            'judul' => $t->title,
            'status' => $t->status?->value,
            'status_label' => $t->status?->label(),
            'pelapor' => $this->hidesReporter($t) ? Ticket::maskName($t->reporter_name) : $t->reporter_name,
            'kawasan' => $t->wilayahLabel(),
            'kategori' => $t->category?->name,
            'created_at' => $t->created_at?->toIso8601String(),
        ];

        $induk = $ticket->duplicate_of_id
            ? $this->scopedTickets(Ticket::query())->with(['category', 'region'])->find($ticket->duplicate_of_id)
            : null;
        $bolehTautkan = $open && $ticket->duplicate_of_id === null && $user->can('update', $ticket);

        return [
            'induk' => $induk ? $ringkas($induk) : null,
            'ditautkan_pada' => $ticket->duplicate_linked_at?->toIso8601String(),
            'turunan' => $this->scopedTickets(Ticket::query())->with(['category', 'region'])
                ->where('duplicate_of_id', $ticket->id)->latest('id')->limit(20)->get()
                ->map($ringkas)->values(),
            'boleh_tautkan' => $bolehTautkan,
            'boleh_lepas' => $ticket->duplicate_of_id !== null && $user->can('update', $ticket),
            'kandidat' => $bolehTautkan
                ? app(DuplicateTicketFinder::class)->candidates($ticket, $user)
                    ->map(fn (array $c) => $ringkas($c['ticket']) + ['alasan' => $c['alasan'], 'kemiripan' => (int) round($c['kemiripan'] * 100)])
                    ->values()
                : [],
        ];
    }

    /** @return array<string, mixed> */
    private function ticketDetail(Ticket $t): array
    {
        return array_merge($this->ticketRow($t), [
            'deskripsi' => $t->description,
            // Kode akses pelacakan publik — diberikan kepada pelapor bila perlu.
            'kode_akses' => $t->lookup_token,
            'nik' => $t->maskedNik(),
            'email' => $this->hidesReporter($t) ? self::maskEmail($t->reporter_email) : $t->reporter_email,
            'telepon' => $this->hidesReporter($t) ? self::maskPhone($t->reporter_phone) : $t->reporter_phone,
            // Petugas Lihat saja melihat identitas tersamar (tiket Anonim/Rahasia).
            'identitas_disamarkan' => $this->hidesReporter($t),
            // Surel terakhir ke pelapor gagal terkirim (lihat ReporterTicketMail).
            'surel_pelapor_gagal' => ($failed = $t->getAttribute('reporter_mail_failed_at')) ? Carbon::parse($failed)->toIso8601String() : null,
            'kanal' => $t->channel?->name,
            'petugas' => $t->assignee?->name,
            'visibility' => $t->visibility?->value,
            'nip' => $t->reporter_nip,
            'unit' => $t->reporter_unit,
            'lokasi' => $t->location,
            'sumber_laporan' => $t->source,
            // Nomor tracking LAPOR (aduan yang dicatat dari SP4N-LAPOR).
            'external_ref' => $t->external_ref,
            'tautan' => $t->source_url,
            'admin_penerima' => $t->received_by,
            // A-20: status tujuan yang diizinkan dari status saat ini.
            'transisi' => $t->status ? array_map(fn (TicketStatus $s) => $s->value, $t->status->allowedTransitions()) : [],
            'riwayat' => $t->histories->map(fn ($h) => [
                'dari' => $h->from_status,
                'ke' => $h->to_status,
                'catatan' => $h->note,
                'oleh' => $h->actor?->name,
                'pada' => $h->created_at?->toIso8601String(),
            ]),
            'tanggapan' => $t->replies->map(fn ($r) => [
                'id' => $r->id,
                'penulis' => $r->author?->name ?? 'Pelapor',
                'body' => $r->body,
                'is_public' => (bool) $r->is_public,
                'pada' => $r->created_at?->toIso8601String(),
            ]),
            'has_attachment' => (bool) $t->attachment_path,
        ]);
    }

    /** @return array<string, mixed> */
    private function conversationThread(int $id): array
    {
        $conversation = ChatConversation::query()->with(['user', 'assignee:id,name,is_serving', 'handoverBy:id,name', 'ticket.unit', 'ticket.assignee:id,name'])->findOrFail($id);
        $nama = $conversation->participantName();
        $user = $conversation->user;

        return [
            'id' => $conversation->id,
            'nama' => $nama,
            'inisial' => mb_strtoupper(mb_substr($nama, 0, 1)),
            // Warga = akun login (identitas terverifikasi NIK); tamu = nama isian sendiri.
            'tipe' => $user ? 'warga' : 'tamu',
            'username' => $user?->username,
            'jumlah_tiket' => $user ? Ticket::query()->where('reporter_id', $user->id)->count() : null,
            // Riwayat tiket warga terdaftar (tamu belum dapat dikenali).
            'riwayat_tiket' => $user ? $this->scopedTickets(Ticket::query())->where('reporter_id', $user->id)->latest('id')->limit(3)->get(['ticket_no', 'title', 'status'])
                ->map(fn (Ticket $t) => ['nomor' => $t->ticket_no, 'judul' => $t->title, 'status' => $t->status?->label(), 'url' => '/admin/tiket/'.$t->ticket_no])
                ->all() : [],
            'rujukan' => Referral::query()->with('portal:id,name')->where('conversation_id', $conversation->id)->latest('id')->limit(3)->get()
                ->map(fn (Referral $r) => ['kode' => $r->code, 'portal' => $r->portal?->name, 'status' => $r->label(), 'url' => '/admin/rujukan?milik=semua&tab=semua&rujukan='.$r->code])
                ->all(),
            'mulai' => $conversation->created_at?->toIso8601String(),
            'mode' => $conversation->handled_by,
            'ringkasan' => $conversation->ai_summary,
            'krisis' => $conversation->crisis_flagged_at !== null ? [
                'jenis' => CrisisDetector::label($conversation->crisis_type),
                'aktif' => $conversation->crisis_acknowledged_at === null && $conversation->closed_at === null,
                'sejak' => $conversation->crisis_flagged_at->toIso8601String(),
            ] : null,
            'alasan' => self::HANDOFF_REASONS[$conversation->handoff_reason] ?? null,
            'diteruskan_at' => $conversation->handoff_at?->toIso8601String(),
            'referensi' => $conversation->reference,
            'data_diverifikasi_at' => $conversation->data_verified_at?->toIso8601String(),
            // Catatan serah terima terakhir (hanya untuk petugas).
            'serah_terima' => $conversation->handover_at ? [
                'catatan' => $conversation->handover_note,
                'oleh' => $conversation->handoverBy?->name,
                'pada' => $conversation->handover_at->toIso8601String(),
            ] : null,
            // Penanggung jawab sedang istirahat: rekan boleh ambil alih tanpa ragu.
            'petugas_istirahat' => $conversation->assignee !== null && ! $conversation->assignee->is_serving,
            'kontak' => $conversation->contact,
            'petugas' => $conversation->assignee?->name,
            // Dikirim balik saat menekan Ambil, untuk mendeteksi bila petugas lain baru saja mengambilnya.
            'petugas_id' => $conversation->assigned_to,
            'milik_saya' => $conversation->assigned_to === request()->user()->id,
            'hasil' => $conversation->outcome ? ChatConversation::OUTCOMES[$conversation->outcome] ?? $conversation->outcome : null,
            'ditutup_at' => $conversation->closed_at?->toIso8601String(),
            'catatan_tutup' => $conversation->close_note,
            'tiket' => ($ticket = $conversation->ticket) ? [
                'nomor' => $ticket->ticket_no,
                'url' => '/admin/tiket/'.$ticket->ticket_no,
                'status' => $ticket->status?->value,
                'status_label' => $ticket->status?->label(),
                'berjalan' => $conversation->hasOpenTicket(),
                'unit' => $ticket->unit?->displayName(),
                'petugas' => $ticket->assignee?->name,
                'boleh_tutup' => request()->user()->can('update', $ticket),
                'boleh_buka' => request()->user()->can('view', $ticket),
            ] : null,
            'portal_saran' => $conversation->suggested_portal,
            'tunggu_warga' => self::waitingInfo($conversation),
            'akun' => $this->accountSummary($conversation),
            'kanal' => $conversation->channel ?? 'web',
            'kode' => $conversation->kode,
            'whatsapp' => app(WhatsAppPresenter::class)->conversation($conversation),
            // Chat web: formulir data pelapor (WhatsApp membawanya di 'whatsapp').
            'pelapor' => $conversation->isWhatsApp() ? null : app(ReporterRegistration::class)->summary($conversation),
            'messages' => $this->threadMessages($conversation),
        ];
    }

    /**
     * Isi utas untuk petugas (Pesan Masuk dan panel chat di detail tiket).
     *
     * @return list<array<string, mixed>>
     */
    private function threadMessages(ChatConversation $conversation, ?\Closure $only = null): array
    {
        $nama = $conversation->participantName();

        return $conversation->messages()->when($only, $only)->with('sender')->get()->map(fn (ChatMessage $m) => [
            'id' => $m->id,
            'body' => $m->body,
            'sender_type' => $m->sender_type,
            'penulis' => match ($m->sender_type) {
                'admin' => $m->meta['wa_pengirim'] ?? $m->sender?->name ?? 'Petugas',
                'ai' => 'Asisten AI',
                'system' => 'Sistem',
                default => $nama,
            },
            'pada' => $m->created_at?->toIso8601String(),
            'dibaca' => $m->read_at !== null,
            'jenis' => $m->kind(),
            // Pesan hasil impor chat WhatsApp (ditulis di HP, bukan di panel).
            'wa' => $m->kind() === 'wa_impor',
            'lampiran' => ChatService::attachment($m, '/admin/chat/lampiran/'),
            'formulir' => ReporterRegistration::card($m, withLink: false),
            'isian' => ChatService::referralForm($m),
            'portal' => $m->meta['portal']['nama'] ?? null,
            // Kartu kepuasan chat: jawaban warga (null = belum dijawab).
            'kepuasan' => $m->kind() === ChatSatisfaction::KIND ? ['nilai' => $m->meta['nilai'] ?? null, 'label' => ChatSatisfaction::label($m->meta['nilai'] ?? null)] : null,
            'sumber' => $m->meta['sumber'] ?? [],
            'beda_sumber' => (bool) ($m->meta['beda_sumber'] ?? false),
            'kebijakan' => (bool) ($m->meta['kebijakan'] ?? false),
            'nilai' => $m->feedback,
        ])->all();
    }

    /**
     * Status akun warga untuk panel akun di Kotak Masuk (daftar / pulihkan).
     *
     * @return array{nama: string, nik: string|null, jenis: string, status: string, didaftarkan_oleh: string|null, berlaku_sampai: string|null}|null
     */
    private function accountSummary(ChatConversation $conversation): ?array
    {
        $account = $this->registrations->accountFor($conversation);
        if (! $account) {
            return null;
        }

        $latest = $this->registrations->latestActivation($conversation);
        $pending = $this->registrations->resendable($conversation);

        return [
            'nama' => $account->name,
            'nik' => $account->maskedNik(),
            // aktivasi = akun baru didaftarkan petugas; pemulihan = lupa kata sandi.
            'jenis' => $latest?->purpose ?? AccountActivation::PURPOSE_ACTIVATION,
            // aktif (tautan sudah dipakai) | menunggu (tautan berlaku) | kedaluwarsa (perlu kirim ulang)
            'status' => match (true) {
                $pending === null => 'aktif',
                $pending->expires_at->isFuture() && $pending->used_at === null => 'menunggu',
                default => 'kedaluwarsa',
            },
            'didaftarkan_oleh' => $account->registered_by ? $account->registeredBy?->name : null,
            'berlaku_sampai' => $pending?->used_at === null ? $pending?->expires_at?->toIso8601String() : null,
        ];
    }

    /** @return array<string, mixed> */
    private function paginationMeta($paginator): array
    {
        return [
            'total' => $paginator->total(),
            'current_page' => $paginator->currentPage(),
            'last_page' => $paginator->lastPage(),
            'per_page' => $paginator->perPage(),
            'from' => $paginator->firstItem(),
            'to' => $paginator->lastItem(),
        ];
    }
}
