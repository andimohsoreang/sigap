<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Balasan cepat Pesan Masuk, dipakai bersama semua petugas. */
class QuickReply extends Model
{
    /** Batas jumlah balasan cepat supaya deretan tombolnya tetap terbaca. */
    public const MAX = 12;

    protected $fillable = ['label', 'body', 'sort_order', 'updated_by'];

    protected function casts(): array
    {
        return ['sort_order' => 'integer'];
    }

    public static function ordered()
    {
        return static::query()->orderBy('sort_order')->orderBy('id');
    }
}
