<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Minimal Paystack client: start a checkout, check a payment, and verify webhook signatures. The secret key is read
 * from config only and never logged or returned.
 */
class Paystack
{
    public static function enabled(): bool
    {
        return (bool) config('services.paystack.secret');
    }

    /** "test" for sk_test_… keys (no real money), "live" otherwise. */
    public static function mode(): ?string
    {
        $k = (string) config('services.paystack.secret');
        return $k === '' ? null : (str_starts_with($k, 'sk_test_') ? 'test' : 'live');
    }

    private static function http()
    {
        return Http::withToken((string) config('services.paystack.secret'))->acceptJson()->timeout(20)->baseUrl(rtrim((string) config('services.paystack.base_url'), '/'));
    }

    /** Starts a checkout; returns Paystack's authorization_url to send the contributor to. */
    public static function initialize(string $reference, string $email, int $amountNaira, string $callbackUrl, array $metadata): string
    {
        $r = self::http()->post('/transaction/initialize', [
            'reference' => $reference, 'email' => $email, 'amount' => $amountNaira * 100, 'currency' => 'NGN',
            'callback_url' => $callbackUrl, 'metadata' => $metadata,
        ]);
        if (! $r->successful() || ! $r->json('status') || ! $r->json('data.authorization_url')) {
            throw new RuntimeException('Paystack did not start the payment ('.$r->status().': '.substr((string) $r->json('message'), 0, 120).')');
        }
        return (string) $r->json('data.authorization_url');
    }

    /** The transaction as Paystack sees it (data object), or null if Paystack does not know the reference. */
    public static function verify(string $reference): ?array
    {
        $r = self::http()->get('/transaction/verify/'.rawurlencode($reference));
        if ($r->status() === 404 || ($r->successful() && ! $r->json('status'))) return null;
        if (! $r->successful()) throw new RuntimeException('Paystack could not be reached ('.$r->status().')');
        return (array) $r->json('data');
    }

    /** Webhook check: Paystack signs the raw body with HMAC-SHA512 using the secret key. */
    public static function validSignature(string $rawBody, ?string $signature): bool
    {
        $key = (string) config('services.paystack.secret');
        return $key !== '' && $signature !== null && hash_equals(hash_hmac('sha512', $rawBody, $key), strtolower(trim($signature)));
    }
}
