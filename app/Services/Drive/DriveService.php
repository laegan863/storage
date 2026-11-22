<?php

namespace App\Services\Drive;

use App\Jobs\GenerateThumbnail;
use App\Models\Node;
use App\Models\User;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;

class DriveService
{
    public function disk(?string $name = null): Filesystem
    {
        return Storage::disk($name ?? config('drive.disk'));
    }

    /**
     * Strip path separators and control characters from a user-supplied name.
     */
    public function sanitizeName(string $name): string
    {
        $name = preg_replace('/[\x00-\x1F\x7F\/\\\\]/u', '', $name) ?? '';
        $name = trim($name);

        if ($name === '' || $name === '.' || $name === '..') {
            throw ValidationException::withMessages(['name' => 'Please enter a valid name.']);
        }

        return Str::limit($name, 255, '');
    }

    /**
     * Find the folder a user is working in, or null for the root.
     */
    public function folderFor(User $user, ?string $folderId): ?Node
    {
        if ($folderId === null || $folderId === '') {
            return null;
        }

        $folder = Node::ownedBy($user)->where('type', Node::TYPE_FOLDER)->find($folderId);

        if ($folder === null) {
            throw ValidationException::withMessages(['parent_id' => 'That folder no longer exists.']);
        }

        return $folder;
    }

    public function nameTaken(User $user, ?string $parentId, string $name, ?string $exceptId = null): bool
    {
        return Node::ownedBy($user)
            ->inFolder($parentId)
            ->whereRaw('lower(name) = ?', [mb_strtolower($name)])
            ->when($exceptId, fn ($query) => $query->whereKeyNot($exceptId))
            ->exists();
    }

    /**
     * Return the name, or "name (n).ext" when a sibling already uses it.
     */
    public function uniqueName(User $user, ?string $parentId, string $name, ?string $exceptId = null): string
    {
        if (! $this->nameTaken($user, $parentId, $name, $exceptId)) {
            return $name;
        }

        $extension = pathinfo($name, PATHINFO_EXTENSION);
        $base = $extension !== '' && ! str_starts_with($name, '.')
            ? Str::beforeLast($name, '.'.$extension)
            : $name;
        $suffix = $base === $name ? '' : '.'.$extension;

        for ($i = 1; ; $i++) {
            $candidate = "{$base} ({$i}){$suffix}";

            if (! $this->nameTaken($user, $parentId, $candidate, $exceptId)) {
                return $candidate;
            }
        }
    }

    public function createFolder(User $user, ?Node $parent, string $name): Node
    {
        $name = $this->sanitizeName($name);

        return Node::create([
            'user_id' => $user->id,
            'parent_id' => $parent?->id,
            'type' => Node::TYPE_FOLDER,
            'name' => $this->uniqueName($user, $parent?->id, $name),
        ]);
    }

    /**
     * Resolve a relative path such as "project/src/components" below the
     * parent, reusing folders that already exist so repeat uploads merge.
     */
    public function ensureFolderPath(User $user, ?Node $parent, string $path): ?Node
    {
        $current = $parent;

        foreach (array_filter(explode('/', str_replace('\\', '/', $path)), fn ($part) => $part !== '') as $segment) {
            $segment = $this->sanitizeName($segment);

            $existing = Node::ownedBy($user)
                ->inFolder($current?->id)
                ->where('type', Node::TYPE_FOLDER)
                ->whereRaw('lower(name) = ?', [mb_strtolower($segment)])
                ->first();

            $current = $existing ?? Node::create([
                'user_id' => $user->id,
                'parent_id' => $current?->id,
                'type' => Node::TYPE_FOLDER,
                'name' => $this->uniqueName($user, $current?->id, $segment),
            ]);
        }

        return $current;
    }

    /**
     * Copy a local file into the drive disk and record it.
     */
    public function storeFile(User $user, ?Node $parent, string $name, string $localPath): Node
    {
        $name = $this->sanitizeName($name);
        $size = (int) filesize($localPath);

        $this->assertQuota($user, $size);

        $id = strtolower((string) Str::ulid());
        $path = "users/{$user->id}/".substr($id, -2)."/{$id}";
        $diskName = config('drive.disk');

        $stream = fopen($localPath, 'rb');

        if ($stream === false) {
            throw new RuntimeException("Could not read uploaded file {$localPath}.");
        }

        $this->disk($diskName)->writeStream($path, $stream);

        if (is_resource($stream)) {
            fclose($stream);
        }

        $node = Node::create([
            'id' => $id,
            'user_id' => $user->id,
            'parent_id' => $parent?->id,
            'type' => Node::TYPE_FILE,
            'name' => $this->uniqueName($user, $parent?->id, $name),
            'disk' => $diskName,
            'path' => $path,
            'mime' => $this->detectMime($localPath, $name),
            'extension' => Str::limit(strtolower(pathinfo($name, PATHINFO_EXTENSION)), 32, '') ?: null,
            'size' => $size,
            'checksum' => hash_file('xxh128', $localPath) ?: null,
        ]);

        if ($node->kind() === 'image' && $node->extension !== 'svg' && $size <= config('drive.thumbnail_max_source')) {
            GenerateThumbnail::dispatchAfterResponse($node);
        }

        return $node;
    }

