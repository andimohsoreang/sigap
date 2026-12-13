<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Progres satu tur interaktif milik satu pengguna (SPEC-TUR §5). Isi tur ada
 * di frontend (resources/js/tur/daftar); server hanya mencatat status.
 */
class TurProgres extends Model
{
    public const STATUS_BERJALAN = 'berjalan';

    public const STATUS_SELESAI = 'selesai';

    public const STATUS_DILEWATI = 'dilewati';

    public const STATUS = [self::STATUS_BERJALAN, self::STATUS_SELESAI, self::STATUS_DILEWATI];

    protected $table = 'tur_progres';

    protected $fillable = ['user_id', 'kode', 'versi', 'status', 'langkah'];

    protected function casts(): array
    {
        return [
            'versi' => 'integer',
            'langkah' => 'integer',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Peta kode => {status, versi, langkah} milik pengguna ini (shared prop `tur`).
     *
     * @return array<string, array{status: string, versi: int, langkah: int}>
     */
    public static function petaUntuk(User $user): array
    {
        return self::query()
            ->where('user_id', $user->id)
            ->get(['kode', 'status', 'versi', 'langkah'])
            ->mapWithKeys(fn (self $p) => [$p->kode => ['status' => $p->status, 'versi' => $p->versi, 'langkah' => $p->langkah]])
            ->all();
    }

    /**
     * Pemakaian panduan per tur: jumlah selesai, dilewati, berjalan, dan langkah
     * tempat orang paling sering berhenti. Hanya angka gabungan, tanpa identitas.
     *
     * @return list<array{kode: string, selesai: int, dilewati: int, berjalan: int, berhenti_di: ?array{langkah: int, jumlah: int}}>
     */
    public static function pemakaian(): array
    {
        $jumlah = self::query()
            ->selectRaw('kode, status, count(*) as jumlah')
            ->groupBy('kode', 'status')
            ->get();

        // Langkah berhenti: hanya dari tur yang dimulai lalu ditinggalkan (berjalan).
        $berhenti = self::query()
            ->where('status', self::STATUS_BERJALAN)
            ->selectRaw('kode, langkah, count(*) as jumlah')
            ->groupBy('kode', 'langkah')
            ->orderByDesc('jumlah')
            ->orderBy('langkah')
            ->get()
            ->groupBy('kode');

        return $jumlah->groupBy('kode')->map(function ($grup, string $kode) use ($berhenti) {
            $per = $grup->pluck('jumlah', 'status');
            $puncak = $berhenti->get($kode)?->first();

            return [
                'kode' => $kode,
                'selesai' => (int) ($per[self::STATUS_SELESAI] ?? 0),
                'dilewati' => (int) ($per[self::STATUS_DILEWATI] ?? 0),
                'berjalan' => (int) ($per[self::STATUS_BERJALAN] ?? 0),
                'berhenti_di' => $puncak ? ['langkah' => (int) $puncak->langkah, 'jumlah' => (int) $puncak->jumlah] : null,
            ];
        })->sortKeys()->values()->all();
    }
}
