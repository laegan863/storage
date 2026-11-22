<?php

namespace App\Http\Resources;

use App\Models\Node;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Node
 */
class NodeResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'type' => $this->type,
            'name' => $this->name,
            'kind' => $this->kind(),
            'mime' => $this->mime,
            'extension' => $this->extension,
            'size' => $this->size,
            'parent_id' => $this->parent_id,
            'starred' => $this->starred_at !== null,
            'has_thumbnail' => $this->thumbnail_path !== null,
            'shared' => $this->relationLoaded('share') && $this->share !== null,
            'location' => $this->when(
                $this->relationLoaded('parent'),
                fn () => $this->parent === null ? null : ['id' => $this->parent->id, 'name' => $this->parent->name],
            ),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'last_opened_at' => $this->last_opened_at?->toIso8601String(),
            'deleted_at' => $this->deleted_at?->toIso8601String(),
        ];
    }
}
