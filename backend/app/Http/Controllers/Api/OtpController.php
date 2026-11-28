<?php

namespace App\Http\Controllers\Api;

use App\Http\Resources\UserResource;
use App\Models\AuditLog;
use App\Models\OtpCode;
use App\Models\User;
use App\Services\Sms\SmsSender;
use App\Services\Sms\SmsStatus;
use App\Support\Phone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * SMS one-time codes (PRD SH-1). Built and kept, but OFF until SMS_ENABLED=true in .env.
 * Codes: 6 digits, 10-minute expiry, HMAC-hashed, max 5 attempts, 60 s resend cooldown, limits per phone and per IP.
 * Purposes: "verify_phone" (signed-in member confirms their number) and "login" (sign in with a confirmed number).
 * Codes are only sent to Nigerian mobile numbers. Provider: Africa's Talking (see AfricasTalkingSender).
 */
class OtpController
{
    private function disabled(): ?JsonResponse
    {
        return SmsStatus::ready() ? null : response()->json(['code' => 'sms_disabled', 'message' => 'Sign-in by SMS code is not enabled yet. Use your email and password.'], 503);
    }

    private static function hash(string $code): string
    {
        return hash_hmac('sha256', $code, (string) config('app.key'));
    }

    public function request(Request $request, SmsSender $sms): JsonResponse
    {
        if ($r = $this->disabled()) return $r;
        $data = $request->validate(['phone' => ['required', 'string', 'max:25'], 'purpose' => ['required', Rule::in(['login', 'verify_phone'])]]);
        $phone = Phone::normalise($data['phone']);
        if (! $phone || ! Phone::isNigerianMobile($phone)) {
            throw ValidationException::withMessages(['phone' => 'SMS codes can only be sent to Nigerian mobile numbers (+234). Members abroad: please sign in with your email and password.']);
        }
        $user = $request->user('sanctum');
        if ($data['purpose'] === 'verify_phone' && ! $user) return response()->json(['message' => 'Sign in first.'], 401);

        $cfg = config('tbh.sms');
        foreach ([
            ['otp-cool:'.$phone, 1, $cfg['resend_cooldown_seconds']],
            ['otp-hour:'.$phone, config('tbh.limits.otp_per_phone_per_hour'), 3600],
            ['otp-ip:'.$request->ip(), config('tbh.limits.otp_per_ip_per_hour'), 3600],
        ] as [$key, $max, $decay]) {
            if (RateLimiter::tooManyAttempts($key, $max)) {
                return response()->json(['message' => 'Please wait before asking for another code.', 'retry_after' => RateLimiter::availableIn($key)], 429);
            }
        }
        RateLimiter::hit('otp-cool:'.$phone, $cfg['resend_cooldown_seconds']);
        RateLimiter::hit('otp-hour:'.$phone, 3600);
        RateLimiter::hit('otp-ip:'.$request->ip(), 3600);

        // For sign-in, only send to a number that belongs to exactly one account and was confirmed before.
        // The response is the same either way, so it does not reveal whether a number is registered.
        $target = $data['purpose'] === 'login' ? User::where('phone', $phone)->whereNotNull('phone_verified_at')->first() : $user;
        if ($target) {
            $code = (string) random_int(100000, 999999);
            DB::transaction(function () use ($phone, $data, $target, $code, $cfg, $request) {
                OtpCode::where('phone', $phone)->whereNull('consumed_at')->update(['consumed_at' => now()]);
                OtpCode::create([
                    'phone' => $phone, 'purpose' => $data['purpose'], 'user_id' => $target->id, 'code_hash' => self::hash($code),
                    'expires_at' => now()->addMinutes($cfg['code_ttl_minutes']), 'ip_address' => $request->ip(),
                ]);
            });
            $status = 'sent';
            $msgId = null;
            $error = null;
            try {
                $msgId = $sms->send($phone, "Your TBH One code is {$code}. It expires in {$cfg['code_ttl_minutes']} minutes. Never share this code.");
            } catch (Throwable $e) {
                $status = 'failed';
                $error = substr($e->getMessage(), 0, 255);
            }
            DB::table('sms_messages')->insert(['phone' => $phone, 'purpose' => $data['purpose'], 'provider' => config('tbh.sms.provider'), 'status' => $status, 'provider_message_id' => $msgId, 'error' => $error, 'created_at' => now()]);
            if ($status === 'failed') return response()->json(['message' => 'The code could not be sent right now. Please try again later.'], 503);
        }
        return response()->json(['message' => 'If this number can receive codes, a 6-digit code is on its way.', 'expires_in' => $cfg['code_ttl_minutes'] * 60, 'resend_in' => $cfg['resend_cooldown_seconds']]);
    }

    public function verify(Request $request): JsonResponse
    {
        if ($r = $this->disabled()) return $r;
        $data = $request->validate(['phone' => ['required', 'string', 'max:25'], 'code' => ['required', 'digits:6']]);
        $phone = Phone::normalise($data['phone']) ?? '';
        $otp = OtpCode::where('phone', $phone)->whereNull('consumed_at')->latest('id')->first();
        $fail = fn (string $m) => throw ValidationException::withMessages(['code' => $m]);
        if (! $otp || $otp->expires_at->isPast()) $fail('This code has expired or was not requested. Ask for a new code.');
        if ($otp->attempts >= config('tbh.sms.max_attempts')) $fail('Too many wrong attempts. Ask for a new code.');
        if (! hash_equals($otp->code_hash, self::hash($data['code']))) {
            $otp->increment('attempts');
            $fail('That code is not correct.');
        }
        $otp->forceFill(['consumed_at' => now()])->save();
        $user = User::find($otp->user_id);
        if (! $user) $fail('This code is no longer valid.');

        if ($otp->purpose === 'verify_phone') {
            $actor = $request->user('sanctum');
            if (! $actor || (int) $actor->id !== (int) $user->id) return response()->json(['message' => 'Sign in first.'], 401);
            // A confirmed number can belong to only one account, so it can be used to sign in.
            if (User::where('phone', $phone)->whereNotNull('phone_verified_at')->where('id', '!=', $user->id)->exists()) {
                $fail('This number is already confirmed on another TBH One account.');
            }
            $user->forceFill(['phone' => $phone, 'phone_verified_at' => now()])->save();
            AuditLog::record('user.phone_verified', $user->id, 'user', $user->id);
            return response()->json(['user' => UserResource::make($user)]);
        }
        $user->forceFill(['last_login_at' => now()])->save();
        AuditLog::record('user.login', $user->id, 'user', $user->id, ['method' => 'sms']);
        $needs = \App\Support\Roles::userNeedsTwoFactor($user);
        return response()->json(['token' => $user->createToken('web', $needs ? ['member'] : ['*', 'elevated'])->plainTextToken, 'user' => UserResource::make($user), 'two_factor_required' => $needs]);
    }
}
