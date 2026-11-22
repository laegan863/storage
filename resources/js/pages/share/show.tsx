import { Head, Link, router } from '@inertiajs/react';
import {
    ChevronRightIcon,
    DownloadIcon,
    LayoutGridIcon,
    ListIcon,
} from 'lucide-react';
import type { MouseEvent } from 'react';
import { useMemo, useState } from 'react';
import { AppLogoMark } from '@/components/app-logo';
import { NodeIcon } from '@/components/drive/file-icon';
import { GridView, ListView } from '@/components/drive/node-views';
import { Preview } from '@/components/drive/preview';
import { Button } from '@/components/ui/button';
import { formatBytes, formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Crumb, DriveNode } from '@/types';
import { shareUrls } from '@/types/drive';

type Props = {
    share: {
        token: string;
        allow_download: boolean;
        expires_at: string | null;
        owner: string;
    };
    root: DriveNode;
    folder: { id: string; name: string } | null;
    breadcrumbs: Crumb[];
    items: DriveNode[];
};

const collator = new Intl.Collator(undefined, {
    numeric: true,
    sensitivity: 'base',
});

export default function SharedItem({
    share,
    root,
    folder,
    breadcrumbs,
    items,
}: Props) {
    const urls = useMemo(() => shareUrls(share.token), [share.token]);
    const [layout, setLayout] = useState<'grid' | 'list'>('grid');
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [previewIndex, setPreviewIndex] = useState<number | null>(null);

    const sorted = useMemo(
        () =>
            [...items].sort((a, b) =>
                a.type !== b.type
                    ? a.type === 'folder'
                        ? -1
                        : 1
                    : collator.compare(a.name, b.name),
            ),
        [items],
    );
    const files =
        root.type === 'file' ? [root] : sorted.filter((n) => n.type === 'file');
    const folderLink = (id: string) =>
        id === root.id
            ? `/s/${share.token}`
            : `/s/${share.token}/folders/${id}`;

    const open = (node: DriveNode) => {
        if (node.type === 'folder') {
            router.visit(folderLink(node.id));
        } else {
            setPreviewIndex(files.findIndex((f) => f.id === node.id));
        }
    };

    const current = folder ?? root;
    const downloadTarget: DriveNode =
        folder && folder.id !== root.id
            ? ({ ...root, id: folder.id, type: 'folder' } as DriveNode)
            : root;

    return (
        <div className="flex min-h-dvh flex-col bg-background">
            <Head title={current.name} />
            <header className="flex h-16 items-center gap-3 border-b border-border px-4 sm:px-6">
                <AppLogoMark />
                <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{root.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                        Shared by {share.owner}
                        {share.expires_at &&
                            ` · Link expires ${formatDate(share.expires_at)}`}
                    </p>
                </div>
                {share.allow_download && (
                    <Button asChild>
                        <a href={urls.download(downloadTarget)}>
                            <DownloadIcon />
                            <span className="hidden sm:inline">
                                {downloadTarget.type === 'folder'
                                    ? 'Download all'
                                    : 'Download'}
                            </span>
                        </a>
                    </Button>
                )}
            </header>

            {root.type === 'file' ? (
                <main className="flex flex-1 flex-col items-center justify-center gap-6 p-6 text-center">
                    <button
                        onClick={() => setPreviewIndex(0)}
                        className="flex aspect-[4/3] w-full max-w-md items-center justify-center overflow-hidden rounded-2xl border border-border bg-surface hover:bg-muted"
                    >
                        {root.has_thumbnail ? (
                            <img
                                src={urls.thumbnail(root)}
                                alt=""
                                className="size-full object-contain"
                            />
                        ) : (
                            <NodeIcon
                                kind={root.kind}
                                className="size-20 stroke-1"
                            />
                        )}
                    </button>
                    <div>
                        <p className="font-medium">{root.name}</p>
                        <p className="text-sm text-muted-foreground">
                            {formatBytes(root.size)}
                        </p>
                    </div>
                    <Button
                        variant="secondary"
                        onClick={() => setPreviewIndex(0)}
                    >
                        Open preview
                    </Button>
                </main>
            ) : (
                <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-4 sm:px-6">
                    <div className="mb-4 flex items-center gap-2">
                        <nav className="flex min-w-0 flex-1 flex-wrap items-center gap-0.5 text-lg">
                            {[
                                { id: root.id, name: root.name },
                                ...breadcrumbs,
                            ].map((crumb, index, all) => (
                                <span
                                    key={crumb.id}
                                    className="flex items-center gap-0.5"
                                >
                                    {index > 0 && (
                                        <ChevronRightIcon className="size-4 text-muted-foreground" />
                                    )}
                                    {index === all.length - 1 ? (
                                        <span className="px-2 py-1">
                                            {crumb.name}
                                        </span>
                                    ) : (
                                        <Link
                                            href={folderLink(crumb.id)}
                                            className="rounded-full px-2 py-1 text-muted-foreground hover:bg-muted"
                                        >
                                            {crumb.name}
                                        </Link>
                                    )}
                                </span>
                            ))}
                        </nav>
                        <div className="flex rounded-full border border-border p-0.5">
                            {(['list', 'grid'] as const).map((mode) => (
                                <button
                                    key={mode}
                                    onClick={() => setLayout(mode)}
                                    className={cn(
                                        'rounded-full px-3 py-1.5',
                                        layout === mode && 'bg-accent-soft',
                                    )}
                                    aria-label={
                                        mode === 'list'
                                            ? 'List view'
                                            : 'Grid view'
                                    }
                                >
                                    {mode === 'list' ? (
                                        <ListIcon className="size-4" />
                                    ) : (
                                        <LayoutGridIcon className="size-4" />
                                    )}
                                </button>
                            ))}
                        </div>
                    </div>
                    {sorted.length === 0 ? (
                        <p className="py-20 text-center text-muted-foreground">
                            This folder is empty.
                        </p>
                    ) : (
                        (() => {
                            const viewProps = {
                                items: sorted,
                                selected,
                                urls,
                                onItemClick: (
                                    node: DriveNode,
                                    _event: MouseEvent,
                                ) => setSelected(new Set([node.id])),
                                onItemOpen: open,
                            };

                            return layout === 'grid' ? (
                                <GridView {...viewProps} />
                            ) : (
                                <ListView {...viewProps} />
                            );
                        })()
                    )}
                </main>
            )}

            <Preview
                items={files}
                index={previewIndex}
                onIndexChange={setPreviewIndex}
                onClose={() => setPreviewIndex(null)}
                urls={urls}
                canDownload={share.allow_download}
            />
        </div>
    );
}
