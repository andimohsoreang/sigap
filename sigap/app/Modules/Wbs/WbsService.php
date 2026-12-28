<?php

namespace App\Modules\Wbs;

use App\Enums\UserRole;
use App\Mail\WbsReporterMail;
use App\Models\Ticket;
use App\Models\User;
use App\Models\WbsAttachment;
use App\Models\WbsEvent;
use App\Models\WbsReport;
use App\Modules\Access\Feature;
use App\Modules\Access\FeatureAccess;
use App\Services\AttachmentService;
use App\Services\NotificationService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

/**
 * Laporan WBS: pencatatan, akses pelapor, alur status, pesan, dan penelaah.
 *
 * Kerahasiaan (docs/SPEC-WBS.md §2): notifikasi, surel, dan log yang dibuat
 * di sini hanya memuat nomor laporan dan jenis kejadian, tidak pernah isi
 * laporan, identitas pelapor, atau kode akses.
 */
class WbsService
{
    private const FOLDER = 'wbs';

    private const NOMOR_PERCOBAAN = 5;

    public function __construct(
        private readonly AttachmentService $attachments,
        private readonly NotificationService $notifications,
    ) {}

    /**
     * Catat laporan baru. Kode akses asli hanya dikembalikan di sini (untuk
     * ditampilkan sekali); yang tersimpan hanya hash-nya.
     *
     * @param  array<string, mixed>  $data  isian tervalidasi ({@see WbsRules::laporan()})
     * @param  list<UploadedFile>  $files
     * @return array{0: WbsReport, 1: string} laporan dan kode akses asli
     */
    public function create(array $data, array $files = [], string $sumber = Wbs::SUMBER_WEB, ?User $pencatat = null, ?User $pelapor = null): array
    {
        $anonim = (bool) ($data['anonim'] ?? false);
        $kode = self::kodeBaru();

        $attributes = [
            'kode_hash' => Hash::make($kode),
            'user_id' => $pelapor?->id,
            'jenis_pelanggaran' => $data['jenis_pelanggaran'],
            'judul' => $data['judul'],
            'uraian' => $data['uraian'],
            'terlapor_nama' => $data['terlapor_nama'],
            'terlapor_jabatan' => $data['terlapor_jabatan'] ?? null,
            'terlapor_unit' => $data['terlapor_unit'] ?? null,
            'pihak_lain' => $data['pihak_lain'] ?? null,
            'waktu_kejadian' => $data['waktu_kejadian'] ?? null,
            'waktu_keterangan' => $data['waktu_keterangan'] ?? null,
            'provinsi' => $data['provinsi'] ?? null,
            'lokasi' => $data['lokasi'],
            'masih_berlangsung' => $data['masih_berlangsung'] ?? null,
            'nilai_kerugian' => isset($data['nilai_kerugian']) ? (int) $data['nilai_kerugian'] : null,
            'saksi' => $data['saksi'] ?? null,
            'sudah_dilaporkan' => $data['sudah_dilaporkan'] ?? null,
            'keterangan_bukti' => $data['keterangan_bukti'] ?? null,
            'anonim' => $anonim,
            // Laporan anonim tidak menyimpan identitas walau terisi; surel
            // boleh tetap ada, hanya untuk kabar pembaruan.
            'pelapor_nama' => $anonim ? null : ($data['pelapor_nama'] ?? null),
            'pelapor_nik' => $anonim ? null : ($data['pelapor_nik'] ?? null),
            'pelapor_telepon' => $anonim ? null : ($data['pelapor_telepon'] ?? null),
            'pelapor_status' => $anonim ? null : ($data['pelapor_status'] ?? null),
            'pelapor_email' => $data['pelapor_email'] ?? null,
            'status' => Wbs::STATUS_DITERIMA,
            'sumber' => $sumber,
            'dicatat_oleh' => $pencatat?->id,
        ];

        $stored = $this->storeFiles($files);

        try {
            $report = DB::transaction(function () use ($attributes, $stored, $pencatat): WbsReport {
                $report = WbsReport::create($attributes + ['nomor' => $this->nomorBaru()]);
                $report->events()->create([
                    'jenis' => Wbs::EVENT_DIBUAT,
                    'status_ke' => Wbs::STATUS_DITERIMA,
                    'user_id' => $pencatat?->id,
                ]);
                $this->attach($report, null, $stored);

                return $report;
            });
        } catch (\Throwable $e) {
            $this->discard($stored);

            throw $e;
        }

        $this->notifications->notify(
            $this->payload('wbs.baru', "Laporan WBS baru {$report->nomor}", $report),
            $this->pemegang()->reject(fn (User $u) => $u->id === $pencatat?->id),
        );

        return [$report, $kode];
    }

