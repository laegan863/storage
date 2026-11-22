import { Head, Link, router } from '@inertiajs/react';
import {
    ArrowDownUpIcon,
    ChevronRightIcon,
    ClockIcon,
    DownloadIcon,
    EyeIcon,
    FileUpIcon,
    FolderInputIcon,
    FolderOpenIcon,
    FolderPlusIcon,
    FolderUpIcon,
    LayoutGridIcon,
    Link2Icon,
    ListIcon,
    PencilIcon,
    RotateCcwIcon,
    SearchIcon,
    Share2Icon,
    StarIcon,
    StarOffIcon,
    Trash2Icon,
    UploadCloudIcon,
    XIcon,
} from 'lucide-react';
import type { DragEvent, MouseEvent, ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ConfirmDialog,
    MoveDialog,
    RenameDialog,
    ShareDialog,
} from '@/components/drive/dialogs';
import type { ConfirmRequest } from '@/components/drive/dialogs';
import { NewFolderDialog } from '@/components/drive/new-menu';
import { GridView, ListView } from '@/components/drive/node-views';
import { Preview } from '@/components/drive/preview';
import { Button } from '@/components/ui/button';
import { ContextActions, DropdownActions } from '@/components/ui/menu';
import type { MenuAction } from '@/components/ui/menu';
import { AppLayout } from '@/layouts/app-layout';
import { readLocal, writeLocal } from '@/lib/appearance';
import { NODE_DRAG_TYPE } from '@/lib/drag';
import { cn } from '@/lib/utils';
import type { Crumb, DriveNode, DriveView, FolderRef } from '@/types';
import { folderUrl, ownerUrls } from '@/types/drive';
import { collectFromDrop } from '@/uploads/collect';
import { loadIgnorePatterns } from '@/uploads/ignore';
import { useUploads } from '@/uploads/upload-provider';

type Props = {
    view: DriveView;
    title: string;
    folder: FolderRef | null;
    breadcrumbs: Crumb[];
    items: DriveNode[];
    query?: string;
    type?: string;
    trashDays?: number;
};

type SortKey = 'name' | 'updated_at' | 'size';
type Sort = { key: SortKey; dir: 'asc' | 'desc' };

const SEARCH_TYPES = [
    { value: '', label: 'All' },
    { value: 'folder', label: 'Folders' },
    { value: 'text', label: 'Code & text' },
    { value: 'image', label: 'Images' },
    { value: 'pdf', label: 'PDFs' },
    { value: 'video', label: 'Videos' },
    { value: 'audio', label: 'Audio' },
    { value: 'archive', label: 'Archives' },
];

const collator = new Intl.Collator(undefined, {
    numeric: true,
    sensitivity: 'base',
});

function sortItems(items: DriveNode[], sort: Sort): DriveNode[] {
    const factor = sort.dir === 'asc' ? 1 : -1;

    return [...items].sort((a, b) => {
        if (a.type !== b.type) {
            return a.type === 'folder' ? -1 : 1;
        }

        if (sort.key === 'size') {
            return (a.size - b.size) * factor;
        }

        if (sort.key === 'updated_at') {
            return (
                ((a.updated_at ?? '') < (b.updated_at ?? '') ? -1 : 1) * factor
            );
        }

        return collator.compare(a.name, b.name) * factor;
    });
}

function isTyping(target: EventTarget | null): boolean {
    const el = target as HTMLElement | null;

    return (
        !!el &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) ||
            el.isContentEditable)
    );
}

