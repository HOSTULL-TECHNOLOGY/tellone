<?php

namespace Tests;

use App\Models\Lga;
use App\Models\RoleAssignment;
use App\Models\State;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

abstract class TestCase extends BaseTestCase
{
    use RefreshDatabase;

    public function createApplication()
    {
        $app = require __DIR__.'/../bootstrap/app.php';
        $app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();
        return $app;
    }

    /** A state with one LGA (slugs "<slug>" and "<slug>-central"). */
    protected function makeState(string $slug): State
    {
        $s = State::create(['slug' => $slug, 'name' => ucfirst($slug), 'capital' => ucfirst($slug).' City', 'zone' => 'test']);
        Lga::create(['state_id' => $s->id, 'slug' => $slug.'-central', 'name' => ucfirst($slug).' Central']);
        return $s;
    }

    private static int $n = 0;

    /** A member (optionally living in $state) with optional extra roles: ['finance'] or ['safeguarding' => $stateId]. */
    protected function makeUser(?State $state = null, array $roles = [], string $password = 'secret123'): User
    {
        $i = ++self::$n;
        $u = User::create([
            'first_name' => 'Test'.$i, 'last_name' => 'Person', 'email' => "user{$i}@example.test", 'password' => $password,
            'phone' => '+23480300000'.str_pad((string) $i, 2, '0', STR_PAD_LEFT), 'language' => 'en', 'country' => 'Nigeria',
            'state_id' => $state?->id, 'lga_id' => $state ? Lga::where('state_id', $state->id)->value('id') : null,
            'referral_code' => 'T'.str_pad((string) $i, 7, '0', STR_PAD_LEFT), 'privacy_version' => '2026-11-06',
        ]);
        RoleAssignment::create(['user_id' => $u->id, 'role' => 'member', 'status' => 'active', 'starts_at' => now()]);
        foreach ($roles as $k => $v) {
            [$role, $stateId] = is_int($k) ? [$v, null] : [$k, $v];
            RoleAssignment::create(['user_id' => $u->id, 'role' => $role, 'status' => 'active', 'starts_at' => now(),
                'scope_type' => $stateId ? 'state' : null, 'scope_id' => $stateId]);
        }
        return $u;
    }

    /** A token as after the second sign-in step (staff) or a plain member token. */
    protected function tokenFor(User $u, bool $elevated = true): string
    {
        return $u->createToken('test', $elevated ? ['*', 'elevated'] : ['member'], $elevated ? now()->addHours(12) : null)->plainTextToken;
    }

    /** Send the next request as this token holder (forgets the guard's cached user between requests). */
    protected function as(string $token): static
    {
        $this->app['auth']->forgetGuards();
        return $this->withToken($token);
    }

    protected function project(): int
    {
        return DB::table('projects')->insertGetId(['slug' => 'p'.uniqid(), 'title' => 'Test project', 'category' => 'community', 'summary' => str_repeat('s', 25),
            'description' => str_repeat('d', 25), 'target_naira' => 100000, 'status' => 'published', 'created_at' => now(), 'updated_at' => now()]);
    }

    /** Emails sent through the "array" mail transport during this test. */
    protected function sentMail(): array
    {
        return app('mailer')->getSymfonyTransport()->messages()->all();
    }

    protected function assertMessage(TestResponse $r, int $status, string $contains): void
    {
        $r->assertStatus($status);
        $this->assertStringContainsString($contains, json_encode($r->json()));
    }
}
