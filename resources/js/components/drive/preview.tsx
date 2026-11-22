import {
    ChevronLeftIcon,
    ChevronRightIcon,
    DownloadIcon,
    LoaderIcon,
    XIcon,
} from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/http';
import { formatBytes } from '@/lib/format';
import type { DriveNode, FileUrls } from '@/types';
import { NodeIcon } from './file-icon';

const HIGHLIGHT_LIMIT = 400_000;

/** Map file names/extensions to Shiki language ids where they differ. */
const LANGUAGE_ALIASES: Record<string, string> = {
    dockerfile: 'dockerfile',
    makefile: 'make',
    htm: 'html',
    mjs: 'javascript',
    cjs: 'javascript',
    yml: 'yaml',
    env: 'dotenv',
    gitignore: 'text',
    lock: 'json',
    txt: 'text',
    log: 'log',
    conf: 'ini',
};

export function Preview({
    items,
    index,
    onIndexChange,
    onClose,
    urls,
    canDownload = true,
}: {
    items: DriveNode[];
    index: number | null;
    onIndexChange: (index: number) => void;
    onClose: () => void;
    urls: FileUrls;
    canDownload?: boolean;
}) {
    const node = index === null ? null : (items[index] ?? null);
    const hasPrev = index !== null && index > 0;
    const hasNext = index !== null && index < items.length - 1;

    useEffect(() => {
        if (index === null) {
            return;
        }

        const onKey = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement;

            if (
                ['INPUT', 'TEXTAREA', 'VIDEO', 'AUDIO'].includes(target.tagName)
            ) {
                return;
            }

            if (event.key === 'ArrowLeft' && hasPrev) {
                onIndexChange(index - 1);
            } else if (event.key === 'ArrowRight' && hasNext) {
                onIndexChange(index + 1);
            }
        };
        window.addEventListener('keydown', onKey);

        return () => window.removeEventListener('keydown', onKey);
    }, [index, hasPrev, hasNext, onIndexChange]);

    return (
        <DialogPrimitive.Root
            open={node !== null}
            onOpenChange={(open) => !open && onClose()}
        >
            <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/85" />
                <DialogPrimitive.Content className="fixed inset-0 z-50 flex flex-col text-white outline-none">
                    {node && (
                        <>
                            <header className="flex h-16 shrink-0 items-center gap-3 px-3 sm:px-5">
                                <DialogPrimitive.Close
                                    className="rounded-full p-2 hover:bg-white/10"
                                    aria-label="Close preview"
                                >
                                    <XIcon className="size-5" />
                                </DialogPrimitive.Close>
                                <NodeIcon kind={node.kind} />
                                <div className="min-w-0 flex-1">
                                    <DialogPrimitive.Title className="truncate text-[15px] font-medium">
                                        {node.name}
                                    </DialogPrimitive.Title>
                                    <DialogPrimitive.Description className="text-xs text-white/60">
                                        {formatBytes(node.size)}
                                        {items.length > 1 &&
                                            ` · ${(index ?? 0) + 1} of ${items.length}`}
                                    </DialogPrimitive.Description>
                                </div>
                                {canDownload && (
                                    <a
                                        href={urls.download(node)}
                                        className="flex items-center gap-2 rounded-full px-3 py-2 text-sm hover:bg-white/10"
                                    >
                                        <DownloadIcon className="size-4" />
                                        <span className="hidden sm:inline">
                                            Download
                                        </span>
                                    </a>
                                )}
                            </header>
                            <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-4 sm:px-16">
                                <PreviewBody
                                    key={node.id}
                                    node={node}
                                    urls={urls}
                                    canDownload={canDownload}
                                />
                                {hasPrev && (
                                    <NavButton
                                        side="left"
                                        onClick={() =>
                                            onIndexChange((index ?? 0) - 1)
                                        }
                                    />
                                )}
                                {hasNext && (
                                    <NavButton
                                        side="right"
                                        onClick={() =>
                                            onIndexChange((index ?? 0) + 1)
                                        }
                                    />
                                )}
                            </div>
                        </>
                    )}
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}

function NavButton({
    side,
    onClick,
}: {
    side: 'left' | 'right';
    onClick: () => void;
}) {
    const Icon = side === 'left' ? ChevronLeftIcon : ChevronRightIcon;

    return (
        <button
            onClick={onClick}
            className={`absolute top-1/2 ${side === 'left' ? 'left-2 sm:left-4' : 'right-2 sm:right-4'} hidden -translate-y-1/2 rounded-full bg-white/10 p-3 hover:bg-white/20 sm:block`}
            aria-label={side === 'left' ? 'Previous file' : 'Next file'}
        >
            <Icon className="size-5" />
        </button>
    );
}

