<?php

namespace Tests\Feature;

use App\Console\Commands\DeployMigrateCommand;
use Tests\TestCase;

class DeployMigrateTest extends TestCase
{
    public function test_destructive_calls_in_up_are_detected(): void
    {
        $up = fn (string $body, string $down = 'Schema::dropIfExists(\'x\');') => "<?php return new class { public function up(): void { {$body} } public function down(): void { {$down} } };";
        $this->assertSame('dropColumn', DeployMigrateCommand::destructive($up("Schema::table('users', fn (\$t) => \$t->dropColumn('ward'));")));
        $this->assertSame('renameColumn', DeployMigrateCommand::destructive($up("Schema::table('users', fn (\$t) => \$t->renameColumn('a', 'b'));")));
        $this->assertSame('->change()', DeployMigrateCommand::destructive($up("Schema::table('users', fn (\$t) => \$t->string('ward', 50)->change());")));
        $this->assertSame('DB::statement', DeployMigrateCommand::destructive($up("DB::statement('ALTER TABLE users DROP ward');")));
    }

    public function test_adding_tables_and_columns_is_allowed_and_down_is_ignored(): void
    {
        $code = "<?php return new class { public function up(): void { Schema::create('x', fn (\$t) => \$t->id()); // dropColumn in a comment
            Schema::table('users', fn (\$t) => \$t->string('nickname')->nullable()); } public function down(): void { Schema::dropIfExists('x'); } };";
        $this->assertNull(DeployMigrateCommand::destructive($code));
    }

    public function test_none_of_the_current_migrations_would_be_blocked(): void
    {
        foreach (glob(database_path('migrations/*.php')) as $file) {
            $this->assertNull(DeployMigrateCommand::destructive(file_get_contents($file)), basename($file).' would be refused by the automatic deploy');
        }
    }

    public function test_a_flag_with_nothing_pending_is_cleared(): void
    {
        @mkdir(base_path('deploy'), 0777, true);
        file_put_contents(base_path('deploy/migrate.flag'), "test-deploy\n");
        $this->artisan('tbh:deploy-migrate')->assertSuccessful();
        $this->assertFileDoesNotExist(base_path('deploy/migrate.flag'));
        $this->assertStringContainsString('nothing to migrate', (string) file_get_contents(storage_path('logs/deploy.log')));
    }

    public function test_without_a_flag_it_does_nothing(): void
    {
        @unlink(base_path('deploy/migrate.flag'));
        $this->artisan('tbh:deploy-migrate')->assertSuccessful();
    }
}