export default function DrivePage(props: Props) {
    const { view, folder, items } = props;
    const { upload, pick } = useUploads();
    const isTrash = view === 'trash';
    const canUpload = view === 'folder';
    const parentId = folder?.id ?? null;

    const [layout, setLayout] = useState<'grid' | 'list'>(() =>
        readLocal('vault.layout', 'grid'),
    );
    const [sort, setSort] = useState<Sort>(() =>
        readLocal('vault.sort', { key: 'name', dir: 'asc' }),
    );
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const anchor = useRef<string | null>(null);
    const [contextNode, setContextNode] = useState<DriveNode | null>(null);
    const [previewIndex, setPreviewIndex] = useState<number | null>(null);
    const [renaming, setRenaming] = useState<DriveNode | null>(null);
    const [moving, setMoving] = useState<string[] | null>(null);
    const [sharing, setSharing] = useState<DriveNode | null>(null);
    const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
    const [newFolder, setNewFolder] = useState(false);
    const [dragDepth, setDragDepth] = useState(0);

    // Recent and trash keep the server's order (by date).
    const sorted = useMemo(
        () => (view === 'recent' || isTrash ? items : sortItems(items, sort)),
        [items, sort, view, isTrash],
    );
    const files = useMemo(
        () => sorted.filter((n) => n.type === 'file'),
        [sorted],
    );
    const byId = useMemo(() => new Map(items.map((n) => [n.id, n])), [items]);

    // Drop selection when navigating; keep it (minus vanished ids) on reloads.
    useEffect(() => {
        setSelected(new Set());
        setPreviewIndex(null);
    }, [view, parentId, props.query]);

    useEffect(() => {
        setSelected((current) => {
            const next = new Set([...current].filter((id) => byId.has(id)));

            return next.size === current.size ? current : next;
        });
    }, [byId]);

    useEffect(() => writeLocal('vault.layout', layout), [layout]);
    useEffect(() => writeLocal('vault.sort', sort), [sort]);

    const selectedNodes = useMemo(
        () => sorted.filter((n) => selected.has(n.id)),
        [sorted, selected],
    );

    /** Items an action on `node` applies to: the whole selection if it's part of it. */
    const targetsFor = useCallback(
        (node: DriveNode) => (selected.has(node.id) ? selectedNodes : [node]),
        [selected, selectedNodes],
    );

    const open = useCallback(
        (node: DriveNode) => {
            if (isTrash) {
                return;
            }

            if (node.type === 'folder') {
                router.visit(folderUrl(node.id));
            } else {
                setPreviewIndex(files.findIndex((f) => f.id === node.id));
            }
        },
        [files, isTrash],
    );

    const post = (url: string, data: Record<string, unknown>) =>
        router.post(url, data as never, { preserveScroll: true });

    const download = (targets: DriveNode[]) => {
        if (targets.length === 1) {
            window.location.href = ownerUrls.download(targets[0]);

            return;
        }

        const query = targets
            .map((n) => `ids[]=${encodeURIComponent(n.id)}`)
            .join('&');
        window.location.href = `/drive/zip?${query}`;
    };

    const trash = (targets: DriveNode[]) =>
        post('/drive/nodes/trash', { ids: targets.map((n) => n.id) });

    const deleteForever = (targets: DriveNode[]) =>
        setConfirm({
            title:
                targets.length === 1
                    ? `Delete "${targets[0].name}" forever?`
                    : `Delete ${targets.length} items forever?`,
            description:
                "This can't be undone. Folders are deleted with everything inside them.",
            confirmLabel: 'Delete forever',
            onConfirm: () =>
                post('/drive/trash/delete', { ids: targets.map((n) => n.id) }),
        });

    const actionsFor = useCallback(
        (node: DriveNode): MenuAction[] => {
            const targets = targetsFor(node);
            const ids = targets.map((n) => n.id);
            const single = targets.length === 1 ? targets[0] : null;

            if (isTrash) {
                return [
                    {
                        label: 'Restore',
                        icon: RotateCcwIcon,
                        onSelect: () => post('/drive/trash/restore', { ids }),
                    },
                    {
                        label: 'Delete forever',
                        icon: Trash2Icon,
                        danger: true,
                        onSelect: () => deleteForever(targets),
                    },
                ];
            }

            const allStarred = targets.every((n) => n.starred);
            const actions: MenuAction[] = [];

            if (single) {
                actions.push({
                    label: single.type === 'folder' ? 'Open' : 'Preview',
                    icon: single.type === 'folder' ? FolderOpenIcon : EyeIcon,
                    onSelect: () => open(single),
                });
            }

            actions.push({
                label: single?.type === 'file' ? 'Download' : 'Download as zip',
                icon: DownloadIcon,
                onSelect: () => download(targets),
            });

            if (single) {
                actions.push(
                    {
                        label: 'Share',
                        icon: Share2Icon,
                        separatorBefore: true,
                        onSelect: () => setSharing(single),
                    },
                    {
                        label: 'Rename',
                        icon: PencilIcon,
                        shortcut: 'F2',
                        onSelect: () => setRenaming(single),
                    },
                );
            }

            actions.push(
                {
                    label: 'Move to…',
                    icon: FolderInputIcon,
                    separatorBefore: !single,
                    onSelect: () => setMoving(ids),
                },
                {
                    label: allStarred
                        ? 'Remove from starred'
                        : 'Add to starred',
                    icon: allStarred ? StarOffIcon : StarIcon,
                    onSelect: () =>
                        post('/drive/nodes/star', {
                            ids,
                            starred: !allStarred,
                        }),
                },
            );

            if (single && view !== 'folder') {
                actions.push({
                    label: 'Show file location',
                    icon: FolderOpenIcon,
                    onSelect: () => router.visit(folderUrl(single.parent_id)),
                });
            }

            actions.push({
                label: 'Move to trash',
                icon: Trash2Icon,
                danger: true,
                separatorBefore: true,
                shortcut: 'Del',
                onSelect: () => trash(targets),
            });

            return actions;
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [targetsFor, isTrash, open, view],
    );

    const backgroundActions: MenuAction[] = canUpload
        ? [
              {
                  label: 'New folder',
                  icon: FolderPlusIcon,
                  onSelect: () => setNewFolder(true),
              },
              {
                  label: 'Upload files',
                  icon: FileUpIcon,
                  separatorBefore: true,
                  onSelect: () => pick(parentId),
              },
              {
                  label: 'Upload folder',
                  icon: FolderUpIcon,
                  onSelect: () => pick(parentId, true),
              },
          ]
        : [];

    const onItemClick = (node: DriveNode, event: MouseEvent) => {
        if (event.shiftKey && anchor.current) {
            const from = sorted.findIndex((n) => n.id === anchor.current);
            const to = sorted.findIndex((n) => n.id === node.id);
            const [start, end] = from < to ? [from, to] : [to, from];
            setSelected(new Set(sorted.slice(start, end + 1).map((n) => n.id)));

            return;
        }

        if (event.ctrlKey || event.metaKey) {
            setSelected((current) => {
                const next = new Set(current);

                if (next.has(node.id)) {
                    next.delete(node.id);
                } else {
                    next.add(node.id);
                }

                return next;
            });
        } else {
            setSelected(new Set([node.id]));
        }

        anchor.current = node.id;
    };

    const onItemContextMenu = (node: DriveNode) => {
        if (!selected.has(node.id)) {
            setSelected(new Set([node.id]));
            anchor.current = node.id;
        }

        setContextNode(node);
    };

    // Keyboard shortcuts.
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (
                isTyping(event.target) ||
                previewIndex !== null ||
                renaming ||
                moving ||
                sharing ||
                confirm ||
                newFolder
            ) {
                return;
            }

            if (
                (event.ctrlKey || event.metaKey) &&
                event.key.toLowerCase() === 'a'
            ) {
                event.preventDefault();
                setSelected(new Set(sorted.map((n) => n.id)));
            } else if (event.key === 'Escape') {
                setSelected(new Set());
            } else if (event.key === 'Delete' && selectedNodes.length > 0) {
                event.preventDefault();

                if (isTrash) {
                    deleteForever(selectedNodes);
                } else {
                    trash(selectedNodes);
                }
            } else if (
                event.key === 'F2' &&
                selectedNodes.length === 1 &&
                !isTrash
            ) {
                event.preventDefault();
                setRenaming(selectedNodes[0]);
            } else if (event.key === 'Enter' && selectedNodes.length === 1) {
                open(selectedNodes[0]);
            }
        };
        window.addEventListener('keydown', onKey);

        return () => window.removeEventListener('keydown', onKey);
    });

    const onDropOnFolder = (target: DriveNode, ids: string[]) =>
        post('/drive/nodes/move', { ids, parent_id: target.id });

    const viewProps = {
        items: sorted,
        selected,
        urls: ownerUrls,
        showLocation: view !== 'folder' && view !== 'trash',
        onItemClick,
        onItemOpen: open,
        onItemContextMenu,
        actionsFor,
        dragIdsFor: isTrash
            ? undefined
            : (node: DriveNode) => targetsFor(node).map((n) => n.id),
        onDropOnFolder: isTrash ? undefined : onDropOnFolder,
    };

    const isExternalDrag = (event: DragEvent) =>
        canUpload &&
        event.dataTransfer.types.includes('Files') &&
        !event.dataTransfer.types.includes(NODE_DRAG_TYPE);

    return (
        <div
            className="relative flex h-full flex-col"
            onDragEnter={(event) => {
                if (isExternalDrag(event)) {
                    event.preventDefault();
                    setDragDepth((d) => d + 1);
                }
            }}
            onDragOver={(event) => {
                if (isExternalDrag(event)) {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = 'copy';
                }
            }}
            onDragLeave={(event) => {
                if (isExternalDrag(event)) {
                    setDragDepth((d) => Math.max(0, d - 1));
                }
            }}
            onDrop={(event) => {
                if (!isExternalDrag(event)) {
                    return;
                }

                event.preventDefault();
                setDragDepth(0);
                void collectFromDrop(
                    event.dataTransfer,
                    loadIgnorePatterns(),
                ).then((collected) => upload(collected, parentId));
            }}
        >
            <Head title={props.title} />

            <Toolbar
                {...props}
                layout={layout}
                setLayout={setLayout}
                sort={sort}
                setSort={setSort}
                selectedNodes={selectedNodes}
                clearSelection={() => setSelected(new Set())}
                actions={
                    selectedNodes.length > 0 ? actionsFor(selectedNodes[0]) : []
                }
                onEmptyTrash={() =>
                    setConfirm({
                        title: 'Empty trash?',
                        description:
                            'Everything in the trash will be deleted forever.',
                        confirmLabel: 'Empty trash',
                        onConfirm: () =>
                            router.delete('/drive/trash', {
                                preserveScroll: true,
                            }),
                    })
                }
                onDropOnCrumb={(id, ids) =>
                    post('/drive/nodes/move', { ids, parent_id: id })
                }
            />

            <ContextActions
                actions={
                    contextNode ? actionsFor(contextNode) : backgroundActions
                }
                onOpenChange={(isOpen) => !isOpen && setContextNode(null)}
            >
                <div
                    className="min-h-0 flex-1 overflow-y-auto px-3 pb-24 sm:px-5"
                    onClick={(event) => {
                        if (event.target === event.currentTarget) {
                            setSelected(new Set());
                        }
                    }}
                    onContextMenu={(event) => {
                        if (event.target === event.currentTarget) {
                            setContextNode(null);
                            setSelected(new Set());
                        }
                    }}
                >
                    {sorted.length === 0 ? (
                        <EmptyState
                            {...props}
                            onUpload={() => pick(parentId)}
                            onUploadFolder={() => pick(parentId, true)}
                        />
                    ) : layout === 'grid' ? (
                        <GridView {...viewProps} />
                    ) : (
                        <ListView {...viewProps} />
                    )}
                </div>
            </ContextActions>

            {dragDepth > 0 && (
                <div className="pointer-events-none absolute inset-2 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-accent bg-accent-soft/80">
                    <div className="flex flex-col items-center gap-3 text-center">
                        <UploadCloudIcon className="size-12 text-accent" />
                        <p className="text-lg font-semibold">
                            Drop to upload to {folder?.name ?? 'My Drive'}
                        </p>
                        <p className="text-sm text-muted-foreground">
                            Folders keep their structure.
                        </p>
                    </div>
                </div>
            )}

            <Preview
                items={files}
                index={previewIndex}
                onIndexChange={setPreviewIndex}
                onClose={() => setPreviewIndex(null)}
                urls={ownerUrls}
            />
            <RenameDialog node={renaming} onClose={() => setRenaming(null)} />
            <MoveDialog
                ids={moving}
                startFolderId={parentId}
                onClose={() => setMoving(null)}
            />
            <ShareDialog node={sharing} onClose={() => setSharing(null)} />
            <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
            <NewFolderDialog
                open={newFolder}
                onOpenChange={setNewFolder}
                parentId={parentId}
            />
        </div>
    );
}

