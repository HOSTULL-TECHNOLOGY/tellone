<?php

namespace App\Support;

use Illuminate\Support\Facades\Schema;
use Throwable;

/**
 * Has a database table been created yet? Lets the site keep working (and say so honestly) when new code is uploaded
 * before its SQL has been imported. Cached for the request.
 */
class Installed
{
    private static array $seen = [];

    public static function has(string ...$tables): bool
    {
        foreach ($tables as $t) {
            if (! array_key_exists($t, self::$seen)) {
                try { self::$seen[$t] = Schema::hasTable($t); } catch (Throwable) { self::$seen[$t] = false; }
            }
            if (! self::$seen[$t]) return false;
        }
        return true;
    }
}
