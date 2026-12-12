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
}
