<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * The sites hostname only serves published sites. Anything else asked of it
 * (the app, login, the drive) is sent to the real app address, so the app
 * never runs on the same origin as user-uploaded scripts.
 */
class SitesHostGuard
{
    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $sitesHost = config('drive.sites.host');
        $appHost = parse_url((string) config('app.url'), PHP_URL_HOST);

        if ($sitesHost && $appHost && $sitesHost !== $appHost && $request->getHost() === $sitesHost) {
            return redirect()->away(rtrim((string) config('app.url'), '/').$request->getRequestUri());
        }

        return $next($request);
    }
}
