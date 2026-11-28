<?php

use Illuminate\Support\Facades\Schedule;

/*
 * ONE DirectAdmin cron line, every minute (see the cron guide for the PHP path):
 *   * * * * *  /usr/local/php82/bin/php /home/<user>/tbh-api/artisan schedule:run >> /home/<user>/tbh-api/storage/logs/cron.log 2>&1
 * What each job did is appended to storage/logs/schedule.log.
 */
Schedule::command('crm:sync')->everyFiveMinutes()->withoutOverlapping()->appendOutputTo(storage_path('logs/schedule.log'));
Schedule::command('safeguarding:check-overdue')->everyFiveMinutes()->withoutOverlapping()->appendOutputTo(storage_path('logs/schedule.log'));
// After an automatic deploy: install the uploaded release (deploy/release.json), then run its migrations.
Schedule::command('tbh:deploy-unpack')->everyMinute()->withoutOverlapping()->appendOutputTo(storage_path('logs/schedule.log'));
// After an automatic deploy (deploy/migrate.flag): migrations with a backup; destructive ones are refused (see the command).
Schedule::command('tbh:deploy-migrate')->everyMinute()->withoutOverlapping()->appendOutputTo(storage_path('logs/schedule.log'));
