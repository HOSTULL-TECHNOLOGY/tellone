<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class PayoutsTest extends TestCase
{
    private function fund(int $projectId, int $naira, string $status = 'received'): void
    {
        DB::table('contributions')->insert([
            'reference' => 'TBH-C-'.strtoupper(substr(md5(uniqid('', true)), 0, 8)), 'project_id' => $projectId, 'contributor_name' => 'Named Person',
            'contributor_email' => uniqid().'@example.test', 'amount_naira' => $naira, 'method' => 'transfer', 'source_country' => 'NG',
            'received_on' => now()->toDateString(), 'status' => $status, 'recorded_by_id' => 1, 'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    private function request(string $token, int $projectId, int $naira, array $over = [])
    {
        return $this->as($token)->postJson('/v1/finance/payouts', $over + [
            'project_id' => $projectId, 'payee_name' => 'Kano Borehole Services Ltd', 'payee_type' => 'supplier', 'payee_account' => 'Zenith Bank 1012345678',
            'invoice_ref' => 'INV-0042', 'purpose' => 'Drilling and pump for the community borehole', 'amount_naira' => $naira,
        ]);
    }

    public function test_requested_by_one_approved_and_released_by_others_then_counted_as_spent(): void
    {
        $p = $this->project();
        $this->fund($p, 100000);
        [$a, $b, $c] = [$this->tokenFor($this->makeUser(null, ['finance'])), $this->tokenFor($this->makeUser(null, ['finance'])), $this->tokenFor($this->makeUser(null, ['finance']))];

        $id = $this->request($a, $p, 60000)->assertCreated()->assertJsonPath('payout.status', 'requested')->json('payout.id');
        // The requester can neither approve nor release
        $this->as($a)->postJson("/v1/finance/payouts/{$id}/decide", ['decision' => 'approve', 'note' => 'looks fine'])->assertStatus(422)->assertJsonValidationErrors('decision');
        $this->as($b)->postJson("/v1/finance/payouts/{$id}/release", ['release_ref' => 'FT123'])->assertStatus(422); // not approved yet
        $this->as($b)->postJson("/v1/finance/payouts/{$id}/decide", ['decision' => 'approve', 'note' => 'Invoice checked'])->assertOk()->assertJsonPath('payout.status', 'approved');
        $this->as($a)->postJson("/v1/finance/payouts/{$id}/release", ['release_ref' => 'FT123'])->assertStatus(422)->assertJsonValidationErrors('release_ref');

        $slug = DB::table('projects')->where('id', $p)->value('slug');
        $this->getJson("/v1/projects/{$slug}")->assertJsonPath('project.spent_naira', 0); // approved is not spent yet
        $this->as($c)->postJson("/v1/finance/payouts/{$id}/release", ['release_ref' => 'FT2026120100042'])->assertOk()->assertJsonPath('payout.status', 'released');

        $r = $this->getJson("/v1/projects/{$slug}")->assertJsonPath('project.spent_naira', 60000)
            ->assertJsonPath('project.spending.0.purpose', 'Drilling and pump for the community borehole')->assertJsonPath('project.spending.0.payee_type', 'supplier');
        $this->assertStringNotContainsString('Kano Borehole Services', $r->getContent(), 'payee names are not published');
        $this->assertStringNotContainsString('1012345678', $r->getContent(), 'bank details are not published');
        $this->getJson('/v1/transparency/summary')->assertJsonPath('spend_naira', 60000);
        $this->as($b)->getJson('/v1/finance/report')->assertJsonPath('spend_naira', 60000);
        $this->assertSame(3, DB::table('audit_logs')->where('subject_type', 'payout')->where('subject_id', $id)->count());
    }

    public function test_held_or_already_committed_money_cannot_be_paid_out(): void
    {
        $p = $this->project();
        $this->fund($p, 50000);
        $this->fund($p, 2000000, 'held');
        $a = $this->tokenFor($this->makeUser(null, ['finance']));
        $this->request($a, $p, 60000)->assertStatus(422)->assertJsonValidationErrors('amount_naira');
        $this->request($a, $p, 30000)->assertCreated();
        $this->request($a, $p, 30000)->assertStatus(422)->assertJsonValidationErrors('amount_naira'); // only 20,000 left
        $this->request($a, $p, 20000)->assertCreated();
    }

    public function test_rejected_and_cancelled_payouts_free_the_money_and_only_finance_can_see_payouts(): void
    {
        $p = $this->project();
        $this->fund($p, 10000);
        $a = $this->tokenFor($this->makeUser(null, ['finance']));
        $b = $this->tokenFor($this->makeUser(null, ['finance']));
        $one = $this->request($a, $p, 10000)->json('payout.id');
        $this->as($b)->postJson("/v1/finance/payouts/{$one}/decide", ['decision' => 'reject', 'note' => 'No invoice attached'])->assertOk()->assertJsonPath('payout.status', 'rejected');
        $two = $this->request($a, $p, 10000)->assertCreated()->json('payout.id');
        $this->as($b)->postJson("/v1/finance/payouts/{$two}/cancel")->assertStatus(422); // only the requester
        $this->as($a)->postJson("/v1/finance/payouts/{$two}/cancel")->assertOk()->assertJsonPath('payout.status', 'cancelled');
        $this->request($a, $p, 10000)->assertCreated();

        $this->as($this->tokenFor($this->makeUser(null, ['national'])))->getJson('/v1/finance/payouts')->assertForbidden();
        $this->as($this->tokenFor($this->makeUser(), false))->getJson('/v1/finance/payouts')->assertForbidden();
    }
}
