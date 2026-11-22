<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * A file or a folder. Folders form a tree through parent_id; files point
 * at an ID-based key on the configured disk, so renames and moves never
 * touch the stored bytes.
 *
 * @property string $id
 * @property int $user_id
 * @property string|null $parent_id
 * @property string $type
 * @property string $name
 * @property string|null $disk
 * @property string|null $path
 * @property string|null $mime
 * @property string|null $extension
 * @property int $size
 * @property string|null $checksum
 * @property string|null $thumbnail_path
 * @property CarbonImmutable|null $starred_at
 * @property CarbonImmutable|null $last_opened_at
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 * @property CarbonImmutable|null $deleted_at
 */
#[Fillable([
    'user_id', 'parent_id', 'type', 'name', 'disk', 'path', 'mime',
    'extension', 'size', 'checksum', 'thumbnail_path', 'starred_at', 'last_opened_at',
])]
class Node extends Model
{
    use HasUlids, SoftDeletes;

    public const TYPE_FILE = 'file';

    public const TYPE_FOLDER = 'folder';

    /**
     * Extensions shown in the code/text viewer even when the detected
     * mime type is generic.
     */
    public const TEXT_EXTENSIONS = [
        'txt', 'md', 'markdown', 'json', 'xml', 'yml', 'yaml', 'toml', 'ini', 'env', 'csv', 'log',
        'php', 'js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs', 'vue', 'svelte', 'html', 'htm', 'css', 'scss',
        'sass', 'less', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'swift', 'c', 'h', 'cpp', 'hpp', 'cs',
        'sh', 'bash', 'zsh', 'ps1', 'bat', 'sql', 'graphql', 'dockerfile', 'gitignore', 'editorconfig',
        'lock', 'conf', 'blade', 'twig', 'dart', 'lua', 'r', 'pl', 'scala', 'ex', 'exs', 'erl', 'svg',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'size' => 'integer',
            'starred_at' => 'datetime',
            'last_opened_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * @return BelongsTo<Node, $this>
     */
    public function parent(): BelongsTo
    {
        return $this->belongsTo(Node::class, 'parent_id');
    }

    /**
     * @return HasMany<Node, $this>
     */
    public function children(): HasMany
    {
        return $this->hasMany(Node::class, 'parent_id');
    }

    /**
     * @return HasOne<Share, $this>
     */
    public function share(): HasOne
    {
        return $this->hasOne(Share::class);
    }

    public function isFolder(): bool
    {
        return $this->type === self::TYPE_FOLDER;
    }

    public function isFile(): bool
    {
        return $this->type === self::TYPE_FILE;
    }

    /**
     * @param  Builder<Node>  $query
     */
    public function scopeOwnedBy(Builder $query, User $user): void
    {
        $query->where('user_id', $user->id);
    }

    /**
     * @param  Builder<Node>  $query
     */
    public function scopeInFolder(Builder $query, ?string $parentId): void
    {
        $parentId === null ? $query->whereNull('parent_id') : $query->where('parent_id', $parentId);
    }

    /**
     * The broad category used to pick an icon and a viewer.
     */
    public function kind(): string
    {
        if ($this->isFolder()) {
            return 'folder';
        }

        $mime = (string) $this->mime;
        $ext = strtolower((string) $this->extension);

        return match (true) {
            $ext === 'svg' => 'image',
            str_starts_with($mime, 'image/') => 'image',
            str_starts_with($mime, 'video/') => 'video',
            str_starts_with($mime, 'audio/') => 'audio',
            $mime === 'application/pdf' || $ext === 'pdf' => 'pdf',
            in_array($ext, ['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz'], true) => 'archive',
            str_starts_with($mime, 'text/') || in_array($ext, self::TEXT_EXTENSIONS, true)
                || in_array($mime, ['application/json', 'application/xml', 'application/javascript', 'application/x-httpd-php'], true) => 'text',
            in_array($ext, ['doc', 'docx', 'odt', 'rtf'], true) => 'document',
            in_array($ext, ['xls', 'xlsx', 'ods'], true) => 'spreadsheet',
            in_array($ext, ['ppt', 'pptx', 'odp'], true) => 'presentation',
            default => 'other',
        };
    }

    /**
     * IDs of every node below this one, at any depth, trashed or not.
     *
     * @return Collection<int, string>
     */
    public function descendantIds(): Collection
    {
        return self::descendantIdsOf([$this->id]);
    }

    /**
     * @param  array<int, string>  $ids
     * @return Collection<int, string>
     */
    public static function descendantIdsOf(array $ids): Collection
    {
        if ($ids === []) {
            return collect();
        }

        $placeholders = implode(',', array_fill(0, count($ids), '?'));

        $rows = DB::select(
            "with recursive tree(id) as (
                select id from nodes where parent_id in ({$placeholders})
                union all
                select n.id from nodes n inner join tree t on n.parent_id = t.id
            ) select id from tree",
            $ids,
        );

        return collect($rows)->pluck('id');
    }

    /**
     * Folders from the root down to (and excluding) this node.
     *
     * @return Collection<int, object{id: string, name: string}>
     */
    public function ancestors(): Collection
    {
        if ($this->parent_id === null) {
            return collect();
        }

        $rows = DB::select(
            'with recursive up(id, parent_id, name, depth) as (
                select id, parent_id, name, 0 from nodes where id = ?
                union all
                select n.id, n.parent_id, n.name, up.depth + 1 from nodes n inner join up on n.id = up.parent_id
            ) select id, name from up order by depth desc',
            [$this->parent_id],
        );

        return collect($rows);
    }

    /**
     * Whether this node sits somewhere inside the given folder.
     */
    public function isInside(Node $folder): bool
    {
        return $this->ancestors()->contains(fn (object $row) => $row->id === $folder->id);
    }
}
