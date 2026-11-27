<?php

namespace App\Http\Controllers\Api;

use App\Models\AuditLog;
use App\Models\Lga;
use App\Models\State;
use App\Models\VolunteerApplication;
use App\Support\Installed;
use App\Support\Phone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Public volunteer application (no account needed). Stored in our database only; NOT sent to Zoho CRM, because the
 * volunteer consent does not name Zoho (see config/volunteers.php).
 */
class VolunteerController
{
    public function store(Request $request): JsonResponse
    {
        $done = response()->json(['message' => 'Thank you. Your volunteer application has been received. The TBH One team will contact you.'], 201);
        if (! Installed::has('volunteer_applications')) {
            return response()->json(['code' => 'feature_not_ready', 'message' => 'Volunteer applications are not open for a few minutes. Please try again later.'], 503);
        }

        // Honeypot: real people never fill the hidden "website" field. Bots get the same answer and nothing is stored.
        if (filled($request->input('website'))) return $done;

        $request->merge(['email' => strtolower(trim((string) $request->input('email')))]);
        $opt = config('volunteers.options');
        $data = $request->validate([
            'first_name' => ['required', 'string', 'max:40'],
            'last_name' => ['required', 'string', 'max:80'],
            'email' => ['required', 'email:rfc', 'max:100'],
            'phone' => ['required', 'string', 'max:30'],
            'interest' => ['required', Rule::in($opt['interest'])],
            'availability' => ['required', Rule::in($opt['availability'])],
            'method' => ['required', Rule::in($opt['method'])],
            'state' => ['required', 'string', 'exists:states,slug'],
            'lga' => ['required', 'string'],
            'skills' => ['nullable', 'string', 'max:2000'],
            'motivation' => ['nullable', 'string', 'max:2000'],
            'why_volunteer' => ['nullable', 'string', 'max:2000'],
            'adult_confirmed' => ['accepted'],
            'consent' => ['accepted'],
        ], [
            'interest.in' => 'Choose a volunteer interest from the list.',
            'availability.in' => 'Choose your availability from the list.',
            'method.in' => 'Choose how you prefer to volunteer from the list.',
            'adult_confirmed.accepted' => 'Volunteers must be 18 or over.',
            'consent.accepted' => 'Please agree to how we use your details.',
        ]);

        $key = 'volunteer-email:'.sha1($data['email']);
        if (RateLimiter::tooManyAttempts($key, 3)) {
            return response()->json(['message' => 'We already have recent applications from this email address. The team will be in touch.'], 429);
        }
        RateLimiter::hit($key, 24 * 3600);

        $phone = Phone::normalise($data['phone']);
        if (! $phone) throw ValidationException::withMessages(['phone' => 'Enter the phone number with its country code, for example +234 803 123 4567.']);
        $state = State::where('slug', $data['state'])->firstOrFail();
        $lga = Lga::where('state_id', $state->id)->where('slug', $data['lga'])->first();
        if (! $lga) throw ValidationException::withMessages(['lga' => 'Choose a local government area in '.$state->name.'.']);

        $v = VolunteerApplication::create([
            'user_id' => $request->user('sanctum')?->id,
            'first_name' => trim($data['first_name']), 'last_name' => trim($data['last_name']),
            'email' => $data['email'], 'phone' => $phone,
            'interest' => $data['interest'], 'availability' => $data['availability'], 'method' => $data['method'],
            'state_id' => $state->id, 'lga_id' => $lga->id,
            'skills' => trim($data['skills'] ?? '') ?: null,
            'motivation' => trim($data['motivation'] ?? '') ?: null,
            'why_volunteer' => trim($data['why_volunteer'] ?? '') ?: null,
            'consent_at' => now(), 'privacy_version' => config('tbh.privacy_version'), 'ip_address' => $request->ip(),
        ]);
        AuditLog::record('volunteer.applied', $v->user_id, 'volunteer_application', $v->id);

        return $done;
    }

    /** The option lists, so the website shows exactly what the server accepts. */
    public function options(): JsonResponse
    {
        return response()->json(config('volunteers.options'));
    }
}
