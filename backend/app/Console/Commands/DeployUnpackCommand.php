<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use RuntimeException;
use Throwable;

/**
 * Installs a release uploaded by the deploy workflow, without SSH. The workflow uploads to deploy/:
 *   api.tar.gz + api-files.txt     the Laravel app (never .env, storage/ or deploy/)
 *   site.tar.gz + site-files.txt   the static website for public_html
 *   release.json                   LAST: {"commit": "...", "api_sha256": "...", "site_sha256": "..."}
 * Run every minute by the schedule (the one DirectAdmin cron line). When release.json is present and both archives
 * match their checksums, it:
 *   1. checks both file lists: nothing may land in a protected folder (else nothing at all is installed);
 *   2. unpacks the app over the app folder and the website over public_html, streaming each file from the archive to
 *      a temporary name and renaming it into place (no half-written page is ever served, no extra disk for a .tar);
 *   3. deletes files that the previous release installed and this one no longer has (never api/, .well-known/,
 *      cgi-bin/, .env, storage/ or deploy/; files a release never installed are left alone);
 *   4. writes deploy/migrate.flag, so tbh:deploy-migrate runs the migrations next (with its backup and safety rules).
 * Everything is logged to storage/logs/deploy.log. A release whose files are still uploading (missing or checksum
 * mismatch) is tried again next minute; a refused or failed one is parked as deploy/release.failed.
 */
class DeployUnpackCommand extends Command
{
    protected $signature = 'tbh:deploy-unpack';
    protected $description = 'Install an uploaded release (website and API archives) and queue its migrations';

    /** Never written or deleted in the web root. */
    private const WEB_KEEP = ['api', '.well-known', 'cgi-bin'];
    /** Never written or deleted in the app folder. */
    private const APP_KEEP = ['.env', 'storage', 'deploy'];

