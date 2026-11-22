import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const buttonVariants = cva(
    'inline-flex shrink-0 items-center justify-center gap-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
    {
        variants: {
            variant: {
                primary:
                    'bg-accent text-accent-foreground shadow-sm hover:bg-accent/90',
                secondary:
                    'border border-border bg-elevated text-foreground shadow-xs hover:bg-muted',
                ghost: 'text-foreground hover:bg-muted',
                danger: 'bg-danger text-white shadow-sm hover:bg-danger/90',
                link: 'text-accent underline-offset-4 hover:underline',
            },
            size: {
                sm: 'h-8 px-3 text-[13px]',
                md: 'h-9 px-4',
                lg: 'h-11 px-5 text-[15px]',
                icon: 'size-9',
                'icon-sm': 'size-8',
            },
        },
        defaultVariants: { variant: 'primary', size: 'md' },
    },
);

export function Button({
    className,
    variant,
    size,
    asChild = false,
    type = 'button',
    ...props
}: ComponentProps<'button'> &
    VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
    const Component = asChild ? Slot.Root : 'button';

    return (
        <Component
            type={asChild ? undefined : type}
            className={cn(buttonVariants({ variant, size }), className)}
            {...props}
        />
    );
}
