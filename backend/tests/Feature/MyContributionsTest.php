<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class MyContributionsTest extends TestCase
{
    private function contribution(int $projectId, string $email, int $amount, string $status = 'received'): int
    {
        return DB::table('contributions')->insertGetId([
            'reference' => 'TBH-C-'.strtoupper(substr(md5(uniqid()), 0, 8)), 'project_id' => $projectId, 'contributor_name' => 'A Person', 'contributor_email' => $email,
            'amount_naira' => $amount, 'method' => 'transfer', 'source_country' => 'NG', 'received_on' => now()->toDateString(),
            'status' => $status, 'hold_reason' => $status === 'held' ? 'id_source_check' : null, 'recorded_by_id' => 1, 'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public function test_a_verified_member_sees_their_contributions_with_the_project_progress(): void
    {
        $u = $this->makeUser();
        DB::table('users')->where('id', $u->id)->update(['email_verified_at' => now()]);
        $p = $this->project();
        $this->contribution($p, $u->email, 5000);
        $this->contribution($p, $u->email, 2000000, 'held');
        $this->contribution($p, 'someone.else@example.test', 7000);

        $r = $this->as($this->tokenFor($u->fresh(), false))->getJson('/v1/me/contributions')->assertOk()->assertJsonCount(2, 'contributions')
            ->assertJsonPath('summary.total_naira', 5000)->assertJsonPath('summary.held_naira', 2000000)->assertJsonPath('summary.projects', 1);
        $mine = collect($r->json('contributions'))->firstWhere('status', 'received');
        $this->assertSame(12000, $mine['project']['raised_naira'], 'project progress counts everyone\'s received money');
        $this->as($this->tokenFor($u->fresh(), false))->getJson('/v1/me/export')->assertJsonCount(2, 'contributions');
    }

    public function test_an_unverified_email_does_not_reveal_contributions_recorded_under_it(): void
    {
        $u = $this->makeUser();
        $this->contribution($this->project(), $u->email, 5000);
        $this->as($this->tokenFor($u, false))->getJson('/v1/me/contributions')->assertOk()->assertJsonCount(0, 'contributions')->assertJsonPath('email_verified', false);
    }
}
