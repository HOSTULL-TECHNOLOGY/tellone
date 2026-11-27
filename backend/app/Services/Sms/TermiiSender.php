<?php

namespace App\Services\Sms;

use Illuminate\Support\Facades\Http;
use RuntimeException;

/** Termii Messaging API: POST {base}/api/sms/send. OTPs must use the DND (transactional) route. */
class TermiiSender implements SmsSender
{
    public function send(string $e164, string $text): ?string
    {
        $cfg = config('services.termii');
        if (! $cfg['api_key'] || ! $cfg['sender_id']) {
            throw new RuntimeException('Termii is not configured (TERMII_API_KEY / TERMII_SENDER_ID).');
        }
        $res = Http::timeout(15)->acceptJson()->post(rtrim($cfg['base_url'], '/').'/api/sms/send', [
            'api_key' => $cfg['api_key'],
            'to' => ltrim($e164, '+'),
            'from' => $cfg['sender_id'],
            'sms' => $text,
            'type' => 'plain',
            'channel' => $cfg['channel'],
        ]);
        if (! $res->successful() || $res->json('code') !== 'ok') {
            throw new RuntimeException('Termii rejected the message: HTTP '.$res->status().' '.substr((string) $res->json('message'), 0, 150));
        }
        return (string) ($res->json('message_id_str') ?? $res->json('message_id'));
    }
}
