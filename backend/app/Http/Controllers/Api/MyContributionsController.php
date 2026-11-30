<?php

namespace App\Http\Controllers\Api;

use App\Models\User;
use App\Support\Installed;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Member dashboard → My funded projects: the member's own contributions. A contribution is theirs when they paid it
 * online while signed in, or when it was recorded under their email address AND that address is verified (so nobody
 * sees another person's contributions by signing up with their email).
 */
class MyContributionsController
{
    /** Ids of the contributions that belong to this member. */
    public static function idsFor(User $u): array
    {
        if (! Installed::has('contributions')) return [];
        $ids = [];
        if (Installed::has('online_payments')) {
            $ids = DB::table('online_payments')->where('user_id', $u->id)->whereNotNull('contribution_id')->pluck('contribution_id')->all();
        }
        if ($u->email && $u->email_verified_at) {
            $ids = array_merge($ids, DB::table('contributions')->where('contributor_email', strtolower($u->email))->pluck('id')->all());
        }
        return array_values(array_unique(array_map('intval', $ids)));
    }

    public static function rows(User $u): array
    {
        $ids = self::idsFor($u);
        if (! $ids) return [];
        return DB::table('contributions')->whereIn('id', $ids)->orderByDesc('received_on')->orderByDesc('id')->get()->map(function ($c) {
            $p = DB::table('projects')->where('id', $c->project_id)->first(['slug', 'title', 'status', 'target_naira']);
            return [
                'reference' => $c->reference, 'amount_naira' => (int) $c->amount_naira, 'method' => $c->method, 'received_on' => substr((string) $c->received_on, 0, 10),
                'status' => $c->status, 'hold_reason' => $c->hold_reason,
                'project' => $p ? [
                    'slug' => $p->status === 'draft' ? null : $p->slug, 'title' => $p->title, 'status' => $p->status, 'target_naira' => (int) $p->target_naira,
                    'raised_naira' => (int) DB::table('contributions')->where('project_id', $c->project_id)->whereIn('status', ProjectsController::COUNTED)->sum('amount_naira'),
                ] : null,
            ];
        })->all();
    }

    public function index(Request $request): JsonResponse
    {
        $u = $request->user();
        $rows = self::rows($u);
        $counted = array_filter($rows, fn ($r) => in_array($r['status'], ProjectsController::COUNTED, true));
        return response()->json([
            'contributions' => $rows,
            'summary' => [
                'total_naira' => array_sum(array_column($counted, 'amount_naira')),
                'projects' => count(array_unique(array_map(fn ($r) => $r['project']['title'] ?? '', $counted))),
                'held_naira' => array_sum(array_map(fn ($r) => $r['status'] === 'held' ? $r['amount_naira'] : 0, $rows)),
            ],
            'email_verified' => (bool) $u->email_verified_at,
        ]);
    }
}
