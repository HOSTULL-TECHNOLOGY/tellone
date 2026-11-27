<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Api\RoleApplicationController;
use App\Models\AuditLog;
use App\Models\Lga;
use App\Models\RoleAssignment;
use App\Models\State;
use App\Models\User;
use App\Services\Mailer;
use App\Support\Roles;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * NC-10 user and role admin. The National team sees and decides everything; state coordinators decide street- and
 * ward-leader applications in their own state only (SH-4). Nobody decides their own application or changes their own roles.
 */
class RolesAdminController
{
    private function isNational(Request $r): bool { return in_array('national', $r->attributes->get('roles', []), true); }

    /** Applications this reviewer may see. */
    private function scopedApplications(Request $r)
    {
        $q = DB::table('role_applications');
        if (! $this->isNational($r)) {
            $states = Roles::stateScope($r->user(), 'state-coordinator') ?? [];
            $q->whereIn('role', config('roles.state_can_decide'))->whereIn('state_id', $states ?: [0]);
        }
        return $q;
    }

    public function applications(Request $request): JsonResponse
    {
        $status = $request->query('status', 'pending');
        $rows = $this->scopedApplications($request)->when($status !== 'all', fn ($q) => $q->where('status', $status))->orderBy('id')->limit(200)->get();
        $users = User::whereIn('id', $rows->pluck('user_id'))->get()->keyBy('id');
        return response()->json(['applications' => $rows->map(function ($a) use ($users) {
            $u = $users[$a->user_id] ?? null;
            return RoleApplicationController::present($a) + ['applicant' => $u ? ['id' => $u->id, 'name' => trim($u->first_name.' '.$u->last_name), 'email' => $u->email, 'phone' => $u->phone, 'email_verified' => $u->email_verified_at !== null, 'member_since' => $u->created_at?->toDateString()] : null];
        })]);
    }

    public function decide(Request $request, int $id): JsonResponse
    {
        $data = $request->validate(['decision' => ['required', Rule::in(['approve', 'reject'])], 'note' => ['nullable', 'string', 'max:1000']]);
        $a = $this->scopedApplications($request)->where('id', $id)->first();
        if (! $a) return response()->json(['message' => 'Not found.'], 404);
        if ($a->status !== 'pending') throw ValidationException::withMessages(['decision' => 'This application has already been decided.']);
        if ((int) $a->user_id === (int) $request->user()->id) throw ValidationException::withMessages(['decision' => 'You cannot decide your own application.']);
        if ($data['decision'] === 'reject' && empty($data['note'])) throw ValidationException::withMessages(['note' => 'Give the applicant a short reason.']);
        $applicant = User::findOrFail($a->user_id);
        DB::transaction(function () use ($a, $data, $request, $applicant) {
            // Conditional update: if two reviewers decide at the same moment, only the first decision is applied.
            $n = DB::table('role_applications')->where('id', $a->id)->where('status', 'pending')->update(['status' => $data['decision'] === 'approve' ? 'approved' : 'rejected', 'reviewed_by_id' => $request->user()->id, 'reviewed_at' => now(), 'review_note' => $data['note'] ?? null, 'updated_at' => now()]);
            if ($n !== 1) throw ValidationException::withMessages(['decision' => 'Someone else has just decided this application. Reload to see the result.']);
            if ($data['decision'] === 'approve') {
                [$type, $sid] = match (config("roles.roles.{$a->role}.scope")) { 'lga' => ['lga', $a->lga_id], 'state' => ['state', $a->state_id], 'country' => ['country', null], default => [null, null] };
                RoleAssignment::updateOrCreate(['user_id' => $a->user_id, 'role' => $a->role, 'scope_type' => $type, 'scope_id' => $sid], ['scope_label' => $a->scope_label, 'status' => 'active', 'starts_at' => now(), 'ends_at' => null, 'granted_by_id' => $request->user()->id]);
                Roles::revokeSessions($applicant);
            }
            AuditLog::record('role.application_'.($data['decision'] === 'approve' ? 'approved' : 'rejected'), $request->user()->id, 'role_application', $a->id, ['role' => $a->role]);
        });
        Mailer::sendRoleDecision($applicant, Roles::label($a->role), $data['decision'] === 'approve', $data['note'] ?? null);
        return response()->json(['message' => $data['decision'] === 'approve' ? 'Approved. The applicant now has the role and must sign in again.' : 'Rejected. The applicant has been told why.']);
    }

