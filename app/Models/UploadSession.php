<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;

/**
 * An in-progress chunked upload. Received chunks live on the chunk disk
 * under chunks/{id}/{index} until the upload is completed.
 *
 * @property string $id
 * @property int $user_id
 * @property string|null $parent_id
 * @property string $name
 * @property int $size
 * @property int $chunk_size
 * @property int $total_chunks
 * @property string|null $fingerprint
 * @property bool $replace
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 */
#[Fillable(['user_id', 'parent_id', 'name', 'size', 'chunk_size', 'total_chunks', 'fingerprint', 'replace'])]
class UploadSession extends Model
{
    use HasUlids;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'size' => 'integer',
            'chunk_size' => 'integer',
            'total_chunks' => 'integer',
            'replace' => 'boolean',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function directory(): string
    {
        return 'chunks/'.$this->id;
    }

    public function chunkPath(int $index): string
    {
        return $this->directory().'/'.$index;
    }

    /**
     * Indexes of chunks already stored.
     *
     * @return array<int, int>
     */
    public function receivedChunks(): array
    {
        $disk = Storage::disk(config('drive.chunk_disk'));

        return collect($disk->files($this->directory()))
            ->map(fn (string $path) => (int) basename($path))
            ->sort()
            ->values()
            ->all();
    }

    public function discardChunks(): void
    {
        Storage::disk(config('drive.chunk_disk'))->deleteDirectory($this->directory());
    }
}
