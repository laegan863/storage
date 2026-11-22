<?php

use App\Models\Node;
use App\Models\Project;
use App\Models\User;
use App\Services\Drive\DriveService;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;

beforeEach(function () {
    Storage::fake('drive');
    Storage::fake('local');
    $this->user = User::factory()->create();
    $this->drive = app(DriveService::class);
    $this->actingAs($this->user);
});

/**
 * Put a file at a path (inside the given folder) the way an upload would.
 */
function putFile(User $user, Node $folder, string $path, string $contents): Node
{
    $dir = dirname($path);
    $parent = $dir === '.' ? $folder : app(DriveService::class)->ensureFolderPath($user, $folder, $dir);
    $tmp = tempnam(sys_get_temp_dir(), 'site');
    file_put_contents($tmp, $contents);

    return app(DriveService::class)->storeFile($user, $parent, basename($path), $tmp);
}

/**
 * Send a GET exactly as given; the test client would trim a trailing slash.
 */
function rawGet(string $uri): TestResponse
{
    $request = Request::create($uri, 'GET');

    return TestResponse::fromBaseResponse(app(Kernel::class)->handle($request));
}

function makeProject(User $user, string $name = 'My Portfolio'): Project
{
    test()->post('/projects', ['name' => $name])->assertSessionHasNoErrors();

    $project = Project::where('user_id', $user->id)->latest('id')->firstOrFail();
    $project->update(['slug' => Str::slug($name).($project->id > 1 ? '-'.$project->id : '')]);

    return $project->fresh();
}

function publishedSite(User $user, array $files = []): Project
{
    $project = makeProject($user);

    foreach ($files + [
        'dist/index.html' => '<html><head><link href="/assets/app.css" rel="stylesheet"><script type="module" src="/assets/app.js"></script></head><body><a href="/about">hi</a></body></html>',
        'dist/assets/app.css' => 'body{background:url(/assets/bg.png)}',
        'dist/assets/app.js' => 'console.log(1)',
    ] as $path => $contents) {
        putFile($user, $project->node, $path, $contents);
    }

    test()->post("/projects/{$project->id}/publish")->assertSessionHas('success');

    return $project->fresh();
}

test('creating a project makes a folder under Projects and a private random address', function () {
    $this->post('/projects', ['name' => 'My Portfolio'])->assertSessionHasNoErrors();
    $this->post('/projects', ['name' => 'My Portfolio'])->assertSessionHasNoErrors();

    [$first, $second] = Project::orderBy('id')->get()->all();

    // The address says nothing about the project and can't be guessed.
    expect($first->slug)->toMatch('/^[a-z0-9]{16}$/')
        ->and($second->slug)->toMatch('/^[a-z0-9]{16}$/')
        ->and($first->slug)->not->toBe($second->slug)
        ->and($first->slug)->not->toContain('portfolio')
        ->and($first->node->parent->name)->toBe('Projects')
        ->and($first->published)->toBeFalse()
        ->and($first->indexable)->toBeFalse()
        ->and($first->url())->toEndWith('/sites/'.$first->slug.'/');
});

test('the project limit is enforced', function () {
    config(['drive.sites.max_projects' => 1]);
    makeProject($this->user);

    $this->post('/projects', ['name' => 'Another'])->assertSessionHasErrors('name');
});

test('publishing needs a built site', function () {
    $project = makeProject($this->user);

    $this->post("/projects/{$project->id}/publish")->assertSessionHas('error');
    expect($project->fresh()->published)->toBeFalse();

    // A Vite source project (index.html loads /src/main.jsx) is not a build.
    putFile($this->user, $project->node, 'index.html', '<script type="module" src="/src/main.jsx"></script>');
    putFile($this->user, $project->node, 'package.json', '{}');

    $this->post("/projects/{$project->id}/publish")->assertSessionHas('error', fn ($message) => str_contains($message, 'build'));
});

test('the built folder is found inside dist, a wrapper folder, or the top', function () {
    $dist = makeProject($this->user, 'Dist');
    putFile($this->user, $dist->node, 'dist/index.html', '<p>x</p>');
    putFile($this->user, $dist->node, 'src/main.jsx', 'x');
    $this->post("/projects/{$dist->id}/publish");
    expect($dist->fresh()->entry_dir)->toBe('dist');

    $wrapped = makeProject($this->user, 'Wrapped');
    putFile($this->user, $wrapped->node, 'my-site/build/index.html', '<p>x</p>');
    $this->post("/projects/{$wrapped->id}/publish");
    expect($wrapped->fresh()->entry_dir)->toBe('my-site/build');

    $plain = makeProject($this->user, 'Plain');
    putFile($this->user, $plain->node, 'index.html', '<p>x</p>');
    $this->post("/projects/{$plain->id}/publish");
    expect($plain->fresh()->entry_dir)->toBe('');
});

