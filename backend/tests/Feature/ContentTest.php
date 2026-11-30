<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ContentTest extends TestCase
{
    private function national(): string
    {
        return $this->tokenFor($this->makeUser(null, ['national']));
    }

    private function article(array $over = []): array
    {
        return $over + ['title' => 'Our first community borehole', 'summary' => 'How members in Kano funded and delivered a borehole, step by step.',
            'body' => "The borehole serves 2,000 people.\n\n## What happened\n\n- Members proposed it\n- Members funded it", 'category' => 'projects'];
    }

    private function event(array $over = []): array
    {
        return $over + ['title' => 'Kano town hall meeting', 'summary' => 'Meet your ward leaders and hear about local projects.',
            'description' => 'An open meeting for members and neighbours. Everyone is welcome.', 'starts_at' => now('Africa/Lagos')->addDays(10)->format('Y-m-d\TH:i'),
            'venue' => 'Kano Central Hall', 'organiser' => 'TBH One Kano'];
    }

    public function test_an_article_goes_from_draft_to_public_only_when_published(): void
    {
        $t = $this->national();
        $id = $this->as($t)->postJson('/v1/admin/articles', $this->article())->assertCreated()->assertJsonPath('article.status', 'draft')
            ->assertJsonPath('article.author_name', 'TBH One Editorial Desk')->json('article.id');
        $slug = DB::table('articles')->where('id', $id)->value('slug');
        $this->getJson('/v1/articles')->assertOk()->assertJsonCount(0, 'articles');
        $this->getJson("/v1/articles/{$slug}")->assertNotFound();

        $this->as($t)->postJson("/v1/admin/articles/{$id}/status", ['status' => 'review'])->assertOk();
        $this->getJson('/v1/articles')->assertJsonCount(0, 'articles');
        $this->as($t)->postJson("/v1/admin/articles/{$id}/status", ['status' => 'published'])->assertOk()->assertJsonPath('article.status', 'published');

        $this->getJson('/v1/articles')->assertJsonCount(1, 'articles')->assertJsonPath('articles.0.slug', $slug)->assertJsonMissingPath('articles.0.body');
        $this->getJson("/v1/articles/{$slug}")->assertOk()->assertJsonPath('article.body', $this->article()['body']);
        $this->assertNotNull(DB::table('articles')->where('id', $id)->value('published_by_id'));
        $this->assertTrue(DB::table('audit_logs')->where('action', 'article.status_published')->exists());

        $this->as($t)->postJson("/v1/admin/articles/{$id}/status", ['status' => 'archived'])->assertOk();
        $this->getJson("/v1/articles/{$slug}")->assertNotFound();
    }

    public function test_only_the_national_team_can_manage_content(): void
    {
        $this->postJson('/v1/admin/articles', $this->article())->assertUnauthorized();
        $member = $this->tokenFor($this->makeUser(), false);
        $finance = $this->tokenFor($this->makeUser(null, ['finance']));
        $this->as($member)->postJson('/v1/admin/articles', $this->article())->assertForbidden();
        $this->as($finance)->postJson('/v1/admin/events', $this->event())->assertForbidden();
        // A National user who has not passed the emailed code
        $this->as($this->tokenFor($this->makeUser(null, ['national']), false))->getJson('/v1/admin/articles')->assertForbidden()->assertJsonPath('code', 'two_factor_required');
    }

    public function test_nothing_new_is_published_during_the_campaign_silence(): void
    {
        $this->travelTo(\Carbon\CarbonImmutable::parse(config('tbh.campaign_cutoff'))->addHour());
        $t = $this->national();
        $id = $this->as($t)->postJson('/v1/admin/articles', $this->article())->assertCreated()->json('article.id');
        $this->as($t)->postJson("/v1/admin/articles/{$id}/status", ['status' => 'published'])->assertStatus(422)->assertJsonValidationErrors('status');
        $this->assertSame('draft', DB::table('articles')->where('id', $id)->value('status'));
    }

    public function test_starter_drafts_import_once_and_stay_drafts(): void
    {
        $t = $this->national();
        $n = $this->as($t)->getJson('/v1/admin/articles')->assertOk()->json('starter_available');
        $this->assertSame(3, $n);
        $this->as($t)->postJson('/v1/admin/articles/import-starter')->assertOk()->assertJsonPath('added', 3);
        $this->as($t)->postJson('/v1/admin/articles/import-starter')->assertOk()->assertJsonPath('added', 0);
        $this->assertSame(3, DB::table('articles')->where('status', 'draft')->count());
        $this->as($t)->getJson('/v1/admin/articles')->assertJsonPath('starter_available', 0);
        $this->getJson('/v1/articles')->assertJsonCount(0, 'articles');
    }

    public function test_events_use_nigerian_time_and_list_upcoming_and_past(): void
    {
        $t = $this->national();
        $s = $this->makeState('kano');
        $id = $this->as($t)->postJson('/v1/admin/events', $this->event(['starts_at' => '2030-03-01T16:00', 'ends_at' => '2030-03-01T18:00', 'state' => 'kano']))
            ->assertCreated()->json('event.id');
        $this->assertSame('2030-03-01 15:00:00', DB::table('events')->where('id', $id)->value('starts_at'), '16:00 WAT is 15:00 UTC');
        $this->as($t)->postJson("/v1/admin/events/{$id}/status", ['status' => 'published'])->assertOk()
            ->assertJsonPath('event.starts_at', '2030-03-01T15:00:00Z')->assertJsonPath('event.state', 'Kano');

        $past = $this->as($t)->postJson('/v1/admin/events', $this->event(['title' => 'Last month meeting', 'starts_at' => '2020-01-01T10:00']))->json('event.id');
        $this->as($t)->postJson("/v1/admin/events/{$past}/status", ['status' => 'published'])->assertOk();

        $this->getJson('/v1/events')->assertJsonCount(1, 'events')->assertJsonPath('events.0.id', $id);
        $this->getJson('/v1/events?when=past')->assertJsonCount(1, 'events')->assertJsonPath('events.0.id', $past);
        $this->getJson('/v1/events?state=kano')->assertJsonCount(1, 'events');

        // Cancelled after publishing: still listed, marked cancelled
        $this->as($t)->postJson("/v1/admin/events/{$id}/status", ['status' => 'cancelled'])->assertOk();
        $this->getJson('/v1/events')->assertJsonPath('events.0.status', 'cancelled');
        unset($s);
    }

    public function test_event_validation(): void
    {
        $t = $this->national();
        $this->as($t)->postJson('/v1/admin/events', $this->event(['starts_at' => '2030-03-01T16:00', 'ends_at' => '2030-03-01T15:00']))->assertStatus(422)->assertJsonValidationErrors('ends_at');
        $this->as($t)->postJson('/v1/admin/events', $this->event(['venue' => null]))->assertStatus(422)->assertJsonValidationErrors('venue');
        $this->as($t)->postJson('/v1/admin/events', $this->event(['venue' => null, 'online_url' => 'http://insecure.example']))->assertStatus(422)->assertJsonValidationErrors('online_url');
        $this->as($t)->postJson('/v1/admin/events', $this->event(['venue' => null, 'online_url' => 'https://meet.example/abc']))->assertCreated();
    }

    public function test_drafts_are_never_public_and_missing_tables_answer_honestly(): void
    {
        $t = $this->national();
        $this->as($t)->postJson('/v1/admin/events', $this->event())->assertCreated();
        $this->getJson('/v1/events')->assertJsonCount(0, 'events');
        \Illuminate\Support\Facades\Schema::drop('events');
        \Illuminate\Support\Facades\Schema::drop('articles');
        $this->refreshInstalledCache();
        $this->getJson('/v1/events')->assertOk()->assertJsonCount(0, 'events');
        $this->getJson('/v1/articles')->assertOk()->assertJsonCount(0, 'articles');
        $this->as($t)->getJson('/v1/admin/articles')->assertStatus(503)->assertJsonPath('code', 'feature_not_ready');
    }

    private function refreshInstalledCache(): void
    {
        $r = new \ReflectionProperty(\App\Support\Installed::class, 'seen');
        $r->setValue(null, []);
    }
}
