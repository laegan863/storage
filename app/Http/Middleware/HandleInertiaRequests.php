<?php

namespace App\Http\Middleware;

use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();

        return [
            ...parent::share($request),
            'name' => config('app.name'),
            'auth' => [
                'user' => $user?->only(['id', 'name', 'email']),
            ],
            'storage' => fn () => $user === null ? null : [
                'used' => $user->storageUsed(),
                'quota' => $user->storageQuota(),
            ],
            'uploads' => [
                'chunk_size' => config('drive.chunk_size'),
                'max_file_size' => config('drive.max_file_size'),
            ],
            // The key lets the client toast each flash exactly once.
            'flash' => fn () => [
                'success' => $request->session()->get('success'),
                'error' => $request->session()->get('error'),
                'key' => $request->session()->hasAny(['success', 'error']) ? Str::random(8) : null,
            ],
        ];
    }
}
