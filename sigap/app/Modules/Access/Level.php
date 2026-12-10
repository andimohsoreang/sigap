<?php

namespace App\Modules\Access;

/** Tingkat akses satu fitur panel admin. Kelola selalu mencakup Lihat. */
enum Level: string
{
    case Lihat = 'lihat';
    case Kelola = 'kelola';

    public function rank(): int
    {
        return $this === self::Kelola ? 2 : 1;
    }
}
