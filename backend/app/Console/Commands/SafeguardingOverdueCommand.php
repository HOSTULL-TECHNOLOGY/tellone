<?php

namespace App\Console\Commands;

use App\Services\Mailer;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/** Emails the National Safeguarding Lead about cases past their response time with no response yet (once per case). */
class SafeguardingOverdueCommand extends Command
{
    protected $signature = 'safeguarding:check-overdue';
    protected $description = 'Escalate safeguarding cases that are past their response time';

    public function handle(): int
    {
        if (! \App\Support\Installed::has('safeguarding_incidents')) { $this->line(now()->toDateTimeString().' safeguarding:check-overdue skipped: not installed yet'); return self::SUCCESS; }
        $rows = DB::table('safeguarding_incidents')->whereNull('first_response_at')->whereNull('overdue_alerted_at')->whereNotIn('status', ['resolved', 'closed'])->where('due_at', '<', now())->get();
        foreach ($rows as $i) {
            Mailer::sendSafeguardingAlert($i->reference, strtoupper($i->severity).' case is past its response time and has had no response.');
            DB::table('safeguarding_incidents')->where('id', $i->id)->update(['overdue_alerted_at' => now()]);
        }
        $this->line(now()->toDateTimeString().' safeguarding:check-overdue alerted '.$rows->count());
        return self::SUCCESS;
    }
}
