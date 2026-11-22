<?php

namespace App\Services\Drive;

use App\Models\Node;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\HeaderUtils;
use Symfony\Component\HttpFoundation\StreamedResponse;
use ZipStream\ZipStream;

/**
 * Streams folders and selections as a zip without building it in memory
 * or on disk first, so whole projects download straight away.
 */
class ZipStreamer
{
    /**
     * @param  Collection<int, Node>  $roots  Live (non-trashed) nodes to include.
     */
    public function stream(Collection $roots, string $filename): StreamedResponse
    {
        $entries = $this->entries($roots);

        return new StreamedResponse(function () use ($entries) {
            set_time_limit(0);

            $zip = new ZipStream(sendHttpHeaders: false, defaultEnableZeroHeader: true, flushOutput: true);

            foreach ($entries as [$path, $node]) {
                if ($node->isFolder()) {
                    $zip->addDirectory(fileName: $path);

                    continue;
                }

                $stream = Storage::disk($node->disk ?? config('drive.disk'))->readStream((string) $node->path);

                if (! is_resource($stream)) {
                    continue;
                }

                $zip->addFileFromStream(
                    fileName: $path,
                    stream: $stream,
                    lastModificationDateTime: $node->updated_at?->toDateTime(),
                );

                fclose($stream);
            }

            $zip->finish();
        }, 200, [
            'Content-Type' => 'application/zip',
            'Content-Disposition' => HeaderUtils::makeDisposition('attachment', $filename, 'download.zip'),
            'X-Accel-Buffering' => 'no',
            'Cache-Control' => 'no-store',
        ]);
    }

    /**
     * Flatten the roots into [zip path, node] pairs.
     *
     * @param  Collection<int, Node>  $roots
     * @return array<int, array{0: string, 1: Node}>
     */
    private function entries(Collection $roots): array
    {
        $folderIds = $roots->filter->isFolder()->pluck('id')->all();
        $descendants = Node::whereIn('id', Node::descendantIdsOf($folderIds))
            ->get(['id', 'parent_id', 'type', 'name', 'disk', 'path', 'updated_at'])
            ->groupBy('parent_id');

        $entries = [];
        $walk = function (Node $node, string $prefix) use (&$walk, &$entries, $descendants) {
            $path = $prefix.$node->name;

            if ($node->isFile()) {
                $entries[] = [$path, $node];

                return;
            }

            $children = $descendants->get($node->id, collect());

            if ($children->isEmpty()) {
                $entries[] = [$path.'/', $node];
            }

            foreach ($children as $child) {
                $walk($child, $path.'/');
            }
        };

        foreach ($roots as $root) {
            $walk($root, '');
        }

        return $entries;
    }
}
