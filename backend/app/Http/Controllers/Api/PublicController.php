<?php

namespace App\Http\Controllers\Api;

use App\Models\Lga;
use App\Models\State;
use App\Models\User;
use App\Services\Sms\SmsStatus;
use App\Support\Campaign;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;

class PublicController
{
    /** Read by the website at runtime, so switching SMS on needs only a .env change on the server. */
    public function config(): JsonResponse
    {
        return response()->json([
            // true only when SMS_ENABLED=true AND the provider is fully configured, so the site never offers a broken option
            'sms_enabled' => SmsStatus::ready(),
            'registration_open' => true,
            // Online contributions: open only when the Paystack key is set ("test" mode takes no real money)
            'online_payments' => ['enabled' => \App\Services\Paystack::enabled() && \App\Support\Installed::has('online_payments'), 'mode' => \App\Services\Paystack::mode(), 'min_naira' => config('projects.online_min_naira'), 'max_naira' => config('projects.online_max_naira')],
            'privacy_version' => config('tbh.privacy_version'),
            'campaign' => Campaign::summary(),
        ]);
    }

    /** Real member count (WEB-2), cached for 60 seconds. */
    /**
     * Verify page: is the holder of this member ID (TBH-0000123, as on the member card) an active TBH One leader?
     * Answers only "valid" with the role and its area, or "not_valid". It never returns a name, and gives the same
     * answer for an unknown ID, an ordinary member, a staff role, or a suspended or ended role, so the check cannot be
     * used to find out who is a member or to map the staff. Rate-limited per visitor (throttle:verify).
     */
    public function verifyLeader(string $ref): JsonResponse
    {
        $notValid = ['result' => 'not_valid', 'checked_at' => now()->toIso8601ZuluString()];
        if (! preg_match('/^TBH-?(\d{1,9})$/i', trim($ref), $m)) {
            return response()->json(['message' => 'Enter a member ID like TBH-0000123.', 'errors' => ['ref' => ['Enter a member ID like TBH-0000123.']]], 422);
        }
        $user = User::find((int) $m[1]);
        if (! $user) return response()->json($notValid);
        $roles = \App\Models\RoleAssignment::where('user_id', $user->id)->where('status', 'active')
            ->whereIn('role', config('roles.publicly_verifiable', []))
            ->where(fn ($q) => $q->whereNull('ends_at')->orWhere('ends_at', '>', now()))
            ->get()
            ->map(function ($a) {
                $state = null; $lga = null;
                if ($a->scope_type === 'state') $state = State::find($a->scope_id)?->name;
                if ($a->scope_type === 'lga' && ($l = Lga::find($a->scope_id))) { $lga = $l->name; $state = State::find($l->state_id)?->name; }
                $area = implode(', ', array_filter([$a->scope_label, $lga ? "{$lga} LGA" : null, $state ? ($state === 'FCT' ? 'FCT' : "{$state} State") : null]));
                return ['role' => $a->role, 'label' => \App\Support\Roles::label($a->role), 'area' => $area ?: 'Nationwide'];
            })->values();
        if ($roles->isEmpty()) return response()->json($notValid);
        return response()->json(['result' => 'valid', 'member_id' => sprintf('TBH-%07d', $user->id), 'roles' => $roles, 'checked_at' => now()->toIso8601ZuluString()]);
    }

    /**
     * Members per home state for the public map. A state with fewer than 10 members shows as "fewer than 10" (null),
     * so no small group of people can be singled out. Counted from the live records; cached for 10 minutes.
     */
    public function membersByState(): JsonResponse
    {
        $data = Cache::remember('stats:states', 600, function () {
            $counts = \Illuminate\Support\Facades\DB::table('users')->whereNotNull('state_id')->groupBy('state_id')->selectRaw('state_id, COUNT(*) AS n')->pluck('n', 'state_id');
            $states = \Illuminate\Support\Facades\DB::table('states')->get(['id', 'slug'])->mapWithKeys(function ($s) use ($counts) {
                $n = (int) ($counts[$s->id] ?? 0);
                return [$s->slug => $n >= 10 ? $n : null];
            });
            return ['states' => $states, 'threshold' => 10, 'updated_at' => now()->toIso8601ZuluString()];
        });
        return response()->json($data);
    }

    public function members(): JsonResponse
    {
        $data = Cache::remember('stats:members', 60, function () {
            $todayStart = CarbonImmutable::now('Africa/Lagos')->startOfDay()->utc();
            return ['total' => User::count(), 'joined_today' => User::where('created_at', '>=', $todayStart)->count(), 'updated_at' => now()->toIso8601String()];
        });
        return response()->json($data);
    }

    public function states(): JsonResponse
    {
        return response()->json(['states' => State::orderBy('name')->withCount('lgas')->get(['id', 'slug', 'name'])->map(fn ($s) => ['slug' => $s->slug, 'name' => $s->name, 'lga_count' => $s->lgas_count])]);
    }

    public function lgas(string $slug): JsonResponse
    {
        $state = State::where('slug', $slug)->first();
        if (! $state) return response()->json(['message' => 'State not found.'], 404);
        return response()->json(['state' => $state->slug, 'lgas' => Lga::where('state_id', $state->id)->orderBy('name')->get(['slug', 'name'])]);
    }

    /** Everything that is not built yet answers honestly instead of returning sample data. */
    public function notImplemented(): JsonResponse
    {
        return response()->json(['message' => 'This feature is not available yet.'], 501);
    }

    public function contactImportDisabled(): JsonResponse
    {
        return response()->json(['message' => 'Contact, Gmail and WhatsApp import are switched off until the Data Protection Officer approves them.'], 403);
    }
}
