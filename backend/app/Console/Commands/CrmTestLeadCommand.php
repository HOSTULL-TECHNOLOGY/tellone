<?php

namespace App\Console\Commands;

use App\Models\CrmSync;
use App\Services\Crm\CrmSyncService;
use Illuminate\Console\Command;

/**
 * Sends ONE clearly labelled test lead ("TEST / TBH One connection test - delete me") and prints Zoho's answer.
 * Run once from a DirectAdmin cron job. Prints no keys. Delete the lead in Zoho afterwards.
 */
class CrmTestLeadCommand extends Command
{
    protected $signature = 'crm:test-lead';
    protected $description = 'Send one labelled test lead to Zoho and show the result';

    public function handle(CrmSyncService $svc): int
    {
        $id = (int) now()->format('ymdHis');
        CrmSync::create(['entity' => 'test', 'entity_id' => $id, 'status' => 'pending', 'next_attempt_at' => now()]);
        $svc->process('test', $id);
        $row = CrmSync::where('entity', 'test')->where('entity_id', $id)->first();
        $this->line(now()->toDateTimeString().' crm:test-lead status='.$row->status.' email=zoho-test+'.$id.'@tbhone.com.ng');
        $this->line('zoho: '.($row->zoho_response_summary ?? '-'));
        if ($row->last_error) $this->line('error: '.$row->last_error);
        return $row->status === 'sent' ? self::SUCCESS : self::FAILURE;
    }
}
