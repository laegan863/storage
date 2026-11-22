<?php

use App\Models\Node;
use App\Models\UploadSession;
use App\Models\User;
use App\Services\Drive\DriveService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Str;

use function Laravel\Prompts\password;

Artisan::command('drive:purge-trash', function (DriveService $drive) {
    $nodes = Node::onlyTrashed()
        ->where('deleted_at', '<', now()->subDays(config('drive.trash_days')))
        ->get(['id']);

    $drive->forceDelete($nodes);

    $this->info("Purged {$nodes->count()} trashed items.");
})->purpose('Permanently delete items that have been in the trash too long');

Artisan::command('drive:prune-uploads', function () {
    $stale = UploadSession::where('updated_at', '<', now()->subHours(config('drive.stale_upload_hours')))->get();

    $stale->each(function (UploadSession $upload) {
        $upload->discardChunks();
        $upload->delete();
    });

    $this->info("Pruned {$stale->count()} abandoned uploads.");
})->purpose('Remove chunks of uploads that were never completed');

Artisan::command('drive:user {email} {--name=}', function (string $email) {
    $user = User::firstOrNew(['email' => strtolower($email)]);
    $name = $this->option('name');
    $user->name = is_string($name) && $name !== '' ? $name : ($user->name ?? Str::before($email, '@'));
    $user->password = password(label: 'Password', required: true, validate: fn (string $value) => strlen($value) < 8 ? 'Use at least 8 characters.' : null);
    $user->save();

    $this->info(($user->wasRecentlyCreated ? 'Created' : 'Updated').' '.$user->email.'.');
})->purpose('Create a user or reset their password');

Schedule::command('drive:purge-trash')->daily();
Schedule::command('drive:prune-uploads')->hourly();
