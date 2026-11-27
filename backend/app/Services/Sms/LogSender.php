<?php

namespace App\Services\Sms;

use Illuminate\Support\Facades\Log;
use RuntimeException;

/** Development only: writes the text to the log. Refused in production so codes never sit in log files. */
class LogSender implements SmsSender
{
    public function send(string $e164, string $text): ?string
    {
        if (app()->environment('production')) {
            throw new RuntimeException('SMS_DRIVER=log is not allowed in production.');
        }
        Log::info('SMS to '.$e164.': '.$text);
        return null;
    }
}
