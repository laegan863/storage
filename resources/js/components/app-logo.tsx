import { cn } from '@/lib/utils';

export function AppLogoMark({ className }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 32 32"
            className={cn('size-8', className)}
            aria-hidden
        >
            <rect width="32" height="32" rx="9" className="fill-accent" />
            <path
                d="M8 12.5a2.5 2.5 0 0 1 2.5-2.5h3.6l2 2h5.4a2.5 2.5 0 0 1 2.5 2.5v6a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 8 20.5z"
                className="fill-accent-foreground"
                opacity="0.95"
            />
            <circle cx="16" cy="17.5" r="2.2" className="fill-accent" />
        </svg>
    );
}

export function AppLogo({ name }: { name: string }) {
    return (
        <span className="flex items-center gap-2.5">
            <AppLogoMark />
            <span className="text-[17px] font-semibold tracking-tight">
                {name.startsWith('Lae') ? (
                    <>
                        <span className="text-accent">Lae</span>
                        {name.slice(3)}
                    </>
                ) : (
                    name
                )}
            </span>
        </span>
    );
}
