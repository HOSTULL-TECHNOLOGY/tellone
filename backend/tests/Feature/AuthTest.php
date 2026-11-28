<?php

namespace Tests\Feature;

use Tests\TestCase;

class AuthTest extends TestCase
{
    public function test_registration_creates_a_member_with_consents(): void
    {
        $s = $this->makeState('lagos');
        $r = $this->postJson('/v1/auth/register', [
            'first_name' => 'Ada', 'last_name' => 'Obi', 'email' => 'Ada@Example.test', 'password' => 'secret123', 'password_confirmation' => 'secret123',
            'language' => 'en', 'state' => $s->slug, 'lga' => 'lagos-central', 'phone' => '08031234567',
            'adult_confirmed' => true, 'terms_accepted' => true, 'consents' => ['membership' => true, 'sms_whatsapp' => false],
        ]);
        $r->assertCreated()->assertJsonPath('user.email', 'ada@example.test')->assertJsonPath('user.phone', '+2348031234567')->assertJsonPath('user.roles', ['member']);
        $this->assertDatabaseCount('consents', 4);
        $this->assertDatabaseHas('consents', ['purpose' => 'membership', 'granted' => true]);
        $this->assertDatabaseHas('consents', ['purpose' => 'sms_whatsapp', 'granted' => false]);
    }

    public function test_failed_logins_are_limited_per_account_across_ip_addresses(): void
    {
        $u = $this->makeUser();
        // 20 wrong passwords, each from a different address: the per-address limit (5) is never reached.
        for ($i = 1; $i <= 20; $i++) {
            $this->withServerVariables(['REMOTE_ADDR' => "10.0.0.$i"])->postJson('/v1/auth/login', ['email' => $u->email, 'password' => 'wrong-pass1'])->assertStatus(422);
        }
        // The 21st attempt is refused even with the RIGHT password, from a new address.
        $this->withServerVariables(['REMOTE_ADDR' => '10.0.1.1'])->postJson('/v1/auth/login', ['email' => $u->email, 'password' => 'secret123'])->assertStatus(429);
    }

    public function test_staff_must_pass_the_second_step_and_the_staff_session_is_short(): void
    {
        $finance = $this->makeUser(null, ['finance']);
        $login = $this->postJson('/v1/auth/login', ['email' => $finance->email, 'password' => 'secret123'])->assertOk()->assertJsonPath('two_factor_required', true);
        $memberToken = $login->json('token');

        // Before the code: no access to the finance area.
        $this->assertMessage($this->as($memberToken)->getJson('/v1/finance/contributions'), 403, 'two_factor_required');

        // Code by email, then verify it.
        $this->as($memberToken)->postJson('/v1/auth/2fa/send')->assertOk();
        preg_match('/code is: (\d{6})/', $this->sentMail()[0]->getOriginalMessage()->getTextBody(), $m);
        $elevated = $this->as($memberToken)->postJson('/v1/auth/2fa/verify', ['code' => $m[1]])->assertOk()->json('token');

        $this->as($elevated)->getJson('/v1/finance/contributions')->assertOk();
        $expires = $finance->tokens()->latest('id')->first()->expires_at;
        $this->assertNotNull($expires);
        $this->assertTrue($expires->lessThanOrEqualTo(now()->addHours(12)->addMinute()), 'staff session must expire within 12 hours');
    }

    public function test_a_member_token_cannot_open_staff_areas(): void
    {
        $member = $this->makeUser();
        $this->assertMessage($this->as($this->tokenFor($member))->getJson('/v1/finance/contributions'), 403, 'forbidden');
    }
}
