<?php

namespace App\Http\Controllers;

use App\Http\Resources\NodeResource;
use App\Models\Node;
use App\Models\Share;
use App\Services\Drive\FileStreamer;
use App\Services\Drive\ZipStreamer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/**
 * Public, read-only access to a shared file or folder through its token.
 */
class PublicShareController extends Controller
{
    public function __construct(private FileStreamer $files, private ZipStreamer $zips) {}

    public function show(Request $request, string $token, ?string $folder = null): Response
    {
        $share = $this->resolve($token);

        if (! $this->unlocked($request, $share)) {
            return Inertia::render('share/password', [
                'token' => $share->token,
                'name' => $share->node->name,
            ])->toResponse($request);
        }

        $root = $share->node;
        $current = $folder === null ? $root : $this->nodeInShare($share, $folder);
        abort_unless($current->isFolder() || $current->id === $root->id, 404);

        if ($folder === null && $request->isMethod('GET') && ! $request->header('X-Inertia')) {
            $share->increment('views');
        }

        $breadcrumbs = [];
        if ($current->id !== $root->id) {
            $ancestors = $current->ancestors();
            $rootIndex = $ancestors->search(fn (object $row) => $row->id === $root->id);
            abort_if($rootIndex === false, 404);

            $breadcrumbs = $ancestors->slice($rootIndex + 1)
                ->push((object) ['id' => $current->id, 'name' => $current->name])
                ->values();
        }

        return Inertia::render('share/show', [
            'share' => [
                'token' => $share->token,
                'allow_download' => $share->allow_download,
                'expires_at' => $share->expires_at?->toIso8601String(),
                'owner' => $share->node->user->name,
            ],
            'root' => NodeResource::make($root)->resolve(),
            'folder' => $current->isFolder() ? ['id' => $current->id, 'name' => $current->name] : null,
            'breadcrumbs' => $breadcrumbs,
            'items' => $current->isFolder()
                ? NodeResource::collection(Node::where('parent_id', $current->id)->get())->resolve()
                : [],
        ])->toResponse($request);
    }

    public function unlock(Request $request, string $token): RedirectResponse
    {
        $share = $this->resolve($token);
        $request->validate(['password' => ['required', 'string']]);

        if (! Hash::check($request->input('password'), (string) $share->password)) {
            throw ValidationException::withMessages(['password' => 'That password is incorrect.']);
        }

        $request->session()->put("shares.{$share->id}", true);

        return redirect()->route('share.show', $share->token);
    }

    public function view(Request $request, string $token, string $node): Response
    {
        return $this->files->inline($this->accessible($request, $token, $node));
    }

    public function text(Request $request, string $token, string $node): JsonResponse
    {
        return response()->json(['content' => $this->files->text($this->accessible($request, $token, $node))]);
    }

    public function thumbnail(Request $request, string $token, string $node): Response
    {
        return $this->files->thumbnail($this->accessible($request, $token, $node));
    }

    public function download(Request $request, string $token, string $node): Response
    {
        $item = $this->accessible($request, $token, $node, download: true);

        return $item->isFolder()
            ? $this->zips->stream(collect([$item]), $item->name.'.zip')
            : $this->files->download($item);
    }

    private function resolve(string $token): Share
    {
        $share = Share::where('token', $token)->with('node.user')->first();

        abort_if($share === null || $share->node === null || $share->isExpired(), 404);

        return $share;
    }

    private function unlocked(Request $request, Share $share): bool
    {
        return $share->password === null || $request->session()->get("shares.{$share->id}") === true;
    }

    private function accessible(Request $request, string $token, string $nodeId, bool $download = false): Node
    {
        $share = $this->resolve($token);

        abort_unless($this->unlocked($request, $share), 403);
        abort_if($download && ! $share->allow_download, 403);

        return $this->nodeInShare($share, $nodeId);
    }

    /**
     * The node must be the shared item itself or live inside it.
     */
    private function nodeInShare(Share $share, string $nodeId): Node
    {
        if ($nodeId === $share->node_id) {
            return $share->node;
        }

        $node = Node::where('user_id', $share->user_id)->find($nodeId);

        abort_if($node === null || ! $share->node->isFolder() || ! $node->isInside($share->node), 404);

        return $node;
    }
}
