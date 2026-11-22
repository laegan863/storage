<?php

namespace App\Http\Controllers\Drive;

use App\Http\Controllers\Controller;
use App\Models\Node;
use App\Services\Drive\FileStreamer;
use App\Services\Drive\ZipStreamer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\Response;

class FileController extends Controller
{
    public function __construct(private FileStreamer $files, private ZipStreamer $zips) {}

    public function view(Node $node): Response
    {
        Gate::authorize('view', $node);

        return $this->files->inline($node);
    }

    public function download(Node $node): Response
    {
        Gate::authorize('view', $node);

        if ($node->isFolder()) {
            return $this->zips->stream(collect([$node]), $node->name.'.zip');
        }

        return $this->files->download($node);
    }

    public function thumbnail(Node $node): Response
    {
        Gate::authorize('view', $node);

        return $this->files->thumbnail($node);
    }

    public function text(Node $node): JsonResponse
    {
        Gate::authorize('view', $node);
        abort_unless($node->isFile(), 404);

        $node->forceFill(['last_opened_at' => now()])->saveQuietly();

        return response()->json(['content' => $this->files->text($node)]);
    }

    /**
     * Download several selected items as one zip.
     */
    public function zip(Request $request): Response
    {
        $data = $request->validate([
            'ids' => ['required', 'array', 'min:1', 'max:5000'],
            'ids.*' => ['string'],
        ]);

        $nodes = Node::ownedBy($request->user())->whereIn('id', $data['ids'])->get();
        abort_if($nodes->isEmpty(), 404);

        $name = $nodes->count() === 1 ? $nodes->first()->name : 'download-'.now()->format('Y-m-d-His');

        return $this->zips->stream($nodes, $name.'.zip');
    }
}
