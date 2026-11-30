<?php

namespace App\Http\Controllers\Api;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Public project pages (MB-8/MB-9 view) and the transparency summary. Only money that is received or cleared counts. */
class ProjectsController
{
    public const COUNTED = ['received', 'cleared'];

    public static function present(object $p, bool $full = false): array
    {
        $raised = (int) DB::table('contributions')->where('project_id', $p->id)->whereIn('status', self::COUNTED)->sum('amount_naira');
        $out = [
            'id' => $p->id, 'slug' => $p->slug, 'title' => $p->title, 'category' => $p->category, 'category_label' => config("projects.categories.{$p->category}"),
            'summary' => $p->summary, 'status' => $p->status,
            'state' => $p->state_id ? DB::table('states')->where('id', $p->state_id)->value('name') : null,
            'lga' => $p->lga_id ? DB::table('lgas')->where('id', $p->lga_id)->value('name') : null,
            'target_naira' => (int) $p->target_naira, 'raised_naira' => $raised, 'spent_naira' => self::spent($p->id),
            'published_at' => $p->published_at, 'closes_on' => $p->closes_on, 'updated_at' => $p->updated_at,
        ];
        if ($full) $out += [
            'description' => $p->description,
            'contributors' => (int) DB::table('contributions')->where('project_id', $p->id)->whereIn('status', self::COUNTED)->count(),
            'updates' => DB::table('project_updates')->where('project_id', $p->id)->orderByDesc('id')->get(['kind', 'body', 'created_at']),
            // What the money paid for (released payouts). Never the payee's name: a field leader is a private person.
            'spending' => \App\Support\Installed::has('payouts') ? DB::table('payouts')->where('project_id', $p->id)->where('status', 'released')->orderByDesc('released_at')
                ->get(['purpose', 'amount_naira', 'payee_type', 'released_at'])->map(fn ($s) => ['purpose' => $s->purpose, 'amount_naira' => (int) $s->amount_naira, 'payee_type' => $s->payee_type, 'released_at' => $s->released_at]) : [],
        ];
        return $out;
    }

    /** Released payouts only: money actually paid out of the project. */
    public static function spent(int $projectId): int
    {
        return \App\Support\Installed::has('payouts') ? (int) DB::table('payouts')->where('project_id', $projectId)->where('status', 'released')->sum('amount_naira') : 0;
    }

    /** Released payouts per category in a month (Nigerian time), for the transparency reports. */
    public static function spendByCategory(string $month): array
    {
        if (! \App\Support\Installed::has('payouts')) return [];
        $from = \Carbon\CarbonImmutable::parse($month.'-01 00:00', 'Africa/Lagos');
        return DB::table('payouts')->join('projects', 'projects.id', '=', 'payouts.project_id')->where('payouts.status', 'released')
            ->whereBetween('payouts.released_at', [$from->utc()->toDateTimeString(), $from->addMonth()->utc()->subSecond()->toDateTimeString()])
            ->groupBy('projects.category')->selectRaw('projects.category, SUM(payouts.amount_naira) AS total')->pluck('total', 'category')->map(fn ($v) => (int) $v)->all();
    }

    public function index(Request $request): JsonResponse
    {
        if (! \App\Support\Installed::has('projects', 'contributions')) return response()->json(['projects' => [], 'categories' => config('projects.categories')]);
        $q = DB::table('projects')->where('status', '!=', 'draft');
        if ($s = $request->query('state')) $q->where('state_id', DB::table('states')->where('slug', $s)->value('id') ?? 0);
        if ($c = $request->query('category')) $q->where('category', $c);
        return response()->json(['projects' => $q->orderByDesc('published_at')->limit(200)->get()->map(fn ($p) => self::present($p)), 'categories' => config('projects.categories')]);
    }

    public function show(string $slug): JsonResponse
    {
        if (! \App\Support\Installed::has('projects', 'contributions', 'project_updates')) return response()->json(['message' => 'Not found.'], 404);
        $p = DB::table('projects')->where('slug', $slug)->where('status', '!=', 'draft')->first();
        return $p ? response()->json(['project' => self::present($p, true)]) : response()->json(['message' => 'Not found.'], 404);
    }

    /** GR-8 / FN-5: monthly public summary, computed from the ledger. No contributor names. */
    public function transparency(Request $request): JsonResponse
    {
        $month = preg_match('/^\d{4}-\d{2}$/', (string) $request->query('month')) ? $request->query('month') : now('Africa/Lagos')->format('Y-m');
        if (! \App\Support\Installed::has('projects', 'contributions')) {
            return response()->json(['month' => $month, 'categories' => collect(config('projects.categories'))->map(fn ($l, $k) => ['category' => $k, 'label' => $l, 'income_naira' => 0, 'contributions' => 0, 'spend_naira' => 0])->values(), 'income_naira' => 0, 'spend_naira' => 0, 'note' => 'Generated from the finance ledger. Spend is reported from the payouts ledger once payouts go live.']);
        }
        $rows = DB::table('contributions')->join('projects', 'projects.id', '=', 'contributions.project_id')
            ->whereIn('contributions.status', self::COUNTED)->where('contributions.received_on', 'like', $month.'%')
            ->groupBy('projects.category')->selectRaw('projects.category, SUM(contributions.amount_naira) AS total, COUNT(*) AS n')->get()->keyBy('category');
        $spend = self::spendByCategory($month);
        $cats = collect(config('projects.categories'))->map(fn ($label, $k) => ['category' => $k, 'label' => $label, 'income_naira' => (int) ($rows[$k]->total ?? 0), 'contributions' => (int) ($rows[$k]->n ?? 0), 'spend_naira' => (int) ($spend[$k] ?? 0)])->values();
        return response()->json(['month' => $month, 'categories' => $cats, 'income_naira' => $cats->sum('income_naira'), 'spend_naira' => $cats->sum('spend_naira'), 'note' => 'Generated from the finance ledger: income is money received or cleared; spend is payouts released after a second person approved them.']);
    }
}
