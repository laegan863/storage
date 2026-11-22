<?php

namespace App\Http\Controllers\Drive;

use App\Http\Controllers\Controller;
use App\Http\Resources\NodeResource;
use App\Models\Node;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class DriveController extends Controller
{
    public function index(Request $request): Response
    {
        $items = Node::ownedBy($request->user())->inFolder(null)->with('share')->get();

        return $this->render('folder', 'My Drive', $items);
    }

    public function folder(Request $request, Node $folder): Response
    {
        Gate::authorize('view', $folder);
        abort_unless($folder->isFolder(), 404);

        $items = Node::ownedBy($request->user())->inFolder($folder->id)->with('share')->get();

        return $this->render('folder', $folder->name, $items, [
            'folder' => ['id' => $folder->id, 'name' => $folder->name, 'parent_id' => $folder->parent_id],
            'breadcrumbs' => $folder->ancestors()->push((object) ['id' => $folder->id, 'name' => $folder->name])->values(),
        ]);
    }

    public function recent(Request $request): Response
    {
        $items = Node::ownedBy($request->user())
            ->where('type', Node::TYPE_FILE)
            ->with(['share', 'parent:id,name'])
            ->orderByRaw('coalesce(last_opened_at, created_at) desc')
            ->limit(100)
            ->get();

        return $this->render('recent', 'Recent', $items);
    }

    public function starred(Request $request): Response
    {
        $items = Node::ownedBy($request->user())
            ->whereNotNull('starred_at')
            ->with(['share', 'parent:id,name'])
            ->latest('starred_at')
            ->get();

        return $this->render('starred', 'Starred', $items);
    }

    public function shared(Request $request): Response
    {
        $items = Node::ownedBy($request->user())
            ->has('share')
            ->with(['share', 'parent:id,name'])
            ->get();

        return $this->render('shared', 'Shared', $items);
    }

    public function search(Request $request): Response
    {
        $query = trim((string) $request->query('q', ''));
        $type = (string) $request->query('type', '');

        $items = $query === '' ? new Collection : Node::ownedBy($request->user())
            ->where('name', 'like', '%'.addcslashes($query, '%_\\').'%')
            ->with(['share', 'parent:id,name'])
            ->orderByRaw("case when type = 'folder' then 0 else 1 end")
            ->orderBy('name')
            ->limit(300)
            ->get()
            ->when($type !== '', fn ($items) => $items->filter(fn (Node $node) => $node->kind() === $type)->values());

        return $this->render('search', 'Search', $items, ['query' => $query, 'type' => $type]);
    }

    public function trash(Request $request): Response
    {
        // Only top-level trashed items: their contents come back with them.
        $items = Node::onlyTrashed()
            ->ownedBy($request->user())
            ->where(function ($query) {
                $query->whereNull('parent_id')
                    ->orWhereNotExists(function ($sub) {
                        $sub->selectRaw('1')
                            ->from('nodes as p')
                            ->whereColumn('p.id', 'nodes.parent_id')
                            ->whereColumn('p.deleted_at', 'nodes.deleted_at');
                    });
            })
            ->latest('deleted_at')
            ->get();

        return $this->render('trash', 'Trash', $items, [
            'trashDays' => config('drive.trash_days'),
        ]);
    }

    /**
     * @param  Collection<int, Node>|\Illuminate\Support\Collection<int, Node>  $items
     * @param  array<string, mixed>  $extra
     */
    private function render(string $view, string $title, $items, array $extra = []): Response
    {
        return Inertia::render('drive/index', [
            'view' => $view,
            'title' => $title,
            'folder' => null,
            'breadcrumbs' => [],
            'items' => NodeResource::collection($items)->resolve(),
            ...$extra,
        ]);
    }
}
