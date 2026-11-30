<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Api\ContentController;
use App\Models\AuditLog;
use App\Models\Lga;
use App\Models\State;
use App\Support\Campaign;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * Content & media (National Command Centre): write, review, publish and archive news articles and events. Every step
 * is recorded in the audit log with who did it. Nothing new is published during the campaign silence (from the
 * campaign cut-off until election day is over).
 */
class ContentAdminController
{
    private function silence(): ?JsonResponse
    {
        if (! in_array(Campaign::phase(), ['cutoff', 'election-day'], true)) return null;
        return response()->json(['message' => 'Campaigning has stopped for the election. Nothing new can be published until election day is over.', 'errors' => ['status' => ['Publishing is paused for the election.']]], 422);
    }

    private static function slug(string $table, string $title): string
    {
        $base = Str::limit(Str::slug($title), 150, '') ?: 'item';
        $slug = $base; $n = 2;
        while (DB::table($table)->where('slug', $slug)->exists()) $slug = $base.'-'.$n++;
        return $slug;
    }

    /* ------------------------------------------------------------------------------------------------ articles */

    private function articleRules(bool $create): array
    {
        $req = $create ? 'required' : 'sometimes';
        return [
            'title' => [$req, 'string', 'min:5', 'max:150'], 'summary' => [$req, 'string', 'min:20', 'max:300'],
            'body' => [$req, 'string', 'min:50', 'max:60000'], 'category' => [$req, Rule::in(array_keys(config('content.article_categories')))],
            'author_name' => ['nullable', 'string', 'max:100'], 'sources' => ['nullable', 'string', 'max:3000'],
        ];
    }

    public function articles(): JsonResponse
    {
        $cats = collect(config('content.article_categories'))->map(fn ($l, $k) => ['value' => $k, 'label' => $l])->values();
        $rows = DB::table('articles')->orderByRaw("CASE status WHEN 'review' THEN 0 WHEN 'draft' THEN 1 WHEN 'published' THEN 2 ELSE 3 END")->orderByDesc('updated_at')->limit(500)->get();
        $starter = $this->starter();
        $missing = collect($starter)->pluck('slug')->diff(DB::table('articles')->pluck('slug'))->count();
        return response()->json(['articles' => $rows->map(fn ($a) => ContentController::article($a)), 'categories' => $cats, 'starter_available' => $missing]);
    }

    public function article(int $id): JsonResponse
    {
        $a = DB::table('articles')->find($id);
        return $a ? response()->json(['article' => ContentController::article($a, true)]) : response()->json(['message' => 'Not found.'], 404);
    }

    public function storeArticle(Request $request): JsonResponse
    {
        $d = $request->validate($this->articleRules(true));
        $uid = $request->user()->id;
        $id = DB::table('articles')->insertGetId([
            'slug' => self::slug('articles', $d['title']), 'title' => $d['title'], 'summary' => $d['summary'], 'body' => $d['body'], 'category' => $d['category'],
            'author_name' => trim((string) ($d['author_name'] ?? '')) ?: config('content.default_author'), 'sources' => $d['sources'] ?? null,
            'status' => 'draft', 'created_by_id' => $uid, 'updated_by_id' => $uid, 'created_at' => now(), 'updated_at' => now(),
        ]);
        AuditLog::record('article.created', $uid, 'article', $id);
        return response()->json(['article' => ContentController::article(DB::table('articles')->find($id), true)], 201);
    }

    public function updateArticle(Request $request, int $id): JsonResponse
    {
        if (! DB::table('articles')->where('id', $id)->exists()) return response()->json(['message' => 'Not found.'], 404);
        $d = $request->validate($this->articleRules(false));
        $set = array_intersect_key($d, array_flip(['title', 'summary', 'body', 'category', 'sources']));
        if (array_key_exists('author_name', $d)) $set['author_name'] = trim((string) $d['author_name']) ?: config('content.default_author');
        DB::table('articles')->where('id', $id)->update($set + ['updated_by_id' => $request->user()->id, 'updated_at' => now()]);
        AuditLog::record('article.updated', $request->user()->id, 'article', $id, ['fields' => array_keys($set)]);
        return response()->json(['article' => ContentController::article(DB::table('articles')->find($id), true)]);
    }

