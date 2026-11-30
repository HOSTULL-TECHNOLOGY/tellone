<?php

namespace App\Http\Controllers\Api\Staff;

use App\Http\Controllers\Api\ProjectsController;
use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * FN-2 / FN-3 payout queue. Three steps, at least two people:
 *   1. request  — a finance user records who is paid, for what, against which invoice (cannot exceed the project's
 *                 available money: counted income minus approved and released payouts; held money cannot be spent);
 *   2. approve  — a DIFFERENT finance user approves or rejects it;
 *   3. release  — a finance user other than the requester records that the bank transfer was made (with its reference).
 * Only released payouts count as spent. Every step is audited.
 */
class PayoutsController
{
    public static function present(object $p): array
    {
        $name = fn ($id) => $id ? User::find($id)?->first_name : null;
        return [
            'id' => $p->id, 'reference' => $p->reference, 'project_id' => $p->project_id, 'project' => DB::table('projects')->where('id', $p->project_id)->value('title'),
            'payee_name' => $p->payee_name, 'payee_type' => $p->payee_type, 'payee_account' => $p->payee_account, 'invoice_ref' => $p->invoice_ref,
            'purpose' => $p->purpose, 'amount_naira' => (int) $p->amount_naira, 'status' => $p->status,
            'requested_by' => $name($p->requested_by_id), 'requested_by_id' => (int) $p->requested_by_id, 'approved_by' => $name($p->approved_by_id), 'approved_at' => $p->approved_at,
            'released_by' => $name($p->released_by_id), 'released_at' => $p->released_at, 'release_ref' => $p->release_ref,
            'decision_note' => $p->decision_note, 'created_at' => $p->created_at,
        ];
    }

    /** Money a project can still pay out: counted income minus approved and released payouts. */
    public static function available(int $projectId): int
    {
        $income = (int) DB::table('contributions')->where('project_id', $projectId)->whereIn('status', ProjectsController::COUNTED)->sum('amount_naira');
        $committed = (int) DB::table('payouts')->where('project_id', $projectId)->whereIn('status', ['requested', 'approved', 'released'])->sum('amount_naira');
        return $income - $committed;
    }

    public function index(Request $request): JsonResponse
    {
        $q = DB::table('payouts');
        if ($s = $request->query('status')) $q->where('status', $s);
        $projects = DB::table('projects')->where('status', '!=', 'draft')->orderBy('title')->get(['id', 'title'])
            ->map(fn ($p) => ['id' => $p->id, 'title' => $p->title, 'available_naira' => self::available($p->id)]);
        return response()->json(['payouts' => $q->orderByDesc('id')->limit(500)->get()->map(fn ($p) => self::present($p)), 'projects' => $projects]);
    }

    public function store(Request $request): JsonResponse
    {
        $d = $request->validate([
            'project_id' => ['required', 'integer', 'exists:projects,id'],
            'payee_name' => ['required', 'string', 'min:3', 'max:150'],
            'payee_type' => ['required', Rule::in(['supplier', 'leader', 'other'])],
            'payee_account' => ['required', 'string', 'min:6', 'max:120'],
            'invoice_ref' => ['required', 'string', 'min:2', 'max:80'],
            'purpose' => ['required', 'string', 'min:10', 'max:300'],
            'amount_naira' => ['required', 'integer', 'min:1', 'max:10000000000'],
        ], ['invoice_ref.required' => 'Every payout needs an invoice or receipt reference.', 'purpose.min' => 'Say what the money pays for (shown publicly).']);
        $id = DB::transaction(function () use ($d, $request) {
            // Lock the project's payouts so two requests cannot both spend the same money
            DB::table('payouts')->where('project_id', $d['project_id'])->lockForUpdate()->get(['id']);
            $free = self::available((int) $d['project_id']);
            if ($d['amount_naira'] > $free) {
                throw ValidationException::withMessages(['amount_naira' => 'Only ₦'.number_format(max(0, $free)).' of this project\'s counted money is not yet committed. Held money cannot be spent.']);
            }
            return DB::table('payouts')->insertGetId([
                'reference' => 'TBH-PO-'.Str::upper(Str::random(8)), 'project_id' => $d['project_id'], 'payee_name' => trim($d['payee_name']), 'payee_type' => $d['payee_type'],
                'payee_account' => trim($d['payee_account']), 'invoice_ref' => trim($d['invoice_ref']), 'purpose' => trim($d['purpose']), 'amount_naira' => $d['amount_naira'],
                'status' => 'requested', 'requested_by_id' => $request->user()->id, 'created_at' => now(), 'updated_at' => now(),
            ]);
        });
        AuditLog::record('payout.requested', $request->user()->id, 'payout', $id, ['amount' => $d['amount_naira'], 'project' => $d['project_id']]);
        return response()->json(['payout' => self::present(DB::table('payouts')->find($id)), 'message' => 'Requested. Another finance user must approve it.'], 201);
    }

