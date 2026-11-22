import { Head, Link, usePage } from '@inertiajs/react';
import { ArrowLeftIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { AppLogoMark } from '@/components/app-logo';

export function AuthLayout({
    title,
    description,
    children,
}: {
    title: string;
    description?: string;
    children: ReactNode;
}) {
    const { name } = usePage().props;

    return (
        <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-surface px-4 py-10">
            <Head title={title} />
            <div
                aria-hidden
                className="pointer-events-none absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-accent/15 blur-3xl"
            />
            <Link
                href="/"
                className="absolute top-5 left-5 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
            >
                <ArrowLeftIcon className="size-4" /> Home
            </Link>
            <div className="relative w-full max-w-sm">
                <div className="mb-8 flex flex-col items-center gap-4 text-center">
                    <Link href="/" aria-label={`${name} home`}>
                        <AppLogoMark className="size-12" />
                    </Link>
                    <div className="grid gap-1">
                        <h1 className="text-xl font-semibold tracking-tight">
                            {title}
                        </h1>
                        {description && (
                            <p className="text-sm text-muted-foreground">
                                {description}
                            </p>
                        )}
                    </div>
                </div>
                <div className="rounded-2xl border border-border bg-elevated p-6 shadow-sm">
                    {children}
                </div>
                <p className="mt-6 text-center text-xs text-muted-foreground">
                    {name} · made by Laegan
                </p>
            </div>
        </div>
    );
}
