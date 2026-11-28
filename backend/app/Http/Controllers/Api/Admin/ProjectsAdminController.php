<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Api\ProjectsController;
use App\Models\AuditLog;
use App\Models\Lga;
use App\Models\State;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/** NC-8 project publisher (National team): create, edit, publish, close, post updates and proof of delivery. */
class ProjectsAdminController
{
    private function rules(bool $create): array
    {
        $req = $create ? 'required' : 'sometimes';
        return [
            'title' => [$req, 'string', 'min:5', 'max:150'], 'category' => [$req, Rule::in(array_keys(config('projects.categories')))],
            'summary' => [$req, 'string', 'min:20', 'max:300'], 'description' => [$req, 'string', 'min:20', 'max:10000'],
            'state' => ['nullable', 'string', 'exists:states,slug'], 'lga' => ['nullable', 'string'],
            'target_naira' => [$req, 'integer', 'min:1000', 'max:10000000000'], 'closes_on' => ['nullable', 'date', 'after:today'],
        ];
    }

    private function place(array $d): array
    {
        if (! array_key_exists('state', $d)) return [];
        $state = $d['state'] ? State::where('slug', $d['state'])->first() : null;
        $lga = ($state && ! empty($d['lga'])) ? Lga::where('state_id', $state->id)->where('slug', $d['lga'])->first() : null;
        return ['state_id' => $state?->id, 'lga_id' => $lga?->id];
    }

    public function index(): JsonResponse
    {
        return response()->json(['projects' => DB::table('projects')->orderByDesc('id')->limit(300)->get()->map(fn ($p) => ProjectsController::present($p, true))]);
    }

    public function store(Request $request): JsonResponse
    {
        $d = $request->validate($this->rules(true));
        $base = Str::slug($d['title']); $slug = $base; $n = 2;
        while (DB::table('projects')->where('slug', $slug)->exists()) $slug = $base.'-'.$n++;
        $id = DB::table('projects')->insertGetId(['slug' => $slug, 'title' => $d['title'], 'category' => $d['category'], 'summary' => $d['summary'], 'description' => $d['description'], 'target_naira' => $d['target_naira'], 'closes_on' => $d['closes_on'] ?? null, 'status' => 'draft', 'created_by_id' => $request->user()->id, 'created_at' => now(), 'updated_at' => now()] + $this->place($d));
        AuditLog::record('project.created', $request->user()->id, 'project', $id);
        return response()->json(['project' => ProjectsController::present(DB::table('projects')->find($id), true)], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $p = DB::table('projects')->find($id);
        if (! $p) return response()->json(['message' => 'Not found.'], 404);
        $d = $request->validate($this->rules(false));
        $set = array_intersect_key($d, array_flip(['title', 'category', 'summary', 'description', 'target_naira', 'closes_on'])) + $this->place($d);
        DB::table('projects')->where('id', $id)->update($set + ['updated_at' => now()]);
        AuditLog::record('project.updated', $request->user()->id, 'project', $id, ['fields' => array_keys($set)]);
        return response()->json(['project' => ProjectsController::present(DB::table('projects')->find($id), true)]);
    }

    public function setStatus(Request $request, int $id): JsonResponse
    {
        $p = DB::table('projects')->find($id);
        if (! $p) return response()->json(['message' => 'Not found.'], 404);
        $d = $request->validate(['status' => ['required', Rule::in(config('projects.statuses'))]]);
        if ($d['status'] === 'delivered' && ! DB::table('project_updates')->where('project_id', $id)->where('kind', 'proof')->exists()) {
            return response()->json(['message' => 'Add at least one proof-of-delivery update before marking the project delivered.', 'errors' => ['status' => ['Add proof of delivery first.']]], 422);
        }
        DB::table('projects')->where('id', $id)->update(['status' => $d['status'], 'published_at' => $d['status'] === 'published' && ! $p->published_at ? now() : $p->published_at, 'updated_at' => now()]);
        AuditLog::record('project.status_'.$d['status'], $request->user()->id, 'project', $id);
        return response()->json(['project' => ProjectsController::present(DB::table('projects')->find($id), true)]);
    }

    public function addUpdate(Request $request, int $id): JsonResponse
    {
        if (! DB::table('projects')->where('id', $id)->exists()) return response()->json(['message' => 'Not found.'], 404);
        $d = $request->validate(['kind' => ['required', Rule::in(['update', 'proof'])], 'body' => ['required', 'string', 'min:10', 'max:5000']]);
        DB::table('project_updates')->insert(['project_id' => $id, 'kind' => $d['kind'], 'body' => $d['body'], 'created_by_id' => $request->user()->id, 'created_at' => now()]);
        AuditLog::record('project.'.$d['kind'], $request->user()->id, 'project', $id);
        return response()->json(['project' => ProjectsController::present(DB::table('projects')->find($id), true)], 201);
    }
}
