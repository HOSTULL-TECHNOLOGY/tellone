<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Database\Migrations\Migrator;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Throwable;

/**
 * Runs database migrations after an automatic deploy, without SSH. The deploy uploads deploy/migrate.flag; the
 * schedule (routes/console.php, run every minute by the one DirectAdmin cron line) calls this command, which:
 *   1. does nothing unless the flag exists;
 *   2. refuses migrations whose up() drops, renames or changes existing columns or tables (those are run by a person,
 *      after a backup) and leaves deploy/migrate.blocked with the reason;
 *   3. backs up every existing table the pending migrations touch to storage/app/backups/<time>/<table>.json;
 *   4. runs `migrate --force`, logs everything to storage/logs/deploy.log, and removes the flag.
 */
class DeployMigrateCommand extends Command
{
    protected $signature = 'tbh:deploy-migrate';
    protected $description = 'Run pending migrations after a deploy (flag file), with a backup; refuses destructive ones';

    /** Calls in up() that change or remove existing data. Matching is on the code, comments excluded. */
    private const DESTRUCTIVE = ['dropColumn', 'dropIfExists', 'Schema::drop(', 'Schema::dropIfExists', '->drop(', 'renameColumn', 'Schema::rename', '->change()', 'truncate(', '->delete(', 'DB::statement', 'DB::unprepared'];

    public function handle(Migrator $migrator): int
    {
        $flag = base_path('deploy/migrate.flag');
        if (! is_file($flag)) return self::SUCCESS;
        $deploy = trim((string) @file_get_contents($flag)) ?: 'unknown deploy';
        $this->log("deploy {$deploy}: migration flag found");

        try {
            $paths = [database_path('migrations')];
            $ran = $migrator->repositoryExists() ? $migrator->getRepository()->getRan() : [];
            $pending = collect($migrator->getMigrationFiles($paths))->reject(fn ($path, $name) => in_array($name, $ran, true));
            if ($pending->isEmpty()) {
                $this->log('nothing to migrate');
                @unlink($flag);
                return self::SUCCESS;
            }

            foreach ($pending as $name => $path) {
                if ($why = self::destructive((string) file_get_contents($path))) {
                    $msg = "REFUSED: {$name} contains {$why} in up(). Back up the database and run it by hand; then delete deploy/migrate.blocked.";
                    $this->log($msg);
                    @rename($flag, base_path('deploy/migrate.blocked'));
                    file_put_contents(base_path('deploy/migrate.blocked'), $deploy."\n".$msg."\n");
                    return self::FAILURE;
                }
            }

            $backup = $this->backup($pending->all());
            $this->log('backup: '.($backup ?: 'no existing tables touched'));

            Artisan::call('migrate', ['--force' => true]);
            $this->log(trim(Artisan::output()) ?: 'migrate: done');
            @unlink($flag);
            $this->log('migrations finished; flag removed');
            return self::SUCCESS;
        } catch (Throwable $e) {
            // Keep the flag so the next run tries again once the cause is fixed; never show secrets.
            $this->log('ERROR: '.$e->getMessage());
            return self::FAILURE;
        }
    }

    /** The first destructive call found in the migration's up() method, or null. */
    public static function destructive(string $code): ?string
    {
        $code = preg_replace('#/\*.*?\*/|//[^\n]*#s', '', $code) ?? $code;
        $up = $code;
        if (preg_match('/function\s+up\s*\(/', $code, $m, PREG_OFFSET_CAPTURE)) {
            $start = $m[0][1];
            $down = preg_match('/function\s+down\s*\(/', $code, $d, PREG_OFFSET_CAPTURE, $start) ? $d[0][1] : strlen($code);
            $up = substr($code, $start, $down - $start);
        }
        foreach (self::DESTRUCTIVE as $needle) {
            if (str_contains($up, $needle)) return $needle;
        }
        return null;
    }

    /** JSON copies of every existing table named in Schema::table()/DB::table() in the pending migrations. */
    private function backup(array $files): ?string
    {
        $tables = [];
        foreach ($files as $path) {
            preg_match_all("/(?:Schema::table|DB::table)\\(\\s*'([a-z0-9_]+)'/", (string) file_get_contents($path), $m);
            $tables = array_merge($tables, $m[1]);
        }
        $tables = array_values(array_filter(array_unique($tables), fn ($t) => Schema::hasTable($t)));
        if (! $tables) return null;
        $dir = storage_path('app/backups/'.now()->format('Ymd-His'));
        @mkdir($dir, 0700, true);
        foreach ($tables as $t) {
            $fh = fopen("{$dir}/{$t}.json", 'w');
            DB::table($t)->orderBy(DB::raw('1'))->chunk(1000, function ($rows) use ($fh) {
                foreach ($rows as $r) fwrite($fh, json_encode($r, JSON_UNESCAPED_UNICODE)."\n");
            });
            fclose($fh);
        }
        return $dir.' ('.implode(', ', $tables).')';
    }

    private function log(string $line): void
    {
        $text = now()->toDateTimeString().' UTC tbh:deploy-migrate '.$line;
        $this->line($text);
        @file_put_contents(storage_path('logs/deploy.log'), $text."\n", FILE_APPEND);
    }
}
