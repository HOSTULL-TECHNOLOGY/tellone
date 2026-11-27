<?php

namespace App\Services\Crm;

use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * Posts one lead to Zoho's Web-to-Lead endpoint from the server, exactly like the Zoho form does (multipart form
 * data, honeypot empty). Returns ['ok' => bool, 'summary' => ?string, 'error' => ?string]. Never throws.
 * Web-to-Lead answers with a page or a small JSON message, so error detail is limited (see the guide).
 */
class ZohoWebToLead
{
    /** Drop anything that must never reach a CRM (password fields), whatever the configuration says. */
    public static function safeFields(array $fields): array
    {
        $blocked = array_map('strtolower', config('zoho.never_send', []));
        return array_filter($fields, fn ($v, $k) => ! in_array(strtolower((string) $k), $blocked, true) && ! str_contains(strtolower((string) $k), 'password'), ARRAY_FILTER_USE_BOTH);
    }

    public function send(array $fields): array
    {
        $cfg = config('zoho');
        if (! $cfg['xnqsjsdp'] || ! $cfg['xmiwtld']) {
            return ['ok' => false, 'summary' => null, 'error' => 'Zoho form keys are not configured in .env (ZOHO_XNQSJSDP, ZOHO_XMIWTLD)'];
        }
        $payload = array_merge(self::safeFields($fields), [
            'xnQsjsdp' => $cfg['xnqsjsdp'],
            'xmIwtLD' => $cfg['xmiwtld'],
            'actionType' => $cfg['action_type'],
            'returnURL' => $cfg['return_url'],
            'zc_gad' => '',
            'aG9uZXlwb3Q' => '', // Zoho's honeypot: must stay empty
        ]);
        try {
            $multipart = [];
            foreach ($payload as $name => $value) $multipart[] = ['name' => $name, 'contents' => (string) $value];
            $res = Http::timeout($cfg['timeout'])->connectTimeout(4)->asMultipart()->post($cfg['webform_url'], $multipart);
        } catch (Throwable $e) {
            return ['ok' => false, 'summary' => null, 'error' => 'Connection: '.substr($e->getMessage(), 0, 300)];
        }
        $body = (string) $res->body();
        $json = json_decode($body, true);
        $text = trim(preg_replace('/\s+/', ' ', strip_tags($body)));
        $summary = substr('HTTP '.$res->status().' '.(is_array($json) ? json_encode(array_intersect_key($json, array_flip(['actionsubmit', 'actionvalue', 'message', 'success']))) : $text), 0, 480);
        $bad = ! $res->successful()
            || (is_array($json) && (in_array($json['actionsubmit'] ?? null, ['error_msg', 'captcha_error'], true) || ($json['invalidCaptcha'] ?? null) === 'true'))
            || preg_match('/(invalid|cannot be empty|cannot be none|error occurred|not allowed|captcha|mandatory)/i', $text);
        return $bad ? ['ok' => false, 'summary' => $summary, 'error' => 'Zoho did not accept the lead: '.$summary] : ['ok' => true, 'summary' => $summary, 'error' => null];
    }
}
