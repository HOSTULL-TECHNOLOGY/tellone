<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Services\Crm\CrmSyncService;
use Illuminate\Console\Command;

/**
 * Builds the Zoho payload for the latest members WITHOUT sending anything, prints it with email/phone masked, and FAILS
 * if any mapped value is a bare number or equals a database id. Run from cron once; read storage/logs/crm-selftest.log.
 */
class CrmSelftestCommand extends Command
{
    protected $signature = 'crm:selftest {--limit=5}';
    protected $description = 'Check the Zoho mapping produces names, never ids (sends nothing)';

    public function handle(CrmSyncService $svc): int
    {
        $failed = 0;
        foreach (User::orderByDesc('id')->limit((int) $this->option('limit'))->get() as $u) {
            [$fields, $skip] = $svc->build('member', $u->id);
            $ids = array_filter([$u->id, $u->state_id, $u->lga_id, $u->referred_by_id]);
            $masked = $fields;
            if (isset($masked['Email'])) $masked['Email'] = preg_replace('/^(.).*(@.*)$/', '$1***$2', $masked['Email']);
            if (isset($masked['Phone'])) $masked['Phone'] = substr($masked['Phone'], 0, 4).'*****'.substr($masked['Phone'], -2);
            $problems = $fields ? CrmSyncService::readabilityProblems($fields, $ids) : [];
            $this->line("member #{$u->id}: ".($skip ? "would be skipped ($skip)" : ($problems ? 'FAIL: '.implode('; ', $problems) : 'OK')));
            if (! $skip) foreach ($masked as $k => $v) $this->line('    '.str_pad($k, 12).' '.$v);
            if ($problems) $failed++;
        }
        $this->line($failed ? "SELFTEST FAILED for $failed member(s)" : 'SELFTEST PASSED: every mapped value is a readable name');
        return $failed ? self::FAILURE : self::SUCCESS;
    }
}
