import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    ArchiveIcon,
    CheckIcon,
    CopyIcon,
    EyeIcon,
    ExternalLinkIcon,
    FileArchiveIcon,
    FolderOpenIcon,
    FolderUpIcon,
    GlobeIcon,
    LightbulbIcon,
    LoaderIcon,
    LockIcon,
    MoreVerticalIcon,
    PlusIcon,
    RocketIcon,
    SettingsIcon,
    ShuffleIcon,
    Trash2Icon,
    TriangleAlertIcon,
    UploadCloudIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/drive/dialogs';
import type { ConfirmRequest } from '@/components/drive/dialogs';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, FieldError, Input } from '@/components/ui/input';
import { DropdownActions } from '@/components/ui/menu';
import { AppLayout } from '@/layouts/app-layout';
import { formatBytes, formatDate } from '@/lib/format';
import { postWithProgress } from '@/lib/http';
import { cn } from '@/lib/utils';
import { useUploads } from '@/uploads/upload-provider';

type Project = {
    id: number;
    name: string;
    slug: string;
    url: string;
    published: boolean;
    spa: boolean;
    indexable: boolean;
    folder_id: string;
    files: number;
    size: number;
    views: number;
    ready: boolean;
    problem: string | null;
    published_at: string | null;
    updated_at: string | null;
};

type Props = { projects: Project[]; limit: number };

/** 16 random characters from the browser's secure random source. */
function randomSlug(): string {
    const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';

    return Array.from(crypto.getRandomValues(new Uint8Array(16)))
        .map((byte) => alphabet[byte % alphabet.length])
        .join('');
}

function slugify(value: string): string {
    return value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 34);
}

export default function Projects({ projects, limit }: Props) {
    const [creating, setCreating] = useState(false);
    const [editing, setEditing] = useState<Project | null>(null);
    const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
    const atLimit = projects.length >= limit;

    return (
        <div className="h-full overflow-y-auto px-3 pb-20 sm:px-5">
            <Head title="Projects" />
            <div className="mx-auto grid max-w-5xl gap-6 py-2">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="px-1 text-2xl font-normal tracking-tight">
                            Projects
                        </h1>
                        <p className="px-1 text-sm text-muted-foreground">
                            Host your portfolio or any built website, free, with
                            a link you can share.
                        </p>
                    </div>
                    <Button
                        onClick={() => setCreating(true)}
                        disabled={atLimit}
                        title={
                            atLimit
                                ? `You can have up to ${limit} projects`
                                : undefined
                        }
                    >
                        <PlusIcon /> New project
                    </Button>
                </div>

                {projects.length === 0 ? (
                    <EmptyState onCreate={() => setCreating(true)} />
                ) : (
                    <div className="grid gap-4 lg:grid-cols-2">
                        {projects.map((project) => (
                            <ProjectCard
                                key={project.id}
                                project={project}
                                onEdit={() => setEditing(project)}
                                onDelete={() =>
                                    setConfirm({
                                        title: `Remove "${project.name}"?`,
                                        description:
                                            'The site goes offline. Its files stay in your drive, so you can publish them again.',
                                        confirmLabel: 'Remove project',
                                        onConfirm: () =>
                                            router.delete(
                                                `/projects/${project.id}`,
                                                { preserveScroll: true },
                                            ),
                                    })
                                }
                            />
                        ))}
                    </div>
                )}

                <BuildTips />
            </div>

            <NewProjectDialog
                open={creating}
                onClose={() => setCreating(false)}
            />
            <EditProjectDialog
                project={editing}
                onClose={() => setEditing(null)}
            />
            <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
        </div>
    );
}

Projects.layout = (page: ReactNode) => <AppLayout>{page}</AppLayout>;

function EmptyState({ onCreate }: { onCreate: () => void }) {
    return (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border bg-surface/50 px-6 py-16 text-center">
            <span className="flex size-20 items-center justify-center rounded-full bg-accent-soft">
                <RocketIcon className="size-9 text-accent" />
            </span>
            <h2 className="text-lg font-semibold">Publish your first site</h2>
            <p className="max-w-md text-sm text-muted-foreground">
                Create a project, upload the built folder of your React, Vue or
                plain HTML site (or a zip of it), and press Publish. You get a
                public link to share on your CV or with clients.
            </p>
            <Button onClick={onCreate} className="mt-2">
                <PlusIcon /> Create a project
            </Button>
        </div>
    );
}

