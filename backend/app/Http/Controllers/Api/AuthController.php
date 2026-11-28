<?php

namespace App\Http\Controllers\Api;

use App\Http\Resources\UserResource;
use App\Models\AuditLog;
use App\Models\Consent;
use App\Models\Lga;
use App\Models\LoginAttempt;
use App\Models\RoleAssignment;
use App\Models\State;
use App\Models\User;
use App\Services\Crm\CrmSyncService;
use App\Services\Mailer;
use App\Support\Phone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password as PasswordBroker;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

/** Email + password accounts (launch sign-in), email verification and password reset. */
class AuthController
{
    public function register(Request $request): JsonResponse
    {
        $request->merge(['email' => strtolower(trim((string) $request->input('email')))]);
        // Members living outside Nigeria may skip state and LGA (they describe the family's area, optional).
        $abroad = self::livesAbroad($request->input('country'));
        $data = $request->validate([
            'first_name' => ['required', 'string', 'max:60'],
            'last_name' => ['required', 'string', 'max:60'],
            'email' => ['required', 'email:rfc', 'max:191', 'unique:users,email'],
            'password' => ['required', 'confirmed', Password::min(8)->letters()->numbers(), 'max:128'],
            'language' => ['required', Rule::in(['en', 'pcm', 'yo', 'ha', 'ig'])],
            'country' => ['nullable', 'string', 'max:80'],
            'state' => [$abroad ? 'nullable' : 'required', 'string', 'exists:states,slug'],
            'lga' => [$abroad ? 'nullable' : 'required', 'string'],
            'ward' => ['nullable', 'string', 'max:120'],
            'phone' => ['required', 'string', 'max:25'],
            'first_action' => ['nullable', Rule::in(['tell', 'bring', 'help'])],
            'referral_code' => ['nullable', 'string', 'max:8'],
            'adult_confirmed' => ['accepted'],
            'terms_accepted' => ['accepted'],
            'consents' => ['required', 'array'],
            'consents.membership' => ['accepted'],
            'consents.sms_whatsapp' => ['boolean'],
            'consents.ai_calls' => ['boolean'],
            'consents.photos' => ['boolean'],
        ], [
            'email.unique' => 'An account already uses this email address. Sign in instead, or reset your password.',
            'phone.required' => 'Enter your phone number with its country code, for example +234 803 123 4567.',
            'state.required' => 'Choose the state where you live.',
            'lga.required' => 'Choose the local government area where you live.',
            'password.confirmed' => 'The two passwords do not match.',
            'adult_confirmed.accepted' => 'Members must be 18 or over.',
            'terms_accepted.accepted' => 'Please accept the Terms of Service and Privacy Policy.',
            'consents.membership.accepted' => 'Membership consent is needed to create your account.',
        ]);

        $state = ! empty($data['state']) ? State::where('slug', $data['state'])->firstOrFail() : null;
        $lga = null;
        if (! empty($data['lga'])) {
            if (! $state) throw ValidationException::withMessages(['state' => 'Choose the state first.']);
            $lga = Lga::where('state_id', $state->id)->where('slug', $data['lga'])->first();
            if (! $lga) throw ValidationException::withMessages(['lga' => 'Choose a local government area in '.$state->name.'.']);
        }
        $phone = Phone::normalise($data['phone']);
        if (! $phone) throw ValidationException::withMessages(['phone' => 'Enter the phone number with its country code, for example +234 803 123 4567 or +44 7700 900123.']);
        $referrer = ! empty($data['referral_code']) ? User::where('referral_code', strtoupper($data['referral_code']))->first() : null;
        $version = config('tbh.privacy_version');

        $user = DB::transaction(function () use ($data, $state, $lga, $phone, $referrer, $version, $request) {
            $user = User::create([
                'first_name' => trim($data['first_name']),
                'last_name' => trim($data['last_name']),
                'email' => $data['email'],
                'password' => $data['password'],
                'phone' => $phone,
                'language' => $data['language'],
                'country' => trim($data['country'] ?? '') ?: 'Nigeria',
                'state_id' => $state?->id,
                'lga_id' => $lga?->id,
                'ward' => trim($data['ward'] ?? '') ?: null,
                'first_action' => $data['first_action'] ?? null,
                'referral_code' => User::newReferralCode(),
                'referred_by_id' => $referrer?->id,
                'adult_confirmed_at' => now(),
                'terms_accepted_at' => now(),
                'privacy_version' => $version,
            ]);
            RoleAssignment::create(['user_id' => $user->id, 'role' => 'member', 'status' => 'active', 'starts_at' => now()]);
            foreach (Consent::PURPOSES as $purpose) {
                $granted = (bool) ($data['consents'][$purpose] ?? false);
                Consent::create([
                    'user_id' => $user->id, 'purpose' => $purpose, 'granted' => $granted, 'policy_version' => $version,
                    'granted_at' => $granted ? now() : null, 'ip_address' => $request->ip(), 'user_agent' => substr((string) $request->userAgent(), 0, 255),
                ]);
            }
            AuditLog::record('user.registered', $user->id, 'user', $user->id, ['referred' => (bool) $referrer]);
            return $user;
        });

        $sent = Mailer::sendVerification($user);
        $token = $user->createToken('web')->plainTextToken;
        // Zoho CRM (only with a consent version that named Zoho): sent AFTER this response, never blocks sign-up.
        app(CrmSyncService::class)->queue('member', $user->id);

        return response()->json(['token' => $token, 'user' => UserResource::make($user->fresh()), 'verification_email_sent' => $sent], 201);
    }