    public function users(Request $request): JsonResponse
    {
        $q = trim((string) $request->query('q'));
        if (mb_strlen($q) < 3) return response()->json(['users' => []]);
        $users = User::with('state')->where(fn ($w) => $w->where('email', 'like', "%$q%")->orWhere(DB::raw("CONCAT(first_name, ' ', last_name)"), 'like', "%$q%"))->orderBy('id')->limit(20)->get();
        AuditLog::record('admin.user_search', $request->user()->id, null, null, ['results' => $users->count()]);
        return response()->json(['users' => $users->map(fn ($u) => [
            'id' => $u->id, 'name' => trim($u->first_name.' '.$u->last_name), 'email' => $u->email, 'state' => $u->state?->name,
            'assignments' => RoleAssignment::where('user_id', $u->id)->get()->map(fn ($a) => ['id' => $a->id, 'role' => $a->role, 'role_label' => Roles::label($a->role), 'status' => $a->status, 'scope' => self::scopeText($a)]),
        ])]);
    }

    public static function scopeText(RoleAssignment $a): ?string
    {
        $base = match ($a->scope_type) { 'state' => State::find($a->scope_id)?->name, 'lga' => (fn ($l) => $l ? $l->name.', '.$l->state?->name : null)(Lga::with('state')->find($a->scope_id)), default => null };
        return trim(implode(' · ', array_filter([$base, $a->scope_label]))) ?: null;
    }

    public function grant(Request $request, int $userId): JsonResponse
    {
        if (! $this->isNational($request)) return response()->json(['message' => 'Only the National team can grant roles.'], 403);
        $data = $request->validate(['role' => ['required', Rule::in(array_diff(array_keys(config('roles.roles')), ['member']))], 'state' => ['nullable', 'exists:states,slug'], 'lga' => ['nullable', 'string'], 'scope_label' => ['nullable', 'string', 'max:120'], 'reason' => ['required', 'string', 'max:500']]);
        $u = User::findOrFail($userId);
        if ((int) $u->id === (int) $request->user()->id) throw ValidationException::withMessages(['role' => 'You cannot change your own roles.']);
        $state = ! empty($data['state']) ? State::where('slug', $data['state'])->first() : null;
        $lga = ($state && ! empty($data['lga'])) ? Lga::where('state_id', $state->id)->where('slug', $data['lga'])->first() : null;
        $scope = config("roles.roles.{$data['role']}.scope");
        [$type, $sid] = match (true) { $scope === 'lga' && $lga => ['lga', $lga->id], ($scope === 'state' || $scope === 'lga') && $state => ['state', $state->id], $scope === 'country' && ! empty($data['scope_label']) => ['country', null], default => [null, null] };
        if (in_array($data['role'], ['state-coordinator'], true) && ! $state) throw ValidationException::withMessages(['state' => 'Choose the state.']);
        $a = RoleAssignment::updateOrCreate(['user_id' => $u->id, 'role' => $data['role'], 'scope_type' => $type, 'scope_id' => $sid], ['scope_label' => $data['scope_label'] ?? null, 'status' => 'active', 'starts_at' => now(), 'ends_at' => null, 'granted_by_id' => $request->user()->id]);
        Roles::revokeSessions($u);
        AuditLog::record('role.granted', $request->user()->id, 'role_assignment', $a->id, ['role' => $data['role'], 'reason' => $data['reason']]);
        return response()->json(['message' => Roles::label($data['role']).' granted. The person must sign in again.'], 201);
    }

    public function setStatus(Request $request, int $assignmentId): JsonResponse
    {
        if (! $this->isNational($request)) return response()->json(['message' => 'Only the National team can change roles.'], 403);
        $data = $request->validate(['status' => ['required', Rule::in(['active', 'suspended', 'ended'])], 'reason' => ['required', 'string', 'max:500']]);
        $a = RoleAssignment::findOrFail($assignmentId);
        if ($a->role === 'member') throw ValidationException::withMessages(['status' => 'Membership itself cannot be changed here.']);
        if ((int) $a->user_id === (int) $request->user()->id) throw ValidationException::withMessages(['status' => 'You cannot change your own roles.']);
        $a->update(['status' => $data['status'], 'ends_at' => $data['status'] === 'ended' ? now() : null, 'status_reason' => $data['reason']]);
        Roles::revokeSessions(User::findOrFail($a->user_id));
        AuditLog::record('role.'.$data['status'], $request->user()->id, 'role_assignment', $a->id, ['role' => $a->role, 'reason' => $data['reason']]);
        return response()->json(['message' => 'Role '.$data['status'].'.']);
    }
}
