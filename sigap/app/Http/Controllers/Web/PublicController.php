<?php

namespace App\Http\Controllers\Web;

use App\Enums\TicketStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreSurveyRequest;
use App\Http\Resources\V1\TicketResource;
use App\Models\Ticket;
use App\Services\MatrixService;
use App\Services\OfficialNews;
use App\Services\PublicChannels;
use App\Services\SurveyService;
use App\Services\TicketService;
use App\Support\Live;
use App\Support\Provinces;
use App\Support\SurveyQuestionnaire;
use App\Support\TicketFilters;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Halaman publik Contact Center (Inertia). Semua data dihitung dari Service yang SAMA
 * dengan /api/v1 (PRD D1) — tampilan lama dipertahankan, datanya nyata.
 */
class PublicController extends Controller
{
    public function __construct(
        private readonly TicketService $tickets,
        private readonly SurveyService $surveys,
    ) {}

    /**
     * Beranda utama: contact center TARA, semua dimulai dari chat. Berita resmi
     * dimuat setelah halaman tampil agar situs transmigrasi.go.id yang lambat
     * tidak menahan beranda.
     */
    public function home(OfficialNews $news): Response
    {
        return Inertia::render('public/beranda-transi', [
            'kanal' => PublicChannels::get(),
            'kantor' => PublicChannels::offices(),
            'berita' => Inertia::defer(fn () => $news->latest()),
            'beritaSemua' => OfficialNews::ALL_URL,
            // Hasil IKM wajib diumumkan ke publik (Permenpan RB 14/2017).
            'ikm' => SurveyQuestionnaire::publicSummary(),
        ]);
    }

    /** Panduan lengkap pengaduan (masyarakat) & penanganan tiket (admin). */
    public function guide(): Response
    {
        return Inertia::render('public/panduan');
    }

    /**
     * Katalog Pelayanan: kanal resmi serta Kantor Pusat & balai transmigrasi
     * (desain Wonder "SIGAP Kantor dan Balai Accordion").
     */
    public function catalog(): Response
    {
        return Inertia::render('public/katalog', [
            'kanal' => PublicChannels::get(),
            'kantor' => PublicChannels::offices(),
        ]);
    }

    /** Peta Wilayah: sebaran pengaduan per provinsi asal pengaduan. */
    public function map(Request $request, MatrixService $matrix): Response
    {
        $pilihan = $request->string('provinsi')->trim()->toString();
        $pilihan = in_array($pilihan, Provinces::ALL, true) ? $pilihan : null;
        $scope = Ticket::query()->public()->when($pilihan, fn ($q) => $q->where('tickets.province', $pilihan));

        return Inertia::render('public/peta', [
            'provinsi' => $this->complaintsByProvince(),
            'pilihan' => $pilihan,
            'matriks' => fn () => $matrix->publicSummary($scope),
        ]);
    }

    /**
     * Total pengaduan publik per provinsi asal pengaduan (hanya angka agregat;
     * tiket internal tidak dihitung). Lokasi bebas yang ditulis pelapor TIDAK
     * ditampilkan di halaman publik karena bisa memuat data pribadi.
     *
     * @return list<array{provinsi: string, total: int, selesai: int, berjalan: int}>
     */
    private function complaintsByProvince(): array
    {
        $done = TicketStatus::Selesai->value;
        $open = "'".implode("', '", TicketFilters::openStatuses())."'";

        return Ticket::query()->public()->whereNotNull('province')->toBase()
            ->selectRaw("province, COUNT(*) as total, SUM(CASE WHEN status = '{$done}' THEN 1 ELSE 0 END) as selesai, SUM(CASE WHEN status IN ({$open}) THEN 1 ELSE 0 END) as berjalan")
            ->groupBy('province')
            ->orderByDesc('total')
            ->get()
            ->map(fn (object $r) => [
                'provinsi' => (string) $r->province,
                'total' => (int) $r->total,
                'selesai' => (int) $r->selesai,
                'berjalan' => (int) $r->berjalan,
            ])
            ->all();
    }

