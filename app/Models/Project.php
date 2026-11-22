<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/**
 * A website published from a folder in a user's drive.
 *
 * @property int $id
 * @property int $user_id
 * @property string $node_id
 * @property string $name
 * @property string $slug
 * @property bool $published
 * @property bool $spa
 * @property bool $indexable
 * @property string|null $entry_dir
 * @property int $views
 * @property CarbonImmutable|null $published_at
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 */
#[Fillable(['user_id', 'node_id', 'name', 'slug', 'published', 'spa', 'indexable', 'entry_dir', 'published_at'])]
class Project extends Model
{
    /**
     * Slugs that stay reserved in case sites ever move to subdomains.
     */
    public const RESERVED_SLUGS = ['www', 'api', 'admin', 'app', 'mail', 'ftp', 'drive', 'sites', 'static', 'cdn'];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'published' => 'boolean',
            'spa' => 'boolean',
            'indexable' => 'boolean',
            'views' => 'integer',
            'published_at' => 'datetime',
        ];
    }

    /**
     * A long random address that can't be guessed or enumerated.
     */
    public static function randomSlug(): string
    {
        do {
            $slug = strtolower(Str::random(16));
        } while (static::where('slug', $slug)->exists());

        return $slug;
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * The project's folder; null while the folder is in the trash.
     *
     * @return BelongsTo<Node, $this>
     */
    public function node(): BelongsTo
    {
        return $this->belongsTo(Node::class);
    }

    /**
     * The project's folder, including when it's in the trash.
     *
     * @return BelongsTo<Node, $this>
     */
    public function folder(): BelongsTo
    {
        return $this->belongsTo(Node::class, 'node_id')->withTrashed();
    }

    /**
     * Public address of the site, always ending in a slash.
     */
    public function url(): string
    {
        $host = config('drive.sites.host');

        if (! $host) {
            // url() trims trailing slashes, but a site's relative links need this one.
            return url('/sites/'.$this->slug).'/';
        }

        $app = parse_url((string) config('app.url'));
        $port = isset($app['port']) ? ':'.$app['port'] : '';

        return ($app['scheme'] ?? 'https').'://'.$host.$port.'/sites/'.$this->slug.'/';
    }
}
