<?php

namespace Tests\Feature;

use Tests\TestCase;

class VolunteerTest extends TestCase
{
    private function form(array $over = []): array
    {
        $o = config('volunteers.options');
        return $over + ['first_name' => 'Musa', 'last_name' => 'Bello', 'email' => 'Musa@Example.test', 'phone' => '+234 803 555 0101', 'interest' => $o['interest'][1],
            'availability' => $o['availability'][2], 'method' => $o['method'][0], 'state' => 'kaduna', 'lga' => 'kaduna-central', 'adult_confirmed' => true, 'consent' => true];
    }

    public function test_every_option_fits_its_database_column(): void
    {
        foreach (['interest' => 40, 'availability' => 20, 'method' => 20] as $field => $max) {
            foreach (config("volunteers.options.$field") as $option) {
                $this->assertLessThanOrEqual($max, mb_strlen($option), "\"$option\" is longer than the $field column ($max)");
            }
        }
    }

    public function test_the_options_endpoint_lists_what_the_server_accepts(): void
    {
        $this->getJson('/v1/volunteers/options')->assertOk()->assertJsonStructure(['interest', 'availability', 'method']);
    }

    public function test_a_volunteer_application_is_stored_without_an_account(): void
    {
        $this->makeState('kaduna');
        $this->postJson('/v1/volunteers', $this->form())->assertCreated();
        $this->assertDatabaseHas('volunteer_applications', ['email' => 'musa@example.test', 'phone' => '+2348035550101', 'user_id' => null]);
    }

    public function test_it_is_not_sent_to_zoho(): void
    {
        $this->makeState('kaduna');
        $this->postJson('/v1/volunteers', $this->form())->assertCreated();
        $this->assertDatabaseCount('crm_sync', 0);
    }

    public function test_values_outside_the_lists_are_refused(): void
    {
        $this->makeState('kaduna');
        $this->postJson('/v1/volunteers', $this->form(['interest' => 'Collecting PVC numbers']))->assertStatus(422)->assertJsonValidationErrors('interest');
        $this->postJson('/v1/volunteers', $this->form(['adult_confirmed' => false]))->assertStatus(422)->assertJsonValidationErrors('adult_confirmed');
    }

    public function test_bots_filling_the_hidden_field_get_an_answer_but_nothing_is_stored(): void
    {
        $this->makeState('kaduna');
        $this->postJson('/v1/volunteers', $this->form(['website' => 'http://spam.example']))->assertCreated();
        $this->assertDatabaseCount('volunteer_applications', 0);
    }
}
