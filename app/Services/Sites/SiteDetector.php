<?php

namespace App\Services\Sites;

use App\Models\Node;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Storage;

/**
 * Finds the folder inside a project that holds the built website, so
 * users can upload "dist", "build" or the whole project and it still works.
 */
class SiteDetector
{
    private const BUILD_DIRS = ['dist', 'build', 'out', 'docs'];

    private const SOURCE_HINT = 'This looks like a source project, not a built site. Run your build (for example "npm run build") and upload the dist or build folder.';

    /**
     * @return array{dir: string|null, problem: string|null}
     *                                                       dir is relative to the project folder ("" when index.html sits at the top).
     */
    public function detect(Node $folder): array
    {
        return $this->inspect($folder, '', 0);
    }

    /**
     * @return array{dir: string|null, problem: string|null}
     */
    private function inspect(Node $folder, string $prefix, int $depth): array
    {
        /** @var Collection<string, Node> $children */
        $children = Node::where('parent_id', $folder->id)
            ->get(['id', 'type', 'name', 'disk', 'path'])
            ->keyBy(fn (Node $node) => strtolower($node->name));

        foreach (self::BUILD_DIRS as $name) {
            $dir = $children->get($name);

            if ($dir?->isFolder() && $this->hasIndex($dir)) {
                return ['dir' => $prefix.$dir->name, 'problem' => null];
            }
        }

        $index = $children->get('index.html');

        if ($index?->isFile()) {
            if ($children->has('package.json') && $this->looksLikeSource($index)) {
                return ['dir' => null, 'problem' => self::SOURCE_HINT];
            }

            return ['dir' => rtrim($prefix, '/'), 'problem' => null];
        }

        $folders = $children->filter(fn (Node $node) => $node->isFolder()
            && ! in_array(strtolower($node->name), ['node_modules', '.git'], true));

        // A zip or folder upload often adds one wrapper folder around the site.
        if ($depth < 1 && $folders->count() === 1) {
            $wrapper = $folders->first();

            return $this->inspect($wrapper, $prefix.$wrapper->name.'/', $depth + 1);
        }

        return [
            'dir' => null,
            'problem' => $children->has('package.json')
                ? self::SOURCE_HINT
                : 'No index.html found yet. Upload your built site, a folder or a zip with index.html in it.',
        ];
    }

    private function hasIndex(Node $folder): bool
    {
        return Node::where('parent_id', $folder->id)
            ->where('type', Node::TYPE_FILE)
            ->whereRaw('lower(name) = ?', ['index.html'])
            ->exists();
    }

    /**
     * A source index.html loads /src/main.jsx; a built one loads hashed bundles.
     */
    private function looksLikeSource(Node $index): bool
    {
        $html = (string) Storage::disk($index->disk ?? config('drive.disk'))->get((string) $index->path);

        return (bool) preg_match('~<script[^>]+src=["\']/?src/~i', $html);
    }
}
