<?php

namespace Database\Factories;

use App\Models\Ticket;
use App\Models\WbsReport;
use App\Modules\Wbs\Wbs;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;

/**
 * @extends Factory<WbsReport>
 */
class WbsReportFactory extends Factory
{
    protected $model = WbsReport::class;

    /** Kode akses laporan buatan factory (yang tersimpan hanya hash-nya). */
    public const KODE = 'ABCDEFGH23';

    /** @return array<string, mixed> */
    public function definition(): array
    {
        $suffix = '';
        for ($i = 0; $i < 6; $i++) {
            $suffix .= Ticket::NUMBER_ALPHABET[random_int(0, strlen(Ticket::NUMBER_ALPHABET) - 1)];
        }

        return [
            'nomor' => 'WBS-'.now('Asia/Jakarta')->format('ymd').'-'.$suffix,
            'kode_hash' => Hash::make(self::KODE),
            'jenis_pelanggaran' => 'pungli',
            'judul' => 'Dugaan pungutan pengurusan sertifikat',
            'uraian' => 'Petugas meminta sejumlah uang di luar ketentuan saat pengurusan sertifikat lahan usaha.',
            'terlapor_nama' => 'Oknum Petugas',
            'lokasi' => 'Kantor kawasan',
            'waktu_keterangan' => 'awal tahun ini',
            'anonim' => false,
            'pelapor_nama' => 'Pelapor Uji',
            'status' => Wbs::STATUS_DITERIMA,
            'sumber' => Wbs::SUMBER_WEB,
        ];
    }

    /** Seperti laporan sungguhan: selalu punya riwayat "dibuat". */
    public function configure(): static
    {
        return $this->afterCreating(function (WbsReport $report): void {
            $report->events()->create(['jenis' => Wbs::EVENT_DIBUAT, 'status_ke' => Wbs::STATUS_DITERIMA, 'user_id' => $report->dicatat_oleh]);
        });
    }

    public function anonim(): static
    {
        return $this->state(fn () => ['anonim' => true, 'pelapor_nama' => null, 'pelapor_nik' => null, 'pelapor_telepon' => null, 'pelapor_status' => null]);
    }

    public function status(string $status): static
    {
        return $this->state(fn () => ['status' => $status, 'ditutup_at' => Wbs::akhir($status) ? now() : null]);
    }
}
