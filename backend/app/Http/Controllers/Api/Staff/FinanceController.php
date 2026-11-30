<?php

namespace App\Http\Controllers\Api\Staff;

use App\Http\Controllers\Api\ProjectsController;
use App\Models\AuditLog;
use App\Models\User;
use App\Support\Phone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * FN-1 inflows ledger and FN-4 holds. Every contribution has a NAMED contributor (GR-4). Foreign-source and large
 * contributions are held; a held contribution can only be cleared by a DIFFERENT finance user than the one who recorded it.
 */
class FinanceController
{
    private static function present(object $c): array
    {
        return [
            'id' => $c->id, 'reference' => $c->reference, 'project' => DB::table('projects')->where('id', $c->project_id)->value('title'), 'project_id' => $c->project_id,
            'contributor_name' => $c->contributor_name, 'contributor_email' => $c->contributor_email, 'contributor_phone' => $c->contributor_phone,
            'amount_naira' => (int) $c->amount_naira, 'method' => $c->method, 'source_country' => $c->source_country, 'received_on' => $c->received_on,
            'provider_ref' => $c->provider_ref, 'status' => $c->status, 'hold_reason' => $c->hold_reason, 'notes' => $c->notes,
            'recorded_by' => User::find($c->recorded_by_id)?->first_name, 'cleared_by' => $c->cleared_by_id ? User::find($c->cleared_by_id)?->first_name : null,
            'decision_note' => $c->decision_note, 'created_at' => $c->created_at,
        ];
    }

    public function index(Request $request): JsonResponse
    {
        $q = DB::table('contributions');
        if ($s = $request->query('status')) $q->where('status', $s);
        if ($p = $request->query('project')) $q->where('project_id', (int) $p);
        return response()->json(['contributions' => $q->orderByDesc('id')->limit(500)->get()->map(fn ($c) => self::present($c))]);
    }