    /** approve | reject (a different person from the requester) */
    public function decide(Request $request, int $id): JsonResponse
    {
        $d = $request->validate(['decision' => ['required', Rule::in(['approve', 'reject'])], 'note' => ['required', 'string', 'min:5', 'max:1000']]);
        $uid = (int) $request->user()->id;
        $p = DB::table('payouts')->find($id);
        if (! $p) return response()->json(['message' => 'Not found.'], 404);
        if ($p->status !== 'requested') throw ValidationException::withMessages(['decision' => 'Only requested payouts can be approved or rejected.']);
        if ((int) $p->requested_by_id === $uid) throw ValidationException::withMessages(['decision' => 'Two-person rule: someone other than the person who requested it must decide.']);
        $n = DB::table('payouts')->where('id', $id)->where('status', 'requested')->where('requested_by_id', '!=', $uid)->update([
            'status' => $d['decision'] === 'approve' ? 'approved' : 'rejected', 'approved_by_id' => $uid, 'approved_at' => now(), 'decision_note' => $d['note'], 'updated_at' => now(),
        ]);
        if ($n !== 1) throw ValidationException::withMessages(['decision' => 'Someone else has just decided this payout. Reload to see the result.']);
        AuditLog::record('payout.'.($d['decision'] === 'approve' ? 'approved' : 'rejected'), $uid, 'payout', $id);
        return response()->json(['payout' => self::present(DB::table('payouts')->find($id))]);
    }

    /** The bank transfer was made: record its reference. Never by the requester. */
    public function release(Request $request, int $id): JsonResponse
    {
        $d = $request->validate(['release_ref' => ['required', 'string', 'min:3', 'max:80']], ['release_ref.required' => 'Give the bank transfer reference.']);
        $uid = (int) $request->user()->id;
        $p = DB::table('payouts')->find($id);
        if (! $p) return response()->json(['message' => 'Not found.'], 404);
        if ($p->status !== 'approved') throw ValidationException::withMessages(['release_ref' => 'Only approved payouts can be released.']);
        if ((int) $p->requested_by_id === $uid) throw ValidationException::withMessages(['release_ref' => 'Two-person rule: the person who requested a payout cannot release it.']);
        $n = DB::table('payouts')->where('id', $id)->where('status', 'approved')->where('requested_by_id', '!=', $uid)->update([
            'status' => 'released', 'released_by_id' => $uid, 'released_at' => now(), 'release_ref' => trim($d['release_ref']), 'updated_at' => now(),
        ]);
        if ($n !== 1) throw ValidationException::withMessages(['release_ref' => 'This payout has just changed. Reload to see it.']);
        AuditLog::record('payout.released', $uid, 'payout', $id, ['amount' => (int) $p->amount_naira]);
        return response()->json(['payout' => self::present(DB::table('payouts')->find($id))]);
    }

    /** The requester withdraws a payout nobody has decided yet. */
    public function cancel(Request $request, int $id): JsonResponse
    {
        $uid = (int) $request->user()->id;
        $n = DB::table('payouts')->where('id', $id)->where('status', 'requested')->where('requested_by_id', $uid)->update(['status' => 'cancelled', 'updated_at' => now()]);
        if ($n !== 1) throw ValidationException::withMessages(['payout' => 'Only the person who requested it can cancel it, and only before it is decided.']);
        AuditLog::record('payout.cancelled', $uid, 'payout', $id);
        return response()->json(['payout' => self::present(DB::table('payouts')->find($id))]);
    }
}
