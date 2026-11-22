<?php

namespace App\Services\Sites;

use App\Models\Node;
use App\Models\Project;
use Illuminate\Support\Facades\Storage;
use League\Flysystem\Local\LocalFilesystemAdapter;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\Response;

/**
 * Resolves a URL path inside a published project to a stored file and
 * serves it with the right content type.
 */
class SiteServer
{
    private const MIME = [
        'html' => 'text/html', 'htm' => 'text/html', 'css' => 'text/css',
        'js' => 'text/javascript', 'mjs' => 'text/javascript', 'json' => 'application/json',
        'map' => 'application/json', 'webmanifest' => 'application/manifest+json',
        'txt' => 'text/plain', 'xml' => 'application/xml', 'svg' => 'image/svg+xml',
        'png' => 'image/png', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'gif' => 'image/gif',
        'webp' => 'image/webp', 'avif' => 'image/avif', 'ico' => 'image/x-icon',
        'woff' => 'font/woff', 'woff2' => 'font/woff2', 'ttf' => 'font/ttf', 'otf' => 'font/otf',
        'mp4' => 'video/mp4', 'webm' => 'video/webm', 'mp3' => 'audio/mpeg', 'ogg' => 'audio/ogg',
        'wav' => 'audio/wav', 'pdf' => 'application/pdf', 'wasm' => 'application/wasm',
    ];

    private const TEXT_TYPES = ['text/html', 'text/css', 'text/javascript', 'text/plain', 'application/json', 'application/xml', 'image/svg+xml'];

    /**
     * The file or folder at $path (relative to the site root), or null.
     * An empty path returns the site's root folder.
     */
    public function locate(Project $project, string $path): ?Node
    {
        $current = $project->node;

        if ($current === null) {
            return null;
        }

        $entry = $this->segments((string) $project->entry_dir);
        $request = $this->segments($path);

        // Hidden files (.env, .git) are never served; .well-known is allowed.
        foreach ($request as $segment) {
            if ($segment === '..' || (str_starts_with($segment, '.') && $segment !== '.well-known')) {
                return null;
            }
        }

        foreach ([...$entry, ...$request] as $index => $segment) {
            if ($current->isFile()) {
                return null;
            }

            $current = $this->child($current, $segment);

            if ($current === null) {
                return null;
            }
        }

        return $current;
    }

    public function indexOf(Node $folder): ?Node
    {
        $index = Node::where('parent_id', $folder->id)
            ->where('type', Node::TYPE_FILE)
            ->whereRaw('lower(name) = ?', ['index.html'])
            ->first();

        return $index;
    }

    public function respond(Project $project, Node $node, int $status = 200): Response
    {
        $disk = Storage::disk($node->disk ?? config('drive.disk'));
        abort_unless($node->path !== null && $disk->exists($node->path), 404);

        $extension = strtolower(pathinfo($node->name, PATHINFO_EXTENSION));
        $mime = self::MIME[$extension] ?? ($node->mime ?: 'application/octet-stream');
        $contentType = in_array($mime, self::TEXT_TYPES, true) ? $mime.'; charset=utf-8' : $mime;
        $headers = [
            'Content-Type' => $contentType,
            // Pages are always re-checked so a re-published site shows up at once.
            'Cache-Control' => in_array($extension, ['html', 'htm'], true) ? 'no-cache' : 'public, max-age=120',
            'X-Content-Type-Options' => 'nosniff',
        ];

        // Unlisted by default: published sites stay out of search results unless the owner opts in.
        if (! $project->indexable) {
            $headers['X-Robots-Tag'] = 'noindex, nofollow, noarchive';
        }

        // Absolute "/assets/x.js" links would escape the /sites/slug/ prefix.
        if (in_array($extension, ['html', 'htm', 'css'], true) && $node->size <= 8 * 1024 * 1024) {
            $body = $this->rewriteRootLinks((string) $disk->get($node->path), $extension, $project->slug);

            return response($body, $status, $headers);
        }

        if ($disk->getAdapter() instanceof LocalFilesystemAdapter) {
            $response = new BinaryFileResponse($disk->path($node->path), $status, $headers, true, null, true, true);

            return $response;
        }

        return $disk->response($node->path, $node->name, $headers, 'inline');
    }

    /**
     * Point root-relative links ("/logo.svg") at the site's own prefix.
     */
    private function rewriteRootLinks(string $body, string $extension, string $slug): string
    {
        $prefix = '/sites/'.$slug.'/';
        $own = preg_quote('sites/'.$slug.'/', '~');

        if ($extension === 'css') {
            return (string) preg_replace('~url\(\s*([\'"]?)/(?!/)(?!'.$own.')~', 'url($1'.$prefix, $body);
        }

        return (string) preg_replace(
            '~(\s(?:src|href|action|poster|data-src)\s*=\s*)([\'"])/(?!/)(?!'.$own.')~i',
            '$1$2'.$prefix,
            $body,
        );
    }

    private function child(Node $parent, string $name): ?Node
    {
        return Node::where('parent_id', $parent->id)->where('name', $name)->first();
    }

    /**
     * @return array<int, string>
     */
    private function segments(string $path): array
    {
        return array_values(array_filter(
            explode('/', str_replace(['\\', "\0"], '/', $path)),
            fn (string $segment) => $segment !== '' && $segment !== '.',
        ));
    }
}
