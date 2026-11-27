<?php

namespace App\Console\Commands;

use App\Support\Installed;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/** Zoho diagnosis without SSH (run once from cron). Shows whether settings are SET, never their values. */
class CrmStatusCommand extends Command
{
    protected $signature = 'crm:status';
    protected $description = 'Show the Zoho CRM setup and sync state (no secrets)';

    public function handle(): int
    {
        $c = config('zoho');
        $set = fn ($v) => filled($v) ? 'set' : 'EMPTY';
        $this->line(now()->toDateTimeString().' crm:status');
        $this->line('  ZOHO_ENABLED            '.($c['enabled'] ? 'true' : 'false'));
        $this->line('  form URL host           '.(parse_url((string) $c['webform_url'], PHP_URL_HOST) ?: 'EMPTY'));
        $this->line('  ZOHO_XNQSJSDP           '.$set($c['xnqsjsdp']).'   ZOHO_XMIWTLD '.$set($c['xmiwtld']));
        $this->line('  min privacy version     '.$c['min_privacy_version']);
        foreach ($c['fields'] as $k => $v) $this->line('  field '.str_pad($k, 17).' '.($v ?: '(not sent)'));
        if (! Installed::has('crm_sync')) { $this->line('  crm_sync table          MISSING: import the database update'); return self::FAILURE; }
        foreach (DB::table('crm_sync')->selectRaw('status, COUNT(*) n')->groupBy('status')->get() as $r) $this->line("  rows {$r->status}: {$r->n}");
        foreach (DB::table('crm_sync')->whereIn('status', ['failed', 'skipped'])->selectRaw('last_error, COUNT(*) n')->groupBy('last_error')->limit(10)->get() as $r) $this->line('  reason x'.$r->n.': '.$r->last_error);
        $members = DB::table('consents')->where('purpose', 'membership')->where('granted', true)->selectRaw('policy_version, COUNT(*) n')->groupBy('policy_version')->get();
        foreach ($members as $r) $this->line("  members with consent version {$r->policy_version}: {$r->n}".(strcmp($r->policy_version, $c['min_privacy_version']) < 0 ? '  (not sent: consent predates the Zoho notice)' : ''));
        return self::SUCCESS;
    }
}