    /**
     * Lacak tiket publik — melayani `/lacak?ticket=TKT-...` (query) sekaligus
     * `/lacak/TKT-...` (path, PRD §5.1 `/lacak/:nomor`). Nomor huruf kecil
     * diterima; format lama `TKT-<n>` tetap valid.
     */
    public function track(Request $request, ?string $ticket = null): Response
    {
        $ticketNo = Ticket::normalizeNo($ticket ?? $request->string('ticket')->toString());
        $kode = mb_substr($request->string('kode')->trim()->upper()->toString(), 0, 16);
        $ticket = null;
        $model = null;

        if ($ticketNo !== '' && Ticket::isValidNo($ticketNo)) {
            $model = $this->tickets->findForPublicLookup(
                $ticketNo,
                $request->user(),
                ['category', 'region', 'channel', 'histories', 'replies'],
                $kode,
                allowInternal: true,
            );

            $ticket = match (true) {
                $model === null => false,
                (bool) $model->is_internal => self::internalSummary($model),
                default => (new TicketResource($model))->resolve() + [
                    'sudah_disurvei' => $model->survey()->exists(),
                    'boleh_survei' => SurveyService::canFill($model, $request->user()),
                    'alasan_tolak' => self::rejectionReason($model),
                ],
            };
        }

        return Inertia::render('public/lacak', [
            'query' => $ticketNo,
            // Kode akses: wajib bagi tamu untuk nomor format lama, tiket
            // Rahasia, dan laporan internal pegawai (anti-enumerasi).
            'kode' => $kode,
            'butuh_kode' => Ticket::isLegacyNo($ticketNo),
            'ticket' => $ticket,
            // Kanal tanda perubahan tiket ini, agar status dan balasan masuk tanpa muat ulang.
            'kanal_live' => $ticket ? Live::channel('tiket', $model->id) : null,
            'statuses' => collect(TicketStatus::cases())->mapWithKeys(
                fn ($s) => [$s->value => $s->label()]
            ),
        ]);
    }

    /**
     * Laporan internal pegawai di Lacak (dibuka dengan kode akses): hanya
     * status, tenggat, unit penangan, dan riwayat status. Tanpa uraian,
     * lokasi, identitas pelapor, maupun tanggapan.
     *
     * @return array<string, mixed>
     */
    private static function internalSummary(Ticket $ticket): array
    {
        return [
            'nomor' => $ticket->ticket_no,
            'judul' => 'Laporan internal pegawai',
            'deskripsi' => '',
            'status' => $ticket->status?->value,
            'prioritas' => $ticket->priority?->value,
            'impact' => $ticket->impact?->value,
            'kategori' => null,
            'kawasan' => null,
            'pelapor' => null,
            'unit_penangan' => $ticket->unit_id ? $ticket->unit?->name : null,
            'created_at' => $ticket->created_at?->toIso8601String(),
            'tenggat_sla' => $ticket->sla_due_at?->toIso8601String(),
            'is_internal' => true,
            'riwayat' => $ticket->histories->map(fn ($h) => [
                'dari' => $h->from_status,
                'ke' => $h->to_status,
                'pada' => $h->created_at?->toIso8601String(),
            ])->values()->all(),
            'tanggapan' => [],
            'alasan_tolak' => self::rejectionReason($ticket),
        ];
    }

    /**
     * Alasan penolakan yang boleh dilihat pelapor: tanggapan publik petugas
     * terakhir sejak tiket ditolak. Catatan status tetap internal dan tidak
     * pernah ditampilkan.
     */
    private static function rejectionReason(Ticket $ticket): ?string
    {
        if ($ticket->status !== TicketStatus::Ditolak) {
            return null;
        }

        $rejectedAt = $ticket->histories
            ->where('to_status', TicketStatus::Ditolak->value)
            ->max('created_at');

        $reply = $ticket->replies
            ->where('is_public', true)
            ->filter(fn ($r) => $r->author_id !== null && $r->author_id !== $ticket->reporter_id)
            ->filter(fn ($r) => $rejectedAt === null || ($r->created_at !== null && $r->created_at->gte($rejectedAt)))
            ->sortByDesc('created_at')
            ->first();

        return $reply?->body;
    }

