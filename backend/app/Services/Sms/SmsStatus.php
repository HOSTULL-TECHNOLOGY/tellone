<?php

namespace App\Services\Sms;

/** One place that decides whether SMS sign-in is really usable (used by GET /config and the OTP endpoints). */
class SmsStatus
{
    public static function ready(): bool
    {
        if (! config('tbh.sms.enabled')) return false;
        return match (config('tbh.sms.provider')) {
            'africastalking' => AfricasTalkingSender::configured(),
            'log' => ! app()->environment('production'),
            default => false,
        };
    }

    /** Why it is not ready (for the admin test command only; never shown to visitors). */
    public static function reason(): string
    {
        if (! config('tbh.sms.enabled')) return 'SMS_ENABLED is false';
        return match (config('tbh.sms.provider')) {
            'africastalking' => AfricasTalkingSender::configured() ? 'ready' : 'AT_USERNAME, AT_API_KEY or AT_ENVIRONMENT missing/invalid',
            'log' => app()->environment('production') ? 'SMS_PROVIDER=log is not allowed in production' : 'ready (log driver)',
            default => 'unknown SMS_PROVIDER "'.config('tbh.sms.provider').'"',
        };
    }
}