    /**
     * Cari laporan dengan nomor dan kode akses. Nomor yang salah dan kode
     * yang salah tidak dapat dibedakan: hasilnya sama-sama null dan hash
     * tetap dihitung agar waktu jawabnya serupa.
     */
    public function findByAccess(?string $nomor, ?string $kode): ?WbsReport
    {
        $nomor = WbsReport::normalizeNo($nomor);
        $kode = self::normalizeKode($kode);

        $report = WbsReport::isValidNo($nomor) ? WbsReport::query()->where('nomor', $nomor)->first() : null;
        $cocok = Hash::check($kode, $report?->kode_hash ?? self::hashPalsu());

        return $report !== null && $cocok && $kode !== '' ? $report : null;
    }

    /**
     * Tambahan informasi dari pelapor (lewat halaman Pantau).
     *
     * @param  list<UploadedFile>  $files
     */
    public function reporterMessage(WbsReport $report, string $isi, array $files = []): WbsEvent
    {
        $stored = $this->storeFiles($files);

        try {
            $event = DB::transaction(function () use ($report, $isi, $stored): WbsEvent {
                $locked = WbsReport::query()->whereKey($report->id)->lockForUpdate()->firstOrFail();
                if ($locked->ditutup()) {
                    throw new \DomainException('Laporan ini sudah ditutup. Tambahan informasi tidak dapat dikirim lagi.');
                }
                if ($stored !== [] && $locked->attachments()->count() + count($stored) > Wbs::MAKS_BERKAS_TOTAL) {
                    throw new \DomainException('Jumlah berkas pada laporan ini sudah mencapai batas. Kirim pesan tanpa berkas.');
                }

                $event = $locked->events()->create(['jenis' => Wbs::EVENT_PESAN_PELAPOR, 'isi' => $isi]);
                $this->attach($locked, $event, $stored);
                $locked->forceFill(['pelapor_pesan_at' => now()])->save();

                return $event;
            });
        } catch (\Throwable $e) {
            $this->discard($stored);

            throw $e;
        }

        $report->refresh();
        $penelaah = $report->penelaah;
        $this->notifications->notify(
            $this->payload('wbs.pesan_pelapor', "Pelapor mengirim tambahan informasi pada {$report->nomor}", $report),
            // Penelaah yang sudah nonaktif atau tidak lagi berfitur WBS dilewati.
            $penelaah !== null && FeatureAccess::allows($penelaah, Feature::Wbs) ? [$penelaah] : $this->pemegang(),
        );

        return $event;
    }