test('a published site is served anonymously with correct types', function () {
    $project = publishedSite($this->user);
    auth()->logout();

    $home = rawGet('/sites/my-portfolio/');
    $home->assertOk()->assertHeader('Content-Type', 'text/html; charset=utf-8');
    // Root-absolute links are kept inside the site's own prefix.
    expect($home->getContent())
        ->toContain('href="/sites/my-portfolio/assets/app.css"')
        ->toContain('src="/sites/my-portfolio/assets/app.js"')
        ->toContain('href="/sites/my-portfolio/about"');

    $css = $this->get('/sites/my-portfolio/assets/app.css');
    $css->assertOk()->assertHeader('Content-Type', 'text/css; charset=utf-8');
    expect($css->getContent())->toContain('url(/sites/my-portfolio/assets/bg.png)');

    $this->get('/sites/my-portfolio/assets/app.js')
        ->assertOk()
        ->assertHeader('Content-Type', 'text/javascript; charset=utf-8')
        ->assertHeader('X-Content-Type-Options', 'nosniff');

    expect($project->fresh()->views)->toBe(1);
});

test('a site without a trailing slash is redirected to one', function () {
    publishedSite($this->user);

    rawGet('/sites/my-portfolio')->assertStatus(302)->assertHeader('Location', 'http://localhost/sites/my-portfolio/');
});

test('single-page apps fall back to index.html, other missing files are 404', function () {
    publishedSite($this->user);

    $this->get('/sites/my-portfolio/some/client/route')->assertOk()->assertSee('<a href', false);
    $this->get('/sites/my-portfolio/assets/missing.js')->assertNotFound();

    Project::first()->update(['spa' => false]);
    $this->get('/sites/my-portfolio/some/client/route')->assertNotFound();
});

test('a custom 404.html is used when present', function () {
    publishedSite($this->user, ['dist/404.html' => '<h1>Custom missing</h1>']);
    Project::first()->update(['spa' => false]);

    $this->get('/sites/my-portfolio/nope')->assertNotFound()->assertSee('Custom missing');
});

test('hidden files and path traversal are never served', function () {
    publishedSite($this->user, ['dist/.env' => 'SECRET=1', 'dist/.well-known/security.txt' => 'Contact: me']);
    Project::first()->update(['spa' => false]);

    $this->get('/sites/my-portfolio/.env')->assertNotFound();
    $this->get('/sites/my-portfolio/%2e%2e/%2e%2e/secret')->assertNotFound();
    $this->get('/sites/my-portfolio/assets/..%2f..%2fprivate')->assertNotFound();
    $this->get('/sites/my-portfolio/.well-known/security.txt')->assertOk();

    // Files of the owner's drive outside the site folder stay out of reach.
    putFile($this->user, app(DriveService::class)->createFolder($this->user, null, 'Private'), 'diary.txt', 'secret');
    $this->get('/sites/my-portfolio/../Private/diary.txt')->assertNotFound();
});

test('unpublished, trashed and unknown sites are not served', function () {
    $project = publishedSite($this->user);

    $this->post("/projects/{$project->id}/unpublish");
    rawGet('/sites/my-portfolio/')->assertNotFound();

    $this->post("/projects/{$project->id}/publish");
    rawGet('/sites/my-portfolio/')->assertOk();

    $this->post('/drive/nodes/trash', ['ids' => [$project->node_id]]);
    rawGet('/sites/my-portfolio/')->assertNotFound();
    rawGet('/sites/unknown/')->assertNotFound();
});

test('other users cannot touch my project', function () {
    $project = makeProject($this->user);

    $this->actingAs(User::factory()->create());

    $this->post("/projects/{$project->id}/publish")->assertNotFound();
    $this->patch("/projects/{$project->id}", ['name' => 'x', 'slug' => 'hijack', 'spa' => true])->assertNotFound();
    $this->delete("/projects/{$project->id}")->assertNotFound();
    $this->post("/projects/{$project->id}/zip", ['file' => UploadedFile::fake()->create('a.zip', 1)])->assertNotFound();
});

test('slugs are validated', function () {
    $project = makeProject($this->user);
    $other = makeProject($this->user, 'Other');

    $payload = ['name' => 'Renamed', 'spa' => true, 'indexable' => false];

    $this->patch("/projects/{$project->id}", $payload + ['slug' => 'Bad Slug!'])->assertSessionHasErrors('slug');
    $this->patch("/projects/{$project->id}", $payload + ['slug' => $other->slug])->assertSessionHasErrors('slug');
    $this->patch("/projects/{$project->id}", $payload + ['slug' => 'www'])->assertSessionHasErrors('slug');
    $this->patch("/projects/{$project->id}", $payload + ['slug' => 'my-cool-site'])->assertSessionHasNoErrors();

    expect($project->fresh()->slug)->toBe('my-cool-site');
});

