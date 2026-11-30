<?php

namespace Tests\Feature;

use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class PaystackTest extends TestCase
{
    private const KEY = 'sk_test_unit_only';

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.paystack.secret' => self::KEY, 'tbh.frontend_url' => 'https://tbhone.example']);
        Http::fake(['api.paystack.co/transaction/initialize' => Http::response(['status' => true, 'data' => ['authorization_url' => 'https://checkout.paystack.com/abc']])]);
    }

    private function slug(): string
    {
        $id = $this->project();
        return DB::table('projects')->where('id', $id)->value('slug');
    }

    private function form(array $over = []): array
    {
        return $over + ['amount_naira' => 5000, 'contributor_name' => 'Amina Bello', 'contributor_email' => 'amina@example.test', 'contributor_phone' => '08031234567', 'country' => 'NG', 'own_money' => true, 'consent_paystack' => true];
    }

    private function start(array $over = []): string
    {
        return $this->postJson('/v1/projects/'.$this->slug().'/pay', $this->form($over))->assertCreated()->json('reference');
    }

    /** A signed Paystack webhook. */
    private function webhook(array $data, string $event = 'charge.success', string $key = self::KEY)
    {
        $body = json_encode(['event' => $event, 'data' => $data]);
        return $this->call('POST', '/v1/paystack/webhook', [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json', 'HTTP_X_PAYSTACK_SIGNATURE' => hash_hmac('sha512', $body, $key)], $body);
    }

    private function tx(string $ref, int $naira = 5000, array $over = []): array
    {
        return $over + ['reference' => $ref, 'status' => 'success', 'amount' => $naira * 100, 'currency' => 'NGN', 'channel' => 'card', 'fees' => 8500, 'gateway_response' => 'Successful', 'paid_at' => now()->toIso8601String(), 'authorization' => ['country_code' => 'NG']];
    }

    public function test_without_a_key_payments_stay_closed_and_the_site_is_told(): void
    {
        config(['services.paystack.secret' => null]);
        $this->getJson('/v1/config')->assertJsonPath('online_payments.enabled', false);
        $this->postJson('/v1/projects/'.$this->slug().'/pay', $this->form())->assertStatus(503)->assertJsonPath('code', 'payments_not_open');
    }

    public function test_a_named_contributor_is_sent_to_paystack_with_the_exact_amount(): void
    {
        $this->getJson('/v1/config')->assertJsonPath('online_payments.enabled', true)->assertJsonPath('online_payments.mode', 'test');
        $slug = $this->slug();
        $this->postJson("/v1/projects/{$slug}/pay", $this->form(['contributor_name' => 'Amina']))->assertStatus(422)->assertJsonValidationErrors('contributor_name');
        $this->postJson("/v1/projects/{$slug}/pay", $this->form(['consent_paystack' => false]))->assertStatus(422)->assertJsonValidationErrors('consent_paystack');
        $this->postJson("/v1/projects/{$slug}/pay", $this->form(['amount_naira' => 100]))->assertStatus(422)->assertJsonValidationErrors('amount_naira');
        $r = $this->postJson("/v1/projects/{$slug}/pay", $this->form())->assertCreated()->assertJsonPath('authorization_url', 'https://checkout.paystack.com/abc');
        $ref = $r->json('reference');
        Http::assertSent(fn (HttpRequest $q) => str_ends_with($q->url(), '/transaction/initialize') && $q['amount'] === 500000 && $q['reference'] === $ref && $q['currency'] === 'NGN'
            && $q['callback_url'] === "https://tbhone.example/projects/paid?reference={$ref}" && $q->hasHeader('Authorization', 'Bearer '.self::KEY));
        $this->assertNotNull(DB::table('online_payments')->where('reference', $ref)->value('consent_at'));
        $this->assertSame(0, DB::table('contributions')->count(), 'nothing enters the ledger before Paystack confirms');
    }

    public function test_a_confirmed_payment_enters_the_ledger_once_and_sends_a_receipt(): void
    {
        $ref = $this->start();
        $this->webhook($this->tx($ref), 'charge.success', 'wrong_key')->assertStatus(401);
        $this->assertSame(0, DB::table('contributions')->count());

        $this->webhook($this->tx($ref))->assertOk();
        $this->webhook($this->tx($ref))->assertOk(); // Paystack retries: still one row
        $this->assertSame(1, DB::table('contributions')->count());
        $c = DB::table('contributions')->first();
        $this->assertSame('received', $c->status);
        $this->assertSame(5000, (int) $c->amount_naira);
        $this->assertSame($ref, $c->provider_ref);
        $this->assertSame(0, (int) $c->recorded_by_id);
        $this->assertSame('Amina Bello', $c->contributor_name);
        $this->getJson("/v1/payments/{$ref}")->assertOk()->assertJsonPath('status', 'received')->assertJsonPath('amount_naira', 5000)->assertJsonMissingPath('contributor_email');
        $this->getJson('/v1/projects/'.DB::table('projects')->value('slug'))->assertJsonPath('project.raised_naira', 5000);
        $this->assertCount(1, array_filter($this->sentMail(), fn ($m) => str_contains($m->getOriginalMessage()->getSubject(), 'contribution receipt')));
    }

    public function test_foreign_and_large_money_is_held_until_finance_clears_it(): void
    {
        // A card issued abroad, although the contributor said Nigeria
        $a = $this->start();
        $this->webhook($this->tx($a, 5000, ['authorization' => ['country_code' => 'GH']]))->assertOk();
        $this->assertSame(['held', 'foreign_source', 'GH'], (array) array_values((array) DB::table('contributions')->where('provider_ref', $a)->first(['status', 'hold_reason', 'source_country'])));
        // Living abroad (declared)
        $b = $this->start(['country' => 'GB', 'contributor_email' => 'b@example.test', 'contributor_phone' => '08031234568']);
        $this->webhook($this->tx($b))->assertOk();
        $this->assertSame('foreign_source', DB::table('contributions')->where('provider_ref', $b)->value('hold_reason'));
        // Large
        $c = $this->start(['amount_naira' => 1000000, 'contributor_email' => 'c@example.test', 'contributor_phone' => '08031234569']);
        $this->webhook($this->tx($c, 1000000))->assertOk();
        $this->assertSame('id_source_check', DB::table('contributions')->where('provider_ref', $c)->value('hold_reason'));
        $this->getJson("/v1/payments/{$c}")->assertJsonPath('status', 'held');
        // Held money does not count until cleared; any finance user may clear an online payment (nobody recorded it)
        $this->getJson('/v1/projects/'.DB::table('projects')->where('id', DB::table('contributions')->where('provider_ref', $c)->value('project_id'))->value('slug'))->assertJsonPath('project.raised_naira', 0);
        $id = DB::table('contributions')->where('provider_ref', $c)->value('id');
        $this->as($this->tokenFor($this->makeUser(null, ['finance'])))->postJson("/v1/finance/contributions/{$id}/decide", ['decision' => 'clear', 'note' => 'ID and source of funds checked'])
            ->assertOk()->assertJsonPath('contribution.status', 'cleared')->assertJsonPath('contribution.recorded_by', 'Online payment (Paystack)');
    }

    public function test_a_different_amount_or_a_failed_payment_is_never_counted_silently(): void
    {
        $a = $this->start();
        $this->webhook($this->tx($a, 4000))->assertOk();
        $this->assertSame(['held', 'payment_check'], array_values((array) DB::table('contributions')->where('provider_ref', $a)->first(['status', 'hold_reason'])));
        $b = $this->start(['contributor_email' => 'x@example.test', 'contributor_phone' => '08031234570']);
        $this->webhook(['reference' => $b, 'status' => 'failed', 'gateway_response' => 'Declined'], 'charge.failed')->assertOk();
        $this->getJson("/v1/payments/{$b}")->assertJsonPath('status', 'failed');
        $this->assertNull(DB::table('contributions')->where('provider_ref', $b)->first());
    }

    public function test_the_thank_you_page_checks_with_paystack_when_the_webhook_has_not_arrived(): void
    {
        $ref = $this->start();
        Http::fake(["api.paystack.co/transaction/verify/{$ref}" => Http::response(['status' => true, 'data' => $this->tx($ref)])]);
        $this->getJson("/v1/payments/{$ref}")->assertOk()->assertJsonPath('status', 'received');
        $this->assertSame(1, DB::table('contributions')->where('provider_ref', $ref)->count());
    }

    public function test_only_open_projects_take_money(): void
    {
        $slug = $this->slug();
        DB::table('projects')->where('slug', $slug)->update(['status' => 'funded']);
        $this->postJson("/v1/projects/{$slug}/pay", $this->form())->assertStatus(422);
        DB::table('projects')->where('slug', $slug)->update(['status' => 'draft']);
        $this->postJson("/v1/projects/{$slug}/pay", $this->form())->assertNotFound();
    }
}