    /** A country is given and it is not Nigeria. */
    public static function livesAbroad(?string $country): bool
    {
        $c = strtolower(trim((string) $country));
        return $c !== '' && $c !== 'nigeria';
    }

    public function login(Request $request): JsonResponse
    {
        $request->merge(['email' => strtolower(trim((string) $request->input('email')))]);
        $data = $request->validate(['email' => ['required', 'email'], 'password' => ['required', 'string', 'max:128']]);
        // Two limits: per email + IP (one person mistyping), and per email from ANY address (guessing spread across many
        // IP addresses). Both apply whether or not the account exists, so the answer reveals nothing.
        $key = 'login-fail:'.sha1($data['email'].'|'.$request->ip());
        $accountKey = 'login-fail-account:'.sha1($data['email']);
        foreach ([[$key, config('tbh.limits.login_failures_per_email')], [$accountKey, config('tbh.limits.login_failures_per_account_per_hour')]] as [$k, $max]) {
            if (RateLimiter::tooManyAttempts($k, $max)) {
                return response()->json(['message' => 'Too many failed sign-in attempts. Try again later, or reset your password.', 'retry_after' => RateLimiter::availableIn($k)], 429);
            }
        }

        $user = User::where('email', $data['email'])->first();
        $ok = $user && Hash::check($data['password'], $user->password);
        LoginAttempt::create(['email' => $data['email'], 'ip_address' => $request->ip(), 'succeeded' => $ok]);
        if (! $ok) {
            RateLimiter::hit($key, 15 * 60);
            RateLimiter::hit($accountKey, 60 * 60);
            throw ValidationException::withMessages(['email' => 'Email or password is incorrect.']);
        }
        // Only this device's counter is cleared; failures from other addresses keep counting for the hour.
        RateLimiter::clear($key);
        if (Hash::needsRehash($user->password)) $user->forceFill(['password' => $data['password']])->save();
        $user->forceFill(['last_login_at' => now()])->save();
        AuditLog::record('user.login', $user->id, 'user', $user->id, ['method' => 'password']);
        // Roles above Member need a second step (SH-2): until then the token only opens member features.
        $needs = \App\Support\Roles::userNeedsTwoFactor($user);
        $token = $user->createToken('web', $needs ? ['member'] : ['*', 'elevated'])->plainTextToken;

        return response()->json(['token' => $token, 'user' => UserResource::make($user), 'two_factor_required' => $needs]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()?->delete();
        AuditLog::record('user.logout', $request->user()->id, 'user', $request->user()->id);
        return response()->json(['message' => 'Signed out.']);
    }

    public function resendVerification(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user->email_verified_at) return response()->json(['message' => 'Your email address is already confirmed.']);
        $key = 'verify-mail:'.$user->id;
        if (RateLimiter::tooManyAttempts($key, 1)) {
            return response()->json(['message' => 'Please wait a minute before asking for another email.', 'retry_after' => RateLimiter::availableIn($key)], 429);
        }
        RateLimiter::hit($key, 60);
        $hourKey = 'verify-mail-hour:'.$user->id;
        if (RateLimiter::tooManyAttempts($hourKey, config('tbh.limits.email_per_address_per_hour'))) {
            return response()->json(['message' => 'Too many emails requested. Try again later.', 'retry_after' => RateLimiter::availableIn($hourKey)], 429);
        }
        RateLimiter::hit($hourKey, 3600);
        $sent = Mailer::sendVerification($user);
        return response()->json(['message' => $sent ? 'We sent a new confirmation link to '.$user->email.'.' : 'The email could not be sent right now. Please try again later.', 'sent' => $sent], $sent ? 200 : 503);
    }

