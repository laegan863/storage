import {
    AlertCircleIcon,
    CheckCircle2Icon,
    ChevronDownIcon,
    RotateCwIcon,
    XIcon,
} from 'lucide-react';
import { useState } from 'react';
import { NodeIcon } from '@/components/drive/file-icon';
import { formatBytes } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { UploadTask } from './types';
import { useUploads } from './upload-provider';

const MAX_ROWS = 150;

export function UploadPanel() {
    const { tasks, cancel, cancelAll, retry, clearFinished } = useUploads();
    const [collapsed, setCollapsed] = useState(false);

    if (tasks.length === 0) {
        return null;
    }

    const counts = { active: 0, done: 0, error: 0 };
    let total = 0;
    let loaded = 0;

    for (const task of tasks) {
        if (task.status === 'canceled') {
            continue;
        }

        total += task.file.size;
        loaded += task.status === 'done' ? task.file.size : task.loaded;

        if (task.status === 'uploading' || task.status === 'queued') {
            counts.active++;
        } else if (task.status === 'done') {
            counts.done++;
        } else if (task.status === 'error') {
            counts.error++;
        }
    }

    const busy = counts.active > 0;
    const percent = total > 0 ? Math.round((loaded / total) * 100) : 100;
    const order: Record<UploadTask['status'], number> = {
        uploading: 0,
        error: 1,
        queued: 2,
        done: 3,
        canceled: 4,
    };
    const rows = [...tasks]
        .sort((a, b) => order[a.status] - order[b.status])
        .slice(0, MAX_ROWS);

    const title = busy
        ? `Uploading ${counts.active} ${counts.active === 1 ? 'item' : 'items'} · ${percent}%`
        : counts.error > 0
          ? `${counts.done} uploaded, ${counts.error} failed`
          : `${counts.done} ${counts.done === 1 ? 'upload' : 'uploads'} complete`;

    return (
        <div className="fixed right-4 bottom-4 left-4 z-40 overflow-hidden rounded-2xl border border-border bg-elevated shadow-2xl sm:left-auto sm:w-[380px]">
            <div className="flex items-center gap-2 bg-surface px-4 py-3">
                <p className="flex-1 truncate text-sm font-semibold">{title}</p>
                {busy && (
                    <button
                        onClick={cancelAll}
                        className="rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted"
                    >
                        Cancel all
                    </button>
                )}
                <button
                    onClick={() => setCollapsed((c) => !c)}
                    className="rounded-md p-1 text-muted-foreground hover:bg-muted"
                    aria-label={
                        collapsed ? 'Expand uploads' : 'Collapse uploads'
                    }
                >
                    <ChevronDownIcon
                        className={cn(
                            'size-4 transition-transform',
                            collapsed && 'rotate-180',
                        )}
                    />
                </button>
                {!busy && (
                    <button
                        onClick={clearFinished}
                        className="rounded-md p-1 text-muted-foreground hover:bg-muted"
                        aria-label="Close uploads"
                    >
                        <XIcon className="size-4" />
                    </button>
                )}
            </div>
            {busy && (
                <div className="h-1 bg-muted">
                    <div
                        className="h-full bg-accent transition-[width] duration-300"
                        style={{ width: `${percent}%` }}
                    />
                </div>
            )}
            {!collapsed && (
                <ul className="max-h-72 overflow-y-auto py-1">
                    {rows.map((task) => (
                        <UploadRow
                            key={task.id}
                            task={task}
                            onCancel={() => cancel(task.id)}
                            onRetry={() => retry(task.id)}
                        />
                    ))}
                    {tasks.length > MAX_ROWS && (
                        <li className="px-4 py-2 text-xs text-muted-foreground">
                            +{tasks.length - MAX_ROWS} more
                        </li>
                    )}
                </ul>
            )}
        </div>
    );
}

function UploadRow({
    task,
    onCancel,
    onRetry,
}: {
    task: UploadTask;
    onCancel: () => void;
    onRetry: () => void;
}) {
    const name = task.relativePath.split('/').pop() ?? task.relativePath;
    const folder = task.relativePath.includes('/')
        ? task.relativePath.slice(0, task.relativePath.lastIndexOf('/'))
        : null;
    const percent = task.file.size
        ? Math.round((task.loaded / task.file.size) * 100)
        : 0;

    return (
        <li className="group flex items-center gap-3 px-4 py-2">
            <NodeIcon kind="other" className="size-4" />
            <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{name}</p>
                <p
                    className={cn(
                        'truncate text-xs text-muted-foreground',
                        task.status === 'error' && 'text-danger',
                    )}
                >
                    {task.status === 'error'
                        ? task.error
                        : task.status === 'uploading'
                          ? `${formatBytes(task.loaded)} of ${formatBytes(task.file.size)}`
                          : task.status === 'canceled'
                            ? 'Canceled'
                            : (folder ?? formatBytes(task.file.size))}
                </p>
            </div>
            {task.status === 'uploading' && (
                <span className="text-xs text-muted-foreground tabular-nums">
                    {percent}%
                </span>
            )}
            {task.status === 'done' && (
                <CheckCircle2Icon className="size-5 text-emerald-500" />
            )}
            {task.status === 'error' && (
                <AlertCircleIcon className="size-5 text-danger group-hover:hidden" />
            )}
            {(task.status === 'error' || task.status === 'canceled') && (
                <button
                    onClick={onRetry}
                    className={cn(
                        'rounded-md p-1 text-muted-foreground hover:bg-muted',
                        task.status === 'error' && 'hidden group-hover:block',
                    )}
                    aria-label="Retry"
                >
                    <RotateCwIcon className="size-4" />
                </button>
            )}
            {(task.status === 'uploading' || task.status === 'queued') && (
                <button
                    onClick={onCancel}
                    className="rounded-md p-1 text-muted-foreground hover:bg-muted"
                    aria-label="Cancel"
                >
                    <XIcon className="size-4" />
                </button>
            )}
        </li>
    );
}
