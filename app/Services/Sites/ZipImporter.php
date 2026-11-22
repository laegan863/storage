<?php

namespace App\Services\Sites;

use App\Models\Node;
use App\Models\User;
use App\Services\Drive\DriveService;
use Illuminate\Validation\ValidationException;
use ZipArchive;

/**
 * Unpacks an uploaded zip into a project folder. Entries are checked so a
 * crafted archive can't write outside the folder or exhaust storage.
 */
class ZipImporter
{
    private const SKIP_NAMES = ['.ds_store', 'thumbs.db'];

    private const SKIP_DIRS = ['__macosx', 'node_modules', '.git'];

    public function __construct(private DriveService $drive) {}

    /**
     * @return int Number of files imported.
     */
    public function import(User $user, Node $folder, string $zipPath): int
    {
        $zip = new ZipArchive;

        if ($zip->open($zipPath) !== true) {
            throw ValidationException::withMessages(['file' => 'That zip file could not be opened.']);
        }

        try {
            $entries = $this->entries($zip);
            $imported = 0;

            foreach ($entries as [$index, $segments]) {
                $name = array_pop($segments);
                $parent = $segments === []
                    ? $folder
                    : $this->drive->ensureFolderPath($user, $folder, implode('/', $segments));

                $this->storeEntry($zip, $index, $user, $parent, $name);
                $imported++;
            }

            return $imported;
        } finally {
            $zip->close();
        }
    }

    /**
     * @return array<int, array{0: int, 1: array<int, string>}>
     */
    private function entries(ZipArchive $zip): array
    {
        $entries = [];
        $total = 0;

        for ($i = 0; $i < $zip->numFiles; $i++) {
            $stat = $zip->statIndex($i);

            if ($stat === false) {
                continue;
            }

            $name = str_replace('\\', '/', $stat['name']);

            if (str_ends_with($name, '/') || str_starts_with($name, '/') || preg_match('~^[A-Za-z]:~', $name)) {
                continue;
            }

            $dirs = explode('/', $name);
            $file = array_pop($dirs);

            if ($this->unsafe($dirs, $file)) {
                continue;
            }

            $segments = [...$dirs, $file];

            $total += (int) $stat['size'];
            $entries[] = [$i, $segments];

            if (count($entries) > config('drive.sites.max_zip_files') || $total > config('drive.sites.max_zip_bytes')) {
                throw ValidationException::withMessages(['file' => 'That zip is too large to import. Upload a built site, without node_modules.']);
            }
        }

        if ($entries === []) {
            throw ValidationException::withMessages(['file' => 'That zip has no files in it.']);
        }

        return $entries;
    }

    /**
     * @param  array<int, string>  $dirs
     */
    private function unsafe(array $dirs, string $file): bool
    {
        foreach ([...$dirs, $file] as $segment) {
            if ($segment === '' || $segment === '.' || $segment === '..') {
                return true;
            }
        }

        foreach ($dirs as $dir) {
            if (in_array(strtolower($dir), self::SKIP_DIRS, true)) {
                return true;
            }
        }

        return in_array(strtolower($file), self::SKIP_NAMES, true);
    }

    private function storeEntry(ZipArchive $zip, int $index, User $user, Node $parent, string $name): void
    {
        $source = $zip->getStreamIndex($index);

        if ($source === false) {
            return;
        }

        $temp = tempnam(sys_get_temp_dir(), 'zip');
        $target = fopen($temp, 'wb');

        if ($target === false) {
            fclose($source);

            return;
        }

        try {
            // Cap what is written, whatever size the archive claims.
            stream_copy_to_stream($source, $target, 100 * 1024 * 1024);
            fclose($target);
            $this->drive->replaceFile($user, $parent, $name, $temp);
        } finally {
            fclose($source);
            @unlink($temp);
        }
    }
}
