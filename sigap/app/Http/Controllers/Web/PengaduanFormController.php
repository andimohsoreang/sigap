<?php

namespace App\Http\Controllers\Web;

use App\Enums\TicketVisibility;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\StorePengaduanInternalRequest;
use App\Http\Requests\StorePengaduanRequest;
use App\Models\Category;
use App\Models\Unit;
use App\Models\User;
use App\Services\DispositionService;
use App\Services\PublicChannels;
use App\Services\TicketService;
use App\Support\Nik;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Formulir pengaduan web (Inertia). Memakai TicketService/Request yang SAMA
 * dengan /api/v1 (PRD D1) sehingga aturan validasi & SLA identik.
 */
class PengaduanFormController extends Controller
{
    public function __construct(
        private readonly TicketService $tickets,
        private readonly DispositionService $dispositions,
    ) {}

    public function create(Request $request): Response
    {
        return Inertia::render('public/formulir-pengaduan', [
            'categories' => Category::query()->where('is_active', true)->get(['id', 'name', 'slug']),
            'akun' => $this->accountPrefill($request->user()),
            // Tautan "Gunakan formulir internal" mengikuti pengaturan kanal.
            'internal_aktif' => self::internalOpen(),
        ]);
    }

    public function store(StorePengaduanRequest $request): RedirectResponse
    {
        $data = $request->validated();
        [$lat, $lng] = $request->coordinates();

        $ticket = $this->tickets->create([
            'title' => $data['judul'],
            'description' => $data['uraian'],
            'impact' => $data['impact'],
            'visibility' => $data['visibility'] ?? 'publik',
            'latitude' => $lat,
            'longitude' => $lng,
            'region_id' => $data['region_id'] ?? null,
            'province' => $data['provinsi'] ?? null,
            'location' => $data['lokasi'] ?? null,
            'category_id' => $data['category_id'] ?? null,
            'attachment' => $request->file('attachment'),
            'reporter_name' => $data['nama'],
            'reporter_nik' => $data['nik'],
            'reporter_email' => $data['email'] ?? null,
            'reporter_phone' => $data['telepon'] ?? null,
            // Warga yang login: kaitkan laporannya ke akun (SEC-07).
            'reporter_id' => $request->reporterId($request->user()),
        ]);

        // Tiket Rahasia tidak terbuka tanpa kode akses: kode ikut di tautan
        // dan ditampilkan sekali di sini (juga dikirim di surel tanda terima).
        if ($ticket->visibility === TicketVisibility::Rahasia) {
            return redirect()
                ->route('lacak.show', ['ticket' => $ticket->ticket_no, 'kode' => $ticket->lookup_token])
                ->with('success', "Tiket {$ticket->ticket_no} berhasil dibuat. Kode akses Anda: {$ticket->lookup_token}. Laporan Rahasia hanya bisa dilacak dengan nomor tiket dan kode akses ini, jadi simpan keduanya.");
        }

        return redirect()
            ->route('lacak.show', $ticket->ticket_no)
            ->with('success', "Tiket {$ticket->ticket_no} berhasil dibuat. Simpan nomor ini untuk melacak status.");
    }

    public function createInternal(): Response
    {
        if (! self::internalOpen()) {
            return Inertia::render('public/formulir-internal', ['tutup' => true, 'units' => [], 'categories' => [], 'tujuan' => []]);
        }

        return Inertia::render('public/formulir-internal', [
            'units' => StorePengaduanInternalRequest::units(),
            'categories' => StorePengaduanInternalRequest::CATEGORIES,
            'tujuan' => StorePengaduanInternalRequest::tujuan(),
        ]);
    }

    public function storeInternal(StorePengaduanInternalRequest $request): RedirectResponse
    {
        if (! self::internalOpen()) {
            return redirect()->route('pengaduan.internal');
        }

        $data = $request->validated();

        // A-12: NIP, unit & lokasi ikut disimpan. Bentuk data yang sama dipakai
        // Input Manual jenis "Internal pegawai".
        $ticket = $this->tickets->create(StorePengaduanInternalRequest::ticketData($data) + [
            'attachment' => $request->file('attachment'),
        ]);

        // Unit tujuan dipilih pegawai: tiket langsung masuk ke unit itu tanpa
        // menunggu petugas layanan. Gagal disposisi tidak membatalkan laporan;
        // tiket tetap ada di antrean petugas layanan.
        $tujuan = isset($data['tujuan']) ? Unit::query()->find((int) $data['tujuan']) : null;
        if ($tujuan !== null) {
            try {
                $this->dispositions->dispose($ticket, $tujuan, null, 'Unit tujuan dipilih pegawai di Formulir Pengaduan Internal.');
            } catch (\Throwable $e) {
                report($e);
            }
        }

        // Pegawai memantau laporannya di Lacak dengan nomor + kode akses
        // (tampilan terbatas: status dan riwayat saja).
        return redirect()
            ->route('lacak.show', ['ticket' => $ticket->ticket_no, 'kode' => $ticket->lookup_token])
            ->with('success', "Laporan internal {$ticket->ticket_no} terkirim".($tujuan ? " dan diteruskan ke {$tujuan->name}" : '').". Kode akses Anda: {$ticket->lookup_token}. Simpan nomor tiket dan kode ini untuk memantau status di Lacak Tiket.");
    }

    /** Kanal internal dapat ditutup admin di Pengaturan > Kanal Publik. */
    private static function internalOpen(): bool
    {
        return (bool) (PublicChannels::get()['internal']['aktif'] ?? true);
    }

    /**
     * Data akun warga yang sedang login untuk mengisi otomatis formulir.
     * NIK hanya dikirim tersamar; server memakai NIK akun saat menyimpan.
     *
     * @return array{nik: string|null, nama: string, email: string|null, telepon: string|null}|null
     */
    private function accountPrefill(?User $user): ?array
    {
        if ($user === null || $user->role !== UserRole::Warga) {
            return null;
        }

        return [
            'nik' => $user->nik ? Nik::mask($user->nik) : null,
            'nama' => (string) $user->name,
            'email' => $user->email,
            'telepon' => $user->phone,
        ];
    }
}
