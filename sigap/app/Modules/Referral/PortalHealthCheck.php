<?php

namespace App\Modules\Referral;

use App\Models\Portal;
use App\Support\PublicUrl;
use Illuminate\Support\Facades\Http;

/**
 * Cek ketersediaan portal tujuan. Hasilnya hanya informasi untuk petugas
 * dan warga: tautan portal tetap ditawarkan walau tidak dapat diakses.
 *
 * - 2xx/3xx, 401, 403, dan 4xx lain = server hidup (mis. butuh login).
 * - 404/410 = halaman layanan sudah tidak ada → tidak dapat diakses.
 * - 5xx, waktu habis, atau galat jaringan = tidak dapat diakses.
 */
class PortalHealthCheck
{
    /** Status yang berarti alamat halaman layanan sudah tidak berlaku. */
    private const GONE = [404, 410];

    /** Cek lalu simpan hasilnya ke katalog. */
    public function check(Portal $portal): bool
    {
        [$reachable, $status] = $this->probe($portal);

        $portal->forceFill([
            'is_reachable' => $reachable,
            'last_status' => $status,
            'last_checked_at' => now(),
        ])->save();

        return $reachable;
    }

    /**
     * Cek tanpa menyimpan.
     *
     * @return array{0: bool, 1: int|null} [dapat diakses, status HTTP]
     */
    public function probe(Portal $portal): array
    {
        // Alamat diisi admin: tolak tujuan internal (SSRF, uji penetrasi R2) dan
        // jangan ikuti pengalihan, karena pengalihan bisa menuju alamat internal.
        if (! PublicUrl::isSafe($portal->destination())) {
            return [false, null];
        }

        try {
            $status = Http::timeout(8)->connectTimeout(5)->withoutRedirecting()->withHeaders(['User-Agent' => 'ContactCenter-PortalCheck/1.0'])
                ->get($portal->destination())->status();
        } catch (\Throwable) {
            return [false, null];
        }

        return [$status < 500 && ! in_array($status, self::GONE, true), $status];
    }
}