test('a zip is unpacked into the project, replacing files and skipping unsafe entries', function () {
    $project = makeProject($this->user);
    putFile($this->user, $project->node, 'index.html', '<p>old</p>');

    $path = tempnam(sys_get_temp_dir(), 'zip').'.zip';
    $zip = new ZipArchive;
    $zip->open($path, ZipArchive::CREATE);
    $zip->addFromString('index.html', '<p>new</p>');
    $zip->addFromString('assets/app.js', 'console.log(2)');
    $zip->addFromString('../evil.txt', 'nope');
    $zip->addFromString('node_modules/lib/index.js', 'junk');
    $zip->addFromString('__MACOSX/._index.html', 'junk');
    $zip->close();

    $this->post("/projects/{$project->id}/zip", ['file' => new UploadedFile($path, 'site.zip', 'application/zip', null, true)])
        ->assertOk()->assertJson(['files' => 2]);

    $names = Node::whereIn('id', $project->node->descendantIds())->where('type', 'file')->pluck('name')->sort()->values()->all();
    expect($names)->toBe(['app.js', 'index.html']);

    $index = Node::where('parent_id', $project->node_id)->where('name', 'index.html')->first();
    expect(Storage::disk('drive')->get($index->path))->toBe('<p>new</p>');
});

test('uploads can replace a file of the same name', function () {
    $project = makeProject($this->user);
    putFile($this->user, $project->node, 'index.html', '<p>old</p>');
    Storage::fake('drive');

    $this->postJson('/drive/uploads/simple', [
        'file' => UploadedFile::fake()->createWithContent('index.html', '<p>new</p>'),
        'parent_id' => $project->node_id,
        'replace' => true,
    ])->assertCreated()->assertJsonPath('node.name', 'index.html');

    $this->postJson('/drive/uploads/simple', [
        'file' => UploadedFile::fake()->createWithContent('index.html', '<p>again</p>'),
        'parent_id' => $project->node_id,
    ])->assertCreated()->assertJsonPath('node.name', 'index (1).html');

    expect(Node::where('parent_id', $project->node_id)->where('name', 'like', 'index%')->count())->toBe(2);
});

test('sites are only served from their own hostname when one is configured', function () {
    config(['app.url' => 'http://app.example.test', 'drive.sites.host' => 'sites.example.test']);
    publishedSite($this->user);
    auth()->logout();

    // Asking the app host for a site sends you to the sites host.
    rawGet('http://app.example.test/sites/my-portfolio/assets/app.js?v=1')
        ->assertStatus(302)
        ->assertHeader('Location', 'http://sites.example.test/sites/my-portfolio/assets/app.js?v=1');

    rawGet('http://sites.example.test/sites/my-portfolio/')->assertOk();

    // The sites host never serves the app itself.
    $this->get('http://sites.example.test/drive')->assertRedirect('http://app.example.test/drive');
    $this->get('http://sites.example.test/login')->assertRedirect('http://app.example.test/login');
    $this->get('http://app.example.test/login')->assertOk();
});

test('the projects page lists projects with their state', function () {
    publishedSite($this->user);
    makeProject($this->user, 'Draft');

    $this->get('/projects')->assertOk()->assertInertia(fn ($page) => $page
        ->component('projects/index')
        ->has('projects', 2)
        ->where('projects.1.slug', 'my-portfolio')
        ->where('projects.1.published', true)
        ->where('projects.1.ready', true)
        ->where('projects.0.ready', false));
});

test('sites ask search engines not to list them unless the owner opts in', function () {
    $project = publishedSite($this->user);
    auth()->logout();

    rawGet('/sites/my-portfolio/')->assertHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    $this->get('/sites/my-portfolio/assets/app.js')->assertHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');

    $project->update(['indexable' => true]);

    rawGet('/sites/my-portfolio/')->assertHeaderMissing('X-Robots-Tag');
});

test('the owner can switch the address to a new random one or a chosen name', function () {
    $project = makeProject($this->user);
    $payload = ['name' => 'My Portfolio', 'spa' => true, 'indexable' => true];

    $this->patch("/projects/{$project->id}", $payload + ['slug' => 'k4x9m2qv7b1c8d3w'])->assertSessionHasNoErrors();
    $this->patch("/projects/{$project->id}", $payload + ['slug' => 'k4x9m2qv7b1c8d3w'])->assertSessionHasNoErrors();

    expect($project->fresh()->slug)->toBe('k4x9m2qv7b1c8d3w')
        ->and($project->fresh()->indexable)->toBeTrue();
});
