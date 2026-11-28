<?php

namespace App\Http\Controllers\Api\Staff;

use App\Models\AuditLog;
use App\Models\RoleAssignment;
use App\Models\User;
use App\Services\Mailer;
use App\Support\Roles;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Safeguarding Lead and state focal points (SG-1 to SG-5). The National Lead (safeguarding role with no state) sees
 * every case; a focal point sees only cases in their state(s), and never sexual-abuse or child-safety cases.
 */
class SafeguardingController
{
    private function scoped(Request $r)
    {
        $states = Roles::stateScope($r->user(), 'safeguarding'); // null = National Lead
        $q = DB::table('safeguarding_incidents');
        if ($states !== null) $q->where('lead_only', false)->whereIn('state_id', $states ?: [0]);
        return $q;
    }

    private function isLead(Request $r): bool { return Roles::stateScope($r->user(), 'safeguarding') === null; }

    private static function row(object $i, bool $full = false): array
    {
        $open = ! in_array($i->status, ['resolved', 'closed'], true);
        $out = [
            'reference' => $i->reference, 'category' => $i->category, 'category_label' => config("safeguarding.categories.{$i->category}"), 'severity' => $i->severity, 'status' => $i->status,
            'state' => $i->state_id ? DB::table('states')->where('id', $i->state_id)->value('name') : null,
            'created_at' => $i->created_at, 'due_at' => $i->due_at, 'first_response_at' => $i->first_response_at,
            'overdue' => $open && ! $i->first_response_at && now()->greaterThan($i->due_at), 'lead_only' => (bool) $i->lead_only,
            'assigned_to' => $i->assigned_to_id ? User::find($i->assigned_to_id)?->first_name : null,
        ];
        if ($full) $out += [
            'description' => $i->description, 'lga' => $i->lga_id ? DB::table('lgas')->where('id', $i->lga_id)->value('name') : null, 'occurred_on' => $i->occurred_on,
            'people_involved' => $i->people_involved, 'anonymous' => (bool) $i->anonymous, 'outcome' => $i->outcome,
            'reporter' => $i->anonymous ? null : ['name' => $i->reporter_name, 'email' => $i->reporter_email, 'phone' => $i->reporter_phone, 'contact_ok' => (bool) $i->contact_ok],
            'actions' => DB::table('safeguarding_actions')->where('incident_id', $i->id)->orderBy('id')->get()->map(fn ($a) => ['type' => $a->type, 'body' => $a->body, 'by' => User::find($a->actor_id)?->first_name, 'at' => $a->created_at]),
        ];
        return $out;
    }

    public function index(Request $request): JsonResponse
    {
        $q = $this->scoped($request);
        if ($s = $request->query('status')) $s === 'open' ? $q->whereNotIn('status', ['resolved', 'closed']) : $q->where('status', $s);
        if ($sev = $request->query('severity')) $q->where('severity', $sev);
        // CASE instead of MySQL's FIELD(): same order (critical, high, low), and portable to SQLite for the tests.
        $rows = $q->orderByRaw("CASE severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 ELSE 2 END")->orderBy('due_at')->limit(300)->get();
        return response()->json(['incidents' => $rows->map(fn ($i) => self::row($i)), 'is_lead' => $this->isLead($request)]);
    }

    public function show(Request $request, string $ref): JsonResponse
    {
        $i = $this->scoped($request)->where('reference', $ref)->first();
        if (! $i) return response()->json(['message' => 'Not found.'], 404);
        AuditLog::record('safeguarding.viewed', $request->user()->id, 'incident', $i->id); // DP-5 access log
        return response()->json(['incident' => self::row($i, true)]);
    }

