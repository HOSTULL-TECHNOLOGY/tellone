<?php

namespace App\Http\Controllers\Api;

use App\Models\AuditLog;
use App\Services\Mailer;
use App\Services\Paystack;
use App\Support\ContributionRules;
use App\Support\Installed;
use App\Support\Phone;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Throwable;

/**
 * Online project contributions through Paystack (MB-9).
 *  - start: a NAMED contributor (GR-4) agrees to share their details with Paystack, and is sent to Paystack's page.
 *  - Paystack confirms the payment by webhook (signed) and when the contributor returns (status check).
 *  - Each paid checkout becomes one row in the contributions ledger with the same hold rules as money recorded by the
 *    finance team: foreign money and large totals are HELD until a finance user clears them. "Recorded by" is the
 *    system (0), so any finance user may decide, and nobody approves money they recorded themselves.
 */
class PaymentsController
{
    private static function notOpen(): JsonResponse
    {
        return response()->json(['code' => 'payments_not_open', 'message' => 'Online contributions are not open yet.'], 503);
    }

    public function start(Request $request, string $slug): JsonResponse
    {
        if (! Paystack::enabled() || ! Installed::has('online_payments')) return self::notOpen();
        $project = DB::table('projects')->where('slug', $slug)->first();
        if (! $project || $project->status === 'draft') return response()->json(['message' => 'Not found.'], 404);
        if ($project->status !== 'published') return response()->json(['message' => 'This project is not taking contributions.', 'errors' => ['project' => ['This project is not taking contributions.']]], 422);

        $d = $request->validate([
            'amount_naira' => ['required', 'integer', 'min:'.config('projects.online_min_naira'), 'max:'.config('projects.online_max_naira')],
            'contributor_name' => ['required', 'string', 'min:3', 'max:150', 'regex:/\S+\s+\S+/'],
            'contributor_email' => ['required', 'email:rfc', 'max:191'],
            'contributor_phone' => ['required', 'string', 'max:25'],
            'country' => ['required', 'string', 'size:2', 'alpha'],
            'own_money' => ['accepted'],
            'consent_paystack' => ['accepted'],
        ], [
            'contributor_name.regex' => 'Give your full name (first and last name): every contribution is recorded against a named person.',
            'own_money.accepted' => 'Please confirm that this is your own money.',
            'consent_paystack.accepted' => 'Your details must be shared with Paystack to take the payment.',
        ]);
        $phone = Phone::normalise($d['contributor_phone']);
        if (! $phone) return response()->json(['message' => 'Enter a valid phone number.', 'errors' => ['contributor_phone' => ['Enter a valid phone number.']]], 422);

        $reference = 'TBHP-'.Str::upper(Str::random(12));
        $user = auth('sanctum')->user();
        $id = DB::table('online_payments')->insertGetId([
            'reference' => $reference, 'project_id' => $project->id, 'user_id' => $user?->id,
            'contributor_name' => trim($d['contributor_name']), 'contributor_email' => strtolower(trim($d['contributor_email'])), 'contributor_phone' => $phone,
            'declared_country' => strtoupper($d['country']), 'amount_naira' => $d['amount_naira'], 'status' => 'started',
            'consent_at' => now(), 'privacy_version' => config('tbh.privacy_version'), 'created_at' => now(), 'updated_at' => now(),
        ]);
        try {
            $url = Paystack::initialize($reference, strtolower(trim($d['contributor_email'])), (int) $d['amount_naira'],
                rtrim((string) config('tbh.frontend_url'), '/').'/projects/paid?reference='.$reference,
                ['project' => $project->slug, 'custom_fields' => [['display_name' => 'Project', 'variable_name' => 'project', 'value' => $project->title]]]);
        } catch (Throwable $e) {
            DB::table('online_payments')->where('id', $id)->update(['status' => 'failed', 'gateway_response' => 'not started', 'updated_at' => now()]);
            Log::error('Paystack checkout not started for '.$reference.': '.$e->getMessage());
            return response()->json(['message' => 'The payment page could not be opened. Please try again in a few minutes.'], 502);
        }
        AuditLog::record('payment.started', $user?->id, 'online_payment', $id, ['amount' => $d['amount_naira'], 'project' => $project->id]);
        return response()->json(['reference' => $reference, 'authorization_url' => $url, 'mode' => Paystack::mode()], 201);
    }

    /** The contributor's "thank you" page asks here. Checks with Paystack if the payment is not settled yet. */
    public function status(string $reference): JsonResponse
    {
        if (! Installed::has('online_payments')) return response()->json(['message' => 'Not found.'], 404);
        $p = DB::table('online_payments')->where('reference', $reference)->first();
        if (! $p) return response()->json(['message' => 'Not found.'], 404);
        if ($p->status === 'started' && Paystack::enabled()) {
            try {
                self::settle($reference, null);
            } catch (Throwable $e) {
                Log::warning('Paystack check failed for '.$reference.': '.$e->getMessage());
            }
            $p = DB::table('online_payments')->where('reference', $reference)->first();
        }
        $c = $p->contribution_id ? DB::table('contributions')->find($p->contribution_id) : null;
        $project = DB::table('projects')->where('id', $p->project_id)->first(['slug', 'title']);
        return response()->json([
            'reference' => $p->reference,
            'status' => $p->status === 'paid' ? ($c?->status === 'held' ? 'held' : 'received') : ($p->status === 'failed' ? 'failed' : 'pending'),
            'amount_naira' => (int) ($p->paid_naira ?? $p->amount_naira),
            'project' => ['slug' => $project?->slug, 'title' => $project?->title],
            'contribution_reference' => $c?->reference,
            'hold_reason' => $c?->hold_reason,
            'paid_at' => $p->paid_at ? CarbonImmutable::parse($p->paid_at, 'UTC')->toIso8601ZuluString() : null,
            'first_name' => explode(' ', $p->contributor_name)[0],
        ]);
    }

