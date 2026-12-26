<?php

namespace App\Support;

use Illuminate\Http\Request;

/**
 * Kunci IP untuk pembatasan laju (rate limit).
 *
 * Satu pelanggan IPv6 biasanya memegang satu blok /64 dan perangkatnya
 * berganti alamat di dalam blok itu (privacy extensions), bahkan per
 * permintaan. Bila tiap alamat dihitung sendiri, batas "per IP" tidak pernah
 * tercapai. Karena itu alamat IPv6 dikelompokkan per awalan /64; IPv4 tetap
 * per alamat.
 */
final class ClientIp
{
    public static function key(Request|string|null $source): string
    {
        $ip = $source instanceof Request ? (string) $source->ip() : (string) $source;

        if (! filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6)) {
            return $ip;
        }

        $packed = inet_pton($ip);
        if ($packed === false) {
            return $ip;
        }

        return inet_ntop(substr($packed, 0, 8).str_repeat("\0", 8)).'/64';
    }
}
