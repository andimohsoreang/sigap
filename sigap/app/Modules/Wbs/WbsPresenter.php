<?php

namespace App\Modules\Wbs;

use App\Models\WbsAttachment;
use App\Models\WbsEvent;
use App\Models\WbsReport;

/**
 * Bentuk data laporan WBS untuk halaman (docs/SPEC-WBS.md §5).
 *
 * Dua sudut pandang dijaga terpisah di sini:
 * - pelapor ({@see pantau()}): hanya status dan pesan, tanpa catatan internal,
 *   tanpa nama petugas, tanpa hasil, tanpa tautan unduh;
 * - admin ({@see detail()}): identitas pelapor hanya untuk tingkat Kelola.
 */
final class WbsPresenter
{
    /** @return array<string, mixed> */
    public static function pantau(WbsReport $report): array
    {
        $report->loadMissing(['events.attachments', 'attachments']);
        $events = $report->events->filter(fn (WbsEvent $e) => in_array($e->jenis, Wbs::EVENT_PUBLIK, true))->values();

        $riwayat = $events->map(fn (WbsEvent $e) => [
            'id' => $e->id,
            'waktu' => $e->created_at?->toIso8601String(),
            'jenis' => $e->jenis,
            'judul' => match ($e->jenis) {
                Wbs::EVENT_DIBUAT => 'Laporan diterima',
                Wbs::EVENT_STATUS => 'Status: '.(Wbs::STATUS[$e->status_ke] ?? $e->status_ke),
                Wbs::EVENT_PESAN_PETUGAS => 'Pesan dari petugas',
                default => 'Tambahan informasi dari Anda',
            },
            // Catatan perubahan status bersifat internal; pelapor hanya melihat pesan.
            'isi' => in_array($e->jenis, [Wbs::EVENT_PESAN_PETUGAS, Wbs::EVENT_PESAN_PELAPOR], true) ? $e->isi : null,
            'berkas' => ($e->jenis === Wbs::EVENT_DIBUAT
                ? $report->attachments->whereNull('wbs_event_id')
                : ($e->jenis === Wbs::EVENT_PESAN_PELAPOR ? $e->attachments : collect()))
                ->map(fn (WbsAttachment $a) => ['nama' => $a->nama_asli])->values()->all(),
        ])->all();

        return [
            'nomor' => $report->nomor,
            'judul' => $report->judul,
            'jenis' => $report->jenisLabel(),
            'status' => Wbs::pasangan(Wbs::STATUS, $report->status),
            'dibuat' => $report->created_at?->toIso8601String(),
            // Waktu kejadian terakhir yang terlihat pelapor (catatan internal tidak dihitung).
            'diperbarui' => ($events->last()?->created_at ?? $report->created_at)?->toIso8601String(),
            'langkah' => self::langkah($report),
            'riwayat' => $riwayat,
            'boleh_kirim' => ! $report->ditutup(),
        ];
    }

    /**
     * Langkah alur untuk pelapor. Laporan yang tidak dapat ditindaklanjuti
     * menampilkan langkah yang sudah dilewati lalu langkah penutupnya.
     *
     * @return list<array{label: string, selesai: bool, aktif: bool}>
     */
    public static function langkah(WbsReport $report): array
    {
        $status = (string) $report->status;

        if ($status === Wbs::STATUS_TIDAK) {
            $report->loadMissing('events');
            $sebelum = $report->events->where('jenis', Wbs::EVENT_STATUS)->where('status_ke', Wbs::STATUS_TIDAK)->last()?->status_dari;
            $sampai = array_search($sebelum, Wbs::LANGKAH, true);
            $langkah = array_map(
                fn (string $s) => ['label' => Wbs::STATUS[$s], 'selesai' => true, 'aktif' => false],
                array_slice(Wbs::LANGKAH, 0, ($sampai === false ? 0 : $sampai) + 1),
            );
            $langkah[] = ['label' => Wbs::STATUS[Wbs::STATUS_TIDAK], 'selesai' => true, 'aktif' => true];

            return $langkah;
        }

        $kini = (int) array_search($status, Wbs::LANGKAH, true);

        return array_map(fn (string $s, int $i) => [
            'label' => Wbs::STATUS[$s],
            'selesai' => $i < $kini || ($i === $kini && $status === Wbs::STATUS_SELESAI),
            'aktif' => $i === $kini,
        ], Wbs::LANGKAH, array_keys(Wbs::LANGKAH));
    }

    /** @return array<string, mixed> baris daftar admin */
    public static function baris(WbsReport $report): array
    {
        return [
            'nomor' => $report->nomor,
            'judul' => $report->judul,
            'jenis' => $report->jenisLabel(),
            'status' => Wbs::pasangan(Wbs::STATUS, $report->status),
            'terlapor' => $report->terlapor_nama,
            'terlapor_unit' => $report->terlapor_unit,
            'anonim' => (bool) $report->anonim,
            'sumber' => $report->sumberLabel(),
            'dibuat' => $report->created_at?->toIso8601String(),
            'penelaah' => $report->penelaah?->name,
            'pesan_baru' => $report->pesanBaru(),
        ];
    }

