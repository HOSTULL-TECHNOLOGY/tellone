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
            'privacy_version' => config('tbh.privacy_version'),
            'campaign' => Campaign::summary(),
        ]);
    }

    /** Real member count (WEB-2), cached for 60 seconds. */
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
