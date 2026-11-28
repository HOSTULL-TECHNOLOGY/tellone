<?php

namespace App\Http\Middleware;

use App\Support\Roles;
use Closure;
use Illuminate\Http\Request;

/**
 * route->middleware('role:national,finance'): the signed-in user must hold one of these roles (active), and if the
 * role needs it, the session must have passed the second sign-in step (token ability "elevated").
 */
class EnsureRole
{
    public function handle(Request $request, Closure $next, string ...$roles)
    {
        $u = $request->user();
        $held = $u ? Roles::active($u, $roles) : collect();
        if ($held->isEmpty()) return response()->json(['code' => 'forbidden', 'message' => 'You do not have access to this area.'], 403);
        $needs = $held->contains(fn ($a) => Roles::needsTwoFactor($a->role));
        if ($needs && ! $u->tokenCan('elevated')) {
            return response()->json(['code' => 'two_factor_required', 'message' => 'Confirm it is you with the code we email you, then try again.'], 403);
        }
        $request->attributes->set('roles', $held->pluck('role')->unique()->values()->all());
        return $next($request);
    }
}
