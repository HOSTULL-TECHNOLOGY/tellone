<?php

namespace App\Http\Controllers\Api;

use App\Support\Installed;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** The member's own Tell One log (MB-10). Only counts, relationships and channels: see config/tellone.php. */
class TellOneController
{
    private static function options(): array
    {
        $o = fn (array $m) => collect($m)->map(fn ($label, $value) => ['value' => $value, 'label' => $label])->values();
        return ['relationships' => $o(config('tellone.relationships')), 'channels' => $o(config('tellone.channels')), 'max_per_entry' => config('tellone.max_per_entry')];
    }

    private static function row(object $r): array
    {
        return [
            'id' => $r->id,
            'relationship' => $r->relationship, 'relationship_label' => config("tellone.relationships.{$r->relationship}", $r->relationship),
            'channel' => $r->channel, 'channel_label' => config("tellone.channels.{$r->channel}", $r->channel),
            'conversations' => (int) $r->conversations, 'talked_on' => substr((string) $r->talked_on, 0, 10),
        ];
    }

    private function summary(int $userId): array
    {
        $weekStart = CarbonImmutable::now('Africa/Lagos')->startOfWeek()->toDateString();
        $q = fn () => DB::table('tell_one_logs')->where('user_id', $userId);
        return [
            'total' => (int) $q()->sum('conversations'),
            'this_week' => (int) $q()->where('talked_on', '>=', $weekStart)->sum('conversations'),
            'entries' => (int) $q()->count(),
        ];
    }

    public function index(Request $request): JsonResponse
    {
        if (! Installed::has('tell_one_logs')) return response()->json(['entries' => [], 'summary' => ['total' => 0, 'this_week' => 0, 'entries' => 0]] + self::options());
        $uid = $request->user()->id;
        $rows = DB::table('tell_one_logs')->where('user_id', $uid)->orderByDesc('talked_on')->orderByDesc('id')->limit(200)->get();
        return response()->json(['entries' => $rows->map(fn ($r) => self::row($r)), 'summary' => $this->summary($uid)] + self::options());
    }

    public function store(Request $request): JsonResponse
    {
        $today = CarbonImmutable::now('Africa/Lagos')->toDateString();
        $earliest = CarbonImmutable::parse($today)->subDays(30)->toDateString();
        $d = $request->validate([
            'relationship' => ['required', Rule::in(array_keys(config('tellone.relationships')))],
            'channel' => ['required', Rule::in(array_keys(config('tellone.channels')))],
            'conversations' => ['required', 'integer', 'min:1', 'max:'.config('tellone.max_per_entry')],
            'talked_on' => ['nullable', 'date_format:Y-m-d', 'before_or_equal:'.$today, 'after_or_equal:'.$earliest],
        ], [
            'talked_on.before_or_equal' => 'The date cannot be in the future.',
            'talked_on.after_or_equal' => 'You can log conversations from the last 30 days.',
        ]);
        $uid = $request->user()->id;
        $day = $d['talked_on'] ?? $today;
        $max = (int) config('tellone.max_per_day');
        $already = (int) DB::table('tell_one_logs')->where('user_id', $uid)->where('talked_on', $day)->sum('conversations');
        if ($already + $d['conversations'] > $max) {
            $msg = "That is more than {$max} conversations in one day. Please check the number.";
            return response()->json(['message' => $msg, 'errors' => ['conversations' => [$msg]]], 422);
        }
        $id = DB::table('tell_one_logs')->insertGetId([
            'user_id' => $uid, 'relationship' => $d['relationship'], 'channel' => $d['channel'],
            'conversations' => $d['conversations'], 'talked_on' => $day, 'created_at' => now(),
        ]);
        return response()->json(['entry' => self::row(DB::table('tell_one_logs')->find($id)), 'summary' => $this->summary($uid)], 201);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $uid = $request->user()->id;
        if (! DB::table('tell_one_logs')->where('id', $id)->where('user_id', $uid)->delete()) return response()->json(['message' => 'Not found.'], 404);
        return response()->json(['summary' => $this->summary($uid)]);
    }

    /** All the member's entries, for their data export. */
    public static function export(int $userId): array
    {
        if (! Installed::has('tell_one_logs')) return [];
        return DB::table('tell_one_logs')->where('user_id', $userId)->orderBy('id')->get()
            ->map(fn ($r) => self::row($r) + ['logged_at' => $r->created_at])->all();
    }
}
