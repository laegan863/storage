import type { LucideIcon } from 'lucide-react';
import { ContextMenu, DropdownMenu } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { Fragment } from 'react';
import { cn } from '@/lib/utils';

/**
 * One list of actions rendered either as a right-click menu or as a
 * dropdown, so both stay identical.
 */
export type MenuAction = {
    label: string;
    icon?: LucideIcon;
    onSelect: () => void;
    danger?: boolean;
    shortcut?: string;
    separatorBefore?: boolean;
    disabled?: boolean;
};

const contentClass =
    'z-50 min-w-52 overflow-hidden rounded-xl border border-border bg-elevated p-1 text-sm shadow-xl outline-none';
const itemClass =
    'flex cursor-default items-center gap-2.5 rounded-lg px-2.5 py-2 outline-none select-none data-[disabled]:opacity-40 data-[highlighted]:bg-muted [&_svg]:size-4 [&_svg]:text-muted-foreground';
const separatorClass = 'my-1 h-px bg-border';

function Items({
    actions,
    Item,
    Separator,
}: {
    actions: MenuAction[];
    Item: typeof DropdownMenu.Item | typeof ContextMenu.Item;
    Separator: typeof DropdownMenu.Separator | typeof ContextMenu.Separator;
}) {
    return actions.map((action, index) => (
        <Fragment key={action.label}>
            {action.separatorBefore && index > 0 && (
                <Separator className={separatorClass} />
            )}
            <Item
                className={cn(
                    itemClass,
                    action.danger &&
                        'text-danger data-[highlighted]:bg-danger/10 [&_svg]:text-danger',
                )}
                disabled={action.disabled}
                onSelect={action.onSelect}
            >
                {action.icon && <action.icon />}
                <span className="flex-1">{action.label}</span>
                {action.shortcut && (
                    <span className="text-xs text-muted-foreground">
                        {action.shortcut}
                    </span>
                )}
            </Item>
        </Fragment>
    ));
}

export function DropdownActions({
    actions,
    children,
    align = 'end',
    ...props
}: {
    actions: MenuAction[];
    children: ReactNode;
    align?: 'start' | 'end' | 'center';
} & ComponentProps<typeof DropdownMenu.Root>) {
    return (
        <DropdownMenu.Root {...props}>
            <DropdownMenu.Trigger asChild>{children}</DropdownMenu.Trigger>
            <DropdownMenu.Portal>
                <DropdownMenu.Content
                    align={align}
                    sideOffset={6}
                    className={contentClass}
                    onClick={(event) => event.stopPropagation()}
                >
                    <Items
                        actions={actions}
                        Item={DropdownMenu.Item}
                        Separator={DropdownMenu.Separator}
                    />
                </DropdownMenu.Content>
            </DropdownMenu.Portal>
        </DropdownMenu.Root>
    );
}

export function ContextActions({
    actions,
    children,
    onOpenChange,
}: {
    actions: MenuAction[];
    children: ReactNode;
    onOpenChange?: (open: boolean) => void;
}) {
    return (
        <ContextMenu.Root onOpenChange={onOpenChange}>
            <ContextMenu.Trigger asChild>{children}</ContextMenu.Trigger>
            <ContextMenu.Portal>
                {actions.length > 0 && (
                    <ContextMenu.Content className={contentClass}>
                        <Items
                            actions={actions}
                            Item={ContextMenu.Item}
                            Separator={ContextMenu.Separator}
                        />
                    </ContextMenu.Content>
                )}
            </ContextMenu.Portal>
        </ContextMenu.Root>
    );
}

export const Dropdown = DropdownMenu;
export const dropdownContentClass = contentClass;
export const dropdownItemClass = itemClass;
