<?php

namespace App\Http\Controllers;

use App\Models\Node;
use App\Models\Project;
use App\Services\Sites\SiteServer;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Public, anonymous serving of published projects at /sites/{slug}/...
 */
class SiteController extends Controller
{
    public function __construct(private SiteServer $server) {}

    public function __invoke(Request $request, string $slug, string $path = ''): Response
    {
        $project = Project::where('slug', $slug)->where('published', true)->first();
        abort_if($project === null, 404);

        $query = $request->getQueryString() ? '?'.$request->getQueryString() : '';

        // Keep sites on their own hostname so their scripts can't reach the app's cookies.
        $host = config('drive.sites.host');

        if ($host && $request->getHost() !== $host) {
            return redirect()->away($project->url().ltrim($path, '/').$query);
        }

        // Relative links need the trailing slash on the site's home page.
        if ($path === '' && ! str_ends_with($request->getPathInfo(), '/')) {
            return redirect()->to($request->url().'/'.$query);
        }

        $node = $this->server->locate($project, $path);

        if ($node?->isFolder()) {
            if ($path !== '' && ! str_ends_with($path, '/')) {
                return redirect()->to($request->url().'/'.$query);
            }

            $node = $this->server->indexOf($node);
        }

        // Single-page apps handle their own routes: unknown paths get index.html.
        if ($node === null && $project->spa && ! str_contains(basename($path), '.')) {
            $root = $this->server->locate($project, '');
            $node = $root ? $this->server->indexOf($root) : null;
        }

        if ($node === null) {
            $notFound = $this->server->locate($project, '404.html');

            abort_unless($notFound instanceof Node && $notFound->isFile(), 404);

            return $this->server->respond($project, $notFound, 404);
        }

        if ($request->isMethod('GET') && preg_match('/\.html?$/i', $node->name)) {
            Project::whereKey($project->id)->increment('views');
        }

        return $this->server->respond($project, $node);
    }
}
