<?php

namespace App\Http\Controllers\Api;

use App\Http\Resources\UserResource;
use App\Models\AuditLog;
use App\Models\Consent;
use App\Models\ImpactPointEntry;
use App\Models\Lga;
use App\Models\LoginAttempt;
use App\Models\State;
use App\Models\User;
use App\Support\Campaign;
use App\Support\Installed;
use App\Support\Phone;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

/** The signed-in member's own data only (SH-13, MB-2, MB-4). */
class MeController
{
    public function show(Request $request): JsonResponse
    {
        $u = $request->user();
        $needs = \App\Support\Roles::userNeedsTwoFactor($u);
        return response()->json(['user' => UserResource::make($u), 'two_factor' => ['required' => $needs, 'passed' => ! $needs || $u->tokenCan('elevated')]]);
    }

    public function update(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($request->has('email')) $request->merge(['email' => strtolower(trim((string) $request->input('email')))]);
        $abroad = AuthController::livesAbroad($request->has('country') ? $request->input('country') : $user->country);
        $data = $request->validate([
            'first_name' => ['sometimes', 'required', 'string', 'max:60'],
            'last_name' => ['sometimes', 'required', 'string', 'max:60'],
            'email' => ['sometimes', 'required', 'email:rfc', 'max:191', Rule::unique('users', 'email')->ignore($user->id)],
            'language' => ['sometimes', 'required', Rule::in(['en', 'pcm', 'yo', 'ha', 'ig'])],
            'country' => ['sometimes', 'nullable', 'string', 'max:80'],
            'state' => ['sometimes', $abroad ? 'nullable' : 'required', 'string', 'exists:states,slug'],
            'lga' => ['sometimes', $abroad ? 'nullable' : 'required_with:state', 'string'],
            'ward' => ['sometimes', 'nullable', 'string', 'max:120'],
            'phone' => ['sometimes', 'nullable', 'string', 'max:25'],
            'first_action' => ['sometimes', 'nullable', Rule::in(['tell', 'bring', 'help'])],
        ]);
        $changes = [];
        foreach (['first_name', 'last_name', 'language', 'first_action'] as $f) if (array_key_exists($f, $data)) $changes[$f] = is_string($data[$f]) ? trim($data[$f]) : $data[$f];
        if (array_key_exists('country', $data)) $changes['country'] = trim($data['country'] ?? '') ?: 'Nigeria';
        if (array_key_exists('ward', $data)) $changes['ward'] = trim($data['ward'] ?? '') ?: null;
        if (array_key_exists('state', $data)) {
            if (empty($data['state'])) {
                $changes['state_id'] = null; // only possible for members living abroad
                $changes['lga_id'] = null;
            } else {
                $state = State::where('slug', $data['state'])->firstOrFail();
                $lga = ! empty($data['lga']) ? Lga::where('state_id', $state->id)->where('slug', $data['lga'])->first() : null;
                if (! $lga && (! $abroad || ! empty($data['lga']))) throw ValidationException::withMessages(['lga' => 'Choose a local government area in '.$state->name.'.']);
                $changes['state_id'] = $state->id;
                $changes['lga_id'] = $lga?->id;
            }
        }
        if (array_key_exists('phone', $data)) {
            // Phone is required since 6 Nov 2026. Older accounts without one keep working, but a phone cannot be removed once given.
            if (! $data['phone'] && $user->phone) throw ValidationException::withMessages(['phone' => 'Your phone number is required. You can change it, but not remove it.']);
            $phone = $data['phone'] ? Phone::normalise($data['phone']) : null;
            if ($data['phone'] && ! $phone) throw ValidationException::withMessages(['phone' => 'Enter the phone number with its country code, for example +234 803 123 4567.']);
            if ($phone !== $user->phone) { $changes['phone'] = $phone; $changes['phone_verified_at'] = null; }
        }
        if (array_key_exists('email', $data) && $data['email'] !== $user->email) {
            // The email address is the way to reset the password, so changing it needs the current password: a stolen
            // session alone must not be enough to take the account over.
            if (! Hash::check((string) $request->input('current_password'), $user->password)) {
                throw ValidationException::withMessages(['current_password' => 'Enter your current password to change your email address.']);
            }
            $changes['email'] = $data['email'];
            $changes['email_verified_at'] = null;
        }
        $user->forceFill($changes);
        $dirty = array_keys($user->getDirty());
        $user->save();
        if ($dirty) AuditLog::record('user.updated', $user->id, 'user', $user->id, ['fields' => $dirty]);
        if (in_array('email', $dirty, true)) \App\Services\Mailer::sendVerification($user);
        return response()->json(['user' => UserResource::make($user->fresh())]);
    }

