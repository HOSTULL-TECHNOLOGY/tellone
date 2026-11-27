<?php

namespace App\Console\Commands;

use App\Services\Sms\AfricasTalkingSender;
use App\Services\Sms\SmsSender;
use App\Services\Sms\SmsStatus;
use App\Support\Phone;
use Illuminate\Console\Command;
use Throwable;

/**
 * Sends ONE test SMS and prints the provider's answer (no keys are printed).
 *   php artisan sms:test +2348031234567
 * Run it once from a DirectAdmin cron job (see ENV-VALUES.md); output goes to the log file named in the cron line.
 */
class SmsTestCommand extends Command
{
    protected $signature = 'sms:test {phone : your own number, e.g. +2348031234567}';
    protected $description = 'Send one test SMS through the configured provider';

    public function handle(SmsSender $sms): int
    {
        $this->line(now()->toDateTimeString().' sms:test provider='.config('tbh.sms.provider').' environment='.config('services.africastalking.environment').' status='.SmsStatus::reason());
        if (! SmsStatus::ready()) return self::FAILURE;
        $phone = Phone::normalise($this->argument('phone'));
        if (! $phone || ! Phone::isNigerianMobile($phone)) {
            $this->line('error: give a Nigerian mobile number, e.g. +2348031234567');
            return self::FAILURE;
        }
        try {
            $text = 'TBH One test message. If you received this, SMS sign-in codes are working.';
            if ($sms instanceof AfricasTalkingSender) {
                $r = $sms->sendDetailed($phone, $text);
                $this->line("sent: status={$r['status']} code={$r['status_code']} messageId={$r['message_id']} cost={$r['cost']}");
            } else {
                $sms->send($phone, $text);
                $this->line('sent with the log driver: see storage/logs');
            }
            return self::SUCCESS;
        } catch (Throwable $e) {
            $this->line('error: '.$e->getMessage());
            return self::FAILURE;
        }
    }
}
