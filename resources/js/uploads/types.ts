/** A file plus its path relative to the upload target, e.g. "app/src/main.ts". */
export type FileEntry = { file: File; relativePath: string };

/** Files left out by the ignore list, loadable on demand. */
export type SkippedGroup = {
    path: string;
    count: number | null;
    load: () => Promise<{ files: FileEntry[]; dirs: string[] }>;
};

/** Everything gathered from a drop or a file picker. */
export type Collected = {
    files: FileEntry[];
    dirs: string[];
    skipped: SkippedGroup[];
};

export type UploadStatus =
    | 'queued'
    | 'uploading'
    | 'done'
    | 'error'
    | 'canceled';

export type UploadTask = {
    id: string;
    file: File;
    relativePath: string;
    parentId: string | null;
    replace: boolean;
    status: UploadStatus;
    loaded: number;
    error?: string;
};
