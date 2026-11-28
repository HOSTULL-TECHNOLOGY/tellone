<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

/** Every API response is JSON, even when the client forgets the Accept header. */
class ForceJson
{
    public function handle(Request $request, Closure $next)
    {
        $request->headers->set('Accept', 'application/json');
        return $next($request);
    }
}
