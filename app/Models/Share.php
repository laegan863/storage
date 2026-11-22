<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A public link to a file or folder.
 *
 * @property int $id
 * @property int $user_id
 * @property string $node_id
 * @property string $token
 * @property string|null $password
 * @property bool $allow_download
 * @property CarbonImmutable|null $expires_at
 * @property int $views
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 */
#[Fillable(['user_id', 'node_id', 'token', 'password', 'allow_download', 'expires_at'])]
#[Hidden(['password'])]
class Share extends Model
{
    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'allow_download' => 'boolean',
            'expires_at' => 'datetime',
            'views' => 'integer',
        ];
    }

    /**
     * @return BelongsTo<Node, $this>
     */
    public function node(): BelongsTo
    {
        return $this->belongsTo(Node::class);
    }

    public function isExpired(): bool
    {
        return $this->expires_at !== null && $this->expires_at->isPast();
    }

    public function url(): string
    {
        return route('share.show', $this->token);
    }
}
