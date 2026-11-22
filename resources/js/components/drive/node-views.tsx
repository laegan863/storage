import { Link2Icon, MoreVerticalIcon, StarIcon } from 'lucide-react';
import type { DragEvent, MouseEvent } from 'react';
import { useState } from 'react';
import { DropdownActions } from '@/components/ui/menu';
import type { MenuAction } from '@/components/ui/menu';
import { NODE_DRAG_TYPE } from '@/lib/drag';
import { formatBytes, formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { DriveNode, FileUrls } from '@/types';
import { NodeIcon } from './file-icon';

export type NodeViewProps = {
    items: DriveNode[];
    selected: Set<string>;
    urls: FileUrls;
    showLocation?: boolean;
    onItemClick: (node: DriveNode, event: MouseEvent) => void;
    onItemOpen: (node: DriveNode) => void;
    onItemContextMenu?: (node: DriveNode) => void;
    actionsFor?: (node: DriveNode) => MenuAction[];
    /** Enables dragging items onto folders. */
    dragIdsFor?: (node: DriveNode) => string[];
    onDropOnFolder?: (folder: DriveNode, ids: string[]) => void;
};

function useItemHandlers(props: NodeViewProps, node: DriveNode) {
    const [dropTarget, setDropTarget] = useState(false);
    const canDrop = node.type === 'folder' && !!props.onDropOnFolder;

    return {
        dropTarget,
        handlers: {
            onClick: (event: MouseEvent) => {
                event.stopPropagation();
                const pointer = (event.nativeEvent as PointerEvent).pointerType;

                if (
                    pointer === 'touch' &&
                    !event.ctrlKey &&
                    props.selected.size === 0
                ) {
                    props.onItemOpen(node);

                    return;
                }

                props.onItemClick(node, event);
            },
            onDoubleClick: () => props.onItemOpen(node),
            onContextMenu: () => props.onItemContextMenu?.(node),
            draggable: !!props.dragIdsFor,
            onDragStart: (event: DragEvent) => {
                if (!props.dragIdsFor) {
                    return;
                }

                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData(
                    NODE_DRAG_TYPE,
                    JSON.stringify(props.dragIdsFor(node)),
                );
            },
            onDragOver: (event: DragEvent) => {
                if (
                    canDrop &&
                    event.dataTransfer.types.includes(NODE_DRAG_TYPE)
                ) {
                    event.preventDefault();
                    event.stopPropagation();
                    event.dataTransfer.dropEffect = 'move';
                    setDropTarget(true);
                }
            },
            onDragLeave: () => setDropTarget(false),
            onDrop: (event: DragEvent) => {
                if (
                    !canDrop ||
                    !event.dataTransfer.types.includes(NODE_DRAG_TYPE)
                ) {
                    return;
                }

                event.preventDefault();
                event.stopPropagation();
                setDropTarget(false);
                const ids = (
                    JSON.parse(
                        event.dataTransfer.getData(NODE_DRAG_TYPE) || '[]',
                    ) as string[]
                ).filter((id) => id !== node.id);

                if (ids.length) {
                    props.onDropOnFolder?.(node, ids);
                }
            },
        },
    };
}

function ItemMenu({
    actions,
    className,
}: {
    actions: MenuAction[];
    className?: string;
}) {
    return (
        <DropdownActions actions={actions}>
            <button
                className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground',
                    className,
                )}
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                aria-label="More actions"
            >
                <MoreVerticalIcon className="size-4" />
            </button>
        </DropdownActions>
    );
}

function Badges({ node }: { node: DriveNode }) {
    return (
        <>
            {node.shared && (
                <Link2Icon
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-label="Shared"
                />
            )}
            {node.starred && (
                <StarIcon
                    className="size-3.5 shrink-0 fill-amber-400 text-amber-400"
                    aria-label="Starred"
                />
            )}
        </>
    );
}

export function GridView(props: NodeViewProps) {
    const folders = props.items.filter((n) => n.type === 'folder');
    const files = props.items.filter((n) => n.type === 'file');

    return (
        <div className="grid gap-6">
            {folders.length > 0 && (
                <section className="grid gap-2">
                    <h2 className="px-1 text-sm font-medium text-muted-foreground">
                        Folders
                    </h2>
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
                        {folders.map((node) => (
                            <FolderTile key={node.id} node={node} {...props} />
                        ))}
                    </div>
                </section>
            )}
            {files.length > 0 && (
                <section className="grid gap-2">
                    <h2 className="px-1 text-sm font-medium text-muted-foreground">
                        Files
                    </h2>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(180px,1fr))] sm:gap-3">
                        {files.map((node) => (
                            <FileTile key={node.id} node={node} {...props} />
                        ))}
                    </div>
                </section>
            )}
        </div>
    );
}