    /**
     * Detail untuk admin. Tanpa Kelola, identitas pelapor tidak dikirim ke
     * peramban sama sekali (bukan sekadar disembunyikan di tampilan).
     *
     * @return array<string, mixed>
     */
    public static function detail(WbsReport $report, bool $kelola): array
    {
        $report->loadMissing(['events.user:id,name', 'events.attachments', 'attachments', 'penelaah:id,name']);
        $url = fn (WbsAttachment $a): string => '/admin/wbs/'.$report->nomor.'/bukti/'.$a->id;

        return [
            'nomor' => $report->nomor,
            'judul' => $report->judul,
            'jenis' => Wbs::pasangan(Wbs::JENIS, $report->jenis_pelanggaran),
            'status' => Wbs::pasangan(Wbs::STATUS, $report->status),
            'hasil' => Wbs::pasangan(Wbs::HASIL, $report->hasil),
            'sumber' => $report->sumberLabel(),
            'dibuat' => $report->created_at?->toIso8601String(),
            'diperbarui' => $report->updated_at?->toIso8601String(),
            'ditutup' => $report->ditutup_at?->toIso8601String(),
            'uraian' => $report->uraian,
            'terlapor' => [
                'nama' => $report->terlapor_nama,
                'jabatan' => $report->terlapor_jabatan,
                'unit' => $report->terlapor_unit,
                'pihak_lain' => $report->pihak_lain,
            ],
            'kejadian' => [
                'waktu' => $report->waktu_kejadian?->toDateString(),
                'waktu_keterangan' => $report->waktu_keterangan,
                'provinsi' => $report->provinsi,
                'lokasi' => $report->lokasi,
                'masih_berlangsung' => $report->masih_berlangsung ? (Wbs::BERLANGSUNG[$report->masih_berlangsung] ?? $report->masih_berlangsung) : null,
                'nilai_kerugian' => $report->nilai_kerugian,
                'saksi' => $report->saksi,
                'sudah_dilaporkan' => $report->sudah_dilaporkan,
            ],
            'bukti' => $report->attachments->whereNull('wbs_event_id')->map(fn (WbsAttachment $a) => [
                'id' => $a->id,
                'nama' => $a->nama_asli,
                'ukuran' => $a->ukuran,
                'url' => $url($a),
            ])->values()->all(),
            'keterangan_bukti' => $report->keterangan_bukti,
            'pelapor' => [
                'anonim' => (bool) $report->anonim,
                'disamarkan' => ! $kelola,
                'nama' => $kelola ? $report->pelapor_nama : null,
                'status' => $kelola && $report->pelapor_status ? (Wbs::STATUS_PELAPOR[$report->pelapor_status] ?? $report->pelapor_status) : null,
                'nik' => $kelola ? $report->pelapor_nik : null,
                'email' => $kelola ? $report->pelapor_email : null,
                'telepon' => $kelola ? $report->pelapor_telepon : null,
            ],
            'penelaah' => $report->penelaah ? ['id' => $report->penelaah->id, 'name' => $report->penelaah->name] : null,
            'riwayat' => $report->events->map(fn (WbsEvent $e) => [
                'id' => $e->id,
                'waktu' => $e->created_at?->toIso8601String(),
                'jenis' => $e->jenis,
                'judul' => match ($e->jenis) {
                    Wbs::EVENT_DIBUAT => $report->sumber === Wbs::SUMBER_WEB ? 'Laporan diterima' : 'Laporan dicatat petugas',
                    Wbs::EVENT_STATUS => 'Status diubah menjadi '.(Wbs::STATUS[$e->status_ke] ?? $e->status_ke),
                    Wbs::EVENT_CATATAN => 'Catatan internal',
                    Wbs::EVENT_PESAN_PETUGAS => 'Pesan ke pelapor',
                    Wbs::EVENT_PESAN_PELAPOR => 'Tambahan informasi dari pelapor',
                    Wbs::EVENT_PENELAAH => $e->isi ? 'Penelaah ditetapkan' : 'Penelaah dilepas',
                    default => (string) $e->jenis,
                },
                'isi' => $e->isi,
                'oleh' => $e->user?->name ?? ($e->jenis === Wbs::EVENT_PESAN_PELAPOR || ($e->jenis === Wbs::EVENT_DIBUAT && $report->sumber === Wbs::SUMBER_WEB) ? 'Pelapor' : null),
                'berkas' => $e->attachments->map(fn (WbsAttachment $a) => ['id' => $a->id, 'nama' => $a->nama_asli, 'url' => $url($a)])->values()->all(),
            ])->all(),
        ];
    }
}
