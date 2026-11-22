<?php

namespace App\Http\Controllers\Drive;

use App\Http\Controllers\Controller;
use App\Http\Resources\NodeResource;
use App\Models\UploadSession;
use App\Services\Drive\DriveService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use RuntimeException;

/**
 * Small files arrive in one request; anything bigger than a chunk goes
 * through create → chunks → complete so it can resume after a failure.
 */
class UploadController extends Controller
{
    public function __construct(private DriveService $drive) {}

    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'file' => ['required', 'file', 'max:'.intdiv(config('drive.chunk_size'), 1024) + 1],
            'parent_id' => ['nullable', 'string'],
            'name' => ['nullable', 'string', 'max:255'],
            'replace' => ['sometimes', 'boolean'],
        ]);

        $user = $request->user();
        $parent = $this->drive->folderFor($user, $request->input('parent_id'));
        $file = $request->file('file');

        $store = $request->boolean('replace') ? $this->drive->replaceFile(...) : $this->drive->storeFile(...);

        $node = $store(
            $user,
            $parent,
            $request->input('name') ?: $file->getClientOriginalName(),
            $file->getRealPath(),
        );

        return response()->json(['node' => NodeResource::make($node)], 201);
    }

    public function create(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'size' => ['required', 'integer', 'min:0', 'max:'.config('drive.max_file_size')],
            'parent_id' => ['nullable', 'string'],
            'fingerprint' => ['nullable', 'string', 'max:255'],
            'replace' => ['sometimes', 'boolean'],
        ]);

        $user = $request->user();
        $parent = $this->drive->folderFor($user, $data['parent_id'] ?? null);
        $this->drive->assertQuota($user, (int) $data['size']);

        $existing = empty($data['fingerprint']) ? null : UploadSession::where('user_id', $user->id)
            ->where('fingerprint', $data['fingerprint'])
            ->where('size', $data['size'])
            ->where('parent_id', $parent?->id)
            ->first();

        $chunkSize = (int) config('drive.chunk_size');

        $session = $existing ?? UploadSession::create([
            'user_id' => $user->id,
            'parent_id' => $parent?->id,
            'name' => $this->drive->sanitizeName($data['name']),
            'size' => $data['size'],
            'chunk_size' => $chunkSize,
            'total_chunks' => max(1, (int) ceil($data['size'] / $chunkSize)),
            'fingerprint' => $data['fingerprint'] ?? null,
            'replace' => $request->boolean('replace'),
        ]);

        return response()->json([
            'id' => $session->id,
            'chunk_size' => $session->chunk_size,
            'total_chunks' => $session->total_chunks,
            'received' => $session->receivedChunks(),
        ], $existing ? 200 : 201);
    }

    public function chunk(Request $request, UploadSession $upload, int $index): Response
    {
        $this->authorizeUpload($request, $upload);

        $request->validate([
            'chunk' => ['required', 'file', 'max:'.intdiv($upload->chunk_size, 1024) + 1],
        ]);

        abort_if($index < 0 || $index >= $upload->total_chunks, 422, 'Chunk index out of range.');

        $chunk = $request->file('chunk');
        $expected = $index === $upload->total_chunks - 1
            ? $upload->size - $upload->chunk_size * ($upload->total_chunks - 1)
            : $upload->chunk_size;

        abort_if($chunk->getSize() !== $expected, 422, 'Chunk size mismatch.');

        Storage::disk(config('drive.chunk_disk'))->putFileAs($upload->directory(), $chunk, (string) $index);
        $upload->touch();

        return response()->noContent();
    }

    public function complete(Request $request, UploadSession $upload): JsonResponse
    {
        $this->authorizeUpload($request, $upload);

        $received = $upload->receivedChunks();

        if (count($received) !== $upload->total_chunks) {
            throw ValidationException::withMessages(['file' => 'Upload is missing chunks.']);
        }

        $chunkDisk = Storage::disk(config('drive.chunk_disk'));
        $assembled = tempnam(sys_get_temp_dir(), 'drive');
        $out = fopen($assembled, 'wb');

        if ($out === false) {
            throw new RuntimeException('Could not open a temporary file to assemble the upload.');
        }

        try {
            for ($i = 0; $i < $upload->total_chunks; $i++) {
                $in = fopen($chunkDisk->path($upload->chunkPath($i)), 'rb');

                if ($in === false) {
                    throw ValidationException::withMessages(['file' => "Chunk {$i} could not be read."]);
                }

                stream_copy_to_stream($in, $out);
                fclose($in);
            }
            fclose($out);

            clearstatcache(true, $assembled);
            if (filesize($assembled) !== $upload->size) {
                throw ValidationException::withMessages(['file' => 'Uploaded size does not match.']);
            }

            $parent = $upload->parent_id === null ? null : $this->drive->folderFor($upload->user, $upload->parent_id);
            $store = $upload->replace ? $this->drive->replaceFile(...) : $this->drive->storeFile(...);
            $node = $store($upload->user, $parent, $upload->name, $assembled);
        } finally {
            if (is_resource($out)) {
                fclose($out);
            }
            @unlink($assembled);
        }

        $upload->discardChunks();
        $upload->delete();

        return response()->json(['node' => NodeResource::make($node)], 201);
    }

    public function destroy(Request $request, UploadSession $upload): Response
    {
        $this->authorizeUpload($request, $upload);

        $upload->discardChunks();
        $upload->delete();

        return response()->noContent();
    }

    private function authorizeUpload(Request $request, UploadSession $upload): void
    {
        abort_unless($upload->user_id === $request->user()->id, 404);
    }
}
