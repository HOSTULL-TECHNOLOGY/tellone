<?php

namespace App\Services\Sms;

use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Africa's Talking SMS (checked against their documentation, November 2026):
 *  - production: POST https://api.africastalking.com/version1/messaging/bulk, JSON {username, message, senderId?, phoneNumbers[]}
 *  - sandbox:    the /bulk endpoint is marked "coming soon" for the sandbox, so sandbox uses the long-standing
 *                POST https://api.sandbox.africastalking.com/version1/messaging (form fields username, to, message, from)
 *  - auth: header "apiKey: <key>"; username "sandbox" in the sandbox, your app username in production
 *  - answer: SMSMessageData.Recipients[0] with statusCode (100 Processed, 101 Sent, 102 Queued = accepted) and messageId
 * Sandbox messages appear only in Africa's Talking's online simulator, never on real phones.
 */
class AfricasTalkingSender implements SmsSender
{
    public const ACCEPTED = [100, 101, 102];

    public static function configured(): bool
    {
        $c = config('services.africastalking');
        return filled($c['username']) && filled($c['api_key']) && in_array($c['environment'], ['sandbox', 'production'], true);
    }

    /** @return array{status: string, status_code: int, message_id: ?string, cost: ?string} */
    public function sendDetailed(string $e164, string $text): array
    {
        $c = config('services.africastalking');
        if (! self::configured()) throw new RuntimeException("Africa's Talking is not configured (AT_USERNAME, AT_API_KEY, AT_ENVIRONMENT).");
        $sandbox = $c['environment'] === 'sandbox';
        $http = Http::timeout(15)->acceptJson()->withHeaders(['apiKey' => $c['api_key']]);
        $base = rtrim($c['base_url'] ?: ($sandbox ? 'https://api.sandbox.africastalking.com' : 'https://api.africastalking.com'), '/');
        $res = $sandbox
            ? $http->asForm()->post($base.'/version1/messaging', array_filter([
                'username' => $c['username'], 'to' => $e164, 'message' => $text, 'from' => $c['sender_id'] ?: null,
            ]))
            : $http->asJson()->post($base.'/version1/messaging/bulk', array_filter([
                'username' => $c['username'], 'message' => $text, 'senderId' => $c['sender_id'] ?: null, 'phoneNumbers' => [$e164],
            ]));
        if (! $res->successful()) {
            throw new RuntimeException("Africa's Talking HTTP ".$res->status().': '.substr(trim(strip_tags($res->body())), 0, 160));
        }
        $r = $res->json('SMSMessageData.Recipients.0');
        if (! is_array($r)) {
            throw new RuntimeException("Africa's Talking: no recipient in answer: ".substr((string) $res->json('SMSMessageData.Message'), 0, 160));
        }
        $out = ['status' => (string) ($r['status'] ?? '?'), 'status_code' => (int) ($r['statusCode'] ?? 0), 'message_id' => $r['messageId'] ?? null, 'cost' => $r['cost'] ?? null];
        if (! in_array($out['status_code'], self::ACCEPTED, true)) {
            throw new RuntimeException("Africa's Talking refused the message: {$out['status']} (code {$out['status_code']})");
        }
        return $out;
    }

    public function send(string $e164, string $text): ?string
    {
        return $this->sendDetailed($e164, $text)['message_id'];
    }
}
