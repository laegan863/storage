<?php

namespace App\Http\Controllers\Drive;

use App\Http\Controllers\Controller;
use App\Models\Node;
use App\Services\Drive\DriveService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class FolderController extends Controller
{
    public function __construct(private DriveService $drive) {}

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'parent_id' => ['nullable', 'string'],
        ]);

        $parent = $this->drive->folderFor($request->user(), $data['parent_id'] ?? null);
        $folder = $this->drive->createFolder($request->user(), $parent, $data['name']);

        return back()->with('success', "Created \"{$folder->name}\".");
    }

    /**
     * Create (or reuse) every folder of an uploaded directory tree and
     * return a map of relative path => folder id.
     */
    public function tree(Request $request): JsonResponse
    {
        $data = $request->validate([
            'parent_id' => ['nullable', 'string'],
            'paths' => ['required', 'array', 'max:20000'],
            'paths.*' => ['string', 'max:2048'],
        ]);

        $user = $request->user();
        $parent = $this->drive->folderFor($user, $data['parent_id'] ?? null);

        $paths = $request->collect('paths')
            ->map(fn (string $path) => trim(str_replace('\\', '/', $path), '/'))
            ->filter()
            ->unique()
            ->sortBy(fn (string $path) => substr_count($path, '/'));

        $map = DB::transaction(function () use ($paths, $user, $parent) {
            $map = [];

            foreach ($paths as $path) {
                $dirname = str_contains($path, '/') ? Str::beforeLast($path, '/') : null;
                $base = $dirname !== null && isset($map[$dirname])
                    ? Node::find($map[$dirname])
                    : $parent;
                $relative = $dirname !== null && isset($map[$dirname]) ? basename($path) : $path;

                $map[$path] = $this->drive->ensureFolderPath($user, $base, $relative)?->id;
            }

            return $map;
        });

        return response()->json(['folders' => $map]);
    }

    /**
     * Sub-folders of a folder, for the "Move to" picker.
     */
    public function browse(Request $request): JsonResponse
    {
        $user = $request->user();
        $parent = $this->drive->folderFor($user, $request->query('parent'));

        return response()->json([
            'folder' => $parent === null ? null : ['id' => $parent->id, 'name' => $parent->name, 'parent_id' => $parent->parent_id],
            'folders' => Node::ownedBy($user)
                ->inFolder($parent?->id)
                ->where('type', Node::TYPE_FOLDER)
                ->orderBy('name')
                ->get(['id', 'name']),
        ]);
    }
}
