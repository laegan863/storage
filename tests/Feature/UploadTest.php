<?php

use App\Models\Node;
use App\Models\UploadSession;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

beforeEach(function () {
    Storage::fake('drive');
    Storage::fake('local');
    config(['drive.chunk_size' => 10]);
    $this->user = User::factory()->create();
    $this->actingAs($this->user);
});

test('small files upload in one request', function () {
    $this->postJson('/drive/uploads/simple', [
        'file' => UploadedFile::fake()->createWithContent('hello.txt', 'hi'),
    ])->assertCreated()->assertJsonPath('node.name', 'hello.txt');

    $node = Node::first();
    expect($node->size)->toBe(2);
    Storage::disk('drive')->assertExists($node->path);
});

test('large files upload in chunks and can resume', function () {
    $contents = 'abcdefghijKLMNOPQRSTuvwxy'; // 25 bytes => 3 chunks of 10

    $session = $this->postJson('/drive/uploads', [
        'name' => 'video.mp4',
        'size' => 25,
        'fingerprint' => 'video.mp4|25|1',
    ])->assertCreated()->assertJson(['total_chunks' => 3, 'received' => []])->json();

    $chunk = fn (int $i) => UploadedFile::fake()->createWithContent('chunk', substr($contents, $i * 10, 10));

    $this->post("/drive/uploads/{$session['id']}/chunks/0", ['chunk' => $chunk(0)])->assertNoContent();

    // Same fingerprint resumes the existing session.
    $this->postJson('/drive/uploads', [
        'name' => 'video.mp4',
        'size' => 25,
        'fingerprint' => 'video.mp4|25|1',
    ])->assertOk()->assertJson(['id' => $session['id'], 'received' => [0]]);

    $this->postJson("/drive/uploads/{$session['id']}/complete")->assertUnprocessable();

    $this->post("/drive/uploads/{$session['id']}/chunks/1", ['chunk' => $chunk(1)])->assertNoContent();
    $this->post("/drive/uploads/{$session['id']}/chunks/2", ['chunk' => $chunk(2)])->assertNoContent();

    $this->postJson("/drive/uploads/{$session['id']}/complete")->assertCreated();

    $node = Node::first();
    expect(Storage::disk('drive')->get($node->path))->toBe($contents)
        ->and(UploadSession::count())->toBe(0);
});

test('chunks with the wrong size are rejected', function () {
    $session = $this->postJson('/drive/uploads', ['name' => 'a.bin', 'size' => 25])->json();

    $this->post("/drive/uploads/{$session['id']}/chunks/0", [
        'chunk' => UploadedFile::fake()->createWithContent('chunk', 'short'),
    ], ['Accept' => 'application/json'])->assertStatus(422);
});

test('another user cannot write to my upload session', function () {
    $session = $this->postJson('/drive/uploads', ['name' => 'a.bin', 'size' => 25])->json();

    $this->actingAs(User::factory()->create());

    $this->postJson("/drive/uploads/{$session['id']}/complete")->assertNotFound();
});

test('folder trees are created once and merged on re-upload', function () {
    $paths = ['my-app', 'my-app/src', 'my-app/src/components', 'my-app/public'];

    $first = $this->postJson('/drive/folders/tree', ['paths' => $paths])->assertOk()->json('folders');
    $second = $this->postJson('/drive/folders/tree', ['paths' => ['my-app/src/components', 'my-app/tests']])->json('folders');

    expect(Node::where('type', 'folder')->count())->toBe(5)
        ->and($second['my-app/src/components'])->toBe($first['my-app/src/components']);

    $components = Node::find($first['my-app/src/components']);
    expect($components->ancestors()->pluck('name')->all())->toBe(['my-app', 'src']);
});

test('names with path separators are sanitized', function () {
    $this->postJson('/drive/uploads/simple', [
        'file' => UploadedFile::fake()->createWithContent('x.txt', 'x'),
        'name' => '../../etc/passwd',
    ])->assertCreated()->assertJsonPath('node.name', '....etcpasswd');
});