    public function act(Request $request, string $ref): JsonResponse
    {
        $i = $this->scoped($request)->where('reference', $ref)->first();
        if (! $i) return response()->json(['message' => 'Not found.'], 404);
        $data = $request->validate([
            'type' => ['required', Rule::in(['note', 'status', 'assign_to_me', 'escalate'])],
            'body' => ['required_if:type,note,escalate', 'nullable', 'string', 'max:5000'],
            'status' => ['required_if:type,status', 'nullable', Rule::in(config('safeguarding.statuses'))],
            'outcome' => ['nullable', 'string', 'max:5000'],
        ]);
        $u = $request->user();
        $upd = ['updated_at' => now()];
        if (! $i->first_response_at) $upd['first_response_at'] = now();
        $body = $data['body'] ?? null;
        if ($data['type'] === 'status') {
            if (in_array($data['status'], ['resolved', 'closed'], true) && empty($data['outcome']) && ! $i->outcome) throw ValidationException::withMessages(['outcome' => 'Record the outcome before resolving or closing.']);
            $upd['status'] = $data['status'];
            if (! empty($data['outcome'])) $upd['outcome'] = $data['outcome'];
            $body = 'Status: '.$i->status.' -> '.$data['status'].(! empty($data['outcome']) ? '. Outcome: '.$data['outcome'] : '');
        }
        if ($data['type'] === 'assign_to_me') { $upd['assigned_to_id'] = $u->id; $body = 'Assigned to '.$u->first_name; if ($i->status === 'new') $upd['status'] = 'triaged'; }
        if ($data['type'] === 'escalate') { $upd['status'] = 'escalated'; Mailer::sendSafeguardingAlert($i->reference, 'Escalated by a focal point: '.mb_substr((string) $body, 0, 200)); }
        DB::table('safeguarding_incidents')->where('id', $i->id)->update($upd);
        DB::table('safeguarding_actions')->insert(['incident_id' => $i->id, 'actor_id' => $u->id, 'type' => $data['type'], 'body' => $body, 'created_at' => now()]);
        AuditLog::record('safeguarding.'.$data['type'], $u->id, 'incident', $i->id);
        return response()->json(['incident' => self::row(DB::table('safeguarding_incidents')->find($i->id), true)]);
    }

    /** Staff roles a state focal point may never suspend: they must ask the National Safeguarding Lead. */
    private const FOCAL_POINT_CANNOT_SUSPEND = ['national', 'finance', 'safeguarding', 'dpo', 'call-centre', 'shop-ops', 'state-coordinator'];

    /**
     * SG-4: pause every role above Member and sign the person out. Membership itself stays.
     * The National Lead may suspend anyone. A state focal point may suspend only members who live in their state(s),
     * and never staff (escalate those to the National Lead).
     */
    public function suspend(Request $request): JsonResponse
    {
        $data = $request->validate(['email' => ['required', 'email'], 'reason' => ['required', 'string', 'min:10', 'max:1000'], 'reference' => ['nullable', 'string', 'max:12']]);
        $target = User::where('email', strtolower(trim($data['email'])))->first();
        if (! $target) throw ValidationException::withMessages(['email' => 'No member uses this email address.']);
        if ((int) $target->id === (int) $request->user()->id) throw ValidationException::withMessages(['email' => 'You cannot suspend yourself.']);
        $states = Roles::stateScope($request->user(), 'safeguarding'); // null = National Lead
        if ($states !== null) {
            if (! in_array((int) $target->state_id, array_map('intval', $states), true)) {
                return response()->json(['code' => 'out_of_scope', 'message' => 'This member does not live in your state. Escalate the case to the National Safeguarding Lead.'], 403);
            }
            if (Roles::active($target, self::FOCAL_POINT_CANNOT_SUSPEND)->isNotEmpty()) {
                return response()->json(['code' => 'out_of_scope', 'message' => 'Only the National Safeguarding Lead can suspend staff. Escalate the case.'], 403);
            }
        }
        $n = RoleAssignment::where('user_id', $target->id)->where('role', '!=', 'member')->where('status', 'active')->update(['status' => 'suspended', 'status_reason' => 'Safeguarding: '.$data['reason'], 'updated_at' => now()]);
        Roles::revokeSessions($target);
        AuditLog::record('safeguarding.suspended', $request->user()->id, 'user', $target->id, ['roles' => $n, 'reference' => $data['reference'] ?? null]);
        return response()->json(['message' => $n ? "$n role(s) suspended and the person was signed out. The National team can reinstate them." : 'This member holds no active roles above Member. They were signed out.']);
    }