function ProjectCard({
    project,
    onEdit,
    onDelete,
}: {
    project: Project;
    onEdit: () => void;
    onDelete: () => void;
}) {
    const { pick } = useUploads();
    const zipInput = useRef<HTMLInputElement>(null);
    const [progress, setProgress] = useState<number | null>(null);
    const [copied, setCopied] = useState(false);

    const uploadZip = async (file: File) => {
        const body = new FormData();
        body.append('file', file);
        setProgress(0);

        try {
            const result = await postWithProgress<{ files: number }>(
                `/projects/${project.id}/zip`,
                body,
                (loaded) => setProgress(Math.round((loaded / file.size) * 100)),
            );
            toast.success(`Imported ${result.files} files from the zip`);
            router.reload({ only: ['projects', 'storage'] });
        } catch (error) {
            toast.error(
                error instanceof Error ? error.message : 'Could not import zip',
            );
        } finally {
            setProgress(null);
        }
    };

    const copy = async () => {
        if (navigator.clipboard) {
            await navigator.clipboard.writeText(project.url);
        } else {
            const field = document.createElement('textarea');
            field.value = project.url;
            document.body.appendChild(field);
            field.select();
            document.execCommand('copy');
            field.remove();
        }

        setCopied(true);
        toast.success('Link copied');
        setTimeout(() => setCopied(false), 1500);
    };

    const post = (path: string) =>
        router.post(
            `/projects/${project.id}/${path}`,
            {},
            { preserveScroll: true },
        );

    return (
        <article className="flex flex-col gap-4 rounded-2xl border border-border bg-elevated p-5 shadow-xs">
            <div className="flex items-start gap-3">
                <span
                    className={cn(
                        'flex size-11 shrink-0 items-center justify-center rounded-xl',
                        project.published
                            ? 'bg-emerald-500/10 text-emerald-500'
                            : 'bg-muted text-muted-foreground',
                    )}
                >
                    <GlobeIcon className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                    <h2 className="truncate font-semibold">{project.name}</h2>
                    <p className="text-xs text-muted-foreground">
                        {project.published ? (
                            <span className="font-medium text-emerald-600 dark:text-emerald-400">
                                ● Live
                            </span>
                        ) : (
                            'Draft'
                        )}
                        {project.updated_at &&
                            ` · updated ${formatDate(project.updated_at)}`}
                    </p>
                </div>
                <DropdownActions
                    actions={[
                        {
                            label: 'Open files',
                            icon: FolderOpenIcon,
                            onSelect: () =>
                                router.visit(
                                    `/drive/folders/${project.folder_id}`,
                                ),
                        },
                        {
                            label: 'Settings',
                            icon: SettingsIcon,
                            onSelect: onEdit,
                        },
                        {
                            label: 'Remove project',
                            icon: Trash2Icon,
                            danger: true,
                            separatorBefore: true,
                            onSelect: onDelete,
                        },
                    ]}
                >
                    <button
                        className="rounded-full p-2 text-muted-foreground hover:bg-muted"
                        aria-label="Project actions"
                    >
                        <MoreVerticalIcon className="size-4" />
                    </button>
                </DropdownActions>
            </div>

            {project.published && (
                <div className="flex items-center gap-1 rounded-xl bg-surface py-1.5 pr-1.5 pl-3">
                    <a
                        href={project.url}
                        target="_blank"
                        rel="noreferrer"
                        className="min-w-0 flex-1 truncate font-mono text-[13px] text-accent hover:underline"
                    >
                        {project.url.replace(/^https?:\/\//, '')}
                    </a>
                    <button
                        onClick={copy}
                        className="rounded-lg p-2 hover:bg-muted"
                        aria-label="Copy link"
                    >
                        {copied ? (
                            <CheckIcon className="size-4 text-emerald-500" />
                        ) : (
                            <CopyIcon className="size-4" />
                        )}
                    </button>
                    <a
                        href={project.url}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg p-2 hover:bg-muted"
                        aria-label="Open site"
                    >
                        <ExternalLinkIcon className="size-4" />
                    </a>
                </div>
            )}

            <dl className="grid grid-cols-3 gap-2 text-center text-xs">
                {[
                    ['Files', project.files.toLocaleString()],
                    ['Size', formatBytes(project.size)],
                    ['Visits', project.views.toLocaleString()],
                ].map(([label, value]) => (
                    <div
                        key={label}
                        className="rounded-xl bg-surface px-2 py-2"
                    >
                        <dd className="text-sm font-semibold tabular-nums">
                            {value}
                        </dd>
                        <dt className="text-muted-foreground">{label}</dt>
                    </div>
                ))}
            </dl>

            {!project.ready && (
                <p className="flex gap-2 rounded-xl bg-amber-500/10 px-3 py-2.5 text-[13px] text-amber-700 dark:text-amber-300">
                    <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
                    {project.problem}
                </p>
            )}

            <div className="mt-auto flex flex-wrap items-center gap-2">
                <DropdownActions
                    align="start"
                    actions={[
                        {
                            label: 'Upload a zip of the site',
                            icon: FileArchiveIcon,
                            onSelect: () => zipInput.current?.click(),
                        },
                        {
                            label: 'Upload the built folder',
                            icon: FolderUpIcon,
                            onSelect: () => pick(project.folder_id, true, true),
                        },
                    ]}
                >
                    <Button variant="secondary" disabled={progress !== null}>
                        {progress !== null ? (
                            <>
                                <LoaderIcon className="animate-spin" />{' '}
                                {progress}%
                            </>
                        ) : (
                            <>
                                <UploadCloudIcon /> Upload site
                            </>
                        )}
                    </Button>
                </DropdownActions>
                <input
                    ref={zipInput}
                    type="file"
                    accept=".zip,application/zip"
                    hidden
                    onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = '';

                        if (file) {
                            void uploadZip(file);
                        }
                    }}
                />
                {project.published ? (
                    <>
                        <Button
                            variant="secondary"
                            onClick={() => post('publish')}
                        >
                            <ArchiveIcon /> Update
                        </Button>
                        <Button
                            variant="ghost"
                            onClick={() => post('unpublish')}
                        >
                            Unpublish
                        </Button>
                    </>
                ) : (
                    <Button onClick={() => post('publish')}>
                        <RocketIcon /> Publish
                    </Button>
                )}
                {project.published && (
                    <Button asChild variant="ghost" className="ml-auto">
                        <a href={project.url} target="_blank" rel="noreferrer">
                            <EyeIcon /> View
                        </a>
                    </Button>
                )}
            </div>
        </article>
    );
}

