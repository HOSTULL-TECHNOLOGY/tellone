<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class TellOneTest extends TestCase
{
    public function test_a_member_logs_conversations_and_sees_their_totals(): void
    {
        $t = $this->tokenFor($this->makeUser(), false);
        $this->as($t)->getJson('/v1/me/tell-one')->assertOk()->assertJsonPath('summary.total', 0)->assertJsonCount(11, 'relationships')->assertJsonCount(4, 'channels');
        $this->as($t)->postJson('/v1/me/tell-one', ['relationship' => 'parent', 'channel' => 'phone', 'conversations' => 2])
            ->assertCreated()->assertJsonPath('entry.relationship_label', 'Parent')->assertJsonPath('summary.total', 2)->assertJsonPath('summary.this_week', 2);
        $this->as($t)->postJson('/v1/me/tell-one', ['relationship' => 'cousin', 'channel' => 'whatsapp-call', 'conversations' => 1, 'talked_on' => now('Africa/Lagos')->subDays(3)->toDateString()])->assertCreated();
        $r = $this->as($t)->getJson('/v1/me/tell-one')->assertOk()->assertJsonCount(2, 'entries')->assertJsonPath('summary.total', 3);
        $this->assertSame(['id', 'relationship', 'relationship_label', 'channel', 'channel_label', 'conversations', 'talked_on'], array_keys($r->json('entries.0')));
    }

    public function test_only_listed_choices_and_sensible_numbers_are_accepted(): void
    {
        $t = $this->tokenFor($this->makeUser(), false);
        $this->as($t)->postJson('/v1/me/tell-one', ['relationship' => 'my uncle Musa', 'channel' => 'phone', 'conversations' => 1])->assertStatus(422)->assertJsonValidationErrors('relationship');
        $this->as($t)->postJson('/v1/me/tell-one', ['relationship' => 'parent', 'channel' => 'phone', 'conversations' => 51])->assertStatus(422)->assertJsonValidationErrors('conversations');
        $this->as($t)->postJson('/v1/me/tell-one', ['relationship' => 'parent', 'channel' => 'phone', 'conversations' => 1, 'talked_on' => now()->addDays(2)->toDateString()])->assertStatus(422)->assertJsonValidationErrors('talked_on');
        $this->as($t)->postJson('/v1/me/tell-one', ['relationship' => 'parent', 'channel' => 'phone', 'conversations' => 1, 'talked_on' => now()->subDays(40)->toDateString()])->assertStatus(422)->assertJsonValidationErrors('talked_on');
        // At most 100 a day
        $this->as($t)->postJson('/v1/me/tell-one', ['relationship' => 'friend', 'channel' => 'chat', 'conversations' => 50])->assertCreated();
        $this->as($t)->postJson('/v1/me/tell-one', ['relationship' => 'friend', 'channel' => 'chat', 'conversations' => 50])->assertCreated();
        $this->as($t)->postJson('/v1/me/tell-one', ['relationship' => 'friend', 'channel' => 'chat', 'conversations' => 1])->assertStatus(422)->assertJsonValidationErrors('conversations');
    }

    public function test_signing_in_is_required(): void
    {
        $this->postJson('/v1/me/tell-one', ['relationship' => 'parent', 'channel' => 'phone', 'conversations' => 1])->assertUnauthorized();
        $this->getJson('/v1/me/tell-one')->assertUnauthorized();
    }

    public function test_members_see_and_remove_only_their_own_entries_and_the_log_leaves_with_the_account(): void
    {
        $a = $this->makeUser(null, [], 'secret123');
        $ta = $this->tokenFor($a, false);
        $tb = $this->tokenFor($this->makeUser(), false);
        $id = $this->as($ta)->postJson('/v1/me/tell-one', ['relationship' => 'parent', 'channel' => 'phone', 'conversations' => 1])->json('entry.id');
        $this->as($tb)->getJson('/v1/me/tell-one')->assertJsonCount(0, 'entries');
        $this->as($tb)->deleteJson("/v1/me/tell-one/{$id}")->assertNotFound();

        $this->as($ta)->getJson('/v1/me/export')->assertOk()->assertJsonPath('tell_one_log.0.relationship', 'parent');
        $this->as($ta)->deleteJson("/v1/me/tell-one/{$id}")->assertOk()->assertJsonPath('summary.total', 0);

        $this->as($ta)->postJson('/v1/me/tell-one', ['relationship' => 'sibling', 'channel' => 'in-person', 'conversations' => 1])->assertCreated();
        $this->as($ta)->deleteJson('/v1/me', ['confirm' => 'DELETE', 'password' => 'secret123'])->assertOk();
        $this->assertSame(0, DB::table('tell_one_logs')->where('user_id', $a->id)->count());
    }
}
