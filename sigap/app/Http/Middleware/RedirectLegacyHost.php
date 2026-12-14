<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Alihkan permintaan dari domain lama (env LEGACY_HOSTS, dipisah koma) ke
 * APP_URL dengan path dan query yang sama. 308 untuk metode selain GET/HEAD
 * supaya isi formulir tidak hilang.
 */
class RedirectLegacyHost
{
    public function handle(Request $request, Closure $next): Response
    {
        $legacy = config('app.legacy_hosts', []);
        $target = parse_url((string) config('app.url'));

        if ($legacy === [] || empty($target['host']) || ! in_array(strtolower($request->getHost()), $legacy, true)) {
            return $next($request);
        }

        $base = ($target['scheme'] ?? 'https').'://'.$target['host'].(isset($target['port']) ? ':'.$target['port'] : '');
        $status = $request->isMethod('GET') || $request->isMethod('HEAD') ? 301 : 308;

        return redirect()->away($base.$request->getRequestUri(), $status);
    }
}