    public function password(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'confirmed', Password::min(8)->letters()->numbers(), 'max:128'],
        ]);
        if (! Hash::check($data['current_password'], $user->password)) throw ValidationException::withMessages(['current_password' => 'Your current password is not correct.']);
        $user->forceFill(['password' => $data['password']])->save();
        $current = $user->currentAccessToken()?->id;
        $user->tokens()->where('id', '!=', $current)->delete(); // sign out other devices
        AuditLog::record('user.password_changed', $user->id, 'user', $user->id);
        return response()->json(['message' => 'Password changed. Other devices have been signed out.']);
    }

    public function consents(Request $request): JsonResponse
    {
        $rows = $request->user()->consents()->get()->keyBy('purpose');
        return response()->json(['consents' => collect(Consent::PURPOSES)->map(fn ($p) => [
            'purpose' => $p,
            'granted' => (bool) ($rows[$p]->granted ?? false),
            'granted_at' => $rows[$p]?->granted_at?->toIso8601String(),
            'withdrawn_at' => $rows[$p]?->withdrawn_at?->toIso8601String(),
            'policy_version' => $rows[$p]->policy_version ?? config('tbh.privacy_version'),
        ])->values()]);
    }

    public function setConsent(Request $request, string $purpose): JsonResponse
    {
        if (! in_array($purpose, ['sms_whatsapp', 'ai_calls', 'photos'], true)) {
            return response()->json(['message' => $purpose === 'membership' ? 'Membership consent can only be withdrawn by deleting your account.' : 'Unknown consent purpose.'], 422);
        }
        $data = $request->validate(['granted' => ['required', 'boolean']]);
        $user = $request->user();
        $c = Consent::firstOrNew(['user_id' => $user->id, 'purpose' => $purpose]);
        $c->fill([
            'granted' => $data['granted'],
            'policy_version' => config('tbh.privacy_version'),
            'granted_at' => $data['granted'] ? now() : $c->granted_at,
            'withdrawn_at' => $data['granted'] ? null : now(),
            'ip_address' => $request->ip(),
            'user_agent' => substr((string) $request->userAgent(), 0, 255),
        ])->save();
        AuditLog::record($data['granted'] ? 'consent.granted' : 'consent.withdrawn', $user->id, 'consent', $c->id, ['purpose' => $purpose]);
        return response()->json(['consent' => ['purpose' => $purpose, 'granted' => $c->granted, 'granted_at' => $c->granted_at?->toIso8601String(), 'withdrawn_at' => $c->withdrawn_at?->toIso8601String(), 'policy_version' => $c->policy_version]]);
    }

    public function dashboard(Request $request): JsonResponse
    {
        $user = $request->user();
        $weekStart = CarbonImmutable::now('Africa/Lagos')->startOfWeek()->utc();
        $entries = $user->pointEntries()->latest('created_at')->limit(20)->get(['action', 'points', 'created_at']);
        $refs = $user->referrals()->with('state:id,name')->latest()->limit(50)->get(['id', 'first_name', 'state_id', 'created_at']);
        return response()->json([
            'user' => UserResource::make($user),
            'impact_points' => [
                'total' => (int) $user->pointEntries()->sum('points'),
                'this_week' => (int) $user->pointEntries()->where('created_at', '>=', $weekStart)->sum('points'),
                'entries' => $entries->map(fn ($e) => ['action' => $e->action, 'points' => $e->points, 'at' => $e->created_at?->toIso8601String()]),
            ],
            'referrals' => [
                'count' => $user->referrals()->count(),
                'code' => $user->referral_code,
                // First name and state only (PRD data scope).
                'items' => $refs->map(fn ($r) => ['first_name' => $r->first_name, 'state' => $r->state?->name, 'joined_at' => $r->created_at?->toIso8601String()]),
            ],
            'campaign' => Campaign::summary(),
        ]);
    }

    public function export(Request $request)
    {
        $user = $request->user();
        $payload = [
            'exported_at' => now()->toIso8601String(),
            'profile' => UserResource::make($user) + ['adult_confirmed_at' => $user->adult_confirmed_at?->toIso8601String(), 'terms_accepted_at' => $user->terms_accepted_at?->toIso8601String(), 'privacy_version' => $user->privacy_version, 'last_login_at' => $user->last_login_at?->toIso8601String()],
            'consents' => $user->consents()->get(['purpose', 'granted', 'policy_version', 'granted_at', 'withdrawn_at', 'ip_address', 'created_at']),
            'roles' => $user->roleAssignments()->get(['role', 'scope_type', 'scope_id', 'status', 'starts_at', 'ends_at']),
            'impact_points' => ImpactPointEntry::where('user_id', $user->id)->get(['action', 'points', 'created_at']),
            'referrals_count' => $user->referrals()->count(),
            'sign_in_history' => LoginAttempt::where('email', $user->email)->latest('id')->limit(200)->get(['ip_address', 'succeeded', 'created_at']),
            'activity_log' => AuditLog::where('subject_type', 'user')->where('subject_id', $user->id)->latest('id')->limit(500)->get(['action', 'meta', 'ip_address', 'created_at']),
        ];
        // Optional areas: each is included only once its table exists, so a missing table never breaks the export.
        $payload['tell_one_log'] = TellOneController::export($user->id);
        $payload['contributions'] = MyContributionsController::rows($user);
        if (Installed::has('role_applications')) {
            $payload['role_applications'] = DB::table('role_applications')->where('user_id', $user->id)->orderBy('id')
                ->get(['role', 'scope_label', 'motivation', 'experience', 'status', 'review_note', 'conduct_accepted_at', 'vetting_consent_at', 'reviewed_at', 'created_at']);
        }
        if (Installed::has('volunteer_applications')) {
            $payload['volunteer_applications'] = DB::table('volunteer_applications')->where('user_id', $user->id)->orderBy('id')
                ->get(['first_name', 'last_name', 'email', 'phone', 'interest', 'availability', 'method', 'skills', 'motivation', 'why_volunteer', 'consent_at', 'privacy_version', 'created_at']);
        }
        if (Installed::has('safeguarding_incidents')) {
            // Reports made under the member's name: reference, category and progress only. The description and the people
            // involved may contain other people's personal data, so they are not exported (ask the DPO for a full copy).
            $payload['safeguarding_reports'] = DB::table('safeguarding_incidents')->where('reporter_user_id', $user->id)->orderBy('id')
                ->get(['reference', 'category', 'status', 'created_at']);
        }
        if (Installed::has('crm_sync')) {
            $crm = DB::table('crm_sync')->where('entity', 'member')->where('entity_id', $user->id)->first(['status', 'sent_at']);
            $payload['shared_with_zoho_crm'] = $crm ? ['status' => $crm->status, 'sent_at' => $crm->sent_at] : null;
        }
        AuditLog::record('user.exported', $user->id, 'user', $user->id);
        return response()->json($payload, 200, ['Content-Disposition' => 'attachment; filename="tbh-one-my-data.json"'], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
    }

    public function destroy(Request $request): JsonResponse
    {
        $user = $request->user();
        $request->validate(['confirm' => ['required', 'in:DELETE'], 'password' => ['required', 'string']], ['confirm.in' => 'Type DELETE to confirm.']);
        if (! Hash::check($request->input('password'), $user->password)) throw ValidationException::withMessages(['password' => 'Your password is not correct.']);
        $id = $user->id;
        DB::transaction(function () use ($user, $id) {
            // Zoho CRM: if this member reached Zoho, keep ONLY the email + Member ID until an admin deletes the lead there.
            $crm = \App\Support\Installed::has('crm_sync', 'crm_deletion_requests') ? DB::table('crm_sync')->where('entity', 'member')->where('entity_id', $id)->first() : null;
            if ($crm && $crm->status === 'sent') {
                DB::table('crm_deletion_requests')->insert(['entity' => 'member', 'email' => $user->email, 'member_ref' => \App\Services\Crm\CrmSyncService::memberRef($id), 'requested_at' => now()]);
            }
            if (\App\Support\Installed::has('crm_sync')) DB::table('crm_sync')->where('entity', 'member')->where('entity_id', $id)->delete();
            $user->tokens()->delete();
            LoginAttempt::where('email', $user->email)->delete();
            DB::table('password_reset_tokens')->where('email', $user->email)->delete();
            DB::table('otp_codes')->where('user_id', $id)->delete();
            // Volunteer applications hold name, email and phone: erase them with the account (the table's foreign key only
            // unlinks them). Safeguarding reports are kept on purpose (safeguarding record retention).
            if (Installed::has('volunteer_applications')) DB::table('volunteer_applications')->where('user_id', $id)->delete();
            if (Installed::has('tell_one_logs')) DB::table('tell_one_logs')->where('user_id', $id)->delete();
            // Audit entries stay (SH-14) but keep no personal details: ids and action names only.
            AuditLog::where('actor_user_id', $id)->orWhere(fn ($q) => $q->where('subject_type', 'user')->where('subject_id', $id))->update(['ip_address' => null]);
            $user->delete(); // consents, roles and points cascade
            AuditLog::create(['actor_user_id' => null, 'action' => 'user.deleted', 'subject_type' => 'user', 'subject_id' => $id]);
        });
        return response()->json(['message' => 'Your account and personal data have been deleted.']);
    }
}