    public function suspensions(Request $request): JsonResponse
    {
        $q = RoleAssignment::where('status', 'suspended')->where('status_reason', 'like', 'Safeguarding:%');
        $states = Roles::stateScope($request->user(), 'safeguarding'); // focal points see only people in their state(s)
        if ($states !== null) $q->whereIn('user_id', User::whereIn('state_id', $states ?: [0])->select('id'));
        $rows = $q->orderByDesc('updated_at')->limit(200)->get();
        return response()->json(['suspensions' => $rows->map(fn ($a) => ['user' => ($u = User::find($a->user_id)) ? trim($u->first_name.' '.$u->last_name).' ('.$u->email.')' : '#'.$a->user_id, 'role' => Roles::label($a->role), 'reason' => $a->status_reason, 'since' => $a->updated_at])]);
    }

    public function contacts(): JsonResponse
    {
        return response()->json(['contacts' => DB::table('safeguarding_contacts')->orderBy('kind')->orderBy('area')->get()]);
    }

    public function addContact(Request $request): JsonResponse
    {
        if (! $this->isLead($request)) return response()->json(['message' => 'Only the National Safeguarding Lead can edit contacts.'], 403);
        $d = $request->validate(['kind' => ['required', Rule::in(['police', 'medical', 'legal', 'other'])], 'name' => ['required', 'string', 'max:120'], 'phone' => ['nullable', 'string', 'max:40'], 'email' => ['nullable', 'email', 'max:191'], 'area' => ['nullable', 'string', 'max:120'], 'notes' => ['nullable', 'string', 'max:500']]);
        $id = DB::table('safeguarding_contacts')->insertGetId($d + ['created_at' => now(), 'updated_at' => now()]);
        AuditLog::record('safeguarding.contact_added', $request->user()->id, 'safeguarding_contact', $id);
        return response()->json(['contact' => DB::table('safeguarding_contacts')->find($id)], 201);
    }

    public function deleteContact(Request $request, int $id): JsonResponse
    {
        if (! $this->isLead($request)) return response()->json(['message' => 'Only the National Safeguarding Lead can edit contacts.'], 403);
        DB::table('safeguarding_contacts')->where('id', $id)->delete();
        AuditLog::record('safeguarding.contact_deleted', $request->user()->id, 'safeguarding_contact', $id);
        return response()->json(['message' => 'Deleted.']);
    }

    /** SG-5: counts only, no names or descriptions. */
    public function metrics(Request $request): JsonResponse
    {
        $days = max(1, min(366, (int) $request->query('days', 7)));
        $rows = $this->scoped($request)->where('created_at', '>=', now()->subDays($days))->get();
        $responses = $rows->filter(fn ($i) => $i->first_response_at)->map(fn ($i) => Carbon::parse($i->created_at)->diffInMinutes(Carbon::parse($i->first_response_at)))->sort()->values();
        $open = $this->scoped($request)->whereNotIn('status', ['resolved', 'closed'])->get();
        return response()->json([
            'days' => $days, 'total' => $rows->count(),
            'by_severity' => $rows->countBy('severity'), 'by_category' => $rows->countBy(fn ($i) => config("safeguarding.categories.{$i->category}", $i->category)), 'by_status' => $rows->countBy('status'),
            'median_first_response_minutes' => $responses->isEmpty() ? null : (int) $responses[intdiv($responses->count(), 2)],
            'open' => $open->count(), 'open_overdue' => $open->filter(fn ($i) => ! $i->first_response_at && now()->greaterThan($i->due_at))->count(),
        ]);
    }
}
