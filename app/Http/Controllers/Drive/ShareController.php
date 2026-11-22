<?php

namespace App\Http\Controllers\Drive;

use App\Http\Controllers\Controller;
use App\Models\Node;
use App\Models\Share;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;

class ShareController extends Controller
{
    public function show(Node $node): JsonResponse
    {
        Gate::authorize('view', $node);

        return response()->json(['share' => $this->present($node->share)]);
    }

    public function update(Request $request, Node $node): JsonResponse
    {
        Gate::authorize('update', $node);

        $data = $request->validate([
            'allow_download' => ['required', 'boolean'],
            'expires_in_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'password' => ['nullable', 'string', 'min:4', 'max:255'],
            'remove_password' => ['sometimes', 'boolean'],
        ]);

        $share = $node->share ?? new Share([
            'user_id' => $node->user_id,
            'node_id' => $node->id,
            'token' => Str::random(40),
        ]);

        $share->allow_download = $data['allow_download'];
        if (! $request->boolean('keep_expiry')) {
            $share->expires_at = isset($data['expires_in_days']) ? now()->addDays($data['expires_in_days']) : null;
        }

        if (! empty($data['password'])) {
            $share->password = $data['password'];
        } elseif ($request->boolean('remove_password')) {
            $share->password = null;
        }

        $share->save();

        return response()->json(['share' => $this->present($share)]);
    }

    public function destroy(Node $node): JsonResponse
    {
        Gate::authorize('update', $node);

        $node->share?->delete();

        return response()->json(['share' => null]);
    }

    /**
     * @return array<string, mixed>|null
     */
    private function present(?Share $share): ?array
    {
        return $share === null ? null : [
            'url' => $share->url(),
            'allow_download' => $share->allow_download,
            'has_password' => $share->password !== null,
            'expires_at' => $share->expires_at?->toIso8601String(),
            'views' => $share->views ?? 0,
        ];
    }
}