    /** Paystack → TBH One: signed with the secret key. Always answers 200 for genuine calls, so Paystack stops retrying. */
    public function webhook(Request $request): JsonResponse
    {
        if (! Paystack::validSignature($request->getContent(), $request->header('x-paystack-signature'))) return response()->json(['message' => 'Invalid signature.'], 401);
        $event = (string) $request->input('event');
        $ref = (string) $request->input('data.reference');
        if ($ref !== '' && str_starts_with($ref, 'TBHP-') && in_array($event, ['charge.success', 'charge.failed'], true)) {
            try {
                self::settle($ref, (array) $request->input('data'));
            } catch (Throwable $e) {
                Log::error('Paystack webhook for '.$ref.' not applied: '.$e->getMessage());
                return response()->json(['message' => 'Try again.'], 500); // Paystack retries
            }
        }
        return response()->json(['received' => true]);
    }

    /**
     * Applies Paystack's view of a payment, once. $tx is the transaction from a signed webhook; otherwise it is fetched.
     * A successful payment adds exactly one ledger row (the provider reference is unique).
     */
    public static function settle(string $reference, ?array $tx): void
    {
        $tx ??= Paystack::verify($reference);
        if ($tx === null) return; // Paystack has no record yet: the contributor has not paid
        $mailTo = null;
        DB::transaction(function () use ($reference, $tx, &$mailTo) {
            $p = DB::table('online_payments')->where('reference', $reference)->lockForUpdate()->first();
            if (! $p || $p->status === 'paid') return;
            $state = (string) ($tx['status'] ?? '');
            if ($state === 'failed') {
                DB::table('online_payments')->where('id', $p->id)->update(['status' => 'failed', 'gateway_response' => Str::limit((string) ($tx['gateway_response'] ?? 'failed'), 110, ''), 'updated_at' => now()]);
                return;
            }
            if ($state !== 'success' || ($tx['currency'] ?? 'NGN') !== 'NGN') return; // abandoned / pending: wait

            $paid = intdiv((int) ($tx['amount'] ?? 0), 100);
            $cardCountry = strtoupper((string) ($tx['authorization']['country_code'] ?? '')) ?: null;
            $country = $p->declared_country !== 'NG' ? $p->declared_country : ($cardCountry && $cardCountry !== 'NG' ? $cardCountry : 'NG');
            $paidAt = isset($tx['paid_at']) ? CarbonImmutable::parse($tx['paid_at']) : CarbonImmutable::now();
            $receivedOn = $paidAt->setTimezone('Africa/Lagos')->toDateString();
            $hold = $paid !== (int) $p->amount_naira ? 'payment_check' : ContributionRules::holdReason($p->contributor_email, $p->contributor_phone, $country, $paid, $receivedOn);
            $channel = (string) ($tx['channel'] ?? '');
            $method = match ($channel) { 'bank', 'bank_transfer', 'dedicated_nuban' => 'transfer', 'ussd' => 'ussd', default => 'card' };

            $cid = DB::table('contributions')->insertGetId([
                'reference' => 'TBH-C-'.Str::upper(Str::random(8)), 'project_id' => $p->project_id,
                'contributor_name' => $p->contributor_name, 'contributor_email' => $p->contributor_email, 'contributor_phone' => $p->contributor_phone,
                'amount_naira' => $paid, 'method' => $method, 'source_country' => $country, 'received_on' => $receivedOn,
                'provider_ref' => $reference, 'notes' => 'Paid online through Paystack'.($channel ? " ({$channel})" : '').'.',
                'status' => $hold ? 'held' : 'received', 'hold_reason' => $hold, 'recorded_by_id' => 0, 'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('online_payments')->where('id', $p->id)->update([
                'status' => 'paid', 'channel' => Str::limit($channel, 30, ''), 'card_country' => $cardCountry ? substr($cardCountry, 0, 2) : null,
                'paid_naira' => $paid, 'fees_kobo' => isset($tx['fees']) ? (int) $tx['fees'] : null,
                'gateway_response' => Str::limit((string) ($tx['gateway_response'] ?? ''), 110, ''), 'paid_at' => $paidAt->utc(),
                'contribution_id' => $cid, 'updated_at' => now(),
            ]);
            AuditLog::record('contribution.paid_online', $p->user_id, 'contribution', $cid, ['amount' => $paid, 'held' => $hold]);
            $mailTo = [$p, $cid];
        });
        if ($mailTo) {
            [$p, $cid] = $mailTo;
            Mailer::sendContributionReceipt($p->contributor_email, explode(' ', $p->contributor_name)[0], DB::table('contributions')->find($cid), (string) DB::table('projects')->where('id', $p->project_id)->value('title'));
        }
    }
}
