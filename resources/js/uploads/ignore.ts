import { readLocal, writeLocal } from '@/lib/appearance';
import type { FileEntry, SkippedGroup } from './types';

/**
 * Folders and files that rarely belong in a backup of a code project.
 * Users can edit this list in Settings.
 */
export const DEFAULT_IGNORES = [
    'node_modules',
    'vendor',
    '.git',
    '.svn',
    '.DS_Store',
    'Thumbs.db',
    '__pycache__',
    '.venv',
    'venv',
    '.next',
    '.nuxt',
    '.turbo',
    '.cache',
    '.parcel-cache',
    '.idea',
];

const STORAGE_KEY = 'vault.ignore';

export function loadIgnorePatterns(): string[] {
    return readLocal<string[]>(STORAGE_KEY, DEFAULT_IGNORES);
}

export function saveIgnorePatterns(patterns: string[]): void {
    writeLocal(
        STORAGE_KEY,
        patterns.map((p) => p.trim()).filter((p) => p !== ''),
    );
}

const cache = new Map<string, RegExp>();

function toRegex(pattern: string): RegExp {
    let regex = cache.get(pattern);

    if (!regex) {
        const escaped = pattern
            .replace(/[.+^${}()|[\]\\]/g, '\\$&')
            .replace(/\*/g, '.*')
            .replace(/\?/g, '.');
        regex = new RegExp(`^${escaped}$`, 'i');
        cache.set(pattern, regex);
    }

    return regex;
}

/** Whether a single file or folder name matches any pattern. */
export function isIgnored(name: string, patterns: string[]): boolean {
    return patterns.some((pattern) => toRegex(pattern).test(name));
}

/**
 * Split files picked with a folder input into kept files and groups of
 * skipped ones, keyed by the first ignored path segment.
 */
export function partitionEntries(
    entries: FileEntry[],
    patterns: string[],
): { kept: FileEntry[]; skipped: SkippedGroup[] } {
    const kept: FileEntry[] = [];
    const groups = new Map<string, FileEntry[]>();

    for (const entry of entries) {
        const segments = entry.relativePath.split('/');
        const hit = segments.findIndex((segment) =>
            isIgnored(segment, patterns),
        );

        if (hit === -1) {
            kept.push(entry);
            continue;
        }

        const key = segments.slice(0, hit + 1).join('/');
        groups.set(key, [...(groups.get(key) ?? []), entry]);
    }

    return {
        kept,
        skipped: [...groups.entries()].map(([path, files]) => ({
            path,
            count: files.length,
            load: () => Promise.resolve({ files, dirs: [] as string[] }),
        })),
    };
}