    public function handle(): int
    {
        $dir = base_path('deploy');
        $releaseFile = "{$dir}/release.json";
        if (! is_file($releaseFile)) return self::SUCCESS;

        $release = json_decode((string) file_get_contents($releaseFile), true);
        if (! is_array($release) || empty($release['commit'])) {
            @rename($releaseFile, "{$dir}/release.failed");
            $this->log('ERROR: release.json is not valid (parked as deploy/release.failed)');
            return self::FAILURE;
        }
        $commit = substr(preg_replace('/[^0-9a-f]/i', '', (string) $release['commit']), 0, 40);

        // Both archives complete? (They are uploaded before release.json, but check anyway.)
        $parts = [];
        foreach (['api', 'site'] as $part) {
            $file = "{$dir}/{$part}.tar.gz";
            if (empty($release["{$part}_sha256"])) continue;
            if (! is_file($file) || ! hash_equals(strtolower((string) $release["{$part}_sha256"]), hash_file('sha256', $file))) {
                $this->log("release {$commit}: {$part}.tar.gz missing or not complete yet; trying again next minute");
                return self::SUCCESS;
            }
            $parts[] = $part;
        }
        if (! $parts) {
            $this->log("release {$commit}: nothing to install");
            @unlink($releaseFile);
            return self::SUCCESS;
        }

        $lock = fopen("{$dir}/unpack.lock", 'c');
        if (! $lock || ! flock($lock, LOCK_EX | LOCK_NB)) return self::SUCCESS; // another run is installing

        try {
            if (! function_exists('gzopen')) throw new RuntimeException('the PHP zlib extension is not available; nothing installed');
            $this->log("release {$commit}: installing ".implode(' + ', $parts));
            // Check every part before touching anything, so a refused release installs nothing at all.
            foreach ($parts as $part) {
                [$root, $keep] = $this->target($part);
                if (! is_dir($root)) throw new RuntimeException("{$part}: target folder {$root} does not exist; nothing installed");
                if (($bad = self::touchesKept("{$dir}/{$part}-files.txt", $keep)) !== null) {
                    throw new RuntimeException("{$part}: the release would write {$bad}, which deploys never touch; nothing installed");
                }
            }
            foreach ($parts as $part) {
                [$root, $keep] = $this->target($part);
                $files = self::extract("{$dir}/{$part}.tar.gz", $root, $keep);
                $removed = $this->removeStale($root, "{$dir}/{$part}-files.txt", "{$dir}/{$part}-files.installed", $keep);
                @unlink("{$dir}/{$part}.tar.gz");
                $this->log("release {$commit}: {$part}: {$files} file(s) installed in {$root}".($removed ? ", {$removed} old file(s) removed" : ''));
            }
            file_put_contents("{$dir}/migrate.flag", $commit."\n");
            @unlink($releaseFile);
            $this->log("release {$commit}: done; migrations queued");
            return self::SUCCESS;
        } catch (Throwable $e) {
            // Park the release (no retry every minute). To retry: re-run the Deploy workflow, which uploads it again.
            @rename($releaseFile, "{$dir}/release.failed");
            $this->log("ERROR in release {$commit}: ".$e->getMessage().' (parked as deploy/release.failed)');
            return self::FAILURE;
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    /** @return array{0: string, 1: list<string>} the folder a part installs into and the names it never touches */
    private function target(string $part): array
    {
        return $part === 'api' ? [self::appRoot(), self::APP_KEEP] : [self::webRoot(), self::WEB_KEEP];
    }

    /** Where the website lives: DEPLOY_WEB_ROOT, or <home>/domains/<domain>/public_html next to the app folder. */
    public static function webRoot(): string
    {
        if ($p = env('DEPLOY_WEB_ROOT')) return rtrim($p, '/');
        $host = parse_url((string) config('tbh.frontend_url'), PHP_URL_HOST) ?: 'tbhone.com';
        return dirname(base_path()).'/domains/'.preg_replace('/^www\./', '', $host).'/public_html';
    }

    /** Where the app lives: DEPLOY_APP_ROOT (tests), otherwise this app's own folder. */
    public static function appRoot(): string
    {
        return rtrim(env('DEPLOY_APP_ROOT') ?: base_path(), '/');
    }

    /** A clean relative path, or null when it is absolute, climbs out (..) or starts in a protected name. */
    public static function safePath(string $rel, array $keep): ?string
    {
        $rel = preg_replace('#^(\./)+#', '', str_replace('\\', '/', trim($rel))); // keeps the dot of .htaccess
        $rel = rtrim($rel, '/');
        if ($rel === '' || str_starts_with($rel, '/') || preg_match('#^[A-Za-z]:#', $rel)) return null;
        $segments = explode('/', $rel);
        if (in_array('..', $segments, true) || in_array('.', $segments, true) || in_array('', $segments, true)) return null;
        if (in_array($segments[0], $keep, true)) return null;
        return $rel;
    }

    /** The first listed path that is unsafe or inside a protected name, or null when the whole list is fine. */
    public static function touchesKept(string $list, array $keep): ?string
    {
        if (! is_file($list)) throw new RuntimeException(basename($list).' is missing');
        foreach (file($list, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $rel) {
            if (trim($rel) === '') continue;
            if (self::safePath($rel, $keep) === null) return trim($rel);
        }
        return null;
    }

    /**
     * Streams a .tar.gz (GNU or POSIX tar: long names via ././@LongLink or pax headers) into $root. Regular files only:
     * links and devices are never installed. Each file is written to a temporary name and renamed over the old one.
     * Returns the number of files installed.
     */
    public static function extract(string $archive, string $root, array $keep): int
    {
        $in = gzopen($archive, 'rb');
        if (! $in) throw new RuntimeException('cannot open '.basename($archive));
        $count = 0;
        $longName = null;
        $paxPath = null;
        try {
            while (($header = self::read($in, 512)) !== null) {
                if (trim($header, "\0") === '') break; // end of archive
                $name = rtrim(substr($header, 0, 100), "\0");
                if (substr($header, 257, 6) === "ustar\0" && ($prefix = rtrim(substr($header, 345, 155), "\0")) !== '') {
                    $name = $prefix.'/'.$name; // POSIX ustar splits long names
                }
                $size = self::size(substr($header, 124, 12));
                $type = $header[156];
                $padded = (int) (ceil($size / 512) * 512);

                if ($type === 'L' || $type === 'x' || $type === 'g') { // GNU long name, pax header, pax global header
                    $data = substr((string) self::read($in, $padded), 0, $size);
                    if ($type === 'L') $longName = rtrim($data, "\0");
                    if ($type === 'x' && preg_match('/(?:^|\n)\d+ path=([^\n]*)\n/', $data, $m)) $paxPath = $m[1];
                    continue;
                }
                $path = $paxPath ?? $longName ?? $name;
                $paxPath = $longName = null;

                if ($type !== '0' && $type !== "\0" && $type !== '7') { // directories, links, devices: skip their data
                    if ($padded) self::skip($in, $padded);
                    continue;
                }
                $rel = self::safePath($path, $keep);
                if ($rel === null) throw new RuntimeException("archive entry {$path} is not allowed; install stopped");

                $target = "{$root}/{$rel}";
                if (! is_dir(dirname($target)) && ! @mkdir(dirname($target), 0755, true) && ! is_dir(dirname($target))) {
                    throw new RuntimeException("cannot create the folder for {$rel}");
                }
                $tmp = dirname($target).'/.tbh-'.bin2hex(random_bytes(4)).'.tmp';
                $out = fopen($tmp, 'wb');
                if (! $out) throw new RuntimeException("cannot write {$rel}");
                try {
                    for ($left = $size; $left > 0; $left -= strlen($chunk)) {
                        $chunk = gzread($in, min(1048576, $left));
                        if ($chunk === false || $chunk === '') throw new RuntimeException("archive ends inside {$rel}");
                        if (fwrite($out, $chunk) !== strlen($chunk)) throw new RuntimeException("cannot write {$rel} (disk full?)");
                    }
                } finally {
                    fclose($out);
                }
                if ($padded > $size) self::skip($in, $padded - $size);
                @chmod($tmp, 0644);
                if (! @rename($tmp, $target)) {
                    @unlink($tmp);
                    throw new RuntimeException("cannot replace {$rel}");
                }
                $count++;
            }
        } finally {
            gzclose($in);
        }
        return $count;
    }

    /** Exactly $n bytes, or null at a clean end of the stream. */
    private static function read($in, int $n): ?string
    {
        $buf = '';
        while (strlen($buf) < $n) {
            $chunk = gzread($in, $n - strlen($buf));
            if ($chunk === false || $chunk === '') break;
            $buf .= $chunk;
        }
        if ($buf === '') return null;
        if (strlen($buf) < $n) throw new RuntimeException('the archive is cut short');
        return $buf;
    }

    private static function skip($in, int $n): void
    {
        while ($n > 0) {
            $chunk = gzread($in, min(1048576, $n));
            if ($chunk === false || $chunk === '') throw new RuntimeException('the archive is cut short');
            $n -= strlen($chunk);
        }
    }

    /** Tar size field: octal text, or GNU base-256 for very large files. */
    private static function size(string $field): int
    {
        if ($field !== '' && (ord($field[0]) & 0x80)) {
            $n = 0;
            for ($i = 1; $i < strlen($field); $i++) $n = ($n << 8) | ord($field[$i]);
            return $n;
        }
        return (int) octdec(trim($field, "\0 "));
    }

    /** Deletes files listed in the previous install's list but not in this one. Returns how many were removed. */
    private function removeStale(string $root, string $newList, string $installed, array $keep): int
    {
        $new = array_filter(array_map('trim', file($newList)));
        $old = is_file($installed) ? array_filter(array_map('trim', file($installed))) : [];
        $removed = 0;
        foreach (array_diff($old, $new) as $rel) {
            $rel = self::safePath($rel, $keep);
            if ($rel === null) continue;
            $path = "{$root}/{$rel}";
            if (is_file($path) && @unlink($path)) $removed++;
        }
        rename($newList, $installed);
        return $removed;
    }

    private function log(string $line): void
    {
        $text = now()->toDateTimeString().' UTC tbh:deploy-unpack '.$line;
        $this->line($text);
        @file_put_contents(storage_path('logs/deploy.log'), $text."\n", FILE_APPEND);
    }
}
