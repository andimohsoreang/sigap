<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Satu langkah riwayat laporan WBS (dibuat, status, catatan, pesan, penelaah). */
class WbsEvent extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['wbs_report_id', 'jenis', 'status_dari', 'status_ke', 'isi', 'user_id'];

    protected function casts(): array
    {
        return ['created_at' => 'datetime'];
    }

    public function report(): BelongsTo
    {
        return $this->belongsTo(WbsReport::class, 'wbs_report_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(WbsAttachment::class)->orderBy('id');
    }
}