    /**
     * Ubah status sesuai alur ({@see Wbs::TRANSISI}). Diperiksa ulang di
     * bawah kunci baris agar dua petugas tidak memindahkan status bersamaan.
     *
     * @throws \DomainException bila perpindahan tidak sah atau isian wajib kosong
     */
    public function changeStatus(WbsReport $report, User $actor, string $ke, ?string $catatan = null, ?string $hasil = null, bool $sampaikan = false): WbsReport
    {
        $catatan = filled($catatan) ? trim((string) $catatan) : null;

        DB::transaction(function () use ($report, $actor, $ke, $catatan, $hasil, $sampaikan): void {
            $locked = WbsReport::query()->whereKey($report->id)->lockForUpdate()->firstOrFail();
            $dari = (string) $locked->status;

            if (! Wbs::bolehPindah($dari, $ke)) {
                throw new \DomainException('Status '.$locked->statusLabel().' tidak dapat diubah menjadi '.(Wbs::STATUS[$ke] ?? $ke).'.');
            }
            if (Wbs::akhir($ke) && $catatan === null) {
                throw new \DomainException('Catatan wajib diisi untuk menutup laporan.');
            }
            if ($ke === Wbs::STATUS_SELESAI && ! array_key_exists((string) $hasil, Wbs::HASIL)) {
                throw new \DomainException('Hasil penanganan wajib dipilih.');
            }

            $locked->forceFill([
                'status' => $ke,
                'hasil' => $ke === Wbs::STATUS_SELESAI ? $hasil : null,
                'ditutup_at' => Wbs::akhir($ke) ? now() : null,
            ])->save();

            $locked->events()->create([
                'jenis' => Wbs::EVENT_STATUS,
                'status_dari' => $dari,
                'status_ke' => $ke,
                'isi' => $catatan,
                'user_id' => $actor->id,
            ]);
            if ($sampaikan && $catatan !== null) {
                $locked->events()->create(['jenis' => Wbs::EVENT_PESAN_PETUGAS, 'isi' => $catatan, 'user_id' => $actor->id]);
            }
        });

        $report->refresh();
        $this->kabariPelapor($report);

        return $report;
    }

    /** Pesan petugas ke pelapor (terlihat di halaman Pantau). */
    public function message(WbsReport $report, User $actor, string $isi): WbsEvent
    {
        $event = $report->events()->create(['jenis' => Wbs::EVENT_PESAN_PETUGAS, 'isi' => $isi, 'user_id' => $actor->id]);
        $report->touch();
        $this->kabariPelapor($report);

        return $event;
    }

    /** Catatan internal: tidak pernah terlihat pelapor dan tidak memicu surel. */
    public function note(WbsReport $report, User $actor, string $isi): WbsEvent
    {
        return $report->events()->create(['jenis' => Wbs::EVENT_CATATAN, 'isi' => $isi, 'user_id' => $actor->id]);
    }

    public function assign(WbsReport $report, User $actor, ?User $penelaah): void
    {
        DB::transaction(function () use ($report, $actor, $penelaah): void {
            WbsReport::withoutTimestamps(fn () => $report->forceFill(['penelaah_id' => $penelaah?->id])->save());
            $report->events()->create(['jenis' => Wbs::EVENT_PENELAAH, 'isi' => $penelaah?->name, 'user_id' => $actor->id]);
        });
        $report->unsetRelation('penelaah');
    }

    /** Tandai sudah dibuka petugas (pesan pelapor dianggap terbaca). */
    public function markRead(WbsReport $report): void
    {
        WbsReport::withoutTimestamps(fn () => $report->forceFill(['petugas_baca_at' => now()])->save());
    }

    /**
     * Admin aktif yang memegang fitur WBS (penerima notifikasi, pilihan
     * penelaah). Super Admin tidak termasuk kecuali diberi fitur ini.
     *
     * @return Collection<int, User>
     */
    public function pemegang(): Collection
    {
        return User::query()
            ->where('is_active', true)
            ->whereIn('role', UserRole::adminValues())
            ->with('workUnit')
            ->orderBy('name')
            ->get()
            ->filter(fn (User $u) => FeatureAccess::allows($u, Feature::Wbs))
            ->values();
    }

    /** Laporan yang perlu perhatian (badge menu), hanya untuk pemegang fitur. */
    public static function perluPerhatian(): int
    {
        return WbsReport::query()->perluPerhatian()->count();
    }

    public static function normalizeKode(?string $kode): string
    {
        return strtoupper((string) preg_replace('/[\s-]+/', '', (string) $kode));
    }

    private static function kodeBaru(): string
    {
        $alphabet = Ticket::NUMBER_ALPHABET;
        $max = strlen($alphabet) - 1;
        $kode = '';

        for ($i = 0; $i < Wbs::KODE_PANJANG; $i++) {
            $kode .= $alphabet[random_int(0, $max)];
        }

        return $kode;
    }

