<?php

namespace App\Http\Controllers;

use App\Models\Node;
use App\Models\Project;
use App\Services\Drive\DriveService;
use App\Services\Sites\SiteDetector;
use App\Services\Sites\ZipImporter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class ProjectController extends Controller
{
    public function __construct(
        private DriveService $drive,
        private SiteDetector $detector,
        private ZipImporter $zips,
    ) {}

    public function index(Request $request): Response
    {
        $projects = Project::where('user_id', $request->user()->id)
            ->with('folder')
            ->orderByDesc('id')
            ->get()
            ->map(fn (Project $project) => $this->present($project));

        return Inertia::render('projects/index', [
            'projects' => $projects,
            'limit' => config('drive.sites.max_projects'),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate(['name' => ['required', 'string', 'max:60']]);
        $user = $request->user();

        if (Project::where('user_id', $user->id)->count() >= config('drive.sites.max_projects')) {
            throw ValidationException::withMessages([
                'name' => 'You have reached the limit of '.config('drive.sites.max_projects').' projects.',
            ]);
        }

        $name = trim($data['name']);
        $home = $this->drive->ensureFolderPath($user, null, 'Projects');
        $folder = $this->drive->createFolder($user, $home, $name);

        Project::create([
            'user_id' => $user->id,
            'node_id' => $folder->id,
            'name' => $name,
            'slug' => Project::randomSlug(),
        ]);

        return back()->with('success', "Created \"{$name}\". It has a private, hard-to-guess address. Upload your built site to publish it.");
    }

    public function update(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('update', $project);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:60'],
            'slug' => [
                'required', 'string', 'min:3', 'max:40', 'regex:/^[a-z0-9]+(-[a-z0-9]+)*$/',
                Rule::unique('projects', 'slug')->ignore($project->id),
                Rule::notIn(Project::RESERVED_SLUGS),
            ],
            'spa' => ['required', 'boolean'],
            'indexable' => ['required', 'boolean'],
        ]);

        $project->update($data);

        return back()->with('success', 'Project saved.');
    }

    public function publish(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('update', $project);

        $folder = $project->node;

        if ($folder === null) {
            return back()->with('error', 'The project folder is in the trash. Restore it first.');
        }

        $result = $this->detector->detect($folder);

        if ($result['problem'] !== null) {
            return back()->with('error', $result['problem']);
        }

        $project->update([
            'published' => true,
            'entry_dir' => $result['dir'],
            'published_at' => $project->published_at ?? now(),
        ]);

        return back()->with('success', 'Your site is live.');
    }

    public function unpublish(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('update', $project);

        $project->update(['published' => false]);

        return back()->with('success', 'Your site is no longer public.');
    }

    public function destroy(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('update', $project);

        $project->delete();

        return back()->with('success', 'Project removed. Its files are still in your drive.');
    }

    /**
     * Unpack an uploaded zip into the project folder, replacing files of the
     * same name, and keep a published site pointed at the right folder.
     */
    public function zip(Request $request, Project $project): JsonResponse
    {
        Gate::authorize('update', $project);

        $request->validate(['file' => ['required', 'file', 'mimes:zip', 'max:51200']]);

        $folder = $project->node;
        abort_if($folder === null, 422, 'The project folder is in the trash.');

        $count = $this->zips->import($request->user(), $folder, $request->file('file')->getRealPath());

        if ($project->published) {
            $result = $this->detector->detect($folder);
            $project->update(['entry_dir' => $result['dir'] ?? $project->entry_dir]);
        }

        return response()->json(['files' => $count]);
    }

    /**
     * @return array<string, mixed>
     */
    private function present(Project $project): array
    {
        $folder = $project->folder;
        $live = $folder !== null && $folder->deleted_at === null;

        $files = 0;
        $size = 0;
        $detected = ['dir' => null, 'problem' => $live ? null : 'The project folder is in the trash.'];

        if ($live) {
            $ids = $folder->descendantIds();
            $stored = Node::whereIn('id', $ids)->where('type', Node::TYPE_FILE);
            $files = $stored->count();
            $size = (int) $stored->sum('size');
            $detected = $this->detector->detect($folder);
        }

        return [
            'id' => $project->id,
            'name' => $project->name,
            'slug' => $project->slug,
            'url' => $project->url(),
            'published' => $project->published,
            'spa' => $project->spa,
            'indexable' => $project->indexable,
            'folder_id' => $project->node_id,
            'files' => $files,
            'size' => $size,
            'views' => $project->views,
            'ready' => $detected['problem'] === null,
            'problem' => $detected['problem'],
            'published_at' => $project->published_at?->toIso8601String(),
            'updated_at' => $project->updated_at?->toIso8601String(),
        ];
    }
}
