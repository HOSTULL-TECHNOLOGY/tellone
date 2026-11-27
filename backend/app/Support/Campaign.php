<?php

namespace App\Support;

use Carbon\CarbonImmutable;

/** Campaign phases from config/tbh.php. Promotions stop at 11:59 pm WAT on Thursday 14 January 2027 (GR-3). */
class Campaign
{
    public static function phase(?CarbonImmutable $now = null): string
    {
        $now ??= CarbonImmutable::now();
        if ($now->lt(CarbonImmutable::parse(config('tbh.campaign_cutoff')))) return 'campaign';
        if ($now->lt(CarbonImmutable::parse(config('tbh.election_day_start')))) return 'cutoff';
        if ($now->lt(CarbonImmutable::parse(config('tbh.post_election')))) return 'election-day';
        return 'post-election';
    }

    public static function promotionsAllowed(?CarbonImmutable $now = null): bool
    {
        return self::phase($now) === 'campaign';
    }

    public static function summary(): array
    {
        return ['phase' => self::phase(), 'promotions_allowed' => self::promotionsAllowed(), 'cutoff' => config('tbh.campaign_cutoff')];
    }
}
