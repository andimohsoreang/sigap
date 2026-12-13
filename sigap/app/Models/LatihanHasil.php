<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Hasil uji satu skenario latihan (halaman Tour). Isi skenario ada di frontend
 * (resources/js/tur/latihan/daftar); server hanya mencatat lulus atau gagal.
 */
class LatihanHasil extends Model
{
    public const LULUS = 'lulus';

    public const GAGAL = 'gagal';

    public const HASIL = [self::LULUS, self::GAGAL];

    /** Bentuk kode skenario: UC-<AREA>-<NN>-B<n> (berhasil) atau -G<n> (gagal). */
    public const POLA_KODE = 'UC-[A-Z]{3,16}-[0-9]{2}-[BG][0-9]';

    protected $table = 'latihan_hasil';

    protected $fillable = ['kode', 'hasil', 'catatan', 'user_id', 'nama_penguji'];

    /**
     * Peta kode skenario => hasil uji, untuk halaman Tour.
     *
     * @return array<string, array{hasil: string, catatan: ?string, oleh: string, waktu: ?string}>
     */
    public static function peta(): array
    {
        return self::query()->get()->mapWithKeys(fn (self $h) => [$h->kode => [
            'hasil' => $h->hasil,
            'catatan' => $h->catatan,
            'oleh' => $h->nama_penguji,
            'waktu' => $h->updated_at?->toIso8601String(),
        ]])->all();
    }
}
