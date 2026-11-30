<?php

namespace Tests\Feature;

use App\Models\Lga;
use App\Models\RoleAssignment;
use App\Models\User;
use Tests\TestCase;

class NationalStatsTest extends TestCase
{
    public function test_the_national_map_counts_members_leaders_and_people_abroad_per_state(): void
    {
        $kano = $this->makeState('kano');
        $lagos = $this->makeState('lagos');
        $national = $this->makeUser(null, ['national']);
        foreach (range(1, 3) as $i) $this->makeUser($kano);
        $this->makeUser($lagos);
        // A ward leader in a Kano LGA and a state coordinator for Kano: two leaders in Kano
        $wl = $this->makeUser($kano);
        RoleAssignment::create(['user_id' => $wl->id, 'role' => 'ward-leader', 'status' => 'active', 'starts_at' => now(), 'scope_type' => 'lga', 'scope_id' => Lga::where('state_id', $kano->id)->value('id')]);
        $this->makeUser($kano, ['state-coordinator' => $kano->id]);
        // A suspended street leader does not count
        $sl = $this->makeUser($lagos);
        RoleAssignment::create(['user_id' => $sl->id, 'role' => 'street-leader', 'status' => 'suspended', 'starts_at' => now(), 'scope_type' => 'state', 'scope_id' => $lagos->id]);
        // Someone abroad
        User::where('id', $this->makeUser()->id)->update(['country' => 'Germany']);

        $r = $this->as($this->tokenFor($national))->getJson('/v1/admin/stats/states')->assertOk();
        $byState = collect($r->json('states'))->keyBy('slug');
        $this->assertSame(5, $byState['kano']['members']);
        $this->assertSame(2, $byState['kano']['leaders']);
        $this->assertSame(2, $byState['lagos']['members']);
        $this->assertSame(0, $byState['lagos']['leaders']);
        $this->assertSame(5, $byState['kano']['new_this_week']);
        $this->assertSame([['country' => 'Germany', 'members' => 1]], $r->json('abroad'));
        $this->assertSame(2, $r->json('totals.leaders'));
    }

    public function test_only_the_national_team_sees_exact_figures(): void
    {
        $this->getJson('/v1/admin/stats/states')->assertUnauthorized();
        $this->as($this->tokenFor($this->makeUser(null, ['finance'])))->getJson('/v1/admin/stats/states')->assertForbidden();
    }

    public function test_the_public_map_hides_states_with_fewer_than_10_members(): void
    {
        $kano = $this->makeState('kano');
        $lagos = $this->makeState('lagos');
        foreach (range(1, 12) as $i) $this->makeUser($kano);
        foreach (range(1, 3) as $i) $this->makeUser($lagos);
        $this->getJson('/v1/stats/states')->assertOk()->assertJsonPath('states.kano', 12)->assertJsonPath('states.lagos', null)->assertJsonPath('threshold', 10);
    }
}
