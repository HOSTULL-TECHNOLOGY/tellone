<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class AccountTest extends TestCase
{
    public function test_changing_the_email_needs_the_current_password(): void
    {
        $u = $this->makeUser();
        $t = $this->tokenFor($u, false);
        $this->as($t)->patchJson('/v1/me', ['email' => 'new@example.test'])->assertStatus(422)->assertJsonValidationErrors('current_password');
        $this->as($t)->patchJson('/v1/me', ['email' => 'new@example.test', 'current_password' => 'wrong']) ->assertStatus(422);
        $this->as($t)->patchJson('/v1/me', ['email' => 'new@example.test', 'current_password' => 'secret123'])->assertOk()->assertJsonPath('user.email', 'new@example.test');
    }

    public function test_other_profile_changes_do_not_need_the_password(): void
    {
        $t = $this->tokenFor($this->makeUser(), false);
        $this->as($t)->patchJson('/v1/me', ['first_name' => 'Chidi'])->assertOk()->assertJsonPath('user.first_name', 'Chidi');
    }

    public function test_the_export_contains_applications_reports_and_crm_status(): void
    {
        $s = $this->makeState('enugu');
        $u = $this->makeUser($s);
        $t = $this->tokenFor($u, false);
        $this->as($t)->postJson('/v1/me/role-applications', ['role' => 'ward-leader', 'state' => 'enugu', 'lga' => 'enugu-central', 'scope_label' => 'Ward 4',
            'motivation' => 'I want to organise my ward properly.', 'conduct_accepted' => true, 'vetting_consent' => true])->assertCreated();
        $this->as($t)->postJson('/v1/reports', ['category' => 'misconduct', 'description' => 'A volunteer asked people for money.', 'anonymous' => false])->assertCreated();

        $export = $this->as($t)->getJson('/v1/me/export')->assertOk();
        $export->assertJsonCount(1, 'role_applications')->assertJsonPath('role_applications.0.role', 'ward-leader');
        $export->assertJsonCount(1, 'safeguarding_reports')->assertJsonMissingPath('safeguarding_reports.0.description');
        $export->assertJsonStructure(['profile', 'consents', 'volunteer_applications', 'shared_with_zoho_crm']);
    }

    public function test_deleting_the_account_erases_volunteer_applications_and_keeps_named_reports(): void
    {
        $s = $this->makeState('enugu');
        $u = $this->makeUser($s);
        $t = $this->tokenFor($u, false);
        $this->as($t)->postJson('/v1/volunteers', $this->volunteer('enugu'))->assertCreated();
        $this->as($t)->postJson('/v1/reports', ['category' => 'misconduct', 'description' => 'A volunteer asked people for money.', 'anonymous' => false])->assertCreated();
        $this->assertDatabaseHas('volunteer_applications', ['user_id' => $u->id]);

        $this->as($t)->deleteJson('/v1/me', ['confirm' => 'DELETE', 'password' => 'secret123'])->assertOk();
        $this->assertDatabaseMissing('users', ['id' => $u->id]);
        $this->assertSame(0, DB::table('volunteer_applications')->count());
        $this->assertSame(1, DB::table('safeguarding_incidents')->count(), 'safeguarding records are retained');
        $this->assertNull(DB::table('safeguarding_incidents')->value('reporter_user_id'));
    }

    private function volunteer(string $state): array
    {
        $o = config('volunteers.options');
        return ['first_name' => 'Ngozi', 'last_name' => 'Eze', 'email' => 'ngozi@example.test', 'phone' => '08035550000', 'interest' => $o['interest'][0],
            'availability' => $o['availability'][0], 'method' => $o['method'][0], 'state' => $state, 'lga' => $state.'-central', 'adult_confirmed' => true, 'consent' => true];
    }
}
