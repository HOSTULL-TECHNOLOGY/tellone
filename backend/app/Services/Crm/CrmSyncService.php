<?php

namespace App\Services\Crm;

use App\Http\Controllers\Api\AuthController;
use App\Models\Consent;
use App\Models\CrmSync;
use App\Models\User;
use App\Support\Installed;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Our database is the source of truth. A crm_sync row (one per member, unique) is written during registration; the
 * send to Zoho happens AFTER the response has reached the browser, so Zoho can never slow or fail sign-up. The
 * `crm:sync` cron command retries pending and failed rows. A sent row is never sent again, and a lock stops the
 * cron and the after-response send from posting the same member at the same moment (no duplicate leads).
 */
class CrmSyncService
{
    public function __construct(private ZohoWebToLead $zoho) {}

    /** Never throws: a CRM problem (even a missing table) must not affect registration. */
    public function queue(string $entity, int $id): void
    {
        try {
            if (! Installed::has('crm_sync')) {
                Log::warning("crm_sync table missing: $entity #$id not queued for Zoho (import the database update)");
                return;
            }
            CrmSync::firstOrCreate(['entity' => $entity, 'entity_id' => $id], ['status' => 'pending', 'next_attempt_at' => now()]);
            dispatch(fn () => app(CrmSyncService::class)->process($entity, $id))->afterResponse();
        } catch (Throwable $e) {
            Log::error("Zoho queue failed for $entity #$id: ".$e->getMessage());
        }
    }

    /** Send one row now. Never throws. */
    public function process(string $entity, int $id): void
    {
        $lock = Cache::lock("crm-sync:$entity:$id", 60);
        if (! $lock->get()) return; // another process is sending this row right now
        try {
            $row = CrmSync::where('entity', $entity)->where('entity_id', $id)->first();
            if (! $row || $row->status === 'sent') return;
            if (! config('zoho.enabled')) {
                $row->update(['status' => 'skipped', 'last_error' => 'ZOHO_ENABLED=false', 'next_attempt_at' => null]);
                return;
            }
            [$fields, $skip] = $this->build($entity, $id);
            if ($skip) {
                $row->update(['status' => 'skipped', 'last_error' => $skip, 'next_attempt_at' => null]);
                return;
            }
            if ($bad = self::readabilityProblems($fields)) {
                $row->update(['status' => 'failed', 'attempts' => $row->attempts + 1, 'last_error' => substr('Not sent, mapping problem: '.implode('; ', $bad), 0, 500), 'next_attempt_at' => null]);
                return;
            }
            $r = $this->zoho->send($fields);
            $attempts = $row->attempts + 1;
            if ($r['ok']) {
                $row->update(['status' => 'sent', 'attempts' => $attempts, 'sent_at' => now(), 'last_error' => null, 'zoho_response_summary' => $r['summary'], 'next_attempt_at' => null]);
            } else {
                $final = $attempts >= config('zoho.max_attempts');
                $row->update([
                    'status' => 'failed', 'attempts' => $attempts, 'last_error' => substr($r['error'] ?? 'unknown', 0, 500), 'zoho_response_summary' => $r['summary'],
                    'next_attempt_at' => $final ? null : now()->addMinutes(5 * 2 ** ($attempts - 1)), // 5, 10, 20, 40, 80 min
                ]);
            }
        } catch (Throwable $e) {
            CrmSync::where('entity', $entity)->where('entity_id', $id)->update(['status' => 'failed', 'last_error' => substr('Internal: '.$e->getMessage(), 0, 500), 'next_attempt_at' => now()->addMinutes(10)]);
        } finally {
            $lock->release();
        }
    }

