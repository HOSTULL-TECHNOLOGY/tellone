<?php

namespace Tests\Feature;

use App\Models\Lga;
use App\Models\RoleAssignment;
use Tests\TestCase;

class LeaderCheckTest extends TestCase
{
    private function ref(int $id): string
    {
        return sprintf('TBH-%07d', $id);
    }

    public function test_an_active_ward_leader_is_valid_with_role_and_area_but_no_name(): void
    {
        $s = $this->makeState('kano');
        $u = $this->makeUser($s);
        RoleAssignment::create(['user_id' => $u->id, 'role' => 'ward-leader', 'status' => 'active', 'starts_at' => now(), 'scope_type' => 'lga', 'scope_id' => Lga::where('state_id', $s->id)->value('id'), 'scope_label' => 'Kawo ward']);
        $r = $this->getJson('/v1/verify/leader/'.$this->ref($u->id))->assertOk()
            ->assertJsonPath('result', 'valid')->assertJsonPath('roles.0.label', 'Ward Leader')->assertJsonPath('roles.0.area', 'Kawo ward, Kano Central LGA, Kano State');
        $this->assertStringNotContainsString($u->first_name, $r->getContent());
        $this->assertStringNotContainsString($u->email, $r->getContent());
        // Without the dash and in lower case too
        $this->getJson('/v1/verify/leader/tbh'.sprintf('%07d', $u->id))->assertJsonPath('result', 'valid');
    }

    public function test_members_staff_unknown_suspended_and_ended_roles_all_get_the_same_answer(): void
    {
        $member = $this->makeUser();
        $finance = $this->makeUser(null, ['finance']);
        $suspended = $this->makeUser();
        RoleAssignment::create(['user_id' => $suspended->id, 'role' => 'street-leader', 'status' => 'suspended', 'starts_at' => now()]);
        $ended = $this->makeUser();
        RoleAssignment::create(['user_id' => $ended->id, 'role' => 'street-leader', 'status' => 'active', 'starts_at' => now()->subYear(), 'ends_at' => now()->subDay()]);
        $answers = [];
        foreach ([$member->id, $finance->id, $suspended->id, $ended->id, 999999] as $id) {
            $answers[] = array_diff_key($this->getJson('/v1/verify/leader/'.$this->ref($id))->assertOk()->json(), ['checked_at' => 1]);
        }
        $this->assertSame(array_fill(0, 5, ['result' => 'not_valid']), $answers);
    }

    public function test_a_badly_formed_id_is_explained_and_the_check_is_rate_limited(): void
    {
        $this->getJson('/v1/verify/leader/ABC-123')->assertStatus(422); // counts towards the 10 per minute
        for ($i = 0; $i < 9; $i++) $this->getJson('/v1/verify/leader/TBH-0000001')->assertOk();
        $this->getJson('/v1/verify/leader/TBH-0000001')->assertStatus(429);
    }
}
