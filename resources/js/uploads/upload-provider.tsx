import { router, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { toast } from 'sonner';
import { api, HttpError, postWithProgress } from '@/lib/http';
import { collectFromInput } from './collect';
import { loadIgnorePatterns } from './ignore';
import { SkipDialog } from './skip-dialog';
import type { Collected, FileEntry, UploadTask } from './types';
import { UploadPanel } from './upload-panel';

const CONCURRENCY = 3;
const MAX_ATTEMPTS = 4;

// crypto.randomUUID() only exists on HTTPS pages, so use a counter instead.
let nextTaskId = 0;

type InternalTask = UploadTask & {
    controller?: AbortController;
    sessionId?: string;
};

type UploadContextValue = {
    tasks: UploadTask[];
    /** `replace` overwrites same-named files instead of adding "(1)" copies. */
    upload: (
        collected: Collected,
        parentId: string | null,
        replace?: boolean,
    ) => void;
    pick: (
        parentId: string | null,
        directory?: boolean,
        replace?: boolean,
    ) => void;
    cancel: (id: string) => void;
    cancelAll: () => void;
    retry: (id: string) => void;
    clearFinished: () => void;
};

const UploadContext = createContext<UploadContextValue | null>(null);

export function useUploads(): UploadContextValue {
    const value = useContext(UploadContext);

    if (!value) {
        throw new Error('useUploads must be used inside <UploadProvider>');
    }

    return value;
}

function dirname(path: string): string | null {
    const slash = path.lastIndexOf('/');

    return slash === -1 ? null : path.slice(0, slash);
}

function basename(path: string): string {
    return path.slice(path.lastIndexOf('/') + 1);
}

function isAbort(error: unknown): boolean {
    return error instanceof DOMException && error.name === 'AbortError';
}

async function withRetry<T>(
    attempt: () => Promise<T>,
    signal: AbortSignal,
): Promise<T> {
    for (let i = 1; ; i++) {
        try {
            return await attempt();
        } catch (error) {
            const retryable =
                error instanceof HttpError &&
                (error.status === 0 ||
                    error.status >= 500 ||
                    error.status === 408 ||
                    error.status === 429);

            if (isAbort(error) || !retryable || i >= MAX_ATTEMPTS) {
                throw error;
            }

            await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** i));

            if (signal.aborted) {
                throw new DOMException('Upload canceled', 'AbortError');
            }
        }
    }
}

