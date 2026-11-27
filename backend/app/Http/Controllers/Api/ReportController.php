<?php

namespace App\Http\Controllers\Api;

use App\Models\AuditLog;
use App\Models\Lga;
use App\Models\State;
use App\Services\Mailer;
use App\Support\Phone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/** Public "Report a concern" (SH-10). Anyone can report, signed in or not, named or anonymous. */
class ReportController
{
    public function store(Request $request): JsonResponse
    {
        $ok = fn (string $ref) => response()->json(['reference' => $ref, 'message' => 'Your report has reached the TBH One Safeguarding team. Keep the reference '.$ref.'. If anyone is in immediate danger, call 112 now.'], 201);
        if (! \App\Support\Installed::has('safeguarding_incidents')) {
            return response()->json(['code' => 'feature_not_ready', 'message' => 'Online reports are not available for a few minutes. If anyone is in danger, call 112 now. Otherwise please try again later.'], 503);
        }
        if (filled($request->input('website'))) return $ok('SG-'.Str::upper(Str::random(6))); // honeypot: bots get an answer, nothing is stored

        $data = $request->validate([
            'category' => ['required', Rule::in(array_keys(config('safeguarding.categories')))],
            'immediate_danger' => ['boolean'],
            'description' => ['required', 'string', 'min:20', 'max:5000'],
            'state' => ['nullable', 'string', 'exists:states,slug'],
            'lga' => ['nullable', 'string'],
            'occurred_on' => ['nullable', 'date', 'before_or_equal:today'],
            'people_involved' => ['nullable', 'string', 'max:1000'],
            'anonymous' => ['boolean'],
            'reporter_name' => ['nullable', 'string', 'max:120'],
            'reporter_email' => ['nullable', 'email', 'max:191'],
            'reporter_phone' => ['nullable', 'string', 'max:25'],
            'contact_ok' => ['boolean'],
        ], ['description.min' => 'Please describe what happened in a few sentences (at least 20 characters).']);

        $anon = (bool) ($data['anonymous'] ?? false);
        $user = $anon ? null : $request->user('sanctum');
        $cat = $data['category'];
        $sev = ($data['immediate_danger'] ?? false) || in_array($cat, config('safeguarding.critical'), true) ? 'critical' : (in_array($cat, config('safeguarding.high'), true) ? 'high' : 'low');
        $state = ! empty($data['state']) ? State::where('slug', $data['state'])->first() : null;
        $lga = ($state && ! empty($data['lga'])) ? Lga::where('state_id', $state->id)->where('slug', $data['lga'])->first() : null;
        do { $ref = 'SG-'.Str::upper(Str::random(6)); } while (DB::table('safeguarding_incidents')->where('reference', $ref)->exists());

        $id = DB::table('safeguarding_incidents')->insertGetId([
            'reference' => $ref, 'category' => $cat, 'severity' => $sev, 'status' => 'new', 'lead_only' => in_array($cat, config('safeguarding.lead_only'), true),
            'description' => trim($data['description']), 'state_id' => $state?->id, 'lga_id' => $lga?->id, 'occurred_on' => $data['occurred_on'] ?? null,
            'people_involved' => trim($data['people_involved'] ?? '') ?: null, 'anonymous' => $anon, 'reporter_user_id' => $user?->id,
            'reporter_name' => $anon ? null : (trim($data['reporter_name'] ?? '') ?: ($user ? trim($user->first_name.' '.$user->last_name) : null)),
            'reporter_email' => $anon ? null : (strtolower(trim($data['reporter_email'] ?? '')) ?: $user?->email),
            'reporter_phone' => $anon ? null : (Phone::normalise($data['reporter_phone'] ?? null) ?? $user?->phone),
            'contact_ok' => ! $anon && (bool) ($data['contact_ok'] ?? false),
            'due_at' => now()->addMinutes(config("safeguarding.due_minutes.$sev")), 'created_at' => now(), 'updated_at' => now(),
        ]);
        // The audit trail records that a report exists, never its content or who made it.
        AuditLog::create(['actor_user_id' => null, 'action' => 'safeguarding.reported', 'subject_type' => 'incident', 'subject_id' => $id, 'meta' => ['severity' => $sev]]);
        if ($sev === 'critical') Mailer::sendSafeguardingAlert($ref, 'New CRITICAL report ('.config("safeguarding.categories.$cat").'). Respond within 1 hour.');
        return $ok($ref);
    }

    public function categories(): JsonResponse
    {
        return response()->json(['categories' => collect(config('safeguarding.categories'))->map(fn ($l, $k) => ['value' => $k, 'label' => $l])->values()]);
    }
}