    public function store(Request $request): JsonResponse
    {
        $d = $request->validate([
            'project_id' => ['required', 'integer', 'exists:projects,id'],
            'contributor_name' => ['required', 'string', 'min:3', 'max:150'],
            'contributor_email' => ['nullable', 'email', 'max:191'], 'contributor_phone' => ['nullable', 'string', 'max:25'],
            'amount_naira' => ['required', 'integer', 'min:1', 'max:10000000000'],
            'method' => ['required', Rule::in(['transfer', 'card', 'ussd', 'cash', 'cheque'])],
            'source_country' => ['required', 'string', 'size:2'],
            'received_on' => ['required', 'date', 'before_or_equal:today'],
            'provider_ref' => ['nullable', 'string', 'max:80', 'unique:contributions,provider_ref'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ], ['contributor_name.required' => 'Every contribution needs the contributor\'s full name (GR-4).', 'provider_ref.unique' => 'This bank or payment reference is already recorded.']);
        if (empty($d['contributor_email']) && empty($d['contributor_phone'])) throw ValidationException::withMessages(['contributor_email' => 'Give the contributor\'s email or phone, so the contribution can be traced.']);
        $country = strtoupper($d['source_country']);
        $email = strtolower(trim($d['contributor_email'] ?? '')) ?: null;
        $phone = Phone::normalise($d['contributor_phone'] ?? null);
        $month = substr($d['received_on'], 0, 7);
        $sameMonth = (int) DB::table('contributions')->where('received_on', 'like', $month.'%')->whereNotIn('status', ['rejected'])
            ->where(fn ($w) => $w->when($email, fn ($q) => $q->orWhere('contributor_email', $email))->when($phone, fn ($q) => $q->orWhere('contributor_phone', $phone)))->sum('amount_naira');
        $total = $sameMonth + $d['amount_naira'];
        $hold = match (true) {
            $country !== 'NG' => 'foreign_source',
            $total >= config('projects.legal_review_naira') => 'legal_review',
            $total >= config('projects.id_check_naira') => 'id_source_check',
            default => null,
        };
        $ref = 'TBH-C-'.Str::upper(Str::random(8));
        $id = DB::table('contributions')->insertGetId([
            'reference' => $ref, 'project_id' => $d['project_id'], 'contributor_name' => trim($d['contributor_name']), 'contributor_email' => $email, 'contributor_phone' => $phone,
            'amount_naira' => $d['amount_naira'], 'method' => $d['method'], 'source_country' => $country, 'received_on' => $d['received_on'],
            'provider_ref' => $d['provider_ref'] ?? null, 'notes' => $d['notes'] ?? null, 'status' => $hold ? 'held' : 'received', 'hold_reason' => $hold,
            'recorded_by_id' => $request->user()->id, 'created_at' => now(), 'updated_at' => now(),
        ]);
        AuditLog::record('contribution.recorded', $request->user()->id, 'contribution', $id, ['amount' => $d['amount_naira'], 'held' => $hold]);
        return response()->json(['contribution' => self::present(DB::table('contributions')->find($id)), 'message' => $hold ? 'Recorded and HELD ('.str_replace('_', ' ', $hold).'). Another finance user must clear it before it counts.' : 'Recorded.'], 201);
    }

    public function decide(Request $request, int $id): JsonResponse
    {
        $d = $request->validate(['decision' => ['required', Rule::in(['clear', 'reject'])], 'note' => ['required', 'string', 'min:5', 'max:1000']]);
        $c = DB::table('contributions')->find($id);
        if (! $c) return response()->json(['message' => 'Not found.'], 404);
        if ($c->status !== 'held') throw ValidationException::withMessages(['decision' => 'Only held contributions can be cleared or rejected.']);
        // Integers on both sides: the two-person rule must hold whatever type the database driver returns.
        if ((int) $c->recorded_by_id === (int) $request->user()->id) throw ValidationException::withMessages(['decision' => 'Two-person rule: someone other than the person who recorded it must decide.']);
        // Conditional update: if two people decide at the same moment, only the first decision is applied.
        $n = DB::table('contributions')->where('id', $id)->where('status', 'held')->where('recorded_by_id', '!=', $request->user()->id)
            ->update(['status' => $d['decision'] === 'clear' ? 'cleared' : 'rejected', 'cleared_by_id' => $request->user()->id, 'decision_note' => $d['note'], 'decided_at' => now(), 'updated_at' => now()]);
        if ($n !== 1) throw ValidationException::withMessages(['decision' => 'Someone else has just decided this contribution. Reload to see the result.']);
        AuditLog::record('contribution.'.($d['decision'] === 'clear' ? 'cleared' : 'rejected'), $request->user()->id, 'contribution', $id);
        return response()->json(['contribution' => self::present(DB::table('contributions')->find($id))]);
    }

    /** FN-5 / FN-6: monthly report from the ledger (internal: includes holds and per-project totals). */
    public function report(Request $request)
    {
        $month = preg_match('/^\d{4}-\d{2}$/', (string) $request->query('month')) ? $request->query('month') : now('Africa/Lagos')->format('Y-m');
        $rows = DB::table('contributions')->join('projects', 'projects.id', '=', 'contributions.project_id')->where('contributions.received_on', 'like', $month.'%')
            ->select('projects.category', 'projects.title', 'contributions.status', 'contributions.amount_naira')->get();
        $counted = $rows->whereIn('status', ProjectsController::COUNTED);
        $data = [
            'month' => $month, 'income_naira' => (int) $counted->sum('amount_naira'), 'held_naira' => (int) $rows->where('status', 'held')->sum('amount_naira'), 'rejected_naira' => (int) $rows->where('status', 'rejected')->sum('amount_naira'),
            'spend_naira' => array_sum($spend = ProjectsController::spendByCategory($month)),
            'by_category' => collect(config('projects.categories'))->map(fn ($l, $k) => ['category' => $l, 'income_naira' => (int) $counted->where('category', $k)->sum('amount_naira'), 'spend_naira' => (int) ($spend[$k] ?? 0)])->values(),
            'by_project' => $counted->groupBy('title')->map(fn ($g, $t) => ['project' => $t, 'income_naira' => (int) $g->sum('amount_naira'), 'contributions' => $g->count()])->values(),
        ];
        if ($request->query('format') === 'csv') {
            $lines = ["Category,Income (NGN),Spend (NGN)"]; foreach ($data['by_category'] as $r) $lines[] = '"'.$r['category'].'",'.$r['income_naira'].','.$r['spend_naira'];
            $lines[] = 'Total counted,'.$data['income_naira'].','.$data['spend_naira']; $lines[] = 'Held,'.$data['held_naira'];
            AuditLog::record('finance.report_exported', $request->user()->id, null, null, ['month' => $month]);
            return response(implode("\n", $lines)."\n", 200, ['Content-Type' => 'text/csv; charset=utf-8', 'Content-Disposition' => 'attachment; filename="tbh-one-income-'.$month.'.csv"']);
        }
        return response()->json($data);
    }
}