DrivePage.layout = (page: ReactNode) => <AppLayout>{page}</AppLayout>;

function Toolbar({
    view,
    title,
    breadcrumbs,
    query,
    type,
    trashDays,
    items,
    layout,
    setLayout,
    sort,
    setSort,
    selectedNodes,
    clearSelection,
    actions,
    onEmptyTrash,
    onDropOnCrumb,
}: Props & {
    layout: 'grid' | 'list';
    setLayout: (layout: 'grid' | 'list') => void;
    sort: Sort;
    setSort: (sort: Sort) => void;
    selectedNodes: DriveNode[];
    clearSelection: () => void;
    actions: MenuAction[];
    onEmptyTrash: () => void;
    onDropOnCrumb: (folderId: string | null, ids: string[]) => void;
}) {
    const sortLabels: Record<SortKey, string> = {
        name: 'Name',
        updated_at: 'Last modified',
        size: 'File size',
    };
    const quick = actions.filter((a) =>
        [
            'Download',
            'Download as zip',
            'Share',
            'Move to…',
            'Move to trash',
            'Restore',
            'Delete forever',
        ].includes(a.label),
    );

    return (
        <div className="grid shrink-0 gap-3 px-3 pt-1 pb-3 sm:px-5">
            <div className="flex min-h-11 flex-wrap items-center gap-2">
                {view === 'folder' ? (
                    <Breadcrumbs crumbs={breadcrumbs} onDrop={onDropOnCrumb} />
                ) : (
                    <h1 className="px-1 text-2xl font-normal tracking-tight">
                        {view === 'search'
                            ? query
                                ? `Results for “${query}”`
                                : 'Search'
                            : title}
                    </h1>
                )}

                <div className="ml-auto flex items-center gap-1">
                    {view === 'trash' &&
                        items.length > 0 &&
                        selectedNodes.length === 0 && (
                            <Button
                                variant="secondary"
                                size="sm"
                                onClick={onEmptyTrash}
                            >
                                <Trash2Icon /> Empty trash
                            </Button>
                        )}
                    {view !== 'recent' && view !== 'trash' && (
                        <DropdownActions
                            actions={(
                                ['name', 'updated_at', 'size'] as SortKey[]
                            ).flatMap((key) => [
                                {
                                    label: `${sortLabels[key]}${sort.key === key ? (sort.dir === 'asc' ? ' ↑' : ' ↓') : ''}`,
                                    onSelect: () =>
                                        setSort({
                                            key,
                                            dir:
                                                sort.key === key &&
                                                sort.dir === 'asc'
                                                    ? 'desc'
                                                    : 'asc',
                                        }),
                                },
                            ])}
                        >
                            <Button variant="ghost" size="sm" aria-label="Sort">
                                <ArrowDownUpIcon />{' '}
                                <span className="hidden sm:inline">
                                    {sortLabels[sort.key]}
                                </span>
                            </Button>
                        </DropdownActions>
                    )}
                    <div className="flex rounded-full border border-border p-0.5">
                        <button
                            onClick={() => setLayout('list')}
                            className={cn(
                                'rounded-full px-3 py-1.5',
                                layout === 'list' && 'bg-accent-soft',
                            )}
                            aria-label="List view"
                            aria-pressed={layout === 'list'}
                        >
                            <ListIcon className="size-4" />
                        </button>
                        <button
                            onClick={() => setLayout('grid')}
                            className={cn(
                                'rounded-full px-3 py-1.5',
                                layout === 'grid' && 'bg-accent-soft',
                            )}
                            aria-label="Grid view"
                            aria-pressed={layout === 'grid'}
                        >
                            <LayoutGridIcon className="size-4" />
                        </button>
                    </div>
                </div>
            </div>

            {view === 'search' && (
                <div className="flex flex-wrap gap-2">
                    {SEARCH_TYPES.map((option) => (
                        <Link
                            key={option.value}
                            href="/drive/search"
                            data={{
                                q: query ?? '',
                                ...(option.value ? { type: option.value } : {}),
                            }}
                            preserveState
                            className={cn(
                                'rounded-lg border border-border px-3 py-1 text-sm hover:bg-muted',
                                (type ?? '') === option.value &&
                                    'border-transparent bg-accent-soft',
                            )}
                        >
                            {option.label}
                        </Link>
                    ))}
                </div>
            )}

            {view === 'trash' && (
                <p className="rounded-xl bg-surface px-4 py-2.5 text-sm text-muted-foreground">
                    Items in trash are deleted forever after {trashDays ?? 30}{' '}
                    days.
                </p>
            )}

            {selectedNodes.length > 0 && (
                <div className="flex h-11 items-center gap-1 rounded-full bg-surface pr-2 pl-1">
                    <Button
                        variant="ghost"
                        size="icon-sm"
                        className="rounded-full"
                        onClick={clearSelection}
                        aria-label="Clear selection"
                    >
                        <XIcon />
                    </Button>
                    <span className="mr-2 text-sm font-medium">
                        {selectedNodes.length} selected
                    </span>
                    {quick.map((action) => (
                        <Button
                            key={action.label}
                            variant="ghost"
                            size="icon-sm"
                            className={cn(
                                'rounded-full',
                                action.danger && 'text-danger',
                            )}
                            onClick={action.onSelect}
                            aria-label={action.label}
                            title={action.label}
                        >
                            {action.icon && <action.icon />}
                        </Button>
                    ))}
                    <DropdownActions actions={actions}>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="ml-auto rounded-full"
                        >
                            More
                        </Button>
                    </DropdownActions>
                </div>
            )}
        </div>
    );
}

