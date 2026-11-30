<?php

namespace App\Providers;

use App\Services\Sms\AfricasTalkingSender;
use App\Services\Sms\LogSender;
use App\Services\Sms\SmsSender;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // Small provider interface: add a driver here to switch provider later.
        $this->app->bind(SmsSender::class, fn () => config('tbh.sms.provider') === 'log' ? new LogSender : new AfricasTalkingSender);
    }

    public function boot(): void
    {
        $limits = config('tbh.limits');
        $tooMany = fn (Request $r, array $headers) => response()->json(['message' => 'Too many requests. Please wait and try again.', 'retry_after' => (int) ($headers['Retry-After'] ?? 60)], 429, $headers);

        RateLimiter::for('register', fn (Request $r) => Limit::perHour($limits['register_per_ip_per_hour'])->by($r->ip())->response($tooMany));
        RateLimiter::for('login', fn (Request $r) => Limit::perMinute($limits['login_per_ip_per_minute'])->by($r->ip())->response($tooMany));
        RateLimiter::for('email', fn (Request $r) => [Limit::perHour(30)->by('ip:'.$r->ip())->response($tooMany)]);
        RateLimiter::for('report', fn (Request $r) => Limit::perHour(10)->by($r->ip())->response($tooMany));
        RateLimiter::for('pay', fn (Request $r) => Limit::perHour(20)->by($r->ip())->response($tooMany));
        RateLimiter::for('pay-status', fn (Request $r) => Limit::perMinute(30)->by($r->ip())->response($tooMany));
        // Verify page leader check: enough for real use, too little to walk through member IDs
        RateLimiter::for('verify', fn (Request $r) => [Limit::perMinute(10)->by('m:'.$r->ip())->response($tooMany), Limit::perDay(100)->by('d:'.$r->ip())->response($tooMany)]);
        RateLimiter::for('volunteer', fn (Request $r) => Limit::perHour(10)->by($r->ip())->response($tooMany));
        RateLimiter::for('otp-verify', fn (Request $r) => Limit::perHour(60)->by($r->ip())->response($tooMany));
        RateLimiter::for('member', fn (Request $r) => Limit::perMinute(120)->by((string) ($r->user()?->id ?? $r->ip()))->response($tooMany));
        RateLimiter::for('api', fn (Request $r) => Limit::perMinute(300)->by($r->ip())->response($tooMany));
    }
}
