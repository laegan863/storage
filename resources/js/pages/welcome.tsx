import { Head, Link, usePage } from '@inertiajs/react';
import {
    ArrowRightIcon,
    CheckIcon,
    CopyIcon,
    DownloadIcon,
    FileArchiveIcon,
    FileCodeIcon,
    FileImageIcon,
    FileTextIcon,
    FileVideoIcon,
    FolderIcon,
    FolderTreeIcon,
    GlobeIcon,
    HardDriveIcon,
    KeyRoundIcon,
    LinkIcon,
    LockIcon,
    MonitorSmartphoneIcon,
    MoonIcon,
    PlayIcon,
    RocketIcon,
    RotateCcwIcon,
    ShieldCheckIcon,
    SparklesIcon,
    SunIcon,
    UploadCloudIcon,
    ZapIcon,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { DragEvent, MouseEvent, ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { AppLogo } from '@/components/app-logo';
import { Button } from '@/components/ui/button';
import { applyAppearance } from '@/lib/appearance';
import { formatBytes } from '@/lib/format';
import { cn } from '@/lib/utils';

type Props = { canRegister: boolean };

/** Fades sections in as they scroll into view. */
function Reveal({
    children,
    className,
    delay = 0,
}: {
    children: ReactNode;
    className?: string;
    delay?: number;
}) {
    const ref = useRef<HTMLDivElement>(null);
    const [shown, setShown] = useState(false);

    useEffect(() => {
        const el = ref.current;

        if (!el) {
            return;
        }

        // Scroll check as well as the observer, so content can never stay
        // hidden in browsers where IntersectionObserver doesn't fire.
        const check = () => {
            if (el.getBoundingClientRect().top < window.innerHeight * 0.92) {
                setShown(true);
                cleanup();
            }
        };
        const observer = new IntersectionObserver(
            ([entry]) => entry.isIntersecting && check(),
            { threshold: 0.15 },
        );
        const cleanup = () => {
            observer.disconnect();
            window.removeEventListener('scroll', check);
        };

        observer.observe(el);
        window.addEventListener('scroll', check, { passive: true });
        check();

        return cleanup;
    }, []);

    return (
        <div
            ref={ref}
            style={{ transitionDelay: `${delay}ms` }}
            className={cn(
                'transition-all duration-700 ease-out motion-reduce:transition-none',
                shown ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0',
                className,
            )}
        >
            {children}
        </div>
    );
}

export default function Welcome({ canRegister }: Props) {
    const { name } = usePage().props;
    const [dark, setDark] = useState(() =>
        typeof document !== 'undefined'
            ? document.documentElement.classList.contains('dark')
            : false,
    );
    const primaryHref = canRegister ? '/register' : '/login';
    const primaryLabel = canRegister ? 'Create your drive' : 'Sign in';

    return (
        <div className="min-h-dvh overflow-x-hidden bg-background text-foreground">
            <Head title="Your files, everywhere" />

            <header className="sticky top-0 z-40 border-b border-border/60 bg-background/75 backdrop-blur-lg">
                <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
                    <Link href="/">
                        <AppLogo name={name} />
                    </Link>
                    <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
                        <a href="#features" className="hover:text-foreground">
                            Features
                        </a>
                        <a href="#projects" className="hover:text-foreground">
                            For projects
                        </a>
                        <a href="#sharing" className="hover:text-foreground">
                            Sharing
                        </a>
                        <a href="#security" className="hover:text-foreground">
                            Security
                        </a>
                    </nav>
                    <div className="ml-auto flex items-center gap-2">
                        <button
                            onClick={() => {
                                applyAppearance(dark ? 'light' : 'dark');
                                setDark(!dark);
                            }}
                            className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                            aria-label="Toggle dark mode"
                        >
                            {dark ? (
                                <SunIcon className="size-4" />
                            ) : (
                                <MoonIcon className="size-4" />
                            )}
                        </button>
                        <Link
                            href="/login"
                            className="hidden rounded-full px-4 py-2 text-sm font-medium hover:bg-muted sm:block"
                        >
                            Sign in
                        </Link>
                        {canRegister && (
                            <Button asChild size="sm" className="rounded-full">
                                <Link href="/register">Get started</Link>
                            </Button>
                        )}
                    </div>
                </div>
            </header>

            <main>
                <Hero primaryHref={primaryHref} primaryLabel={primaryLabel} />
                <Highlights />
                <Features />
                <ProjectsDemo />
                <PreviewDemo />
                <ShareDemo />
                <Security />
                <Steps />
                <FinalCta
                    name={name}
                    primaryHref={primaryHref}
                    primaryLabel={primaryLabel}
                />
            </main>

            <footer className="border-t border-border">
                <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:px-6">
                    <AppLogo name={name} />
                    <p>
                        Designed and built by{' '}
                        <span className="font-medium text-foreground">
                            Laegan
                        </span>{' '}
                        · © {new Date().getFullYear()}
                    </p>
                </div>
            </footer>
        </div>
    );
}

/* ------------------------------------------------------------------ Hero */

type DemoFile = {
    id: number;
    name: string;
    size: number;
    progress: number;
    kind: 'code' | 'image' | 'video' | 'doc' | 'zip';
};

const kindIcon: Record<DemoFile['kind'], [LucideIcon, string]> = {
    code: [FileCodeIcon, 'text-sky-500'],
    image: [FileImageIcon, 'text-rose-500'],
    video: [FileVideoIcon, 'text-violet-500'],
    doc: [FileTextIcon, 'text-blue-500'],
    zip: [FileArchiveIcon, 'text-orange-500'],
};

const SAMPLE_FILES: Omit<DemoFile, 'id' | 'progress'>[] = [
    { name: 'portfolio-site.zip', size: 48_200_000, kind: 'zip' },
    { name: 'app.tsx', size: 18_400, kind: 'code' },
    { name: 'launch-video.mp4', size: 312_000_000, kind: 'video' },
    { name: 'hero-shot.png', size: 2_400_000, kind: 'image' },
    { name: 'thesis-final.pdf', size: 6_100_000, kind: 'doc' },
];

function guessKind(name: string): DemoFile['kind'] {
    const ext = name.split('.').pop()?.toLowerCase() ?? '';

    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext)) {
        return 'image';
    }

    if (['mp4', 'mov', 'webm', 'mkv'].includes(ext)) {
        return 'video';
    }

    if (['zip', 'rar', '7z', 'gz', 'tar'].includes(ext)) {
        return 'zip';
    }

    if (['pdf', 'doc', 'docx', 'txt', 'md'].includes(ext)) {
        return 'doc';
    }

    return 'code';
}

