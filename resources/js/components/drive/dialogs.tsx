import { router, useForm } from '@inertiajs/react';
import {
    CheckIcon,
    ChevronLeftIcon,
    ChevronRightIcon,
    CopyIcon,
    HardDriveIcon,
    LoaderIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, FieldError, Input } from '@/components/ui/input';
import { api } from '@/lib/http';
import { formatDate, splitExtension } from '@/lib/format';
import type { DriveNode, FolderRef } from '@/types';
import { NodeIcon } from './file-icon';

export function RenameDialog({
    node,
    onClose,
}: {
    node: DriveNode | null;
    onClose: () => void;
}) {
    const form = useForm({ name: '' });

    useEffect(() => {
        if (node) {
            form.setData('name', node.name);
            form.clearErrors();
        }
        // Reset only when a different item is opened.
    }, [node?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <Dialog
            open={node !== null}
            onOpenChange={(open) => !open && onClose()}
        >
            <DialogContent title="Rename">
                <form
                    className="grid gap-4"
                    onSubmit={(event) => {
                        event.preventDefault();

                        if (!node) {
                            return;
                        }

                        form.patch(`/drive/nodes/${node.id}`, {
                            preserveScroll: true,
                            onSuccess: onClose,
                        });
                    }}
                >
                    <div className="grid gap-1.5">
                        <Input
                            autoFocus
                            aria-label="New name"
                            value={form.data.name}
                            onChange={(e) =>
                                form.setData('name', e.target.value)
                            }
                            onFocus={(e) => {
                                // Select the name without its extension, like a file manager.
                                const base =
                                    node?.type === 'file'
                                        ? splitExtension(form.data.name)[0]
                                        : form.data.name;
                                e.currentTarget.setSelectionRange(
                                    0,
                                    base.length,
                                );
                            }}
                            aria-invalid={!!form.errors.name}
                        />
                        <FieldError message={form.errors.name} />
                    </div>
                    <DialogFooter>
                        <Button variant="secondary" onClick={onClose}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            Rename
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

type BrowseResponse = {
    folder: FolderRef | null;
    folders: { id: string; name: string }[];
};

export function MoveDialog({
    ids,
    startFolderId,
    onClose,
}: {
    ids: string[] | null;
    startFolderId: string | null;
    onClose: () => void;
}) {
    const [current, setCurrent] = useState<string | null>(startFolderId);
    const [data, setData] = useState<BrowseResponse | null>(null);
    const [moving, setMoving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const open = ids !== null;

    useEffect(() => {
        if (open) {
            setCurrent(startFolderId);
            setError(null);
        }
    }, [open, startFolderId]);

    useEffect(() => {
        if (!open) {
            return;
        }

        const controller = new AbortController();
        setData(null);
        api<BrowseResponse>(
            `/drive/browse${current ? `?parent=${current}` : ''}`,
            {
                signal: controller.signal,
            },
        )
            .then(setData)
            .catch(() => undefined);

        return () => controller.abort();
    }, [current, open]);

    const moveHere = () => {
        if (!ids) {
            return;
        }

        setMoving(true);
        router.post(
            '/drive/nodes/move',
            { ids, parent_id: current },
            {
                preserveScroll: true,
                onSuccess: onClose,
                onError: (errors) =>
                    setError(Object.values(errors)[0] ?? 'Could not move'),
                onFinish: () => setMoving(false),
            },
        );
    };

    return (
        <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
            <DialogContent
                title={`Move ${ids?.length === 1 ? 'item' : `${ids?.length ?? 0} items`}`}
                description="Choose a destination folder."
            >
                <div className="overflow-hidden rounded-xl border border-border">
                    <div className="flex h-11 items-center gap-2 border-b border-border bg-surface px-2">
                        {current !== null ? (
                            <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label="Back"
                                onClick={() =>
                                    setCurrent(data?.folder?.parent_id ?? null)
                                }
                            >
                                <ChevronLeftIcon />
                            </Button>
                        ) : (
                            <HardDriveIcon className="ml-2 size-4 text-muted-foreground" />
                        )}
                        <span className="truncate text-sm font-medium">
                            {current === null
                                ? 'My Drive'
                                : (data?.folder?.name ?? '…')}
                        </span>
                    </div>
                    <ul className="h-64 overflow-y-auto p-1">
                        {data === null && (
                            <li className="flex h-full items-center justify-center">
                                <LoaderIcon className="size-5 animate-spin text-muted-foreground" />
                            </li>
                        )}
                        {data?.folders.length === 0 && (
                            <li className="flex h-full items-center justify-center text-sm text-muted-foreground">
                                No folders here
                            </li>
                        )}
                        {data?.folders.map((folder) => {
                            const disabled = ids?.includes(folder.id);

                            return (
                                <li key={folder.id}>
                                    <button
                                        disabled={disabled}
                                        onClick={() => setCurrent(folder.id)}
                                        className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted disabled:opacity-40"
                                    >
                                        <NodeIcon
                                            kind="folder"
                                            className="size-4"
                                        />
                                        <span className="flex-1 truncate">
                                            {folder.name}
                                        </span>
                                        <ChevronRightIcon className="size-4 text-muted-foreground" />
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </div>
                <FieldError message={error ?? undefined} />
                <DialogFooter>
                    <Button variant="secondary" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button onClick={moveHere} disabled={moving}>
                        Move here
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

type ShareInfo = {
    url: string;
    allow_download: boolean;
    has_password: boolean;
    expires_at: string | null;
    views: number;
};

const EXPIRY_OPTIONS = [
    { label: 'Never', value: '' },
    { label: '1 day', value: '1' },
    { label: '7 days', value: '7' },
    { label: '30 days', value: '30' },
    { label: '1 year', value: '365' },
];

export function ShareDialog({
    node,
    onClose,
}: {
    node: DriveNode | null;
    onClose: () => void;
}) {
    const [share, setShare] = useState<ShareInfo | null | undefined>(undefined);
    const [allowDownload, setAllowDownload] = useState(true);
    const [expires, setExpires] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [copied, setCopied] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!node) {
            return;
        }

        setShare(undefined);
        setPassword('');
        setError(null);
        api<{ share: ShareInfo | null }>(`/drive/nodes/${node.id}/share`)
            .then(({ share }) => {
                setShare(share);
                setAllowDownload(share?.allow_download ?? true);
                setExpires(share?.expires_at ? 'keep' : '');
            })
            .catch(() => setShare(null));
    }, [node]);

    const save = async (body: Record<string, unknown>) => {
        if (!node) {
            return;
        }

        setBusy(true);
        setError(null);

        try {
            const result = await api<{ share: ShareInfo | null }>(
                `/drive/nodes/${node.id}/share`,
                {
                    method: 'PUT',
                    body,
                },
            );
            setShare(result.share);
            setPassword('');
            router.reload({ only: ['items'] });

            return result.share;
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not save');
        } finally {
            setBusy(false);
        }
    };

    const current = () => ({
        allow_download: allowDownload,
        keep_expiry: expires === 'keep',
        expires_in_days:
            expires === '' || expires === 'keep' ? null : Number(expires),
    });

    const copy = async (url: string) => {
        if (navigator.clipboard) {
            await navigator.clipboard.writeText(url);
        } else {
            // The Clipboard API is HTTPS-only; fall back for plain HTTP.
            const field = document.createElement('textarea');
            field.value = url;
            document.body.appendChild(field);
            field.select();
            document.execCommand('copy');
            field.remove();
        }

        setCopied(true);
        toast.success('Link copied');
        setTimeout(() => setCopied(false), 2000);
    };

    const revoke = async () => {
        if (!node) {
            return;
        }

        setBusy(true);
        await api(`/drive/nodes/${node.id}/share`, { method: 'DELETE' });
        setBusy(false);
        setShare(null);
        router.reload({ only: ['items'] });
        toast.success('Link removed');
    };

    return (
        <Dialog
            open={node !== null}
            onOpenChange={(open) => !open && onClose()}
        >
            <DialogContent
                title={`Share "${node?.name ?? ''}"`}
                description="Anyone with the link can view it without signing in."
                className="max-w-lg"
            >
                {share === undefined ? (
                    <div className="flex h-32 items-center justify-center">
                        <LoaderIcon className="size-5 animate-spin text-muted-foreground" />
                    </div>
                ) : (
                    <div className="grid gap-5">
                        {share && (
                            <div className="grid gap-2">
                                <div className="flex gap-2">
                                    <Input
                                        readOnly
                                        value={share.url}
                                        onFocus={(e) =>
                                            e.currentTarget.select()
                                        }
                                    />
                                    <Button
                                        variant="secondary"
                                        onClick={() => copy(share.url)}
                                    >
                                        {copied ? <CheckIcon /> : <CopyIcon />}{' '}
                                        Copy
                                    </Button>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    {share.views}{' '}
                                    {share.views === 1 ? 'view' : 'views'}
                                    {share.expires_at
                                        ? ` · Expires ${formatDate(share.expires_at)}`
                                        : ' · Never expires'}
                                    {share.has_password &&
                                        ' · Password protected'}
                                </p>
                            </div>
                        )}

                        <label className="flex items-center justify-between gap-4 text-sm">
                            <span>
                                <span className="font-medium">
                                    Allow downloads
                                </span>
                                <span className="block text-muted-foreground">
                                    Visitors can download files and folders as
                                    zip.
                                </span>
                            </span>
                            <input
                                type="checkbox"
                                className="size-4 accent-[var(--color-accent)]"
                                checked={allowDownload}
                                onChange={(e) =>
                                    setAllowDownload(e.target.checked)
                                }
                            />
                        </label>

                        <Field label="Link expires" htmlFor="share-expiry">
                            <select
                                id="share-expiry"
                                value={expires}
                                onChange={(e) => setExpires(e.target.value)}
                                className="h-10 rounded-lg border border-border bg-elevated px-3 text-sm"
                            >
                                {share?.expires_at && (
                                    <option value="keep">
                                        Keep current (
                                        {formatDate(share.expires_at)})
                                    </option>
                                )}
                                {EXPIRY_OPTIONS.map((option) => (
                                    <option
                                        key={option.value}
                                        value={option.value}
                                    >
                                        {option.label}
                                    </option>
                                ))}
                            </select>
                        </Field>

                        <Field
                            label={
                                share?.has_password
                                    ? 'Change password'
                                    : 'Password (optional)'
                            }
                            htmlFor="share-password"
                        >
                            <div className="flex gap-2">
                                <Input
                                    id="share-password"
                                    type="password"
                                    autoComplete="new-password"
                                    value={password}
                                    placeholder={
                                        share?.has_password
                                            ? '••••••••'
                                            : 'No password'
                                    }
                                    onChange={(e) =>
                                        setPassword(e.target.value)
                                    }
                                />
                                {share?.has_password && (
                                    <Button
                                        variant="ghost"
                                        disabled={busy}
                                        onClick={() =>
                                            save({
                                                ...current(),
                                                remove_password: true,
                                            })
                                        }
                                    >
                                        Remove
                                    </Button>
                                )}
                            </div>
                        </Field>

                        <FieldError message={error ?? undefined} />

                        <DialogFooter className="sm:justify-between">
                            {share ? (
                                <Button
                                    variant="ghost"
                                    className="text-danger"
                                    onClick={revoke}
                                    disabled={busy}
                                >
                                    Stop sharing
                                </Button>
                            ) : (
                                <span />
                            )}
                            <Button
                                disabled={busy}
                                onClick={async () => {
                                    const saved = await save({
                                        ...current(),
                                        password: password || null,
                                    });

                                    if (saved && !share) {
                                        void copy(saved.url);
                                    }
                                }}
                            >
                                {share ? 'Save changes' : 'Create link'}
                            </Button>
                        </DialogFooter>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}

export type ConfirmRequest = {
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => void;
};

export function ConfirmDialog({
    request,
    onClose,
}: {
    request: ConfirmRequest | null;
    onClose: () => void;
}) {
    return (
        <Dialog
            open={request !== null}
            onOpenChange={(open) => !open && onClose()}
        >
            <DialogContent
                title={request?.title ?? ''}
                description={request?.description}
            >
                <DialogFooter>
                    <Button variant="secondary" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        variant="danger"
                        autoFocus
                        onClick={() => {
                            request?.onConfirm();
                            onClose();
                        }}
                    >
                        {request?.confirmLabel}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
