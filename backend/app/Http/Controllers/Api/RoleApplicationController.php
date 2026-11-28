<?php

namespace App\Http\Controllers\Api;

use App\Models\AuditLog;
use App\Models\Lga;
use App\Models\State;
use App\Support\Roles;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Member applies for a role (MB-14). Vetting and approval happen in the National (or state) dashboard. */
class RoleApplicationController
{
    public static function present(object $a): array
    {
        return [
            'id' => $a->id, 'role' => $a->role, 'role_label' => Roles::label($a->role), 'status' => $a->status,
            'state' => $a->state_id ? DB::table('states')->where('id', $a->state_id)->value('name') : null,
            'lga' => $a->lga_id ? DB::table('lgas')->where('id', $a->lga_id)->value('name') : null,
            'scope_label' => $a->scope_label, 'motivation' => $a->motivation, 'experience' => $a->experience,
            'review_note' => $a->review_note, 'reviewed_at' => $a->reviewed_at, 'created_at' => $a->created_at,
        ];
    }

    public function mine(Request $request): JsonResponse
    {
        $rows = DB::table('role_applications')->where('user_id', $request->user()->id)->orderByDesc('id')->get();
        return response()->json(['applications' => $rows->map(fn ($a) => self::present($a)), 'applyable' => collect(Roles::applyable())->map(fn ($r) => ['role' => $r, 'label' => Roles::label($r), 'scope' => config("roles.roles.$r.scope")])]);
    }

    public function store(Request $request): JsonResponse
    {
        $u = $request->user();
        $data = $request->validate([
            'role' => ['required', Rule::in(Roles::applyable())],
            'state' => ['nullable', 'string', 'exists:states,slug'],
            'lga' => ['nullable', 'string'],
            'scope_label' => ['nullable', 'string', 'max:120'],
            'motivation' => ['required', 'string', 'min:20', 'max:2000'],
            'experience' => ['nullable', 'string', 'max:2000'],
            'conduct_accepted' => ['accepted'],
            'vetting_consent' => ['accepted'],
        ], [
            'motivation.min' => 'Tell us a little more (at least 20 characters).',
            'conduct_accepted.accepted' => 'Please accept the Code of Conduct.',
            'vetting_consent.accepted' => 'Please agree to the vetting checks.',
        ]);
        $scope = config("roles.roles.{$data['role']}.scope");
        $state = ! empty($data['state']) ? State::where('slug', $data['state'])->first() : null;
        $lga = ($state && ! empty($data['lga'])) ? Lga::where('state_id', $state->id)->where('slug', $data['lga'])->first() : null;
        if ($scope === 'lga' && (! $state || ! $lga)) throw ValidationException::withMessages(['lga' => 'Choose the state and LGA you would lead in.']);
        if ($scope === 'lga' && empty($data['scope_label'])) throw ValidationException::withMessages(['scope_label' => $data['role'] === 'ward-leader' ? 'Enter your ward.' : 'Enter your ward and street.']);
        if ($scope === 'country' && empty($data['scope_label'])) throw ValidationException::withMessages(['scope_label' => 'Enter the country of your chapter.']);
        if (DB::table('role_applications')->where('user_id', $u->id)->where('role', $data['role'])->where('status', 'pending')->exists()) {
            throw ValidationException::withMessages(['role' => 'You already have an application for this role being reviewed.']);
        }
        if (Roles::active($u, [$data['role']])->isNotEmpty()) throw ValidationException::withMessages(['role' => 'You already hold this role.']);
        $id = DB::table('role_applications')->insertGetId([
            'user_id' => $u->id, 'role' => $data['role'], 'state_id' => $state?->id, 'lga_id' => $lga?->id,
            'scope_label' => trim($data['scope_label'] ?? '') ?: null, 'motivation' => trim($data['motivation']), 'experience' => trim($data['experience'] ?? '') ?: null,
            'conduct_accepted_at' => now(), 'vetting_consent_at' => now(), 'status' => 'pending', 'created_at' => now(), 'updated_at' => now(),
        ]);
        AuditLog::record('role.applied', $u->id, 'role_application', $id, ['role' => $data['role']]);
        return response()->json(['application' => self::present(DB::table('role_applications')->find($id)), 'message' => 'Application received. You will get an email when it has been reviewed.'], 201);
    }

    public function withdraw(Request $request, int $id): JsonResponse
    {
        $n = DB::table('role_applications')->where('id', $id)->where('user_id', $request->user()->id)->where('status', 'pending')->update(['status' => 'withdrawn', 'updated_at' => now()]);
        if (! $n) return response()->json(['message' => 'Not found.'], 404);
        AuditLog::record('role.application_withdrawn', $request->user()->id, 'role_application', $id);
        return response()->json(['message' => 'Application withdrawn.']);
    }
}
