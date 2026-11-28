<?php

namespace App\Console\Commands;

use App\Models\CrmSync;
use App\Services\Crm\CrmSyncService;
use Illuminate\Console\Command;

/** Cron, every 5 minutes:  php /home/<user>/tbh-api/artisan crm:sync */
class CrmSyncCommand extends Command
{
    protected $signature = 'crm:sync {--retry-failed : also retry rows that used up their attempts} {--include-skipped : send rows skipped earlier (only with legal sign-off for old consents)} {--limit=50}';
    protected $description = 'Send pending/failed member rows to Zoho';

    public function handle(CrmSyncService $svc): int
    {
        if (! \App\Support\Installed::has('crm_sync')) { $this->line(now()->toDateTimeString().' crm:sync skipped: crm_sync table not installed yet'); return self::SUCCESS; }
        $retryFailed = $this->option('retry-failed');
        $withSkipped = $this->option('include-skipped');
        $rows = CrmSync::query()->where('entity', 'member')->where(function ($q) use ($retryFailed, $withSkipped) {
            $q->where('status', 'pending')
              ->orWhere(fn ($w) => $w->where('status', 'failed')->whereNotNull('next_attempt_at')->where('next_attempt_at', '<=', now()));
            if ($retryFailed) $q->orWhere('status', 'failed');
            if ($withSkipped) $q->orWhere('status', 'skipped');
        })->orderBy('id')->limit((int) $this->option('limit'))->get();

        $counts = [];
        foreach ($rows as $row) {
            if ($row->status !== 'pending' && ($retryFailed || $withSkipped)) $row->update(['status' => 'pending', 'attempts' => 0, 'next_attempt_at' => now()]);
            $svc->process($row->entity, $row->entity_id);
            $s = $row->fresh()->status;
            $counts[$s] = ($counts[$s] ?? 0) + 1;
        }
        $this->line(now()->toDateTimeString().' crm:sync processed '.$rows->count().' row(s): '.json_encode($counts));
        return self::SUCCESS;
    }
}
