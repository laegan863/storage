<?php

namespace App\Http\Controllers\Drive;

use App\Http\Controllers\Controller;
use App\Models\Node;
use App\Services\Drive\DriveService;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;

class NodeController extends Controller
{
    public function __construct(private DriveService $drive) {}

    public function update(Request $request, Node $node): RedirectResponse
    {
        Gate::authorize('update', $node);

        $data = $request->validate(['name' => ['required', 'string', 'max:255']]);

        $this->drive->rename($node, $data['name']);

        return back()->with('success', 'Renamed.');
    }

    public function move(Request $request): RedirectResponse
    {
        $request->validate(['parent_id' => ['nullable', 'string']]);

        $nodes = $this->selected($request);
        $target = $this->drive->folderFor($request->user(), $request->input('parent_id'));

        $this->drive->move($request->user(), $nodes, $target);

        return back()->with('success', 'Moved '.$this->describe($nodes).' to '.($target->name ?? 'My Drive').'.');
    }

    public function star(Request $request): RedirectResponse
    {
        $request->validate(['starred' => ['required', 'boolean']]);

        $nodes = $this->selected($request);

        Node::whereIn('id', $nodes->modelKeys())->update([
            'starred_at' => $request->boolean('starred') ? now() : null,
        ]);

        return back();
    }

    public function trash(Request $request): RedirectResponse
    {
        $nodes = $this->selected($request);

        $this->drive->trash($nodes);

        return back()->with('success', 'Moved '.$this->describe($nodes).' to trash.');
    }

    public function restore(Request $request): RedirectResponse
    {
        $nodes = $this->selected($request, trashed: true);

        $this->drive->restore($request->user(), $nodes);

        return back()->with('success', 'Restored '.$this->describe($nodes).'.');
    }

    public function destroy(Request $request): RedirectResponse
    {
        $nodes = $this->selected($request, trashed: true);

        $this->drive->forceDelete($nodes);

        return back()->with('success', 'Deleted '.$this->describe($nodes).' forever.');
    }

    public function emptyTrash(Request $request): RedirectResponse
    {
        $nodes = Node::onlyTrashed()->ownedBy($request->user())->get(['id']);

        $this->drive->forceDelete($nodes);

        return back()->with('success', 'Trash emptied.');
    }

    /**
     * The request's "ids", limited to nodes the user owns.
     *
     * @return Collection<int, Node>
     */
    private function selected(Request $request, bool $trashed = false): Collection
    {
        $data = $request->validate([
            'ids' => ['required', 'array', 'min:1', 'max:5000'],
            'ids.*' => ['string'],
        ]);

        $query = $trashed ? Node::onlyTrashed() : Node::query();

        return $query->ownedBy($request->user())->whereIn('id', $data['ids'])->get();
    }

    /**
     * @param  Collection<int, Node>  $nodes
     */
    private function describe(Collection $nodes): string
    {
        return $nodes->count() === 1
            ? '"'.$nodes->first()->name.'"'
            : $nodes->count().' '.Str::plural('item', $nodes->count());
    }
}