function PreviewBody({
    node,
    urls,
    canDownload,
}: {
    node: DriveNode;
    urls: FileUrls;
    canDownload: boolean;
}) {
    switch (node.kind) {
        case 'image':
            return (
                <img
                    src={urls.view(node)}
                    alt={node.name}
                    className="max-h-full max-w-full rounded object-contain"
                />
            );
        case 'video':
            return (
                <video
                    src={urls.view(node)}
                    controls
                    autoPlay
                    className="max-h-full max-w-full rounded bg-black"
                />
            );
        case 'audio':
            return (
                <div className="grid w-full max-w-md place-items-center gap-6">
                    <NodeIcon kind="audio" className="size-24 stroke-1" />
                    <audio
                        src={urls.view(node)}
                        controls
                        autoPlay
                        className="w-full"
                    />
                </div>
            );
        case 'pdf':
            return (
                <iframe
                    src={urls.view(node)}
                    title={node.name}
                    className="size-full max-w-5xl rounded-lg bg-white"
                />
            );
        case 'text':
            return <TextPreview node={node} urls={urls} />;
        default:
            return (
                <NoPreview node={node} urls={urls} canDownload={canDownload} />
            );
    }
}

function NoPreview({
    node,
    urls,
    canDownload,
}: {
    node: DriveNode;
    urls: FileUrls;
    canDownload: boolean;
}) {
    return (
        <div className="grid place-items-center gap-4 rounded-2xl bg-white/5 px-10 py-12 text-center">
            <NodeIcon kind={node.kind} className="size-16 stroke-1" />
            <p className="text-white/80">No preview available for this file.</p>
            {canDownload && (
                <Button asChild variant="secondary">
                    <a href={urls.download(node)}>
                        <DownloadIcon /> Download
                    </a>
                </Button>
            )}
        </div>
    );
}

function TextPreview({ node, urls }: { node: DriveNode; urls: FileUrls }) {
    const [state, setState] = useState<
        | { status: 'loading' }
        | { status: 'too-large' }
        | { status: 'error'; message: string }
        | { status: 'ready'; content: string; html: string | null }
    >({ status: 'loading' });

    useEffect(() => {
        const controller = new AbortController();

        void (async () => {
            try {
                const { content } = await api<{ content: string | null }>(
                    urls.text(node),
                    {
                        signal: controller.signal,
                    },
                );

                if (content === null) {
                    setState({ status: 'too-large' });

                    return;
                }

                setState({ status: 'ready', content, html: null });

                if (content.length <= HIGHLIGHT_LIMIT) {
                    const html = await highlight(content, node);

                    if (!controller.signal.aborted) {
                        setState({ status: 'ready', content, html });
                    }
                }
            } catch (error) {
                if (!controller.signal.aborted) {
                    setState({
                        status: 'error',
                        message:
                            error instanceof Error
                                ? error.message
                                : 'Could not load file',
                    });
                }
            }
        })();

        return () => controller.abort();
    }, [node, urls]);

    if (state.status === 'loading') {
        return <LoaderIcon className="size-6 animate-spin text-white/70" />;
    }

    if (state.status === 'too-large' || state.status === 'error') {
        return (
            <p className="rounded-xl bg-white/5 px-6 py-4 text-white/80">
                {state.status === 'too-large'
                    ? 'This file is too large to preview. Download it instead.'
                    : state.message}
            </p>
        );
    }

    return (
        <div className="size-full max-w-6xl overflow-auto rounded-xl bg-elevated text-foreground shadow-2xl">
            {state.html ? (
                <div
                    className="min-w-max p-4 font-mono text-[13px] leading-relaxed"
                    // Shiki escapes the file content; the markup is its own.
                    dangerouslySetInnerHTML={{ __html: state.html }}
                />
            ) : (
                <pre className="min-w-max p-4 font-mono text-[13px] leading-relaxed whitespace-pre">
                    {state.content}
                </pre>
            )}
        </div>
    );
}

async function highlight(
    content: string,
    node: DriveNode,
): Promise<string | null> {
    try {
        const { codeToHtml, bundledLanguages } = await import('shiki');
        const name = node.name.toLowerCase();
        const ext = name.includes('.')
            ? name.slice(name.lastIndexOf('.') + 1)
            : name;
        const candidate = name.endsWith('.blade.php')
            ? 'blade'
            : (LANGUAGE_ALIASES[ext] ?? ext);
        const lang = candidate in bundledLanguages ? candidate : 'text';

        return await codeToHtml(content, {
            lang,
            themes: { light: 'github-light', dark: 'github-dark' },
            defaultColor: false,
        });
    } catch {
        return null;
    }
}
