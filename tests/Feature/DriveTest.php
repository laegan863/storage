<?php

use App\Models\Node;
use App\Models\User;
use App\Services\Drive\DriveService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

beforeEach(function () {
    Storage::fake('drive');
    Storage::fake('local');
    $this->user = User::factory()->create();
    $this->drive = app(DriveService::class);
    $this->actingAs($this->user);
});

function storeFakeFile(User $user, ?Node $parent, string $name, string $contents = 'hello'): Node
{
    $path = tempnam(sys_get_temp_dir(), 'test');
    file_put_contents($path, $contents);

    return app(DriveService::class)->storeFile($user, $parent, $name, $path);
}

test('folders can be created, browsed and get unique names', function () {
    $this->post('/drive/folders', ['name' => 'Projects'])->assertRedirect();
    $this->post('/drive/folders', ['name' => 'projects'])->assertRedirect();

    expect(Node::pluck('name')->sort()->values()->all())->toBe(['Projects', 'projects (1)']);

    $folder = Node::where('name', 'Projects')->first();
    storeFakeFile($this->user, $folder, 'readme.md');

    $this->get("/drive/folders/{$folder->id}")
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('drive/index')
            ->where('folder.id', $folder->id)
            ->has('items', 1)
            ->where('items.0.name', 'readme.md')
            ->where('items.0.kind', 'text')
            ->has('breadcrumbs', 1));
});

test('other users cannot see or touch my files', function () {
    $folder = $this->drive->createFolder($this->user, null, 'Secret');
    $file = storeFakeFile($this->user, $folder, 'key.txt');

    $this->actingAs(User::factory()->create());

    $this->get("/drive/folders/{$folder->id}")->assertNotFound();
    $this->get("/drive/files/{$file->id}/download")->assertNotFound();
    $this->patch("/drive/nodes/{$file->id}", ['name' => 'x'])->assertNotFound();

    $this->post('/drive/nodes/trash', ['ids' => [$file->id]]);
    expect($file->fresh()->deleted_at)->toBeNull();
});

test('renaming rejects duplicates and moving into itself is refused', function () {
    $a = $this->drive->createFolder($this->user, null, 'A');
    $b = $this->drive->createFolder($this->user, $a, 'B');
    $this->drive->createFolder($this->user, null, 'Taken');

    $this->patch("/drive/nodes/{$a->id}", ['name' => 'taken'])->assertSessionHasErrors('name');
    $this->patch("/drive/nodes/{$a->id}", ['name' => 'Alpha'])->assertSessionHasNoErrors();

    $this->post('/drive/nodes/move', ['ids' => [$a->id], 'parent_id' => $b->id])->assertSessionHasErrors('parent_id');

    $file = storeFakeFile($this->user, null, 'notes.txt');
    $this->post('/drive/nodes/move', ['ids' => [$file->id], 'parent_id' => $b->id])->assertSessionHasNoErrors();
    expect($file->fresh()->parent_id)->toBe($b->id);
});

test('trash cascades to contents and restore brings them back', function () {
    $folder = $this->drive->createFolder($this->user, null, 'App');
    $inner = storeFakeFile($this->user, $folder, 'main.php', '<?php echo 1;');
    $earlier = storeFakeFile($this->user, $folder, 'old.txt');

    // Trashed on its own first, so it should stay trashed after the restore.
    $this->travel(-1)->minutes();
    $this->post('/drive/nodes/trash', ['ids' => [$earlier->id]]);
    $this->travelBack();

    $this->post('/drive/nodes/trash', ['ids' => [$folder->id]]);

    expect(Node::count())->toBe(0);
    $this->get('/drive/trash')->assertInertia(fn ($page) => $page->has('items', 2));

    $this->post('/drive/trash/restore', ['ids' => [$folder->id]]);

    expect($folder->fresh()->deleted_at)->toBeNull()
        ->and($inner->fresh()->deleted_at)->toBeNull()
        ->and(Node::withTrashed()->find($earlier->id)->deleted_at)->not->toBeNull();
});

test('deleting forever removes rows and stored bytes', function () {
    $folder = $this->drive->createFolder($this->user, null, 'Old');
    $file = storeFakeFile($this->user, $folder, 'a.txt');
    Storage::disk('drive')->assertExists($file->path);

    $this->post('/drive/nodes/trash', ['ids' => [$folder->id]]);
    $this->delete('/drive/trash')->assertRedirect();

    expect(Node::withTrashed()->count())->toBe(0);
    Storage::disk('drive')->assertMissing($file->path);
});

test('starred, recent and search views list the right items', function () {
    $file = storeFakeFile($this->user, null, 'Invoice 2026.pdf');
    storeFakeFile($this->user, null, 'photo.jpg');

    $this->post('/drive/nodes/star', ['ids' => [$file->id], 'starred' => true]);

    $this->get('/drive/starred')->assertInertia(fn ($page) => $page->has('items', 1)->where('items.0.id', $file->id));
    $this->get('/drive/recent')->assertInertia(fn ($page) => $page->has('items', 2));
    $this->get('/drive/search?q=invoice')->assertInertia(fn ($page) => $page->has('items', 1)->where('query', 'invoice'));
    $this->get('/drive/search?q=%25')->assertInertia(fn ($page) => $page->has('items', 0));
});

test('files stream inline only when safe', function () {
    $html = storeFakeFile($this->user, null, 'evil.html', '<script>alert(1)</script>');
    $text = storeFakeFile($this->user, null, 'app.ts', 'const a = 1;');

    $this->get("/drive/files/{$html->id}/view")
        ->assertOk()
        ->assertHeader('Content-Disposition')
        ->assertHeader('Content-Type', 'application/octet-stream');

    $this->getJson("/drive/files/{$text->id}/text")->assertOk()->assertJson(['content' => 'const a = 1;']);
});

test('folders download as a zip', function () {
    $folder = $this->drive->createFolder($this->user, null, 'Project');
    storeFakeFile($this->user, $this->drive->ensureFolderPath($this->user, $folder, 'src'), 'index.js', 'console.log(1)');

    $response = $this->get("/drive/files/{$folder->id}/download");

    $response->assertOk()->assertHeader('Content-Type', 'application/zip');
    $zip = $response->streamedContent();
    expect(substr($zip, 0, 2))->toBe('PK')->and($zip)->toContain('Project/src/index.js');
});

test('quota blocks uploads that do not fit', function () {
    $this->user->update(['storage_quota' => 10]);

    $this->post('/drive/uploads/simple', [
        'file' => UploadedFile::fake()->createWithContent('big.txt', str_repeat('x', 50)),
    ], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonValidationErrors('file');
});
