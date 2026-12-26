<?php

namespace App\Support;

/**
 * Alamat web publik yang aman dihubungi server (cegah SSRF).
 *
 * Hanya http/https di port 80/443, tanpa kredensial di URL, dan setiap IP
 * hasil DNS harus alamat publik: bukan loopback, jaringan privat, link-local
 * (169.254.x, termasuk metadata cloud), atau rentang cadangan. Dipakai cek
 * kesehatan portal rujukan (uji penetrasi R2).
 */
final class PublicUrl
{
    public static function isSafe(?string $url): bool
    {
        $parts = parse_url((string) $url);
        if ($parts === false || ! in_array(strtolower($parts['scheme'] ?? ''), ['http', 'https'], true)) {
            return false;
        }
        if (isset($parts['user']) || isset($parts['pass']) || ! in_array($parts['port'] ?? null, [null, 80, 443], true)) {
            return false;
        }

        $host = trim(strtolower($parts['host'] ?? ''), '[].');
        if ($host === '') {
            return false;
        }

        $ips = filter_var($host, FILTER_VALIDATE_IP) ? [$host] : self::resolve($host);

        return $ips !== [] && collect($ips)->every(fn (string $ip) => self::isPublicIp($ip));
    }

    public static function isPublicIp(string $ip): bool
    {
        return filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false
            && ! str_starts_with($ip, '100.64.') // CGNAT
            && ! preg_match('/^(fc|fd|fe8|fe9|fea|feb)/i', $ip); // IPv6 ULA & link-local
    }

    /** @return list<string> */
    private static function resolve(string $host): array
    {
        $ips = gethostbynamel($host) ?: [];
        foreach (@dns_get_record($host, DNS_AAAA) ?: [] as $r) {
            if (! empty($r['ipv6'])) {
                $ips[] = $r['ipv6'];
            }
        }

        return array_values(array_unique($ips));
    }
}