function FolderTile({ node, ...props }: NodeViewProps & { node: DriveNode }) {
    const { handlers, dropTarget } = useItemHandlers(props, node);
    const selected = props.selected.has(node.id);

    return (
        <div
            {...handlers}
            data-node={node.id}
            className={cn(
                'group flex h-12 items-center gap-3 rounded-xl bg-surface pr-1 pl-4 select-none hover:bg-muted',
                selected && 'bg-accent-soft hover:bg-accent-soft',
                dropTarget && 'ring-2 ring-accent',
            )}
        >
            <NodeIcon kind="folder" />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">
                {node.name}
            </span>
            <Badges node={node} />
            {props.actionsFor && <ItemMenu actions={props.actionsFor(node)} />}
        </div>
    );
}

function FileTile({ node, ...props }: NodeViewProps & { node: DriveNode }) {
    const { handlers } = useItemHandlers(props, node);
    const selected = props.selected.has(node.id);

    return (
        <div
            {...handlers}
            data-node={node.id}
            className={cn(
                'group flex flex-col overflow-hidden rounded-xl bg-surface p-1.5 select-none hover:bg-muted',
                selected && 'bg-accent-soft hover:bg-accent-soft',
            )}
        >
            <div className="flex items-center gap-2 py-1 pr-0.5 pl-2">
                <NodeIcon kind={node.kind} className="size-4" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {node.name}
                </span>
                <Badges node={node} />
                {props.actionsFor && (
                    <ItemMenu actions={props.actionsFor(node)} />
                )}
            </div>
            <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-elevated">
                {node.has_thumbnail ? (
                    <img
                        src={props.urls.thumbnail(node)}
                        alt=""
                        loading="lazy"
                        draggable={false}
                        className="size-full object-cover"
                    />
                ) : (
                    <NodeIcon
                        kind={node.kind}
                        className="size-14 stroke-[1.25]"
                    />
                )}
            </div>
        </div>
    );
}

export function ListView(props: NodeViewProps) {
    return (
        <div className="min-w-0">
            <div
                className={cn(
                    'sticky top-0 z-10 grid items-center gap-4 border-b border-border bg-background px-3 py-2 text-xs font-medium text-muted-foreground',
                    props.showLocation
                        ? 'grid-cols-[1fr_auto_40px] md:grid-cols-[minmax(0,1fr)_180px_120px_90px_40px]'
                        : 'grid-cols-[1fr_auto_40px] md:grid-cols-[minmax(0,1fr)_120px_90px_40px]',
                )}
            >
                <span>Name</span>
                {props.showLocation && (
                    <span className="hidden md:block">Location</span>
                )}
                <span className="hidden md:block">Modified</span>
                <span className="text-right md:text-left">Size</span>
                <span />
            </div>
            {props.items.map((node) => (
                <ListRow key={node.id} node={node} {...props} />
            ))}
        </div>
    );
}

function ListRow({ node, ...props }: NodeViewProps & { node: DriveNode }) {
    const { handlers, dropTarget } = useItemHandlers(props, node);
    const selected = props.selected.has(node.id);

    return (
        <div
            {...handlers}
            data-node={node.id}
            className={cn(
                'grid h-12 items-center gap-4 border-b border-border/60 px-3 text-sm select-none hover:bg-muted',
                props.showLocation
                    ? 'grid-cols-[1fr_auto_40px] md:grid-cols-[minmax(0,1fr)_180px_120px_90px_40px]'
                    : 'grid-cols-[1fr_auto_40px] md:grid-cols-[minmax(0,1fr)_120px_90px_40px]',
                selected && 'bg-accent-soft hover:bg-accent-soft',
                dropTarget && 'ring-2 ring-accent ring-inset',
            )}
        >
            <span className="flex min-w-0 items-center gap-3">
                <NodeIcon kind={node.kind} />
                <span className="truncate font-medium">{node.name}</span>
                <Badges node={node} />
            </span>
            {props.showLocation && (
                <span className="hidden truncate text-muted-foreground md:block">
                    {node.location?.name ?? 'My Drive'}
                </span>
            )}
            <span className="hidden text-muted-foreground md:block">
                {formatDate(node.deleted_at ?? node.updated_at)}
            </span>
            <span className="text-right text-muted-foreground tabular-nums md:text-left">
                {node.type === 'folder' ? '—' : formatBytes(node.size)}
            </span>
            {props.actionsFor ? (
                <ItemMenu actions={props.actionsFor(node)} />
            ) : (
                <span />
            )}
        </div>
    );
}