    /** `WBS-YYMMDD-XXXXXX`: tanggal WIB + 6 karakter acak (alfabet nomor tiket). */
    private function nomorBaru(): string
    {
        $alphabet = Ticket::NUMBER_ALPHABET;
        $max = strlen($alphabet) - 1;

        for ($attempt = 1; ; $attempt++) {
            $suffix = '';
            for ($i = 0; $i < 6; $i++) {
                $suffix .= $alphabet[random_int(0, $max)];
            }
            $nomor = 'WBS-'.Carbon::now('Asia/Jakarta')->format('ymd').'-'.$suffix;

            if ($attempt >= self::NOMOR_PERCOBAAN || ! WbsReport::query()->where('nomor', $nomor)->exists()) {
                return $nomor;
            }
        }
    }

    /** Hash pembanding untuk nomor yang tidak ada, agar waktu jawab serupa. */
    private static function hashPalsu(): string
    {
        return Cache::rememberForever('wbs:hash-palsu', fn () => Hash::make(Str::random(40)));
    }

    /**
     * Simpan berkas ke disk privat dengan nama acak.
     *
     * @param  list<UploadedFile>  $files
     * @return list<array{path: string, nama_asli: string, mime: string, ukuran: int}>
     */
    private function storeFiles(array $files): array
    {
        $stored = [];

        try {
            foreach ($files as $file) {
                if (! $file instanceof UploadedFile) {
                    continue;
                }
                $meta = [
                    'nama_asli' => self::namaAman($file->getClientOriginalName()),
                    'mime' => (string) ($file->getMimeType() ?: 'application/octet-stream'),
                    'ukuran' => (int) $file->getSize(),
                ];
                $stored[] = ['path' => (string) $this->attachments->store($file, self::FOLDER)] + $meta;
            }
        } catch (\Throwable $e) {
            $this->discard($stored);

            throw $e;
        }

        return $stored;
    }

    /** @param  list<array{path: string, nama_asli: string, mime: string, ukuran: int}>  $stored */
    private function attach(WbsReport $report, ?WbsEvent $event, array $stored): void
    {
        foreach ($stored as $file) {
            WbsAttachment::create($file + ['wbs_report_id' => $report->id, 'wbs_event_id' => $event?->id]);
        }
    }

    /** @param  list<array{path: string}>  $stored */
    private function discard(array $stored): void
    {
        foreach ($stored as $file) {
            $this->attachments->delete($file['path']);
        }
    }

    /** Nama berkas untuk ditampilkan: tanpa jalur, tanpa karakter kendali. */
    private static function namaAman(string $name): string
    {
        $name = basename(str_replace('\\', '/', $name));
        $name = trim((string) preg_replace('/[\x00-\x1F\x7F"<>%]+/u', '_', $name));

        return mb_substr($name !== '' ? $name : 'berkas', 0, 200);
    }

    /**
     * Payload notifikasi admin: hanya nomor dan jenis kejadian.
     *
     * @return array<string, mixed>
     */
    private function payload(string $event, string $body, WbsReport $report): array
    {
        return [
            'event' => $event,
            'nomor' => $report->nomor,
            'subject' => '[Contact Center] '.$body,
            'title' => 'Laporan WBS',
            'body' => $body,
            'cta_url' => '/admin/wbs/'.$report->nomor,
            'cta_label' => 'Buka laporan',
        ];
    }

    /**
     * Surel kabar pembaruan ke pelapor, bila ia mengisi surel. Tanpa isi
     * laporan dan tanpa kode akses. Kegagalan surel tidak membatalkan proses.
     */
    private function kabariPelapor(WbsReport $report): void
    {
        if (! config('notifications.reporter_email', true)) {
            return;
        }

        try {
            $email = trim((string) $report->pelapor_email);
            if ($email === '' || ! filter_var($email, FILTER_VALIDATE_EMAIL)) {
                return;
            }

            Mail::to($email)->send(new WbsReporterMail($report->nomor));
        } catch (\Throwable $e) {
            // Pesan galat SMTP bisa memuat alamat surel; cukup catat jenisnya.
            Log::warning('Surel pembaruan WBS gagal', ['nomor' => $report->nomor, 'galat' => $e::class]);
        }
    }
}