function Hero({
    primaryHref,
    primaryLabel,
}: {
    primaryHref: string;
    primaryLabel: string;
}) {
    return (
        <section className="relative">
            <div
                aria-hidden
                className="pointer-events-none absolute inset-x-0 -top-32 -z-0 mx-auto h-[38rem] max-w-5xl rounded-full bg-gradient-to-br from-accent/25 via-fuchsia-400/10 to-amber-300/20 blur-3xl"
            />
            <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pt-14 pb-20 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pt-24">
                <Reveal>
                    <span className="inline-flex items-center gap-2 rounded-full border border-border bg-elevated/80 px-3 py-1 text-xs font-medium text-muted-foreground shadow-xs">
                        <SparklesIcon className="size-3.5 text-accent" />
                        A personal cloud, crafted by Laegan
                    </span>
                    <h1 className="mt-5 text-4xl leading-[1.08] font-semibold tracking-tight sm:text-5xl lg:text-6xl">
                        Your projects,{' '}
                        <span className="bg-gradient-to-r from-accent via-fuchsia-500 to-amber-500 bg-clip-text text-transparent">
                            everywhere
                        </span>{' '}
                        you are.
                    </h1>
                    <p className="mt-5 max-w-xl text-lg text-muted-foreground">
                        Drop whole project folders, photos, videos and documents
                        into one private drive. Open them from your laptop,
                        phone or any browser, and share exactly what you choose.
                    </p>
                    <div className="mt-8 flex flex-wrap gap-3">
                        <Button
                            asChild
                            size="lg"
                            className="rounded-full px-6 shadow-lg shadow-accent/25"
                        >
                            <Link href={primaryHref}>
                                {primaryLabel} <ArrowRightIcon />
                            </Link>
                        </Button>
                        <Button
                            asChild
                            size="lg"
                            variant="secondary"
                            className="rounded-full px-6"
                        >
                            <a href="#projects">
                                <PlayIcon /> See it in action
                            </a>
                        </Button>
                    </div>
                    <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
                        {[
                            'Resumable uploads',
                            'Folder structure kept',
                            'Two-factor login',
                        ].map((item) => (
                            <li
                                key={item}
                                className="flex items-center gap-1.5"
                            >
                                <CheckIcon className="size-4 text-emerald-500" />
                                {item}
                            </li>
                        ))}
                    </ul>
                </Reveal>
                <Reveal delay={150}>
                    <UploadDemo />
                </Reveal>
            </div>
        </section>
    );
}

/**
 * A pretend drive window. Clicking "Simulate upload" or dropping real
 * files animates uploads locally; nothing leaves the browser.
 */