    /**
     * Like storeFile, but a file with the same name in the folder is
     * overwritten instead of getting a "(1)" copy. Used when re-uploading
     * a rebuilt site.
     */
    public function replaceFile(User $user, ?Node $parent, string $name, string $localPath): Node
    {
        $name = $this->sanitizeName($name);

        $existing = Node::ownedBy($user)
            ->inFolder($parent?->id)
            ->where('type', Node::TYPE_FILE)
            ->whereRaw('lower(name) = ?', [mb_strtolower($name)])
            ->get();

        // Only the growth counts against the quota, since the old copy goes away.
        $this->assertQuota($user, max(0, (int) filesize($localPath) - (int) $existing->sum('size')));

        $this->forceDelete($existing);

        return $this->storeFile($user, $parent, $name, $localPath);
    }

    public function rename(Node $node, string $name): Node
    {
        $name = $this->sanitizeName($name);

        if ($this->nameTaken($node->user, $node->parent_id, $name, $node->id)) {
            throw ValidationException::withMessages(['name' => 'An item with that name already exists here.']);
        }

        $node->update([
            'name' => $name,
            'extension' => $node->isFile()
                ? (Str::limit(strtolower(pathinfo($name, PATHINFO_EXTENSION)), 32, '') ?: null)
                : null,
        ]);

        return $node;
    }

    /**
     * @param  Collection<int, Node>  $nodes
     */
    public function move(User $user, Collection $nodes, ?Node $target): void
    {
        DB::transaction(function () use ($user, $nodes, $target) {
            foreach ($nodes as $node) {
                if ($target !== null && ($node->id === $target->id || $target->isInside($node))) {
                    throw ValidationException::withMessages([
                        'parent_id' => "You can't move \"{$node->name}\" into itself.",
                    ]);
                }

                if ($node->parent_id === $target?->id) {
                    continue;
                }

                $node->update([
                    'parent_id' => $target?->id,
                    'name' => $this->uniqueName($user, $target?->id, $node->name, $node->id),
                ]);
            }
        });
    }

    /**
     * Soft-delete nodes and everything inside them with one shared
     * timestamp, so a restore brings back exactly that batch.
     *
     * @param  Collection<int, Node>  $nodes
     */
    public function trash(Collection $nodes): void
    {
        $now = now();

        DB::transaction(function () use ($nodes, $now) {
            foreach ($nodes as $node) {
                $ids = $node->descendantIds()->push($node->id);

                Node::whereIn('id', $ids)->whereNull('deleted_at')->update(['deleted_at' => $now]);
            }
        });
    }

    /**
     * @param  Collection<int, Node>  $nodes  Trashed nodes.
     */
    public function restore(User $user, Collection $nodes): void
    {
        DB::transaction(function () use ($user, $nodes) {
            foreach ($nodes as $node) {
                if ($node->deleted_at === null) {
                    continue;
                }

                $parentAlive = $node->parent_id !== null
                    && Node::ownedBy($user)->whereKey($node->parent_id)->exists();
                $parentId = $parentAlive ? $node->parent_id : null;

                Node::withTrashed()
                    ->whereIn('id', $node->descendantIds())
                    ->where('deleted_at', $node->deleted_at)
                    ->update(['deleted_at' => null]);

                $node->forceFill([
                    'deleted_at' => null,
                    'parent_id' => $parentId,
                    'name' => $this->uniqueName($user, $parentId, $node->name, $node->id),
                ])->save();
            }
        });
    }

    /**
     * Permanently remove nodes, their descendants and the stored bytes.
     *
     * @param  Collection<int, Node>  $nodes
     */
    public function forceDelete(Collection $nodes): void
    {
        $ids = $nodes->pluck('id');
        $ids = $ids->merge(Node::descendantIdsOf($ids->all()))->unique()->values();

        $ids->chunk(500)->each(function (Collection $chunk) {
            Node::withTrashed()
                ->whereIn('id', $chunk)
                ->where('type', Node::TYPE_FILE)
                ->get(['id', 'disk', 'path', 'thumbnail_path'])
                ->groupBy('disk')
                ->each(function (Collection $files, string $disk) {
                    $paths = $files->pluck('path')->merge($files->pluck('thumbnail_path'))->filter()->all();
                    $this->disk($disk)->delete($paths);
                });
        });

        DB::transaction(function () use ($ids) {
            $ids->chunk(500)->each(fn (Collection $chunk) => Node::withTrashed()->whereIn('id', $chunk)->forceDelete());
        });
    }

    public function assertQuota(User $user, int $bytes): void
    {
        $quota = $user->storageQuota();

        if ($quota !== null && $user->storageUsed() + $bytes > $quota) {
            throw ValidationException::withMessages(['file' => 'Not enough storage space left for this file.']);
        }
    }

    private function detectMime(string $localPath, string $name): string
    {
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($localPath) ?: 'application/octet-stream';

        // finfo can't tell these apart from plain text or generic binaries.
        $byExtension = [
            'svg' => 'image/svg+xml',
            'css' => 'text/css',
            'js' => 'text/javascript',
            'mjs' => 'text/javascript',
            'json' => 'application/json',
            'md' => 'text/markdown',
            'mp4' => 'video/mp4',
            'webm' => 'video/webm',
            'mp3' => 'audio/mpeg',
        ];

        $extension = strtolower(pathinfo($name, PATHINFO_EXTENSION));

        if (isset($byExtension[$extension]) && in_array($mime, ['text/plain', 'application/octet-stream', 'text/html'], true)) {
            return $byExtension[$extension];
        }

        return $mime;
    }
}
