<?php

namespace App\Console\Commands;

use App\Models\AuditLog;
use App\Models\RoleAssignment;
use App\Models\State;
use App\Models\User;
use App\Support\Roles;
use Illuminate\Console\Command;

/**
 * Bootstrap the first National admin (and other staff) without SSH, from a one-time DirectAdmin cron job:
 *   php artisan tbh:grant-role person@example.com national
 *   php artisan tbh:grant-role person@example.com safeguarding            (no --state = National Safeguarding Lead)
 *   php artisan tbh:grant-role person@example.com state-coordinator --state=kano
 * The person must already have a member account. Prints no secrets.
 */
class GrantRoleCommand extends Command
{
    protected $signature = 'tbh:grant-role {email} {role} {--state=}';
    protected $description = 'Grant a role to an existing member (bootstrap admins)';

    public function handle(): int
    {
        $u = User::where('email', strtolower(trim($this->argument('email'))))->first();
        $role = $this->argument('role');
        if (! $u) { $this->line('error: no member with that email; register first'); return self::FAILURE; }
        if (! Roles::exists($role) || $role === 'member') { $this->line('error: unknown role'); return self::FAILURE; }
        $state = $this->option('state') ? State::where('slug', $this->option('state'))->first() : null;
        if ($this->option('state') && ! $state) { $this->line('error: unknown state slug'); return self::FAILURE; }
        $a = RoleAssignment::updateOrCreate(['user_id' => $u->id, 'role' => $role, 'scope_type' => $state ? 'state' : null, 'scope_id' => $state?->id], ['status' => 'active', 'starts_at' => now(), 'ends_at' => null]);
        Roles::revokeSessions($u);
        AuditLog::record('role.granted', null, 'role_assignment', $a->id, ['role' => $role, 'via' => 'artisan']);
        $this->line(now()->toDateTimeString()." granted $role".($state ? " ({$state->name})" : '')." to user #{$u->id}");
        return self::SUCCESS;
    }
}
