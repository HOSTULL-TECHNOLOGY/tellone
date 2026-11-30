<?php

namespace App\Http\Controllers\Api\Admin;

use App\Support\Installed;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

/**
 * National Command Centre → National map: live figures per state, counted from the records (never estimated).
 * Members by home state, new members this week, active field leaders, public projects and upcoming events.
 */
class NationalStatsController
{
    /** Field leaders counted on the map (each person once per state). */
    public const LEADER_ROLES = ['street-leader', 'ward-leader', 'state-coordinator'];

    /** Active field leaders per state id: state-scoped roles, and LGA-scoped roles through their LGA's state. */
    public static function leadersByState(): array
    {
        return DB::table('role_assignments as ra')
            ->leftJoin('lgas as l', fn ($j) => $j->on('l.id', '=', 'ra.scope_id')->where('ra.scope_type', '=', 'lga'))
            ->where('ra.status', 'active')->whereIn('ra.role', self::LEADER_ROLES)
            ->where(fn ($q) => $q->whereNull('ra.ends_at')->orWhere('ra.ends_at', '>', now()))
            ->selectRaw("CASE WHEN ra.scope_type = 'state' THEN ra.scope_id ELSE l.state_id END AS sid, COUNT(DISTINCT ra.user_id) AS n")
            ->groupBy('sid')->pluck('n', 'sid')->map(fn ($n) => (int) $n)->all();
    }

    public function states(): JsonResponse
    {
        $weekAgo = CarbonImmutable::now()->subDays(7);
        $members = DB::table('users')->whereNotNull('state_id')->groupBy('state_id')->selectRaw('state_id, COUNT(*) AS n')->pluck('n', 'state_id');
        $newWeek = DB::table('users')->whereNotNull('state_id')->where('created_at', '>=', $weekAgo)->groupBy('state_id')->selectRaw('state_id, COUNT(*) AS n')->pluck('n', 'state_id');
        $leaders = self::leadersByState();
        $projects = Installed::has('projects') ? DB::table('projects')->where('status', '!=', 'draft')->whereNotNull('state_id')->groupBy('state_id')->selectRaw('state_id, COUNT(*) AS n')->pluck('n', 'state_id') : collect();
        $events = Installed::has('events') ? DB::table('events')->where('status', 'published')->whereNotNull('state_id')->whereRaw('COALESCE(ends_at, starts_at) >= ?', [now('UTC')->toDateTimeString()])->groupBy('state_id')->selectRaw('state_id, COUNT(*) AS n')->pluck('n', 'state_id') : collect();

        $rows = DB::table('states')->orderBy('name')->get(['id', 'slug', 'name', 'zone'])->map(fn ($s) => [
            'slug' => $s->slug, 'name' => $s->name, 'zone' => $s->zone,
            'members' => (int) ($members[$s->id] ?? 0), 'new_this_week' => (int) ($newWeek[$s->id] ?? 0),
            'leaders' => (int) ($leaders[$s->id] ?? 0), 'projects' => (int) ($projects[$s->id] ?? 0), 'upcoming_events' => (int) ($events[$s->id] ?? 0),
        ])->values();

        $abroad = DB::table('users')->whereNull('state_id')->whereNotNull('country')->whereRaw('LOWER(country) <> ?', ['nigeria'])
            ->groupBy('country')->selectRaw('country, COUNT(*) AS n')->orderByDesc('n')->limit(30)->get()->map(fn ($r) => ['country' => $r->country, 'members' => (int) $r->n]);

        return response()->json([
            'states' => $rows,
            'abroad' => $abroad,
            'totals' => [
                'members' => (int) DB::table('users')->count(),
                'in_nigeria' => (int) $rows->sum('members'),
                'abroad' => (int) $abroad->sum('members'),
                'new_this_week' => (int) DB::table('users')->where('created_at', '>=', $weekAgo)->count(),
                'leaders' => (int) $rows->sum('leaders'),
            ],
            'leader_roles' => self::LEADER_ROLES,
            'updated_at' => now()->toIso8601ZuluString(),
        ]);
    }
}
