import {
    FileArchiveIcon,
    FileAudioIcon,
    FileCodeIcon,
    FileIcon,
    FileImageIcon,
    FileSpreadsheetIcon,
    FileTextIcon,
    FileVideoIcon,
    FolderIcon,
    PresentationIcon,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { NodeKind } from '@/types';

const icons: Record<NodeKind, [LucideIcon, string]> = {
    folder: [FolderIcon, 'text-amber-500 fill-amber-500/20'],
    image: [FileImageIcon, 'text-rose-500'],
    video: [FileVideoIcon, 'text-violet-500'],
    audio: [FileAudioIcon, 'text-fuchsia-500'],
    pdf: [FileTextIcon, 'text-red-500'],
    text: [FileCodeIcon, 'text-sky-500'],
    archive: [FileArchiveIcon, 'text-orange-500'],
    document: [FileTextIcon, 'text-blue-500'],
    spreadsheet: [FileSpreadsheetIcon, 'text-emerald-500'],
    presentation: [PresentationIcon, 'text-amber-600'],
    other: [FileIcon, 'text-muted-foreground'],
};

export function NodeIcon({
    kind,
    className,
}: {
    kind: NodeKind;
    className?: string;
}) {
    const [Icon, color] = icons[kind] ?? icons.other;

    return (
        <Icon className={cn('size-5 shrink-0', color, className)} aria-hidden />
    );
}
