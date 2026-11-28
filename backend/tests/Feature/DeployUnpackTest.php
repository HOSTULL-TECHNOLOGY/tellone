<?php

namespace Tests\Feature;

use PharData;
use Tests\TestCase;

class DeployUnpackTest extends TestCase
{
    private string $tmp;
    private string $web;
    private string $appRoot;
    private string $deploy;

    protected function setUp(): void
    {
        parent::setUp();
        $this->tmp = storage_path('framework/testing/deploy-'.uniqid());
        $this->web = "{$this->tmp}/public_html";
        $this->appRoot = "{$this->tmp}/tbh-api";
        $this->deploy = base_path('deploy');
        foreach ([$this->web, $this->appRoot, "{$this->web}/api", $this->deploy] as $d) @mkdir($d, 0777, true);
        file_put_contents("{$this->web}/api/index.php", 'API ENTRY');
        file_put_contents("{$this->appRoot}/.env", 'SECRET=keep');
        putenv("DEPLOY_WEB_ROOT={$this->web}");
        putenv("DEPLOY_APP_ROOT={$this->appRoot}");
        foreach (['release.json', 'migrate.flag', 'site.tar.gz', 'api.tar.gz', 'site-files.txt', 'api-files.txt', 'site-files.installed', 'api-files.installed', 'release.failed'] as $f) @unlink("{$this->deploy}/{$f}");
    }

    protected function tearDown(): void
    {
        putenv('DEPLOY_WEB_ROOT');
        putenv('DEPLOY_APP_ROOT');
        foreach (['release.json', 'migrate.flag', 'site.tar.gz', 'api.tar.gz', 'site-files.txt', 'api-files.txt', 'site-files.installed', 'api-files.installed', 'unpack.lock', 'release.failed'] as $f) @unlink("{$this->deploy}/{$f}");
        $this->rmrf($this->tmp);
        parent::tearDown();
    }

    /** Packs $files (path => content) into deploy/<part>.tar.gz plus its file list; returns the sha256. */
    private function pack(string $part, array $files): string
    {
        $src = "{$this->tmp}/src-{$part}-".uniqid();
        foreach ($files as $rel => $content) {
            @mkdir(dirname("{$src}/{$rel}"), 0777, true);
            file_put_contents("{$src}/{$rel}", $content);
        }
        $tar = "{$this->tmp}/{$part}-".uniqid().'.tar';
        $p = new PharData($tar);
        $p->buildFromDirectory($src);
        $p->compress(\Phar::GZ);
        copy("{$tar}.gz", "{$this->deploy}/{$part}.tar.gz");
        file_put_contents("{$this->deploy}/{$part}-files.txt", implode("\n", array_keys($files))."\n");
        return hash_file('sha256', "{$this->deploy}/{$part}.tar.gz");
    }

    private function release(array $sha): void
    {
        file_put_contents("{$this->deploy}/release.json", json_encode(['commit' => 'abc123'] + $sha));
    }

    public function test_a_release_installs_both_parts_and_queues_migrations(): void
    {
        $siteSha = $this->pack('site', ['index.htm' => 'NEW HOME', 'about.htm' => 'ABOUT', '_next/static/a.js' => 'js']);
        $apiSha = $this->pack('api', ['app/Thing.php' => '<?php // new', 'artisan' => '#!/usr/bin/env php']);
        $this->release(['site_sha256' => $siteSha, 'api_sha256' => $apiSha]);

        $this->artisan('tbh:deploy-unpack')->assertSuccessful();

        $this->assertSame('NEW HOME', file_get_contents("{$this->web}/index.htm"));
        $this->assertFileExists("{$this->web}/_next/static/a.js");
        $this->assertSame('API ENTRY', file_get_contents("{$this->web}/api/index.php"), 'public_html/api is never touched');
        $this->assertFileExists("{$this->appRoot}/app/Thing.php");
        $this->assertSame('SECRET=keep', file_get_contents("{$this->appRoot}/.env"), '.env is never touched');
        $this->assertFileDoesNotExist("{$this->deploy}/release.json");
        $this->assertFileDoesNotExist("{$this->deploy}/site.tar.gz");
        $this->assertSame("abc123\n", file_get_contents("{$this->deploy}/migrate.flag"));
    }

    public function test_the_next_release_removes_dropped_files_only(): void
    {
        $this->release(['site_sha256' => $this->pack('site', ['index.htm' => 'v1', 'old-page.htm' => 'old'])]);
        $this->artisan('tbh:deploy-unpack')->assertSuccessful();
        $this->assertFileExists("{$this->web}/old-page.htm");
        file_put_contents("{$this->web}/hand-made.htm", 'not from a release');

        $this->release(['site_sha256' => $this->pack('site', ['index.htm' => 'v2'])]);
        $this->artisan('tbh:deploy-unpack')->assertSuccessful();
        $this->assertSame('v2', file_get_contents("{$this->web}/index.htm"));
        $this->assertFileDoesNotExist("{$this->web}/old-page.htm", 'a page dropped from the build is removed');
        $this->assertFileExists("{$this->web}/hand-made.htm", 'files never installed by a release stay');
        $this->assertFileExists("{$this->web}/api/index.php");
    }

    public function test_an_incomplete_upload_waits(): void
    {
        $this->pack('site', ['index.htm' => 'x']);
        $this->release(['site_sha256' => str_repeat('0', 64)]); // checksum of a different (complete) file
        $this->artisan('tbh:deploy-unpack')->assertSuccessful();
        $this->assertFileDoesNotExist("{$this->web}/index.htm");
        $this->assertFileExists("{$this->deploy}/release.json", 'kept for the next minute');
    }

    public function test_a_release_that_would_overwrite_the_api_entry_is_refused(): void
    {
        $this->release(['site_sha256' => $this->pack('site', ['index.htm' => 'x', 'api/index.php' => 'HIJACK'])]);
        $this->artisan('tbh:deploy-unpack')->assertFailed();
        $this->assertSame('API ENTRY', file_get_contents("{$this->web}/api/index.php"));
        $this->assertFileDoesNotExist("{$this->web}/index.htm", 'nothing is installed');
        $this->assertFileDoesNotExist("{$this->deploy}/migrate.flag");
        $this->assertFileExists("{$this->deploy}/release.failed", 'parked, not retried every minute');
    }

    public function test_without_a_release_it_does_nothing(): void
    {
        $this->artisan('tbh:deploy-unpack')->assertSuccessful();
        $this->assertFileDoesNotExist("{$this->deploy}/migrate.flag");
    }

    private function rmrf(string $d): void
    {
        if (! is_dir($d)) return;
        foreach (new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($d, \FilesystemIterator::SKIP_DOTS), \RecursiveIteratorIterator::CHILD_FIRST) as $f) {
            $f->isDir() ? @rmdir($f->getPathname()) : @unlink($f->getPathname());
        }
        @rmdir($d);
    }
}
