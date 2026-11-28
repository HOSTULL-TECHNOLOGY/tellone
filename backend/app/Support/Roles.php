<?php

namespace App\Support;

use App\Models\RoleAssignment;
use App\Models\User;
use Illuminate\Support\Collection;

class Roles
{
    public static function exists(string $role): bool { return array_key_exists($role, config('roles.roles')); }
    public static function label(string $role): string { return config("roles.roles.$role.label", $role); }
    public static function needsTwoFactor(string $role): bool { return (bool) config("roles.roles.$role.two_factor", true); }
    public static function applyable(): array { return array_keys(array_filter(config('roles.roles'), fn ($r) => $r['apply'])); }

    /** Active assignments of a user, optionally only for some roles. */
    public static function active(User $u, ?array $roles = null): Collection
    {
        $q = RoleAssignment::where('user_id', $u->id)->where('status', 'active');
        if ($roles) $q->whereIn('role', $roles);
        return $q->get();
    }

    /** True when the user holds any active role that requires the second sign-in step. */
    public static function userNeedsTwoFactor(User $u): bool
    {
        return self::active($u)->contains(fn ($a) => self::needsTwoFactor($a->role));
    }

    /** State ids a user's assignments of $role are limited to; null = nationwide (no scope on at least one assignment). */
    public static function stateScope(User $u, string $role): ?array
    {
        $ids = [];
        foreach (self::active($u, [$role]) as $a) {
            if ($a->scope_type === null) return null;
            if ($a->scope_type === 'state') $ids[] = $a->scope_id;
            if ($a->scope_type === 'lga') $ids[] = \App\Models\Lga::find($a->scope_id)?->state_id;
        }
        return array_values(array_unique(array_filter($ids)));
    }

    /** Sign the user out everywhere (used whenever roles change, so a new role always needs a fresh 2FA sign-in). */
    public static function revokeSessions(User $u): void
    {
        $u->tokens()->delete();
    }
}
