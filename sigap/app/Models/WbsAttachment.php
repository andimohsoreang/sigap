<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Berkas bukti laporan WBS. Disimpan di disk privat dengan nama acak;
 * nama asli hanya di database. Diunduh lewat rute admin berfitur `wbs`.
 */
class WbsAttachment extends Model
{
    protected $fillable = ['wbs_report_id', 'wbs_event_id', 'path', 'nama_asli', 'mime', 'ukuran'];

    protected $hidden = ['path'];

    protected function casts(): array
    {
        return ['ukuran' => 'integer'];
    }

    public function report(): BelongsTo
    {
        return $this->belongsTo(WbsReport::class, 'wbs_report_id');
    }

    public function event(): BelongsTo
    {
        return $this->belongsTo(WbsEvent::class, 'wbs_event_id');
    }

    /** Nama unduhan: nama asli dengan ekstensi berkas tersimpan (hasil deteksi isi). */
    public function namaUnduhan(): string
    {
        $ext = pathinfo((string) $this->path, PATHINFO_EXTENSION);
        $base = pathinfo((string) $this->nama_asli, PATHINFO_FILENAME);
        $base = trim((string) preg_replace('/[^\pL\pN ._()-]+/u', '_', $base)) ?: 'bukti';

        return $ext !== '' ? $base.'.'.$ext : $base;
    }
}
