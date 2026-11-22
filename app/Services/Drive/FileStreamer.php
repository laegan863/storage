<?php

namespace App\Services\Drive;

use App\Models\Node;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Support\Facades\Storage;
use League\Flysystem\Local\LocalFilesystemAdapter;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\HeaderUtils;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Serves stored files to the browser. Local disks get range requests for
 * free (video seeking); cloud disks redirect to a short-lived signed URL.
 */
class FileStreamer
{
    /**
     * Mime types that are safe to render inline on our own origin.
     */
    private const INLINE_SAFE = [
        'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif', 'image/bmp',
        'application/pdf',
    ];

    public function inline(Node $node): Response
    {
        return $this->respond($node, $this->canRenderInline($node) ? 'inline' : 'attachment');
    }

    public function download(Node $node): Response
    {
        return $this->respond($node, 'attachment');
    }

    public function thumbnail(Node $node): Response
    {
        abort_if($node->thumbnail_path === null, 404);

        $disk = $this->disk($node);

        return $disk->response($node->thumbnail_path, null, [
            'Content-Type' => 'image/webp',
            'Cache-Control' => 'private, max-age=604800',
        ]);
    }

    /**
     * The file's text for the code viewer, or null when it's too large.
     */
    public function text(Node $node): ?string
    {
        if ($node->size > config('drive.text_preview_max')) {
            return null;
        }

        $contents = (string) $this->disk($node)->get((string) $node->path);

        return mb_check_encoding($contents, 'UTF-8') ? $contents : mb_convert_encoding($contents, 'UTF-8', 'ISO-8859-1');
    }

    private function respond(Node $node, string $disposition): Response
    {
        abort_unless($node->isFile() && $node->path !== null, 404);

        $disk = $this->disk($node);
        abort_unless($disk->exists($node->path), 404, 'The stored file is missing.');

        $node->forceFill(['last_opened_at' => now()])->saveQuietly();

        $mime = $disposition === 'inline' ? (string) $node->mime : 'application/octet-stream';
        $contentDisposition = HeaderUtils::makeDisposition($disposition, $node->name, $this->asciiFallback($node->name));

        if ($this->isLocal($disk)) {
            $response = new BinaryFileResponse($disk->path($node->path), 200, [
                'Content-Type' => $mime,
                'Content-Disposition' => $contentDisposition,
            ], true, null, false, true);

            return $this->secure($response, $node, $disposition);
        }

        if ($disk->providesTemporaryUrls()) {
            return redirect()->away($disk->temporaryUrl($node->path, now()->addMinutes(10), [
                'ResponseContentType' => $mime,
                'ResponseContentDisposition' => $contentDisposition,
            ]));
        }

        /** @var StreamedResponse $response */
        $response = $disk->response($node->path, $node->name, ['Content-Type' => $mime], $disposition);

        return $this->secure($response, $node, $disposition);
    }

    /**
     * Uploaded content must never run script on our origin.
     */
    private function secure(Response $response, Node $node, string $disposition): Response
    {
        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('Cache-Control', 'private, max-age=3600');

        if ($disposition === 'inline' && $node->mime !== 'application/pdf') {
            $response->headers->set('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; sandbox");
        }

        return $response;
    }

    private function canRenderInline(Node $node): bool
    {
        $mime = (string) $node->mime;

        return in_array($mime, self::INLINE_SAFE, true)
            || str_starts_with($mime, 'video/')
            || str_starts_with($mime, 'audio/');
    }

    private function disk(Node $node): FilesystemAdapter
    {
        /** @var FilesystemAdapter */
        return Storage::disk($node->disk ?? config('drive.disk'));
    }

    private function isLocal(FilesystemAdapter $disk): bool
    {
        return $disk->getAdapter() instanceof LocalFilesystemAdapter;
    }

    private function asciiFallback(string $name): string
    {
        $ascii = preg_replace('/[^\x20-\x7E]/', '_', $name) ?? 'download';

        return str_replace(['%', '/', '\\', '"'], '_', $ascii);
    }
}
