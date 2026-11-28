<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * The server's MariaDB runs with explicit_defaults_for_timestamp=OFF: a bare TIMESTAMP NOT NULL column silently becomes
 * ON UPDATE CURRENT_TIMESTAMP and is rewritten by every update. These checks only mean something on MySQL/MariaDB, so
 * they run in CI (MariaDB with that setting OFF) and are skipped on the local SQLite run.
 */
class TimestampColumnsTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (DB::connection()->getDriverName() === 'sqlite') $this->markTestSkipped('MariaDB-only check (runs in CI).');
    }

    public function test_no_timestamp_column_updates_itself(): void
    {
        // SHOW COLUMNS reads the table definition directly (no information_schema).
        $bad = [];
        foreach (DB::select('SHOW TABLES') as $t) {
            $table = array_values((array) $t)[0];
            foreach (DB::select("SHOW COLUMNS FROM `$table`") as $c) {
                if (stripos((string) $c->Extra, 'on update') !== false) $bad[] = "$table.$c->Field";
            }
        }
        $this->assertSame([], $bad, 'These columns would be rewritten on every update: '.implode(', ', $bad));
    }

    public function test_the_connection_runs_in_utc(): void
    {
        // Session setting only (config/database.php 'timezone'); the server's global time zone stays as it is.
        $this->assertSame('+00:00', DB::selectOne('SELECT @@session.time_zone AS tz')->tz);
        // A value made by the database (DEFAULT CURRENT_TIMESTAMP / NOW()) matches the app's UTC clock.
        $dbNow = strtotime(DB::selectOne('SELECT NOW() AS n')->n.' UTC');
        $this->assertLessThan(120, abs($dbNow - now()->timestamp), 'database NOW() must be UTC, not the server clock');
    }

    public function test_consent_time_survives_an_update(): void
    {
        $s = $this->makeState('kaduna');
        $lga = DB::table('lgas')->where('state_id', $s->id)->value('id');
        $id = DB::table('volunteer_applications')->insertGetId(['first_name' => 'A', 'last_name' => 'B', 'email' => 'a@example.test', 'phone' => '+2348030000000',
            'interest' => 'x', 'availability' => 'x', 'method' => 'x', 'state_id' => $s->id, 'lga_id' => $lga, 'consent_at' => '2026-11-01 10:00:00', 'privacy_version' => 'v']);
        DB::table('volunteer_applications')->where('id', $id)->update(['skills' => 'Photography']);
        $this->assertSame('2026-11-01 10:00:00', (string) DB::table('volunteer_applications')->where('id', $id)->value('consent_at'));
    }
}
