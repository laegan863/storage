import { Link, router, usePage } from '@inertiajs/react';
import {
    ClockIcon,
    HardDriveIcon,
    LogOutIcon,
    MenuIcon,
    MonitorIcon,
    MoonIcon,
    PlusIcon,
    RocketIcon,
    SearchIcon,
    SettingsIcon,
    Share2Icon,
    StarIcon,
    SunIcon,
    Trash2Icon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { toast, Toaster } from 'sonner';
import { AppLogo } from '@/components/app-logo';
import { NewMenu } from '@/components/drive/new-menu';
import { Button } from '@/components/ui/button';
import { DropdownActions } from '@/components/ui/menu';
import { applyAppearance, getAppearance } from '@/lib/appearance';
import { formatBytes } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { DriveView, FolderRef } from '@/types';
import { UploadProvider } from '@/uploads/upload-provider';

import { NODE_DRAG_TYPE } from '@/lib/drag';

const nav = [
    { href: '/drive', label: 'My Drive', icon: HardDriveIcon, view: 'folder' },
    { href: '/drive/recent', label: 'Recent', icon: ClockIcon, view: 'recent' },
    {
        href: '/drive/starred',
        label: 'Starred',
        icon: StarIcon,
        view: 'starred',
    },
    {
        href: '/drive/shared',
        label: 'Shared',
        icon: Share2Icon,
        view: 'shared',
    },
    {
        href: '/projects',
        label: 'Projects',
        icon: RocketIcon,
        view: 'projects',
    },
    { href: '/drive/trash', label: 'Trash', icon: Trash2Icon, view: 'trash' },
] as const;

export function AppLayout({ children }: { children: ReactNode }) {
    return (
        <UploadProvider>
            <Shell>{children}</Shell>
        </UploadProvider>
    );
}

function Shell({ children }: { children: ReactNode }) {
    const page = usePage<{
        view?: DriveView;
        folder?: FolderRef | null;
        query?: string;
    }>();
    const { flash } = page.props;
    const [sidebarOpen, setSidebarOpen] = useState(false);

    useEffect(() => {
        if (flash?.success) {
            toast.success(flash.success);
        }

        if (flash?.error) {
            toast.error(flash.error);
        }
        // Each flash carries a fresh key, so this fires once per message.
    }, [flash?.key]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        setSidebarOpen(false);
    }, [page.url]);

    return (
        <div className="flex h-dvh overflow-hidden bg-background">
            <div
                className={cn(
                    'fixed inset-0 z-30 bg-black/40 md:hidden',
                    sidebarOpen ? 'block' : 'hidden',
                )}
                onClick={() => setSidebarOpen(false)}
            />
            <Sidebar open={sidebarOpen} />
            <div className="flex min-w-0 flex-1 flex-col">
                <Topbar onMenu={() => setSidebarOpen(true)} />
                <main className="min-h-0 flex-1 overflow-hidden">
                    {children}
                </main>
            </div>
            <Toaster position="bottom-center" richColors closeButton />
        </div>
    );
}

function Sidebar({ open }: { open: boolean }) {
    const page = usePage<{ view?: DriveView; folder?: FolderRef | null }>();
    const { name, storage } = page.props;
    const currentView =
        page.component === 'drive/index' ? page.props.view : undefined;
    const parentId =
        currentView === 'folder' ? (page.props.folder?.id ?? null) : null;
    const [dropActive, setDropActive] = useState(false);

    const used = storage?.used ?? 0;
    const quota = storage?.quota ?? null;
    const percent = quota ? Math.min(100, (used / quota) * 100) : 0;

    return (
        <aside
            className={cn(
                'fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col gap-5 border-r border-border bg-surface px-3 pt-4 pb-5 transition-transform md:static md:translate-x-0',
                open ? 'translate-x-0' : '-translate-x-full',
            )}
        >
            <Link href="/drive" className="px-2">
                <AppLogo name={name} />
            </Link>

            <NewMenu parentId={parentId}>
                <Button
                    size="lg"
                    className="mx-1 justify-start rounded-xl shadow-md"
                >
                    <PlusIcon className="!size-5" /> New
                </Button>
            </NewMenu>

            <nav className="grid gap-0.5">
                {nav.map((item) => {
                    const active =
                        item.view === 'projects'
                            ? page.component === 'projects/index'
                            : currentView === item.view;
                    const isRoot = item.view === 'folder';

                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            onDragOver={(event) => {
                                if (
                                    isRoot &&
                                    event.dataTransfer.types.includes(
                                        NODE_DRAG_TYPE,
                                    )
                                ) {
                                    event.preventDefault();
                                    setDropActive(true);
                                }
                            }}
                            onDragLeave={() => setDropActive(false)}
                            onDrop={(event) => {
                                if (!isRoot) {
                                    return;
                                }

                                event.preventDefault();
                                setDropActive(false);
                                const ids = JSON.parse(
                                    event.dataTransfer.getData(
                                        NODE_DRAG_TYPE,
                                    ) || '[]',
                                ) as string[];

                                if (ids.length) {
                                    router.post(
                                        '/drive/nodes/move',
                                        { ids, parent_id: null },
                                        { preserveScroll: true },
                                    );
                                }
                            }}
                            className={cn(
                                'flex items-center gap-3 rounded-full px-4 py-2 text-sm font-medium text-foreground/80 transition-colors hover:bg-muted',
                                active &&
                                    'bg-accent-soft text-foreground hover:bg-accent-soft',
                                isRoot && dropActive && 'ring-2 ring-accent',
                            )}
                        >
                            <item.icon
                                className={cn(
                                    'size-[18px]',
                                    active && 'text-accent',
                                )}
                            />
                            {item.label}
                        </Link>
                    );
                })}
            </nav>

            <div className="mt-auto grid gap-2 px-3">
                <div className="flex items-center gap-2 text-sm font-medium">
                    <HardDriveIcon className="size-4 text-muted-foreground" />
                    Storage
                </div>
                {quota !== null && (
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                            className={cn(
                                'h-full rounded-full bg-accent',
                                percent > 90 && 'bg-danger',
                            )}
                            style={{ width: `${percent}%` }}
                        />
                    </div>
                )}
                <p className="text-xs text-muted-foreground">
                    {formatBytes(used)}
                    {quota !== null
                        ? ` of ${formatBytes(quota)} used`
                        : ' used'}
                </p>
            </div>
        </aside>
    );
}