function Breadcrumbs({
    crumbs,
    onDrop,
}: {
    crumbs: Crumb[];
    onDrop: (folderId: string | null, ids: string[]) => void;
}) {
    const all: (Crumb | { id: null; name: string })[] = [
        { id: null, name: 'My Drive' },
        ...crumbs,
    ];
    // On narrow screens collapse the middle of long paths.
    const visible =
        all.length > 4
            ? [all[0], { id: '…', name: '…' } as Crumb, ...all.slice(-2)]
            : all;

    return (
        <nav
            className="flex min-w-0 items-center gap-0.5 text-xl sm:text-2xl"
            aria-label="Breadcrumb"
        >
            {visible.map((crumb, index) => {
                const last = index === visible.length - 1;

                return (
                    <span
                        key={`${crumb.id}-${index}`}
                        className="flex min-w-0 items-center gap-0.5"
                    >
                        {index > 0 && (
                            <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" />
                        )}
                        {crumb.id === '…' ? (
                            <span className="px-2 text-muted-foreground">
                                …
                            </span>
                        ) : last ? (
                            <span className="truncate rounded-full px-3 py-1 font-normal">
                                {crumb.name}
                            </span>
                        ) : (
                            <Link
                                href={folderUrl(crumb.id)}
                                className="truncate rounded-full px-3 py-1 font-normal text-muted-foreground hover:bg-muted hover:text-foreground"
                                onDragOver={(event) => {
                                    if (
                                        event.dataTransfer.types.includes(
                                            NODE_DRAG_TYPE,
                                        )
                                    ) {
                                        event.preventDefault();
                                    }
                                }}
                                onDrop={(event) => {
                                    event.preventDefault();
                                    const ids = JSON.parse(
                                        event.dataTransfer.getData(
                                            NODE_DRAG_TYPE,
                                        ) || '[]',
                                    ) as string[];

                                    if (ids.length) {
                                        onDrop(crumb.id, ids);
                                    }
                                }}
                            >
                                {crumb.name}
                            </Link>
                        )}
                    </span>
                );
            })}
        </nav>
    );
}