    public function articleStatus(Request $request, int $id): JsonResponse
    {
        $a = DB::table('articles')->find($id);
        if (! $a) return response()->json(['message' => 'Not found.'], 404);
        $d = $request->validate(['status' => ['required', Rule::in(config('content.article_statuses'))]]);
        if ($d['status'] === 'published' && $a->status !== 'published' && ($r = $this->silence())) return $r;
        $set = ['status' => $d['status'], 'updated_by_id' => $request->user()->id, 'updated_at' => now()];
        if ($d['status'] === 'published' && $a->status !== 'published') $set += ['published_by_id' => $request->user()->id, 'published_at' => $a->published_at ?? now()];
        DB::table('articles')->where('id', $id)->update($set);
        AuditLog::record('article.status_'.$d['status'], $request->user()->id, 'article', $id, ['from' => $a->status]);
        return response()->json(['article' => ContentController::article(DB::table('articles')->find($id), true)]);
    }

    /** The starter drafts written from the Concept Note: imported as drafts only, never published automatically. */
    public function importStarter(Request $request): JsonResponse
    {
        $uid = $request->user()->id;
        $added = 0;
        foreach ($this->starter() as $s) {
            if (DB::table('articles')->where('slug', $s['slug'])->exists()) continue;
            $id = DB::table('articles')->insertGetId([
                'slug' => $s['slug'], 'title' => $s['title'], 'summary' => $s['summary'], 'body' => $s['body'],
                'category' => array_key_exists($s['category'], config('content.article_categories')) ? $s['category'] : 'news',
                'author_name' => $s['author_name'] ?? config('content.default_author'), 'sources' => $s['sources'] ?? null,
                'status' => 'draft', 'created_by_id' => $uid, 'updated_by_id' => $uid, 'created_at' => now(), 'updated_at' => now(),
            ]);
            AuditLog::record('article.imported', $uid, 'article', $id);
            $added++;
        }
        return response()->json(['added' => $added]);
    }

    private function starter(): array
    {
        $f = config('content.starter_articles');
        $rows = is_file($f) ? json_decode((string) file_get_contents($f), true) : [];
        return is_array($rows) ? $rows : [];
    }

    /* -------------------------------------------------------------------------------------------------- events */

    private function eventRules(bool $create): array
    {
        $req = $create ? 'required' : 'sometimes';
        return [
            'title' => [$req, 'string', 'min:5', 'max:150'], 'summary' => [$req, 'string', 'min:20', 'max:300'],
            'description' => [$req, 'string', 'min:20', 'max:10000'],
            // Local Nigerian time (WAT) as typed in the form, e.g. 2026-12-12T16:00
            'starts_at' => [$req, 'date_format:Y-m-d\TH:i'], 'ends_at' => ['nullable', 'date_format:Y-m-d\TH:i'],
            'venue' => ['nullable', 'string', 'max:150', 'required_without:online_url'], 'online_url' => ['nullable', 'url:https', 'max:300'],
            'state' => ['nullable', 'string', 'exists:states,slug'], 'lga' => ['nullable', 'string'],
            'organiser' => [$req, 'string', 'min:2', 'max:120'],
        ];
    }

    private static function utc(?string $wat): ?string
    {
        return $wat ? CarbonImmutable::createFromFormat('Y-m-d\TH:i', $wat, 'Africa/Lagos')->utc()->toDateTimeString() : null;
    }

    private function place(array $d): array
    {
        if (! array_key_exists('state', $d)) return [];
        $state = $d['state'] ? State::where('slug', $d['state'])->first() : null;
        $lga = ($state && ! empty($d['lga'])) ? Lga::where('state_id', $state->id)->where('slug', $d['lga'])->first() : null;
        return ['state_id' => $state?->id, 'lga_id' => $lga?->id];
    }

