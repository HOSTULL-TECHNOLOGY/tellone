<?php

namespace App\Http\Controllers\Api;

use App\Support\Installed;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Public news and events: published items only. Before the tables exist, the lists are empty (honestly). */
class ContentController
{
    public static function article(object $a, bool $full = false): array
    {
        $out = [
            'id' => $a->id, 'slug' => $a->slug, 'title' => $a->title, 'summary' => $a->summary, 'category' => $a->category,
            'category_label' => config("content.article_categories.{$a->category}", $a->category), 'author_name' => $a->author_name,
            'status' => $a->status, 'published_at' => self::iso($a->published_at), 'updated_at' => self::iso($a->updated_at),
        ];
        if ($full) $out += ['body' => $a->body, 'sources' => $a->sources];
        return $out;
    }

    public static function event(object $e, bool $full = false): array
    {
        $out = [
            'id' => $e->id, 'slug' => $e->slug, 'title' => $e->title, 'summary' => $e->summary,
            'starts_at' => self::iso($e->starts_at), 'ends_at' => self::iso($e->ends_at), 'venue' => $e->venue, 'online_url' => $e->online_url,
            'state' => $e->state_id ? DB::table('states')->where('id', $e->state_id)->value('name') : null,
            'state_slug' => $e->state_id ? DB::table('states')->where('id', $e->state_id)->value('slug') : null,
            'lga' => $e->lga_id ? DB::table('lgas')->where('id', $e->lga_id)->value('name') : null,
            'lga_slug' => $e->lga_id ? DB::table('lgas')->where('id', $e->lga_id)->value('slug') : null,
            'organiser' => $e->organiser, 'status' => $e->status, 'published_at' => self::iso($e->published_at), 'updated_at' => self::iso($e->updated_at),
        ];
        if ($full) $out += ['description' => $e->description];
        return $out;
    }

    /** Stored times are UTC; the API always says so. */
    public static function iso(?string $t): ?string
    {
        return $t ? \Carbon\CarbonImmutable::parse($t, 'UTC')->toIso8601ZuluString() : null;
    }

    public function articles(Request $request): JsonResponse
    {
        $cats = collect(config('content.article_categories'))->map(fn ($l, $k) => ['value' => $k, 'label' => $l])->values();
        if (! Installed::has('articles')) return response()->json(['articles' => [], 'categories' => $cats]);
        $q = DB::table('articles')->where('status', 'published');
        if ($c = $request->query('category')) $q->where('category', $c);
        $limit = min(max((int) $request->query('limit', 50), 1), 100);
        return response()->json(['articles' => $q->orderByDesc('published_at')->limit($limit)->get()->map(fn ($a) => self::article($a)), 'categories' => $cats]);
    }

    public function showArticle(string $slug): JsonResponse
    {
        if (! Installed::has('articles')) return response()->json(['message' => 'Not found.'], 404);
        $a = DB::table('articles')->where('slug', $slug)->where('status', 'published')->first();
        return $a ? response()->json(['article' => self::article($a, true)]) : response()->json(['message' => 'Not found.'], 404);
    }

    /** ?when=upcoming (default: not yet ended) or past. Cancelled events stay listed (marked) once they were public. */
    public function events(Request $request): JsonResponse
    {
        if (! Installed::has('events')) return response()->json(['events' => []]);
        $now = now('UTC')->toDateTimeString();
        $q = DB::table('events')->whereIn('status', ['published', 'cancelled'])->whereNotNull('published_at');
        if ($s = $request->query('state')) $q->where('state_id', DB::table('states')->where('slug', $s)->value('id') ?? 0);
        $past = $request->query('when') === 'past';
        $q->whereRaw($past ? 'COALESCE(ends_at, starts_at) < ?' : 'COALESCE(ends_at, starts_at) >= ?', [$now]);
        $q->orderBy('starts_at', $past ? 'desc' : 'asc');
        $limit = min(max((int) $request->query('limit', 100), 1), 200);
        return response()->json(['events' => $q->limit($limit)->get()->map(fn ($e) => self::event($e))]);
    }

    public function showEvent(string $slug): JsonResponse
    {
        if (! Installed::has('events')) return response()->json(['message' => 'Not found.'], 404);
        $e = DB::table('events')->where('slug', $slug)->whereIn('status', ['published', 'cancelled'])->whereNotNull('published_at')->first();
        return $e ? response()->json(['event' => self::event($e, true)]) : response()->json(['message' => 'Not found.'], 404);
    }
}
