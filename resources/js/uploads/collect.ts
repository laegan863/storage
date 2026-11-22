import { isIgnored, partitionEntries } from './ignore';
import type { Collected, FileEntry, SkippedGroup } from './types';

/**
 * Gather files from an <input type="file"> (plain or webkitdirectory).
 */
export function collectFromInput(
    list: FileList,
    patterns: string[],
): Collected {
    const entries: FileEntry[] = Array.from(list).map((file) => ({
        file,
        relativePath: file.webkitRelativePath || file.name,
    }));
    const { kept, skipped } = partitionEntries(entries, patterns);

    return { files: kept, dirs: [], skipped };
}

/**
 * Gather files and folders from a drag-and-drop. Ignored folders are not
 * walked at all (node_modules can hold 100k files); they're offered as
 * groups the user can still choose to include.
 */
export async function collectFromDrop(
    transfer: DataTransfer,
    patterns: string[],
): Promise<Collected> {
    // Entries must be read synchronously, before the event ends.
    const roots = Array.from(transfer.items)
        .filter((item) => item.kind === 'file')
        .map((item) => item.webkitGetAsEntry?.())
        .filter((entry): entry is FileSystemEntry => !!entry);

    if (roots.length === 0) {
        const files = Array.from(transfer.files).map((file) => ({
            file,
            relativePath: file.name,
        }));

        return { files, dirs: [], skipped: [] };
    }

    const result: Collected = { files: [], dirs: [], skipped: [] };

    for (const root of roots) {
        await walk(root, '', result, patterns);
    }

    return result;
}

async function walk(
    entry: FileSystemEntry,
    prefix: string,
    out: Collected,
    patterns: string[] | null,
): Promise<void> {
    const path = prefix + entry.name;

    if (patterns && isIgnored(entry.name, patterns)) {
        out.skipped.push(skippedGroup(entry, path, prefix));

        return;
    }

    if (entry.isFile) {
        const file = await new Promise<File>((resolve, reject) =>
            (entry as FileSystemFileEntry).file(resolve, reject),
        );
        out.files.push({ file, relativePath: path });

        return;
    }

    if (entry.isDirectory) {
        out.dirs.push(path);

        for (const child of await readAll(entry as FileSystemDirectoryEntry)) {
            await walk(child, path + '/', out, patterns);
        }
    }
}

function skippedGroup(
    entry: FileSystemEntry,
    path: string,
    prefix: string,
): SkippedGroup {
    return {
        path,
        count: entry.isFile ? 1 : null,
        load: async () => {
            const loaded: Collected = { files: [], dirs: [], skipped: [] };
            await walk(entry, prefix, loaded, null);

            return { files: loaded.files, dirs: loaded.dirs };
        },
    };
}

async function readAll(
    directory: FileSystemDirectoryEntry,
): Promise<FileSystemEntry[]> {
    const reader = directory.createReader();
    const all: FileSystemEntry[] = [];

    // readEntries returns results in batches until an empty one.
    for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
            reader.readEntries(resolve, reject),
        );

        if (batch.length === 0) {
            return all;
        }

        all.push(...batch);
    }
}