function EmptyState({
    view,
    query,
    onUpload,
    onUploadFolder,
}: Props & { onUpload: () => void; onUploadFolder: () => void }) {
    const content: Record<
        DriveView,
        { icon: typeof UploadCloudIcon; title: string; text: string }
    > = {
        folder: {
            icon: UploadCloudIcon,
            title: 'Drop files here',
            text: 'Or use the New button. Whole project folders keep their structure.',
        },
        recent: {
            icon: ClockIcon,
            title: 'Nothing recent yet',
            text: 'Files you upload or open show up here.',
        },
        starred: {
            icon: StarIcon,
            title: 'No starred items',
            text: 'Star things you want to find quickly.',
        },
        shared: {
            icon: Link2Icon,
            title: 'No shared links',
            text: 'Share a file or folder to get a public link.',
        },
        search: {
            icon: SearchIcon,
            title: query ? 'No matches' : 'Search your files',
            text: query
                ? 'Try a different name or filter.'
                : 'Type a name in the search bar above.',
        },
        trash: {
            icon: Trash2Icon,
            title: 'Trash is empty',
            text: 'Deleted items stay here until they expire.',
        },
    };
    const { icon: Icon, title, text } = content[view];

    return (
        <div className="flex h-full min-h-80 flex-col items-center justify-center gap-3 text-center">
            <div className="flex size-20 items-center justify-center rounded-full bg-accent-soft">
                <Icon className="size-9 text-accent" />
            </div>
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="max-w-sm text-sm text-muted-foreground">{text}</p>
            {view === 'folder' && (
                <div className="mt-2 flex gap-2">
                    <Button onClick={onUpload}>
                        <FileUpIcon /> Upload files
                    </Button>
                    <Button variant="secondary" onClick={onUploadFolder}>
                        <FolderUpIcon /> Upload folder
                    </Button>
                </div>
            )}
        </div>
    );
}