function NewProjectDialog({
    open,
    onClose,
}: {
    open: boolean;
    onClose: () => void;
}) {
    const form = useForm({ name: '' });

    return (
        <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
            <DialogContent
                title="New project"
                description="Give your site a name. You'll upload its files next."
            >
                <form
                    className="grid gap-4"
                    onSubmit={(event) => {
                        event.preventDefault();
                        form.post('/projects', {
                            preserveScroll: true,
                            onSuccess: () => {
                                form.reset();
                                onClose();
                            },
                        });
                    }}
                >
                    <div className="grid gap-1.5">
                        <Input
                            autoFocus
                            placeholder="My portfolio"
                            aria-label="Project name"
                            value={form.data.name}
                            onChange={(e) =>
                                form.setData('name', e.target.value)
                            }
                            aria-invalid={!!form.errors.name}
                        />
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <LockIcon className="size-3.5" />
                            You get a private, hard-to-guess address. You can
                            change it later.
                        </p>
                        <FieldError message={form.errors.name} />
                    </div>
                    <DialogFooter>
                        <Button variant="secondary" onClick={onClose}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            disabled={form.processing || !form.data.name.trim()}
                        >
                            Create project
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function EditProjectDialog({
    project,
    onClose,
}: {
    project: Project | null;
    onClose: () => void;
}) {
    const form = useForm({ name: '', slug: '', spa: true, indexable: false });
    const [loadedId, setLoadedId] = useState<number | null>(null);

    // Load the project's values into the form each time a different one opens.
    if (project && loadedId !== project.id) {
        setLoadedId(project.id);
        form.setData({
            name: project.name,
            slug: project.slug,
            spa: project.spa,
            indexable: project.indexable,
        });
        form.clearErrors();
    }

    return (
        <Dialog
            open={project !== null}
            onOpenChange={(next) => {
                if (!next) {
                    setLoadedId(null);
                    onClose();
                }
            }}
        >
            <DialogContent title="Project settings">
                <form
                    className="grid gap-4"
                    onSubmit={(event) => {
                        event.preventDefault();

                        if (!project) {
                            return;
                        }

                        form.patch(`/projects/${project.id}`, {
                            preserveScroll: true,
                            onSuccess: () => {
                                setLoadedId(null);
                                onClose();
                            },
                        });
                    }}
                >
                    <Field
                        label="Name"
                        htmlFor="project-name"
                        error={form.errors.name}
                    >
                        <Input
                            id="project-name"
                            value={form.data.name}
                            onChange={(e) =>
                                form.setData('name', e.target.value)
                            }
                        />
                    </Field>
                    <Field
                        label="Address"
                        htmlFor="project-slug"
                        error={form.errors.slug}
                        hint="A long random address is hard to find. A short name is easier to share, but also easier to guess. Changing it breaks old links."
                    >
                        <div className="flex gap-2">
                            <Input
                                id="project-slug"
                                className="font-mono"
                                value={form.data.slug}
                                onChange={(e) =>
                                    form.setData(
                                        'slug',
                                        slugify(e.target.value),
                                    )
                                }
                            />
                            <Button
                                variant="secondary"
                                title="Generate a new random address"
                                onClick={() =>
                                    form.setData('slug', randomSlug())
                                }
                            >
                                <ShuffleIcon /> Random
                            </Button>
                        </div>
                    </Field>
                    <label className="flex items-start justify-between gap-4 text-sm">
                        <span>
                            <span className="font-medium">
                                Show in search engines
                            </span>
                            <span className="block text-muted-foreground">
                                Off by default: Google and others are asked not
                                to list your site, so only people with the link
                                find it. Turn on for a public portfolio.
                            </span>
                        </span>
                        <input
                            type="checkbox"
                            className="mt-1 size-4 accent-[var(--color-accent)]"
                            checked={form.data.indexable}
                            onChange={(e) =>
                                form.setData('indexable', e.target.checked)
                            }
                        />
                    </label>
                    <label className="flex items-start justify-between gap-4 text-sm">
                        <span>
                            <span className="font-medium">
                                Single-page app routing
                            </span>
                            <span className="block text-muted-foreground">
                                Unknown pages show index.html so React Router or
                                Vue Router can handle them. Turn off for plain
                                multi-page sites that use a 404.html.
                            </span>
                        </span>
                        <input
                            type="checkbox"
                            className="mt-1 size-4 accent-[var(--color-accent)]"
                            checked={form.data.spa}
                            onChange={(e) =>
                                form.setData('spa', e.target.checked)
                            }
                        />
                    </label>
                    <DialogFooter>
                        <Button variant="secondary" onClick={onClose}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            Save
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

const TIPS: [string, string][] = [
    [
        'Vite (React, Vue, Svelte)',
        "In vite.config set base: './', then run npm run build and upload dist/.",
    ],
    [
        'Create React App',
        'Add "homepage": "." to package.json, run npm run build and upload build/.',
    ],
    [
        'Vue CLI',
        "Set publicPath: './' in vue.config.js, build and upload dist/.",
    ],
    [
        'Angular',
        'Run ng build --base-href ./ and upload the folder inside dist/.',
    ],
    [
        'Plain HTML / CSS / JS',
        'Upload the folder as it is, with index.html at the top.',
    ],
];

function BuildTips() {
    return (
        <details className="group rounded-2xl border border-border bg-surface/60 p-5 open:bg-surface">
            <summary className="flex cursor-pointer list-none items-center gap-2 font-medium select-none">
                <LightbulbIcon className="size-4 text-amber-500" />
                Getting your build ready
                <span className="ml-auto text-xs text-muted-foreground group-open:hidden">
                    Show tips
                </span>
            </summary>
            <div className="mt-4 grid gap-3 text-sm">
                <p className="text-muted-foreground">
                    Upload the <strong>built</strong> site (the files that open
                    in a browser), not your source code. Your site lives at an
                    address like{' '}
                    <code className="font-mono">/sites/x7k2…/</code>, so build
                    it with relative links:
                </p>
                <ul className="grid gap-2">
                    {TIPS.map(([title, text]) => (
                        <li
                            key={title}
                            className="rounded-xl bg-elevated px-4 py-3"
                        >
                            <p className="font-medium">{title}</p>
                            <p className="text-muted-foreground">{text}</p>
                        </li>
                    ))}
                </ul>
                <p className="rounded-xl bg-amber-500/10 px-4 py-3 text-[13px] text-amber-700 dark:text-amber-300">
                    <strong>Images or files loaded from your JavaScript</strong>{' '}
                    (for example{' '}
                    <code className="font-mono">src=&quot;/logo.svg&quot;</code>{' '}
                    in a component) must not start with a slash. Use a relative
                    path, or in Vite{' '}
                    <code className="font-mono">
                        {'`${import.meta.env.BASE_URL}logo.svg`'}
                    </code>
                    . Links in index.html and CSS are fixed for you
                    automatically.
                </p>
                <p className="text-xs text-muted-foreground">
                    Uploading again replaces files with the same name. Hidden
                    files such as .env are never served. Keep secrets out of
                    anything you publish: everything in a published site is
                    public.{' '}
                    <Link href="/drive" className="text-accent hover:underline">
                        Manage files in My Drive
                    </Link>
                </p>
            </div>
        </details>
    );
}