    /** @return array{0: array, 1: ?string} [Zoho fields, skip reason] */
    public function build(string $entity, int $id): array
    {
        $f = config('zoho.fields');
        $v = config('zoho.values');
        $put = function (array &$out, string $key, $value) use ($f) {
            if (! empty($f[$key]) && $value !== null && $value !== '') $out[$f[$key]] = $value;
        };

        if ($entity === 'test') {
            $out = ['First Name' => 'TEST', 'Last Name' => 'TBH One connection test - delete me', 'Email' => 'zoho-test+'.$id.'@tbhone.com.ng', 'Phone' => '+2340000000000'];
            $put($out, 'state', 'FCT');
            $put($out, 'lga', 'Abuja Municipal');
            $put($out, 'language', $v['language']['en']);
            $put($out, 'first_action', $v['first_action']['bring']);
            $put($out, 'member_id', 'TEST-'.$id);
            $put($out, 'lead_source', $v['lead_source']);
            return [$out, null];
        }
        if ($entity !== 'member') return [[], 'unknown entity'];

        $u = User::with('state', 'lga')->find($id);
        if (! $u) return [[], 'member no longer exists'];
        $consent = Consent::where('user_id', $u->id)->where('purpose', 'membership')->where('granted', true)->first();
        if (! $consent) return [[], 'no membership consent'];
        if (strcmp((string) $consent->policy_version, (string) config('zoho.min_privacy_version')) < 0) {
            return [[], 'consent version '.$consent->policy_version.' predates the Zoho notice ('.config('zoho.min_privacy_version').'); needs legal sign-off for a backfill'];
        }

        [$first, $last] = self::names($u->first_name, $u->last_name);
        $out = ['First Name' => $first, 'Last Name' => $last, 'Email' => $u->email];
        if ($u->phone) $out['Phone'] = $u->phone;
        if (AuthController::livesAbroad($u->country)) {
            // Abroad: the chosen state/LGA describe the FAMILY's area, never "State of Residence".
            $put($out, 'country', $u->country);
            $put($out, 'family_state', $u->state?->name);
            $put($out, 'family_lga', $u->lga?->name);
        } else {
            $put($out, 'state', $u->state?->name);
            $put($out, 'lga', $u->lga?->name);
        }
        $put($out, 'ward', $u->ward);
        $put($out, 'language', $v['language'][$u->language] ?? null);
        $put($out, 'first_action', $u->first_action ? ($v['first_action'][$u->first_action] ?? null) : null);
        $put($out, 'member_id', self::memberRef($u->id));
        $put($out, 'consent_at', $consent->granted_at?->setTimezone('Africa/Lagos')->format('Y-m-d H:i'));
        $put($out, 'privacy_version', $consent->policy_version);
        $put($out, 'lead_source', $v['lead_source']);
        return [$out, null];
    }

    /**
     * Every mapped value must be human-readable text, never a database id: a value that is only digits (or equals an id
     * we hold) is refused. Exempt: Phone, the Member ID, dates/versions, and Ward (free text a member may type as "4").
     * Returns the problems found ([] = fine).
     */
    public static function readabilityProblems(array $fields, array $ids = []): array
    {
        $f = config('zoho.fields');
        $exempt = array_filter([$f['member_id'] ?? null, $f['consent_at'] ?? null, $f['privacy_version'] ?? null, $f['ward'] ?? null]);
        $problems = [];
        foreach ($fields as $name => $value) {
            if ($name === 'Phone' || in_array($name, $exempt, true)) continue;
            $v = trim((string) $value);
            if ($v === '') { $problems[] = "$name is empty"; continue; }
            if (preg_match('/^\d+$/', $v)) $problems[] = "$name is a number ($v), not a name";
            elseif (in_array($v, array_map('strval', $ids), true)) $problems[] = "$name equals a database id";
        }
        return $problems;
    }

    public static function memberRef(int $id): string
    {
        return 'TBH-'.str_pad((string) $id, 7, '0', STR_PAD_LEFT);
    }

    /** Zoho requires Last Name: a one-name person gets that name in both fields. */
    public static function names(?string $first, ?string $last): array
    {
        $first = trim((string) $first);
        $last = trim((string) $last);
        if ($last === '') $last = $first !== '' ? $first : 'Unknown';
        if ($first === '') $first = $last;
        return [mb_substr($first, 0, 40), mb_substr($last, 0, 80)];
    }
}