function UploadDemo() {
    const [files, setFiles] = useState<DemoFile[]>([]);
    const [dragging, setDragging] = useState(false);
    const nextId = useRef(1);
    const timer = useRef<number | null>(null);

    useEffect(() => {
        timer.current = window.setInterval(() => {
            setFiles((current) =>
                current.map((file) =>
                    file.progress >= 100
                        ? file
                        : {
                              ...file,
                              progress: Math.min(
                                  100,
                                  file.progress + 4 + Math.random() * 14,
                              ),
                          },
                ),
            );
        }, 260);

        return () => {
            if (timer.current !== null) {
                window.clearInterval(timer.current);
            }
        };
    }, []);

    const add = (items: Omit<DemoFile, 'id' | 'progress'>[]) =>
        setFiles((current) =>
            [
                ...items.map((item) => ({
                    ...item,
                    id: nextId.current++,
                    progress: 0,
                })),
                ...current,
            ].slice(0, 6),
        );

    const simulate = () => {
        const shuffled = [...SAMPLE_FILES].sort(() => Math.random() - 0.5);
        add(shuffled.slice(0, 3));
    };

    const onDrop = (event: DragEvent) => {
        event.preventDefault();
        setDragging(false);
        add(
            Array.from(event.dataTransfer.files)
                .slice(0, 6)
                .map((file) => ({
                    name: file.name,
                    size: file.size,
                    kind: guessKind(file.name),
                })),
        );
    };

    const done = files.filter((f) => f.progress >= 100).length;

    return (
        <div className="relative">
            <div className="absolute -inset-3 -z-10 rounded-[2rem] bg-gradient-to-br from-accent/30 to-fuchsia-400/20 opacity-60 blur-2xl" />
            <div className="overflow-hidden rounded-2xl border border-border bg-elevated shadow-2xl">
                <div className="flex items-center gap-2 border-b border-border bg-surface px-4 py-3">
                    <span className="size-3 rounded-full bg-rose-400" />
                    <span className="size-3 rounded-full bg-amber-400" />
                    <span className="size-3 rounded-full bg-emerald-400" />
                    <span className="ml-3 truncate rounded-md bg-muted px-3 py-1 text-xs text-muted-foreground">
                        laegan.xyz/drive
                    </span>
                </div>
                <div className="grid grid-cols-[130px_1fr] sm:grid-cols-[160px_1fr]">
                    <aside className="hidden flex-col gap-1 border-r border-border bg-surface p-3 text-xs sm:flex">
                        {[
                            [HardDriveIcon, 'My Drive', true],
                            [FolderTreeIcon, 'Projects', false],
                            [LinkIcon, 'Shared', false],
                        ].map(([Icon, label, active]) => {
                            const I = Icon as LucideIcon;

                            return (
                                <span
                                    key={label as string}
                                    className={cn(
                                        'flex items-center gap-2 rounded-full px-3 py-1.5',
                                        active && 'bg-accent-soft font-medium',
                                    )}
                                >
                                    <I className="size-3.5" /> {label as string}
                                </span>
                            );
                        })}
                    </aside>
                    <div
                        className={cn(
                            'col-span-2 min-h-80 p-4 transition-colors sm:col-span-1',
                            dragging && 'bg-accent-soft/60',
                        )}
                        onDragOver={(e) => {
                            e.preventDefault();
                            setDragging(true);
                        }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={onDrop}
                    >
                        <div className="mb-3 flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold">My Drive</p>
                            <button
                                onClick={simulate}
                                className="flex items-center gap-1.5 rounded-full bg-accent px-3 py-1.5 text-xs font-medium text-accent-foreground shadow-sm transition-transform hover:scale-105 active:scale-95"
                            >
                                <UploadCloudIcon className="size-3.5" />{' '}
                                Simulate upload
                            </button>
                        </div>
                        <div className="mb-3 grid grid-cols-3 gap-2">
                            {['Projects', 'Photos', 'School'].map((folder) => (
                                <div
                                    key={folder}
                                    className="flex items-center gap-2 rounded-xl bg-surface px-3 py-2 text-xs font-medium"
                                >
                                    <FolderIcon className="size-4 fill-amber-500/20 text-amber-500" />
                                    <span className="truncate">{folder}</span>
                                </div>
                            ))}
                        </div>
                        {files.length === 0 ? (
                            <div className="flex h-48 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border text-center text-sm text-muted-foreground">
                                <UploadCloudIcon className="size-8 text-accent" />
                                Drop any file here to try it
                                <span className="text-xs">
                                    (it stays on your device; this is a demo)
                                </span>
                            </div>
                        ) : (
                            <ul className="grid gap-2">
                                {files.map((file) => {
                                    const [Icon, color] = kindIcon[file.kind];
                                    const complete = file.progress >= 100;

                                    return (
                                        <li
                                            key={file.id}
                                            className="animate-[fadeIn_.3s_ease-out] rounded-xl border border-border bg-background px-3 py-2"
                                        >
                                            <div className="flex items-center gap-2 text-xs">
                                                <Icon
                                                    className={cn(
                                                        'size-4 shrink-0',
                                                        color,
                                                    )}
                                                />
                                                <span className="min-w-0 flex-1 truncate font-medium">
                                                    {file.name}
                                                </span>
                                                <span className="text-muted-foreground tabular-nums">
                                                    {complete ? (
                                                        <CheckIcon className="size-4 text-emerald-500" />
                                                    ) : (
                                                        `${Math.round(file.progress)}%`
                                                    )}
                                                </span>
                                            </div>
                                            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted">
                                                <div
                                                    className={cn(
                                                        'h-full rounded-full transition-[width] duration-300',
                                                        complete
                                                            ? 'bg-emerald-500'
                                                            : 'bg-accent',
                                                    )}
                                                    style={{
                                                        width: `${file.progress}%`,
                                                    }}
                                                />
                                            </div>
                                            <p className="mt-1 text-[11px] text-muted-foreground">
                                                {formatBytes(file.size)}
                                                {file.size > 5_000_000 &&
                                                    ` · ${Math.ceil(file.size / 5_242_880)} chunks, resumable`}
                                            </p>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                        {files.length > 0 && (
                            <p className="mt-3 text-xs text-muted-foreground">
                                {done} of {files.length} uploaded
                            </p>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

/* ------------------------------------------------------------ Highlights */

function Highlights() {
    const stats = [
        ['20 GB', 'per file'],
        ['5 MB', 'resumable chunks'],
        ['1 click', 'zip any folder'],
        ['30 days', 'trash safety net'],
    ];

    return (
        <section className="border-y border-border bg-surface/60">
            <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 py-10 sm:px-6 md:grid-cols-4">
                {stats.map(([value, label], i) => (
                    <Reveal key={label} delay={i * 80} className="text-center">
                        <p className="text-3xl font-semibold tracking-tight">
                            {value}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                            {label}
                        </p>
                    </Reveal>
                ))}
            </div>
        </section>
    );
}

/* -------------------------------------------------------------- Features */

const FEATURES: {
    icon: LucideIcon;
    title: string;
    text: string;
    tint: string;
}[] = [
    {
        icon: FolderTreeIcon,
        title: 'Whole folders, intact',
        text: 'Drag a project in and every subfolder lands exactly where it was. Upload again and it merges.',
        tint: 'text-amber-500 bg-amber-500/10',
    },
    {
        icon: ZapIcon,
        title: 'Uploads that survive Wi-Fi',
        text: 'Big files go up in chunks with automatic retries, and pick up where they stopped.',
        tint: 'text-accent bg-accent/10',
    },
    {
        icon: FileCodeIcon,
        title: 'Preview without downloading',
        text: 'Code with syntax highlighting, photos, videos with seeking, audio and PDFs, right in the browser.',
        tint: 'text-sky-500 bg-sky-500/10',
    },
    {
        icon: LinkIcon,
        title: 'Share on your terms',
        text: 'Public links with optional passwords, expiry dates and a view-only mode.',
        tint: 'text-fuchsia-500 bg-fuchsia-500/10',
    },
    {
        icon: DownloadIcon,
        title: 'Zip anything, instantly',
        text: 'Download a folder or a selection as one zip that starts streaming straight away.',
        tint: 'text-emerald-500 bg-emerald-500/10',
    },
    {
        icon: MonitorSmartphoneIcon,
        title: 'Feels like an app',
        text: 'Install it on your phone or desktop. Light and dark themes, keyboard shortcuts included.',
        tint: 'text-rose-500 bg-rose-500/10',
    },
    {
        icon: GlobeIcon,
        title: 'Free portfolio hosting',
        text: 'Publish a built React, Vue or plain HTML site straight from your drive and get a public link to share.',
        tint: 'text-cyan-500 bg-cyan-500/10',
    },
    {
        icon: FileArchiveIcon,
        title: 'Drop a zip, go live',
        text: 'Upload your dist folder or a zip of it. Re-upload after changes and your site updates in seconds.',
        tint: 'text-orange-500 bg-orange-500/10',
    },
    {
        icon: RocketIcon,
        title: 'Your own address',
        text: 'Pick a short name for each project and keep up to five sites running, with visit counts for each.',
        tint: 'text-violet-500 bg-violet-500/10',
    },
];

function SpotlightCard({ children }: { children: ReactNode }) {
    const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

    return (
        <div
            onMouseMove={(event: MouseEvent<HTMLDivElement>) => {
                const rect = event.currentTarget.getBoundingClientRect();
                setPos({
                    x: event.clientX - rect.left,
                    y: event.clientY - rect.top,
                });
            }}
            onMouseLeave={() => setPos(null)}
            className="group relative h-full overflow-hidden rounded-2xl border border-border bg-elevated p-6 transition-all hover:-translate-y-1 hover:shadow-xl"
        >
            {pos && (
                <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0"
                    style={{
                        background: `radial-gradient(260px circle at ${pos.x}px ${pos.y}px, color-mix(in oklab, var(--color-accent) 14%, transparent), transparent 70%)`,
                    }}
                />
            )}
            <div className="relative">{children}</div>
        </div>
    );
}

function SectionHeading({
    eyebrow,
    title,
    text,
}: {
    eyebrow: string;
    title: string;
    text: string;
}) {
    return (
        <Reveal className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold tracking-wide text-accent uppercase">
                {eyebrow}
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                {title}
            </h2>
            <p className="mt-4 text-muted-foreground">{text}</p>
        </Reveal>
    );
}

function Features() {
    return (
        <section id="features" className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
            <SectionHeading
                eyebrow="Everything in one place"
                title="A drive that works the way you do"
                text="Built for the things you actually keep: code, coursework, client work, and the photos you never want to lose."
            />
            <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {FEATURES.map((feature, i) => (
                    <Reveal key={feature.title} delay={i * 70}>
                        <SpotlightCard>
                            <span
                                className={cn(
                                    'inline-flex size-11 items-center justify-center rounded-xl',
                                    feature.tint,
                                )}
                            >
                                <feature.icon className="size-5" />
                            </span>
                            <h3 className="mt-4 font-semibold">
                                {feature.title}
                            </h3>
                            <p className="mt-2 text-sm text-muted-foreground">
                                {feature.text}
                            </p>
                        </SpotlightCard>
                    </Reveal>
                ))}
            </div>
        </section>
    );
}

/* -------------------------------------------------------- Projects demo */

const PROJECT_TREE = [
    { path: 'my-app/src', files: 142, size: 1_800_000, clutter: false },
    { path: 'my-app/public', files: 23, size: 4_200_000, clutter: false },
    {
        path: 'my-app/node_modules',
        files: 38_410,
        size: 412_000_000,
        clutter: true,
    },
    { path: 'my-app/.git', files: 2_976, size: 88_000_000, clutter: true },
    { path: 'my-app/vendor', files: 6_102, size: 71_000_000, clutter: true },
    { path: 'my-app/package.json', files: 1, size: 2_100, clutter: false },
    { path: 'my-app/README.md', files: 1, size: 4_800, clutter: false },
];

function ProjectsDemo() {
    const [skip, setSkip] = useState(true);
    const kept = PROJECT_TREE.filter((row) => !skip || !row.clutter);
    const files = kept.reduce((sum, row) => sum + row.files, 0);
    const size = kept.reduce((sum, row) => sum + row.size, 0);
    const total = PROJECT_TREE.reduce((sum, row) => sum + row.size, 0);

    return (
        <section id="projects" className="bg-surface/60 py-24">
            <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2">
                <Reveal>
                    <p className="text-sm font-semibold tracking-wide text-accent uppercase">
                        Made for projects
                    </p>
                    <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                        Back up your code, not your{' '}
                        <code className="rounded-lg bg-muted px-2 font-mono text-[0.85em]">
                            node_modules
                        </code>
                    </h2>
                    <p className="mt-4 text-muted-foreground">
                        When you upload a project folder, dependencies, build
                        caches and Git data are offered for skipping. Your
                        uploads finish in seconds instead of hours, and you
                        choose what counts as clutter.
                    </p>
                    <label className="mt-8 inline-flex cursor-pointer items-center gap-3 rounded-full border border-border bg-elevated py-2 pr-5 pl-2 shadow-xs select-none">
                        <span
                            className={cn(
                                'relative h-6 w-11 rounded-full transition-colors',
                                skip ? 'bg-accent' : 'bg-muted',
                            )}
                        >
                            <span
                                className={cn(
                                    'absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform',
                                    skip && 'translate-x-5',
                                )}
                            />
                        </span>
                        <input
                            type="checkbox"
                            className="sr-only"
                            checked={skip}
                            onChange={(e) => setSkip(e.target.checked)}
                        />
                        <span className="text-sm font-medium">
                            Skip project clutter
                        </span>
                    </label>
                </Reveal>

                <Reveal delay={120}>
                    <div className="rounded-2xl border border-border bg-elevated p-5 shadow-xl">
                        <ul className="grid gap-1.5 font-mono text-[13px]">
                            {PROJECT_TREE.map((row) => {
                                const skipped = skip && row.clutter;
                                const isFile =
                                    row.path.includes('.') &&
                                    !row.path.includes('/.');

                                return (
                                    <li
                                        key={row.path}
                                        className={cn(
                                            'flex items-center gap-2 rounded-lg px-3 py-2 transition-all duration-300',
                                            skipped
                                                ? 'bg-muted/50 text-muted-foreground line-through opacity-60'
                                                : 'bg-surface',
                                        )}
                                    >
                                        {isFile ? (
                                            <FileCodeIcon className="size-4 shrink-0 text-sky-500" />
                                        ) : (
                                            <FolderIcon
                                                className={cn(
                                                    'size-4 shrink-0',
                                                    row.clutter
                                                        ? 'text-muted-foreground'
                                                        : 'fill-amber-500/20 text-amber-500',
                                                )}
                                            />
                                        )}
                                        <span className="min-w-0 flex-1 truncate">
                                            {row.path}
                                        </span>
                                        <span className="shrink-0 text-xs no-underline">
                                            {formatBytes(row.size)}
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                        <div className="mt-5 grid grid-cols-2 gap-3 text-center">
                            <div className="rounded-xl bg-accent-soft px-3 py-3">
                                <p className="text-xl font-semibold tabular-nums">
                                    {files.toLocaleString()}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    files to upload
                                </p>
                            </div>
                            <div className="rounded-xl bg-emerald-500/10 px-3 py-3">
                                <p className="text-xl font-semibold tabular-nums">
                                    {formatBytes(size)}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    {skip
                                        ? `${Math.round((1 - size / total) * 100)}% smaller`
                                        : 'everything included'}
                                </p>
                            </div>
                        </div>
                    </div>
                </Reveal>
            </div>
        </section>
    );
}

/* --------------------------------------------------------- Preview demo */

const PREVIEW_TABS = [
    { id: 'code', label: 'Code', icon: FileCodeIcon },
    { id: 'image', label: 'Photos', icon: FileImageIcon },
    { id: 'video', label: 'Video', icon: FileVideoIcon },
    { id: 'pdf', label: 'PDF', icon: FileTextIcon },
] as const;

function PreviewDemo() {
    const [tab, setTab] = useState<(typeof PREVIEW_TABS)[number]['id']>('code');
    const [playing, setPlaying] = useState(false);

    return (
        <section className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
            <SectionHeading
                eyebrow="Open anything"
                title="Preview first, download only if you need to"
                text="Click a file and it opens right away, with arrow keys to step through the folder."
            />
            <Reveal delay={100} className="mt-12">
                <div className="mx-auto max-w-4xl overflow-hidden rounded-2xl border border-border bg-elevated shadow-2xl">
                    <div className="flex flex-wrap gap-1 border-b border-border bg-surface p-2">
                        {PREVIEW_TABS.map((t) => (
                            <button
                                key={t.id}
                                onClick={() => setTab(t.id)}
                                className={cn(
                                    'flex items-center gap-2 rounded-full px-4 py-2 text-sm transition-colors',
                                    tab === t.id
                                        ? 'bg-elevated font-medium shadow-sm'
                                        : 'text-muted-foreground hover:text-foreground',
                                )}
                            >
                                <t.icon className="size-4" /> {t.label}
                            </button>
                        ))}
                    </div>
                    <div className="flex h-80 items-center justify-center bg-zinc-950 p-4 text-zinc-100 sm:h-96">
                        {tab === 'code' && (
                            <pre className="w-full max-w-2xl overflow-x-auto rounded-xl bg-zinc-900 p-5 font-mono text-[13px] leading-relaxed">
                                <code>
                                    <span className="text-zinc-500">
                                        {'// upload.ts\n'}
                                    </span>
                                    <span className="text-fuchsia-400">
                                        export async function
                                    </span>{' '}
                                    <span className="text-sky-300">upload</span>
                                    {'(file: '}
                                    <span className="text-amber-300">File</span>
                                    {') {\n  '}
                                    <span className="text-fuchsia-400">
                                        const
                                    </span>
                                    {' chunks = '}
                                    <span className="text-sky-300">split</span>
                                    {'(file, '}
                                    <span className="text-emerald-300">
                                        5 * MB
                                    </span>
                                    {');\n  '}
                                    <span className="text-fuchsia-400">
                                        for
                                    </span>
                                    {' ('}
                                    <span className="text-fuchsia-400">
                                        const
                                    </span>
                                    {' chunk '}
                                    <span className="text-fuchsia-400">of</span>
                                    {' chunks) {\n    '}
                                    <span className="text-fuchsia-400">
                                        await
                                    </span>{' '}
                                    <span className="text-sky-300">retry</span>
                                    {'(() => '}
                                    <span className="text-sky-300">send</span>
                                    {'(chunk));\n  }\n  '}
                                    <span className="text-fuchsia-400">
                                        return
                                    </span>{' '}
                                    <span className="text-emerald-300">
                                        'done'
                                    </span>
                                    {';\n}'}
                                </code>
                            </pre>
                        )}
                        {tab === 'image' && (
                            <div className="grid w-full max-w-2xl grid-cols-3 gap-3">
                                {[
                                    'from-sky-400 to-indigo-600',
                                    'from-amber-300 to-rose-500',
                                    'from-emerald-300 to-teal-600',
                                    'from-fuchsia-400 to-purple-700',
                                    'from-orange-300 to-amber-600',
                                    'from-slate-300 to-slate-600',
                                ].map((g, i) => (
                                    <div
                                        key={g}
                                        className={cn(
                                            'aspect-[4/3] rounded-lg bg-gradient-to-br transition-transform hover:scale-[1.04]',
                                            g,
                                            i === 0 &&
                                                'col-span-2 row-span-2 aspect-auto',
                                        )}
                                    />
                                ))}
                            </div>
                        )}
                        {tab === 'video' && (
                            <button
                                onClick={() => setPlaying((p) => !p)}
                                className="group relative aspect-video w-full max-w-2xl overflow-hidden rounded-xl bg-gradient-to-br from-indigo-700 via-violet-700 to-fuchsia-600"
                            >
                                <span className="absolute inset-0 flex items-center justify-center">
                                    <span className="flex size-16 items-center justify-center rounded-full bg-white/20 backdrop-blur transition-transform group-hover:scale-110">
                                        {playing ? (
                                            <span className="flex gap-1.5">
                                                <span className="h-6 w-1.5 rounded bg-white" />
                                                <span className="h-6 w-1.5 rounded bg-white" />
                                            </span>
                                        ) : (
                                            <PlayIcon className="ml-1 size-7 fill-white" />
                                        )}
                                    </span>
                                </span>
                                <span className="absolute inset-x-4 bottom-4 h-1.5 overflow-hidden rounded-full bg-white/25">
                                    <span
                                        className={cn(
                                            'block h-full rounded-full bg-white transition-[width] ease-linear',
                                            playing
                                                ? 'w-full duration-[12000ms]'
                                                : 'w-1/4 duration-300',
                                        )}
                                    />
                                </span>
                            </button>
                        )}
                        {tab === 'pdf' && (
                            <div className="h-full w-full max-w-md overflow-hidden rounded-lg bg-white p-6 text-zinc-800 shadow-xl">
                                <div className="h-4 w-2/3 rounded bg-zinc-800" />
                                <div className="mt-2 h-2.5 w-1/3 rounded bg-zinc-300" />
                                {Array.from({ length: 9 }).map((_, i) => (
                                    <div
                                        key={i}
                                        className="mt-3 h-2 rounded bg-zinc-200"
                                        style={{
                                            width: `${70 + ((i * 37) % 30)}%`,
                                        }}
                                    />
                                ))}
                                <div className="mt-5 h-20 rounded bg-gradient-to-r from-sky-100 to-indigo-100" />
                            </div>
                        )}
                    </div>
                </div>
            </Reveal>
        </section>
    );
}

/* ----------------------------------------------------------- Share demo */

function ShareToggle({
    on,
    onChange,
    label,
    hint,
    icon: Icon,
}: {
    on: boolean;
    onChange: (v: boolean) => void;
    label: string;
    hint: string;
    icon: LucideIcon;
}) {
    return (
        <button
            onClick={() => onChange(!on)}
            className="flex w-full items-center gap-3 rounded-xl border border-border bg-background px-4 py-3 text-left transition-colors hover:bg-muted"
        >
            <Icon className="size-4 text-muted-foreground" />
            <span className="flex-1">
                <span className="block text-sm font-medium">{label}</span>
                <span className="block text-xs text-muted-foreground">
                    {hint}
                </span>
            </span>
            <span
                className={cn(
                    'relative h-5 w-9 rounded-full transition-colors',
                    on ? 'bg-accent' : 'bg-muted',
                )}
            >
                <span
                    className={cn(
                        'absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow transition-transform',
                        on && 'translate-x-4',
                    )}
                />
            </span>
        </button>
    );
}

function ShareDemo() {
    const [password, setPassword] = useState(true);
    const [downloads, setDownloads] = useState(false);
    const [expiry, setExpiry] = useState('7 days');
    const [copied, setCopied] = useState(false);

    return (
        <section id="sharing" className="bg-surface/60 py-24">
            <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2">
                <Reveal className="order-2 lg:order-1">
                    <div className="rounded-2xl border border-border bg-elevated p-5 shadow-xl">
                        <p className="font-semibold">Share “Portfolio 2026”</p>
                        <p className="text-sm text-muted-foreground">
                            Anyone with the link can view it.
                        </p>
                        <div className="mt-4 flex items-center gap-2 rounded-xl bg-surface p-2 pl-4">
                            <LinkIcon className="size-4 shrink-0 text-accent" />
                            <span className="min-w-0 flex-1 truncate font-mono text-sm">
                                laegan.xyz/s/k3Yp9…Qa
                            </span>
                            <button
                                onClick={() => {
                                    setCopied(true);
                                    setTimeout(() => setCopied(false), 1500);
                                }}
                                className="flex items-center gap-1.5 rounded-lg bg-elevated px-3 py-1.5 text-xs font-medium shadow-xs hover:bg-muted"
                            >
                                {copied ? (
                                    <CheckIcon className="size-3.5 text-emerald-500" />
                                ) : (
                                    <CopyIcon className="size-3.5" />
                                )}
                                {copied ? 'Copied' : 'Copy'}
                            </button>
                        </div>
                        <div className="mt-4 grid gap-2">
                            <ShareToggle
                                on={password}
                                onChange={setPassword}
                                label="Password protect"
                                hint="Visitors type a password first"
                                icon={KeyRoundIcon}
                            />
                            <ShareToggle
                                on={downloads}
                                onChange={setDownloads}
                                label="Allow downloads"
                                hint="Off means view-only previews"
                                icon={DownloadIcon}
                            />
                            <div className="flex flex-wrap gap-2 pt-1">
                                {['1 day', '7 days', '30 days', 'Never'].map(
                                    (option) => (
                                        <button
                                            key={option}
                                            onClick={() => setExpiry(option)}
                                            className={cn(
                                                'rounded-full border px-3 py-1 text-xs transition-colors',
                                                expiry === option
                                                    ? 'border-transparent bg-accent text-accent-foreground'
                                                    : 'border-border hover:bg-muted',
                                            )}
                                        >
                                            {option === 'Never'
                                                ? 'Never expires'
                                                : `Expires in ${option}`}
                                        </button>
                                    ),
                                )}
                            </div>
                        </div>
                        <p className="mt-4 rounded-lg bg-accent-soft px-3 py-2 text-xs">
                            {password
                                ? '🔒 Password protected'
                                : '🌐 Open link'}{' '}
                            · {downloads ? 'downloads on' : 'view only'} ·{' '}
                            {expiry === 'Never'
                                ? 'never expires'
                                : `expires in ${expiry}`}
                        </p>
                    </div>
                </Reveal>
                <Reveal delay={120} className="order-1 lg:order-2">
                    <p className="text-sm font-semibold tracking-wide text-accent uppercase">
                        Sharing
                    </p>
                    <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                        Send a link, keep control
                    </h2>
                    <p className="mt-4 text-muted-foreground">
                        Share a single file or a whole folder with a client, a
                        teacher or a friend. Add a password, let it expire, turn
                        off downloads, and see how many times it was opened.
                        Change your mind? Revoke it in one click.
                    </p>
                </Reveal>
            </div>
        </section>
    );
}

/* -------------------------------------------------------------- Security */

function Security() {
    const items: [LucideIcon, string, string][] = [
        [
            ShieldCheckIcon,
            'Two-factor sign-in',
            'Authenticator-app codes plus recovery codes.',
        ],
        [
            LockIcon,
            'Private by default',
            'Files live outside the web root; every request is checked.',
        ],
        [
            RotateCcwIcon,
            'Undo mistakes',
            'Deleted items wait 30 days in the trash before they go.',
        ],
    ];

    return (
        <section id="security" className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
            <SectionHeading
                eyebrow="Security"
                title="Your files are yours alone"
                text="No ads, no scanning, no third-party access. Just your storage, on your terms."
            />
            <div className="mt-12 grid gap-4 md:grid-cols-3">
                {items.map(([Icon, title, text], i) => (
                    <Reveal key={title} delay={i * 80}>
                        <div className="flex h-full gap-4 rounded-2xl border border-border p-6">
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-500">
                                <Icon className="size-5" />
                            </span>
                            <div>
                                <h3 className="font-semibold">{title}</h3>
                                <p className="mt-1 text-sm text-muted-foreground">
                                    {text}
                                </p>
                            </div>
                        </div>
                    </Reveal>
                ))}
            </div>
        </section>
    );
}

/* ----------------------------------------------------------------- Steps */

function Steps() {
    const steps = [
        [
            'Create your account',
            'Sign up in seconds and turn on two-factor sign-in.',
        ],
        [
            'Drop in your stuff',
            'Projects, photos, schoolwork: folders keep their structure.',
        ],
        [
            'Open it anywhere',
            'Laptop, phone or a friend’s computer. Share when you want.',
        ],
    ];

    return (
        <section className="bg-surface/60 py-24">
            <div className="mx-auto max-w-6xl px-4 sm:px-6">
                <SectionHeading
                    eyebrow="How it works"
                    title="Up and running in three steps"
                    text="No apps to install. Everything happens in your browser."
                />
                <ol className="mt-12 grid gap-4 md:grid-cols-3">
                    {steps.map(([title, text], i) => (
                        <Reveal key={title} delay={i * 100}>
                            <li className="relative h-full rounded-2xl border border-border bg-elevated p-6">
                                <span className="flex size-9 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">
                                    {i + 1}
                                </span>
                                <h3 className="mt-4 font-semibold">{title}</h3>
                                <p className="mt-1 text-sm text-muted-foreground">
                                    {text}
                                </p>
                            </li>
                        </Reveal>
                    ))}
                </ol>
            </div>
        </section>
    );
}

/* ------------------------------------------------------------- Final CTA */

function FinalCta({
    name,
    primaryHref,
    primaryLabel,
}: {
    name: string;
    primaryHref: string;
    primaryLabel: string;
}) {
    return (
        <section className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
            <Reveal>
                <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-accent via-indigo-600 to-fuchsia-600 px-6 py-16 text-center text-white shadow-2xl sm:px-12">
                    <div
                        aria-hidden
                        className="absolute -top-24 -right-24 size-72 rounded-full bg-white/10 blur-2xl"
                    />
                    <div
                        aria-hidden
                        className="absolute -bottom-24 -left-24 size-72 rounded-full bg-amber-300/20 blur-2xl"
                    />
                    <h2 className="relative text-3xl font-semibold tracking-tight sm:text-4xl">
                        Give your files a home with {name}
                    </h2>
                    <p className="relative mx-auto mt-4 max-w-xl text-white/80">
                        Stop emailing yourself zips. Keep everything in one
                        place and reach it from anywhere.
                    </p>
                    <div className="relative mt-8 flex flex-wrap justify-center gap-3">
                        <Link
                            href={primaryHref}
                            className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-medium text-indigo-700 shadow-lg transition-transform hover:scale-105"
                        >
                            {primaryLabel} <ArrowRightIcon className="size-4" />
                        </Link>
                        <Link
                            href="/login"
                            className="inline-flex h-11 items-center rounded-full border border-white/40 px-6 text-[15px] font-medium hover:bg-white/10"
                        >
                            I already have an account
                        </Link>
                    </div>
                </div>
            </Reveal>
        </section>
    );
}
