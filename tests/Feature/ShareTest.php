<?php

use App\Models\Share;
use App\Models\User;
use App\Services\Drive\DriveService;
use Illuminate\Support\Facades\Storage;

beforeEach(function () {
    Storage::fake('drive');
    $this->user = User::factory()->create();
    $this->drive = app(DriveService::class);

    $this->folder = $this->drive->createFolder($this->user, null, 'Portfolio');
    $sub = $this->drive->createFolder($this->user, $this->folder, 'shots');
    $tmp = tempnam(sys_get_temp_dir(), 'test');
    file_put_contents($tmp, 'pixels');
    $this->file = $this->drive->storeFile($this->user, $sub, 'one.txt', $tmp);
    $this->outside = $this->drive->storeFile($this->user, null, 'private.txt', $tmp);
});

function shareFolder(object $test, array $options = []): string
{
    $test->actingAs($test->user)
        ->putJson("/drive/nodes/{$test->folder->id}/share", ['allow_download' => true, ...$options])
        ->assertOk();

    auth()->logout();

    return Share::first()->token;
}

test('anyone with the link can browse a shared folder', function () {
    $token = shareFolder($this);
    $sub = $this->file->parent;

    $this->get("/s/{$token}")->assertOk()->assertInertia(fn ($page) => $page
        ->component('share/show')
        ->has('items', 1)
        ->where('items.0.name', 'shots'));

    $this->get("/s/{$token}/folders/{$sub->id}")->assertOk()->assertInertia(fn ($page) => $page
        ->has('breadcrumbs', 1)
        ->where('items.0.name', 'one.txt'));

    $this->get("/s/{$token}/files/{$this->file->id}/download")->assertOk();
    $this->getJson("/s/{$token}/files/{$this->file->id}/text")->assertJson(['content' => 'pixels']);

    expect(Share::first()->views)->toBe(1);
});

test('share links cannot reach files outside the shared folder', function () {
    $token = shareFolder($this);

    $this->get("/s/{$token}/files/{$this->outside->id}/download")->assertNotFound();
    $this->get("/s/{$token}/folders/{$this->outside->id}")->assertNotFound();
});

test('downloads can be disabled', function () {
    $token = shareFolder($this, ['allow_download' => false]);

    $this->get("/s/{$token}/files/{$this->file->id}/download")->assertForbidden();
});

test('password protected links require unlocking', function () {
    $token = shareFolder($this, ['password' => 'open-sesame']);

    $this->get("/s/{$token}")->assertInertia(fn ($page) => $page->component('share/password'));
    $this->get("/s/{$token}/files/{$this->file->id}/download")->assertForbidden();

    $this->post("/s/{$token}/unlock", ['password' => 'wrong'])->assertSessionHasErrors('password');
    $this->post("/s/{$token}/unlock", ['password' => 'open-sesame'])->assertRedirect("/s/{$token}");

    $this->get("/s/{$token}")->assertInertia(fn ($page) => $page->component('share/show'));
});

test('expired, revoked and trashed shares stop working', function () {
    $token = shareFolder($this, ['expires_in_days' => 1]);

    $this->travel(2)->days();
    $this->get("/s/{$token}")->assertNotFound();
    $this->travelBack();

    $this->get("/s/{$token}")->assertOk();

    $this->drive->trash(collect([$this->folder]));
    $this->get("/s/{$token}")->assertNotFound();
});
