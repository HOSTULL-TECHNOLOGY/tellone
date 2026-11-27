<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class FinanceTest extends TestCase
{
    private function recordForeign(string $token, int $project): int
    {
        return $this->as($token)->postJson('/v1/finance/contributions', [
            'project_id' => $project, 'contributor_name' => 'Named Contributor', 'contributor_email' => 'giver@example.test',
            'amount_naira' => 50000, 'method' => 'transfer', 'source_country' => 'GB', 'received_on' => now()->toDateString(),
        ])->assertCreated()->assertJsonPath('contribution.status', 'held')->assertJsonPath('contribution.hold_reason', 'foreign_source')->json('contribution.id');
    }

    public function test_every_contribution_needs_a_named_contributor(): void
    {
        $t = $this->tokenFor($this->makeUser(null, ['finance']));
        $this->as($t)->postJson('/v1/finance/contributions', ['project_id' => $this->project(), 'contributor_name' => '', 'contributor_email' => 'a@example.test',
            'amount_naira' => 1000, 'method' => 'cash', 'source_country' => 'NG', 'received_on' => now()->toDateString()])->assertStatus(422)->assertJsonValidationErrors('contributor_name');
    }

    public function test_the_person_who_recorded_a_held_contribution_cannot_clear_it(): void
    {
        $recorder = $this->tokenFor($this->makeUser(null, ['finance']));
        $id = $this->recordForeign($recorder, $this->project());
        $this->assertMessage($this->as($recorder)->postJson("/v1/finance/contributions/$id/decide", ['decision' => 'clear', 'note' => 'looks fine']), 422, 'Two-person rule');
        $this->assertDatabaseHas('contributions', ['id' => $id, 'status' => 'held']);
    }

    public function test_a_second_finance_user_clears_it_once_only(): void
    {
        $id = $this->recordForeign($this->tokenFor($this->makeUser(null, ['finance'])), $this->project());
        $second = $this->tokenFor($this->makeUser(null, ['finance']));
        $third = $this->tokenFor($this->makeUser(null, ['finance']));

        $this->as($second)->postJson("/v1/finance/contributions/$id/decide", ['decision' => 'clear', 'note' => 'source checked'])->assertOk()->assertJsonPath('contribution.status', 'cleared');
        // A later (or simultaneous) decision cannot overwrite the first one.
        $this->as($third)->postJson("/v1/finance/contributions/$id/decide", ['decision' => 'reject', 'note' => 'too late'])->assertStatus(422);
        $this->assertSame('cleared', DB::table('contributions')->where('id', $id)->value('status'));
    }
}
