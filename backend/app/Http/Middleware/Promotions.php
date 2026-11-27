<?php

namespace App\Http\Middleware;

use App\Support\Campaign;
use Closure;
use Illuminate\Http\Request;

/** GR-3: anything promotional is refused after the campaign cut-off. */
class Promotions
{
    public function handle(Request $request, Closure $next)
    {
        if (! Campaign::promotionsAllowed()) {
            return response()->json(['message' => 'Promotions stopped at the campaign cut-off (11:59 pm WAT, 14 January 2027).'], 410);
        }
        return $next($request);
    }
}