    /**
     * Halaman Survei Kepuasan Pasca-Penanganan. Tiket milik akun warga hanya
     * dapat dinilai pemiliknya: tamu diminta masuk dan kembali ke sini.
     */
    public function survey(Request $request, string $ticket): Response|RedirectResponse
    {
        $kode = mb_substr($request->string('kode')->trim()->upper()->toString(), 0, 16);
        $model = $this->tickets->findForPublicLookup($ticket, $request->user(), ['category', 'channel', 'unit'], $kode);

        if ($model === null) {
            return redirect()->route('lacak')->with('error', 'Tiket tidak ditemukan. Untuk laporan Rahasia atau nomor format lama, buka survei dengan kode akses dari surel tanda terima.');
        }

        $bolehIsi = SurveyService::canFill($model, $request->user());
        if (! $bolehIsi) {
            $request->session()->put('url.intended', $request->fullUrl());
        }

        return Inertia::render('public/survei', [
            'tiket' => [
                'nomor' => $model->ticket_no,
                'judul' => $model->title,
                'kategori' => $model->category?->name,
                'kanal' => $model->channel?->name,
                'unit' => $model->unit?->name,
                'masuk' => $model->created_at?->toIso8601String(),
                'selesai' => $model->resolved_at?->toIso8601String(),
                'status' => $model->status->value,
            ],
            'kode' => $model->needsAccessCode() ? $kode : null,
            'sudah_disurvei' => $model->survey()->exists(),
            'boleh_isi' => $bolehIsi,
            // Tiket milik akun: survei hanya dari akun yang sama dengan saat melapor.
            'masuk_akun_lain' => ! $bolehIsi && $request->user() !== null,
            'kuesioner' => SurveyQuestionnaire::forPage(),
        ]);
    }

    /** Simpan survei kepuasan dari halaman lacak (publik) — aturan A-07. */
    public function storeSurvey(StoreSurveyRequest $request): RedirectResponse
    {
        $ticket = $this->tickets->findForPublicLookup($request->ticketNo(), $request->user(), [], $request->accessCode());

        if ($ticket === null) {
            return back()->with('error', 'Tiket tidak ditemukan atau bukan tiket publik.');
        }

        try {
            $this->surveys->submit($ticket, $request->user(), $request->validated());
            $ticket->refresh();
        } catch (AuthorizationException $e) {
            // Klien non-Inertia tetap menerima 403; form Inertia menampilkan
            // pesan pada field `ticket` alih-alih modal galat HTML.
            if (! $request->header('X-Inertia')) {
                throw $e;
            }

            return back()->withErrors(['ticket' => $e->getMessage()]);
        }

        return redirect()
            ->route('lacak.show', array_filter([
                'ticket' => $ticket->ticket_no,
                'kode' => $ticket->needsAccessCode() ? $request->accessCode() : null,
            ]))
            ->with('success', $ticket->review_reason === Ticket::REVIEW_REQUESTED
                ? 'Terima kasih! Penilaian Anda kami terima dan permintaan tinjau ulang sudah diteruskan ke petugas.'
                : 'Terima kasih! Penilaian Anda telah kami terima.');
    }

    /** Literasi statis. */
    public function guidelines(): Response
    {
        return Inertia::render('public/pedoman-layanan');
    }

    public function terms(): Response
    {
        return Inertia::render('public/syarat-ketentuan');
    }

    public function privacy(): Response
    {
        return Inertia::render('public/kebijakan-privasi');
    }

    public function aboutUs(): Response
    {
        return Inertia::render('public/tentang-kami');
    }
}
