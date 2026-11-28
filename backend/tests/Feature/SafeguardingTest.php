<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class SafeguardingTest extends TestCase
{
    private function suspend(string $token, string $email)
    {
        return $this->as($token)->postJson('/v1/safeguarding/suspensions', ['email' => $email, 'reason' => 'Report under investigation']);
    }

    public function test_a_state_focal_point_can_suspend_only_non_staff_members_of_their_state(): void
    {
        $kano = $this->makeState('kano');
        $oyo = $this->makeState('oyo');
        $focal = $this->tokenFor($this->makeUser($kano, ['safeguarding' => $kano->id]));

        $leaderInKano = $this->makeUser($kano, ['ward-leader']);
        $leaderInOyo = $this->makeUser($oyo, ['ward-leader']);
        $nationalInKano = $this->makeUser($kano, ['national']);

        $this->suspend($focal, $leaderInKano->email)->assertOk();
        $this->assertDatabaseHas('role_assignments', ['user_id' => $leaderInKano->id, 'role' => 'ward-leader', 'status' => 'suspended']);

        $this->assertMessage($this->suspend($focal, $leaderInOyo->email), 403, 'does not live in your state');
        $this->assertMessage($this->suspend($focal, $nationalInKano->email), 403, 'Only the National Safeguarding Lead');
        $this->assertDatabaseHas('role_assignments', ['user_id' => $nationalInKano->id, 'role' => 'national', 'status' => 'active']);
    }

    public function test_the_national_lead_can_suspend_anyone(): void
    {
        $lead = $this->tokenFor($this->makeUser(null, ['safeguarding']));
        $national = $this->makeUser($this->makeState('oyo'), ['national']);
        $this->suspend($lead, $national->email)->assertOk();
        $this->assertDatabaseHas('role_assignments', ['user_id' => $national->id, 'role' => 'national', 'status' => 'suspended']);
    }

    public function test_a_focal_point_sees_only_suspensions_in_their_state(): void
    {
        $kano = $this->makeState('kano');
        $oyo = $this->makeState('oyo');
        $lead = $this->tokenFor($this->makeUser(null, ['safeguarding']));
        $this->suspend($lead, $this->makeUser($kano, ['ward-leader'])->email)->assertOk();
        $this->suspend($lead, $this->makeUser($oyo, ['ward-leader'])->email)->assertOk();

        $focal = $this->tokenFor($this->makeUser($kano, ['safeguarding' => $kano->id]));
        $this->as($focal)->getJson('/v1/safeguarding/suspensions')->assertOk()->assertJsonCount(1, 'suspensions');
        $this->as($lead)->getJson('/v1/safeguarding/suspensions')->assertOk()->assertJsonCount(2, 'suspensions');
    }

    public function test_a_critical_report_alerts_the_fallback_inbox_when_no_lead_is_assigned(): void
    {
        config(['safeguarding.alert_email' => 'safeguarding@example.test']);
        $this->postJson('/v1/reports', ['category' => 'immediate_danger', 'description' => 'Someone is being threatened at the rally right now.', 'anonymous' => true])
            ->assertCreated();
        $mail = $this->sentMail();
        $this->assertCount(1, $mail);
        $this->assertSame('safeguarding@example.test', $mail[0]->getOriginalMessage()->getTo()[0]->getAddress());
        $this->assertStringNotContainsString('threatened', $mail[0]->getOriginalMessage()->getTextBody(), 'the report itself is never emailed');
    }

    public function test_the_queue_puts_critical_first_and_hides_lead_only_cases_from_focal_points(): void
    {
        $kano = $this->makeState('kano');
        $report = fn (string $cat) => $this->postJson('/v1/reports', ['category' => $cat, 'description' => 'Something that needs the safeguarding team to look at it.', 'state' => 'kano', 'anonymous' => true])->assertCreated()->json('reference');
        $low = $report('other');
        $critical = $report('threat_violence');
        $leadOnly = $report('sexual_abuse');

        $lead = $this->tokenFor($this->makeUser(null, ['safeguarding']));
        $refs = collect($this->as($lead)->getJson('/v1/safeguarding/incidents?status=open')->assertOk()->json('incidents'))->pluck('reference')->all();
        $this->assertSame($critical, $refs[0] === $leadOnly ? $refs[1] : $refs[0], 'critical cases come first');
        $this->assertSame($low, end($refs), 'low severity comes last');
        $this->assertContains($leadOnly, $refs);

        $focal = $this->tokenFor($this->makeUser($kano, ['safeguarding' => $kano->id]));
        $seen = collect($this->as($focal)->getJson('/v1/safeguarding/incidents')->assertOk()->assertJsonPath('is_lead', false)->json('incidents'))->pluck('reference')->all();
        $this->assertNotContains($leadOnly, $seen, 'focal points never see sexual-abuse cases');
        $this->as($focal)->getJson("/v1/safeguarding/incidents/$leadOnly")->assertNotFound();

        // Acting on a case records the first response and the action
        $this->as($focal)->postJson("/v1/safeguarding/incidents/$critical/actions", ['type' => 'assign_to_me'])->assertOk()->assertJsonPath('incident.status', 'triaged');
        $this->as($focal)->postJson("/v1/safeguarding/incidents/$critical/actions", ['type' => 'status', 'status' => 'closed'])->assertStatus(422)->assertJsonValidationErrors('outcome');
        $this->as($focal)->postJson("/v1/safeguarding/incidents/$critical/actions", ['type' => 'status', 'status' => 'resolved', 'outcome' => 'Spoke to the organisers; the person was removed.'])->assertOk()->assertJsonPath('incident.status', 'resolved');
        $this->assertNotNull(DB::table('safeguarding_incidents')->where('reference', $critical)->value('first_response_at'));
    }

    public function test_an_anonymous_report_stores_no_reporter_details(): void
    {
        $member = $this->tokenFor($this->makeUser(), false);
        $ref = $this->as($member)->postJson('/v1/reports', ['category' => 'harassment', 'description' => 'A leader keeps sending abusive messages.', 'anonymous' => true,
            'reporter_name' => 'Should Not Be Stored', 'reporter_email' => 'me@example.test'])->assertCreated()->json('reference');
        $row = DB::table('safeguarding_incidents')->where('reference', $ref)->first();
        $this->assertNull($row->reporter_user_id);
        $this->assertNull($row->reporter_name);
        $this->assertNull($row->reporter_email);
    }
}
