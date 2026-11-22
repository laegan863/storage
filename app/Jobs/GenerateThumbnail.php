<?php

namespace App\Jobs;

use App\Models\Node;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Intervention\Image\Drivers\Gd\Driver;
use Intervention\Image\Encoders\WebpEncoder;
use Intervention\Image\ImageManager;
use Throwable;

class GenerateThumbnail implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public function __construct(public Node $node) {}

    public function handle(): void
    {
        $node = $this->node;
        $disk = Storage::disk($node->disk ?? config('drive.disk'));
        $size = config('drive.thumbnail_size');

        try {
            $image = ImageManager::usingDriver(Driver::class)
                ->decodeBinary((string) $disk->get((string) $node->path))
                ->scaleDown($size, $size);

            $path = $node->path.'.thumb.webp';
            $disk->put($path, (string) $image->encode(new WebpEncoder(quality: 75)));

            $node->forceFill(['thumbnail_path' => $path])->saveQuietly();
        } catch (Throwable $e) {
            Log::info("Thumbnail skipped for node {$node->id}: {$e->getMessage()}");
        }
    }
}