    private function checkTimes(?string $start, ?string $end): ?JsonResponse
    {
        if ($start && $end && $end <= $start) return response()->json(['message' => 'The end must be after the start.', 'errors' => ['ends_at' => ['The end must be after the start.']]], 422);
        return null;
    }

    public function events(): JsonResponse
    {
        $rows = DB::table('events')->orderByRaw("CASE status WHEN 'review' THEN 0 WHEN 'draft' THEN 1 WHEN 'published' THEN 2 ELSE 3 END")->orderBy('starts_at')->limit(500)->get();
        return response()->json(['events' => $rows->map(fn ($e) => ContentController::event($e))]);
    }

    public function event(int $id): JsonResponse
    {
        $e = DB::table('events')->find($id);
        return $e ? response()->json(['event' => ContentController::event($e, true)]) : response()->json(['message' => 'Not found.'], 404);
    }

    public function storeEvent(Request $request): JsonResponse
    {
        $d = $request->validate($this->eventRules(true));
        $start = self::utc($d['starts_at']); $end = self::utc($d['ends_at'] ?? null);
        if ($r = $this->checkTimes($start, $end)) return $r;
        $uid = $request->user()->id;
        $id = DB::table('events')->insertGetId([
            'slug' => self::slug('events', $d['title']), 'title' => $d['title'], 'summary' => $d['summary'], 'description' => $d['description'],
            'starts_at' => $start, 'ends_at' => $end, 'venue' => $d['venue'] ?? null, 'online_url' => $d['online_url'] ?? null, 'organiser' => $d['organiser'],
            'status' => 'draft', 'created_by_id' => $uid, 'updated_by_id' => $uid, 'created_at' => now(), 'updated_at' => now(),
        ] + $this->place($d));
        AuditLog::record('event.created', $uid, 'event', $id);
        return response()->json(['event' => ContentController::event(DB::table('events')->find($id), true)], 201);
    }

    public function updateEvent(Request $request, int $id): JsonResponse
    {
        $e = DB::table('events')->find($id);
        if (! $e) return response()->json(['message' => 'Not found.'], 404);
        $d = $request->validate($this->eventRules(false));
        $set = array_intersect_key($d, array_flip(['title', 'summary', 'description', 'venue', 'online_url', 'organiser']));
        if (array_key_exists('starts_at', $d)) $set['starts_at'] = self::utc($d['starts_at']);
        if (array_key_exists('ends_at', $d)) $set['ends_at'] = self::utc($d['ends_at']);
        if ($r = $this->checkTimes($set['starts_at'] ?? $e->starts_at, array_key_exists('ends_at', $set) ? $set['ends_at'] : $e->ends_at)) return $r;
        $set += $this->place($d);
        DB::table('events')->where('id', $id)->update($set + ['updated_by_id' => $request->user()->id, 'updated_at' => now()]);
        AuditLog::record('event.updated', $request->user()->id, 'event', $id, ['fields' => array_keys($set)]);
        return response()->json(['event' => ContentController::event(DB::table('events')->find($id), true)]);
    }

    public function eventStatus(Request $request, int $id): JsonResponse
    {
        $e = DB::table('events')->find($id);
        if (! $e) return response()->json(['message' => 'Not found.'], 404);
        $d = $request->validate(['status' => ['required', Rule::in(config('content.event_statuses'))]]);
        if ($d['status'] === 'published' && $e->status !== 'published' && ($r = $this->silence())) return $r;
        $set = ['status' => $d['status'], 'updated_by_id' => $request->user()->id, 'updated_at' => now()];
        if ($d['status'] === 'published' && $e->status !== 'published') $set += ['published_by_id' => $request->user()->id, 'published_at' => $e->published_at ?? now()];
        DB::table('events')->where('id', $id)->update($set);
        AuditLog::record('event.status_'.$d['status'], $request->user()->id, 'event', $id, ['from' => $e->status]);
        return response()->json(['event' => ContentController::event(DB::table('events')->find($id), true)]);
    }
}