    /** Opened from the email link (signed URL). Redirects back to the website with the result. */
    public function verifyEmail(Request $request, int $id, string $hash)
    {
        $base = config('tbh.frontend_url');
        $user = User::find($id);
        if (! $user || ! hash_equals(sha1($user->email), $hash)) return redirect($base.'/login?verified=invalid');
        if (! $user->email_verified_at) {
            $user->forceFill(['email_verified_at' => now()])->save();
            AuditLog::record('user.email_verified', $user->id, 'user', $user->id);
        }
        return redirect($base.'/login?verified=1');
    }

    public function forgotPassword(Request $request): JsonResponse
    {
        $request->merge(['email' => strtolower(trim((string) $request->input('email')))]);
        $data = $request->validate(['email' => ['required', 'email']]);
        $same = ['message' => 'If an account uses this email address, we have sent a link to reset the password. It expires in 60 minutes.'];
        $key = 'reset-mail:'.sha1($data['email']);
        if (RateLimiter::tooManyAttempts($key, config('tbh.limits.email_per_address_per_hour'))) return response()->json($same);
        RateLimiter::hit($key, 3600);
        $user = User::where('email', $data['email'])->first();
        if ($user) {
            $broker = PasswordBroker::broker();
            $repo = $broker->getRepository();
            if (! $repo->recentlyCreatedToken($user)) {
                Mailer::sendPasswordReset($user, $repo->create($user));
                AuditLog::record('user.password_reset_requested', $user->id, 'user', $user->id);
            }
        }
        return response()->json($same);
    }

    public function resetPassword(Request $request): JsonResponse
    {
        $request->merge(['email' => strtolower(trim((string) $request->input('email')))]);
        $data = $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'email'],
            'password' => ['required', 'confirmed', Password::min(8)->letters()->numbers(), 'max:128'],
        ]);
        $status = PasswordBroker::broker()->reset($data, function (User $user, string $password) {
            $user->forceFill(['password' => $password])->save();
            $user->tokens()->delete(); // sign out everywhere
            RateLimiter::clear('login-fail-account:'.sha1($user->email)); // the inbox owner can sign in again at once
            if (! $user->email_verified_at) $user->forceFill(['email_verified_at' => now()])->save(); // the link proved inbox access
            AuditLog::record('user.password_reset', $user->id, 'user', $user->id);
        });
        if ($status !== PasswordBroker::PASSWORD_RESET) {
            throw ValidationException::withMessages(['token' => 'This reset link is invalid or has expired. Ask for a new one.']);
        }
        return response()->json(['message' => 'Your password has been changed. Sign in with your new password.']);
    }
}
