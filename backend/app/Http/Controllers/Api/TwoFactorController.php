<?php

namespace App\Http\Controllers\Api;

use App\Http\Resources\UserResource;
use App\Models\AuditLog;
use App\Services\Mailer;
use App\Support\Roles;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;

/** Second sign-in step for roles above Member (SH-2): a 6-digit code by email, 10 minutes, 5 tries. */
class TwoFactorController
{
    private static function hash(string $code): string { return hash_hmac('sha256', $code, (string) config('app.key')); }

    public function send(Request $request): JsonResponse
    {
        $u = $request->user();
        if (! Roles::userNeedsTwoFactor($u)) return response()->json(['message' => 'No second step is needed for your account.'], 422);
        foreach ([['2fa-cool:'.$u->id, 1, 60], ['2fa-hour:'.$u->id, 5, 3600]] as [$k, $max, $decay]) {
            if (RateLimiter::tooManyAttempts($k, $max)) return response()->json(['message' => 'Please wait before asking for another code.', 'retry_after' => RateLimiter::availableIn($k)], 429);
        }
        RateLimiter::hit('2fa-cool:'.$u->id, 60);
        RateLimiter::hit('2fa-hour:'.$u->id, 3600);
        $code = (string) random_int(100000, 999999);
        DB::table('two_factor_codes')->where('user_id', $u->id)->whereNull('consumed_at')->update(['consumed_at' => now()]);
        DB::table('two_factor_codes')->insert(['user_id' => $u->id, 'code_hash' => self::hash($code), 'attempts' => 0, 'expires_at' => now()->addMinutes(10), 'created_at' => now()]);
        $sent = Mailer::sendTwoFactor($u, $code);
        return response()->json(['message' => $sent ? 'We emailed a 6-digit code to '.$u->email.'.' : 'The email could not be sent. Please try again later.', 'sent' => $sent], $sent ? 200 : 503);
    }

    public function verify(Request $request): JsonResponse
    {
        $u = $request->user();
        $data = $request->validate(['code' => ['required', 'digits:6']]);
        $row = DB::table('two_factor_codes')->where('user_id', $u->id)->whereNull('consumed_at')->orderByDesc('id')->first();
        $fail = fn (string $m) => throw ValidationException::withMessages(['code' => $m]);
        if (! $row || now()->greaterThan($row->expires_at)) $fail('This code has expired. Ask for a new one.');
        if ($row->attempts >= 5) $fail('Too many wrong attempts. Ask for a new code.');
        if (! hash_equals($row->code_hash, self::hash($data['code']))) {
            DB::table('two_factor_codes')->where('id', $row->id)->increment('attempts');
            $fail('That code is not correct.');
        }
        DB::table('two_factor_codes')->where('id', $row->id)->update(['consumed_at' => now()]);
        $request->user()->currentAccessToken()?->delete();
        // Staff sessions are short: after this many hours the person signs in again with a new code (a member token lasts 30 days).
        $token = $u->createToken('web', ['*', 'elevated'], now()->addHours(config('tbh.elevated_session_hours')))->plainTextToken;
        AuditLog::record('user.two_factor_passed', $u->id, 'user', $u->id);
        return response()->json(['token' => $token, 'user' => UserResource::make($u)]);
    }
}