function Topbar({ onMenu }: { onMenu: () => void }) {
    const page = usePage<{ query?: string }>();
    const user = page.props.auth.user;
    const [query, setQuery] = useState(page.props.query ?? '');
    const [appearance, setAppearance] = useState(getAppearance);

    useEffect(() => {
        setQuery(page.props.query ?? '');
    }, [page.props.query]);

    useEffect(() => {
        const focusSearch = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement;

            if (
                event.key === '/' &&
                !['INPUT', 'TEXTAREA'].includes(target.tagName) &&
                !target.isContentEditable
            ) {
                event.preventDefault();
                document.getElementById('drive-search')?.focus();
            }
        };
        window.addEventListener('keydown', focusSearch);

        return () => window.removeEventListener('keydown', focusSearch);
    }, []);

    const setTheme = (value: 'light' | 'dark' | 'system') => {
        applyAppearance(value);
        setAppearance(value);
    };

    return (
        <header className="flex h-16 shrink-0 items-center gap-3 px-3 sm:px-5">
            <Button
                variant="ghost"
                size="icon"
                className="md:hidden"
                onClick={onMenu}
                aria-label="Open menu"
            >
                <MenuIcon />
            </Button>
            <form
                className="relative max-w-2xl flex-1"
                onSubmit={(event) => {
                    event.preventDefault();

                    if (query.trim()) {
                        router.get('/drive/search', { q: query.trim() });
                    }
                }}
            >
                <SearchIcon className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-muted-foreground" />
                <input
                    id="drive-search"
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search your files"
                    className="h-11 w-full rounded-full border border-transparent bg-muted pr-4 pl-11 text-[15px] outline-none placeholder:text-muted-foreground focus:border-border focus:bg-elevated focus:shadow-md"
                />
            </form>
            <div className="ml-auto flex items-center gap-1">
                <DropdownActions
                    actions={[
                        {
                            label: 'Settings',
                            icon: SettingsIcon,
                            onSelect: () => router.visit('/settings'),
                        },
                        {
                            label: `Light${appearance === 'light' ? ' ✓' : ''}`,
                            icon: SunIcon,
                            separatorBefore: true,
                            onSelect: () => setTheme('light'),
                        },
                        {
                            label: `Dark${appearance === 'dark' ? ' ✓' : ''}`,
                            icon: MoonIcon,
                            onSelect: () => setTheme('dark'),
                        },
                        {
                            label: `System${appearance === 'system' ? ' ✓' : ''}`,
                            icon: MonitorIcon,
                            onSelect: () => setTheme('system'),
                        },
                        {
                            label: 'Log out',
                            icon: LogOutIcon,
                            separatorBefore: true,
                            onSelect: () => router.post('/logout'),
                        },
                    ]}
                >
                    <button
                        className="flex size-10 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring"
                        aria-label="Account menu"
                        title={
                            user ? `${user.name} (${user.email})` : undefined
                        }
                    >
                        {user?.name.charAt(0).toUpperCase()}
                    </button>
                </DropdownActions>
            </div>
        </header>
    );
}