export function UploadProvider({ children }: { children: ReactNode }) {
    const { uploads: config } = usePage().props;
    const chunkSize = config.chunk_size;
    const maxFileSize = config.max_file_size;

    const tasksRef = useRef(new Map<string, InternalTask>());
    const queueRef = useRef<string[]>([]);
    const queueIndex = useRef(0);
    const active = useRef(0);
    const renderTimer = useRef<number | null>(null);
    const reloadTimer = useRef<number | null>(null);
    const [version, setVersion] = useState(0);
    const [pending, setPending] = useState<{
        collected: Collected;
        parentId: string | null;
        replace: boolean;
    } | null>(null);

    const fileInput = useRef<HTMLInputElement>(null);
    const folderInput = useRef<HTMLInputElement>(null);
    const pickTarget = useRef<{ parentId: string | null; replace: boolean }>({
        parentId: null,
        replace: false,
    });

    // Re-render at most every 120ms however many progress events arrive.
    const notify = useCallback(() => {
        if (renderTimer.current === null) {
            renderTimer.current = window.setTimeout(() => {
                renderTimer.current = null;
                setVersion((v) => v + 1);
            }, 120);
        }
    }, []);

    const scheduleReload = useCallback(() => {
        if (reloadTimer.current !== null) {
            window.clearTimeout(reloadTimer.current);
        }

        reloadTimer.current = window.setTimeout(() => {
            reloadTimer.current = null;
            router.reload({ only: ['items', 'storage', 'projects'] });
        }, 800);
    }, []);

    const uploadChunked = useCallback(
        async (task: InternalTask, signal: AbortSignal) => {
            const { file } = task;
            const session = await api<{
                id: string;
                chunk_size: number;
                total_chunks: number;
                received: number[];
            }>('/drive/uploads', {
                method: 'POST',
                signal,
                body: {
                    name: basename(task.relativePath),
                    size: file.size,
                    parent_id: task.parentId,
                    replace: task.replace,
                    fingerprint: `${task.relativePath}|${file.size}|${file.lastModified}`,
                },
            });

            task.sessionId = session.id;
            const received = new Set(session.received);
            let uploaded = 0;

            for (let i = 0; i < session.total_chunks; i++) {
                const start = i * session.chunk_size;
                const blob = file.slice(
                    start,
                    Math.min(file.size, start + session.chunk_size),
                );

                if (received.has(i)) {
                    uploaded += blob.size;
                    continue;
                }

                await withRetry(() => {
                    const form = new FormData();
                    form.append('chunk', blob, 'chunk');

                    return postWithProgress(
                        `/drive/uploads/${session.id}/chunks/${i}`,
                        form,
                        (loaded) => {
                            task.loaded =
                                uploaded + Math.min(loaded, blob.size);
                            notify();
                        },
                        signal,
                    );
                }, signal);

                uploaded += blob.size;
            }

            await withRetry(
                () =>
                    api(`/drive/uploads/${session.id}/complete`, {
                        method: 'POST',
                        signal,
                    }),
                signal,
            );
        },
        [notify],
    );

    const pump = useCallback(() => {
        while (
            active.current < CONCURRENCY &&
            queueIndex.current < queueRef.current.length
        ) {
            const task = tasksRef.current.get(
                queueRef.current[queueIndex.current++],
            );

            if (task?.status === 'queued') {
                void run(task);
            }
        }

        async function run(task: InternalTask) {
            active.current++;
            const controller = new AbortController();
            task.controller = controller;
            task.status = 'uploading';
            task.loaded = 0;
            notify();

            try {
                if (task.file.size <= chunkSize) {
                    await withRetry(() => {
                        const form = new FormData();
                        form.append('file', task.file);
                        form.append('name', basename(task.relativePath));

                        if (task.parentId) {
                            form.append('parent_id', task.parentId);
                        }

                        if (task.replace) {
                            form.append('replace', '1');
                        }

                        return postWithProgress(
                            '/drive/uploads/simple',
                            form,
                            (loaded) => {
                                task.loaded = Math.min(loaded, task.file.size);
                                notify();
                            },
                            controller.signal,
                        );
                    }, controller.signal);
                } else {
                    await uploadChunked(task, controller.signal);
                }

                task.status = 'done';
                task.loaded = task.file.size;
                scheduleReload();
            } catch (error) {
                if (isAbort(error)) {
                    task.status = 'canceled';

                    if (task.sessionId) {
                        void api(`/drive/uploads/${task.sessionId}`, {
                            method: 'DELETE',
                        }).catch(() => undefined);
                    }
                } else {
                    task.status = 'error';
                    task.error =
                        error instanceof Error
                            ? error.message
                            : 'Upload failed';
                }
            } finally {
                task.controller = undefined;
                active.current--;
                notify();
                pump();
            }
        }
    }, [chunkSize, notify, scheduleReload, uploadChunked]);

    const start = useCallback(
        async (
            files: FileEntry[],
            dirs: string[],
            parentId: string | null,
            replace: boolean,
        ) => {
            const folderPaths = new Set(dirs);

            for (const { relativePath } of files) {
                const dir = dirname(relativePath);

                if (dir) {
                    folderPaths.add(dir);
                }
            }

            let folders: Record<string, string> = {};

            if (folderPaths.size > 0) {
                try {
                    folders = (
                        await api<{ folders: Record<string, string> }>(
                            '/drive/folders/tree',
                            {
                                method: 'POST',
                                body: {
                                    parent_id: parentId,
                                    paths: [...folderPaths],
                                },
                            },
                        )
                    ).folders;
                } catch (error) {
                    toast.error(
                        error instanceof Error
                            ? error.message
                            : 'Could not create folders',
                    );

                    return;
                }

                if (files.length === 0) {
                    scheduleReload();
                }
            }

            for (const entry of files) {
                const id = `upload-${++nextTaskId}`;
                const dir = dirname(entry.relativePath);
                const tooBig = entry.file.size > maxFileSize;

                tasksRef.current.set(id, {
                    id,
                    file: entry.file,
                    relativePath: entry.relativePath,
                    parentId: dir ? (folders[dir] ?? parentId) : parentId,
                    replace,
                    status: tooBig ? 'error' : 'queued',
                    error: tooBig
                        ? 'File is larger than the upload limit'
                        : undefined,
                    loaded: 0,
                });

                if (!tooBig) {
                    queueRef.current.push(id);
                }
            }

            notify();
            pump();
        },
        [maxFileSize, notify, pump, scheduleReload],
    );

    const upload = useCallback(
        (collected: Collected, parentId: string | null, replace = false) => {
            if (collected.skipped.length > 0) {
                setPending({ collected, parentId, replace });

                return;
            }

            void start(collected.files, collected.dirs, parentId, replace);
        },
        [start],
    );

    const pick = useCallback(
        (parentId: string | null, directory = false, replace = false) => {
            pickTarget.current = { parentId, replace };
            (directory ? folderInput : fileInput).current?.click();
        },
        [],
    );

    const onPicked = (list: FileList | null, input: HTMLInputElement) => {
        if (list && list.length > 0) {
            upload(
                collectFromInput(list, loadIgnorePatterns()),
                pickTarget.current.parentId,
                pickTarget.current.replace,
            );
        }

        input.value = '';
    };

    const cancel = useCallback(
        (id: string) => {
            const task = tasksRef.current.get(id);

            if (!task) {
                return;
            }

            if (task.status === 'uploading') {
                task.controller?.abort();
            } else if (task.status === 'queued') {
                task.status = 'canceled';
                notify();
            }
        },
        [notify],
    );

    const cancelAll = useCallback(() => {
        for (const task of tasksRef.current.values()) {
            if (task.status === 'queued') {
                task.status = 'canceled';
            } else if (task.status === 'uploading') {
                task.controller?.abort();
            }
        }

        notify();
    }, [notify]);

    const retry = useCallback(
        (id: string) => {
            const task = tasksRef.current.get(id);

            if (
                task &&
                (task.status === 'error' || task.status === 'canceled')
            ) {
                task.status = 'queued';
                task.error = undefined;
                queueRef.current.push(id);
                notify();
                pump();
            }
        },
        [notify, pump],
    );

    const clearFinished = useCallback(() => {
        for (const [id, task] of tasksRef.current) {
            if (task.status !== 'queued' && task.status !== 'uploading') {
                tasksRef.current.delete(id);
            }
        }

        if (tasksRef.current.size === 0) {
            queueRef.current = [];
            queueIndex.current = 0;
        }

        notify();
    }, [notify]);

    // eslint-disable-next-line react-hooks/exhaustive-deps
    const tasks = useMemo(() => [...tasksRef.current.values()], [version]);
    const busy = tasks.some(
        (t) => t.status === 'uploading' || t.status === 'queued',
    );

    useEffect(() => {
        if (!busy) {
            return;
        }

        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', warn);

        return () => window.removeEventListener('beforeunload', warn);
    }, [busy]);

    const value = useMemo(
        () => ({
            tasks,
            upload,
            pick,
            cancel,
            cancelAll,
            retry,
            clearFinished,
        }),
        [tasks, upload, pick, cancel, cancelAll, retry, clearFinished],
    );

    return (
        <UploadContext.Provider value={value}>
            {children}
            <input
                ref={fileInput}
                type="file"
                multiple
                hidden
                onChange={(e) => onPicked(e.target.files, e.target)}
            />
            <input
                ref={folderInput}
                type="file"
                webkitdirectory=""
                multiple
                hidden
                onChange={(e) => onPicked(e.target.files, e.target)}
            />
            <SkipDialog
                pending={pending?.collected ?? null}
                onCancel={() => setPending(null)}
                onConfirm={async (includeSkipped) => {
                    if (!pending) {
                        return;
                    }

                    const { collected, parentId, replace } = pending;
                    setPending(null);

                    let files = collected.files;
                    let dirs = collected.dirs;

                    if (includeSkipped) {
                        const loaded = await Promise.all(
                            collected.skipped.map((group) => group.load()),
                        );
                        files = [...files, ...loaded.flatMap((l) => l.files)];
                        dirs = [...dirs, ...loaded.flatMap((l) => l.dirs)];
                    }

                    void start(files, dirs, parentId, replace);
                }}
            />
            <UploadPanel />
        </UploadContext.Provider>
    );
}
