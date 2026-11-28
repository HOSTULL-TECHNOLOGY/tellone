<?php

namespace App\Support;

/** Phone numbers are stored in international form (+234..., +44...). */
class Phone
{
    /** Accepts Nigerian local numbers (0803...) and international numbers with + or 00. Returns null if invalid. */
    public static function normalise(?string $raw): ?string
    {
        if ($raw === null || trim($raw) === '') return null;
        $v = preg_replace('/[\s\-().]/', '', trim($raw));
        if (str_starts_with($v, '00')) $v = '+'.substr($v, 2);
        if (preg_match('/^0[789][01]\d{8}$/', $v)) $v = '+234'.substr($v, 1);
        if (preg_match('/^234[789][01]\d{8}$/', $v)) $v = '+'.$v;
        return preg_match('/^\+[1-9]\d{7,14}$/', $v) ? $v : null;
    }

    /** SMS codes go to Nigerian mobile numbers only (see the deploy guide for diaspora members). */
    public static function isNigerianMobile(string $e164): bool
    {
        return (bool) preg_match('/^\+234[789][01]\d{8}$/', $e164);
    }
}
