import { FolderXIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import type { Collected } from './types';

export function SkipDialog({
    pending,
    onCancel,
    onConfirm,
}: {
    pending: Collected | null;
    onCancel: () => void;
    onConfirm: (includeSkipped: boolean) => void;
}) {
    const skipped = pending?.skipped ?? [];
    const shown = skipped.slice(0, 8);
    const knownCount = skipped.reduce((sum, g) => sum + (g.count ?? 0), 0);

    return (
        <Dialog
            open={pending !== null}
            onOpenChange={(open) => !open && onCancel()}
        >
            <DialogContent
                title="Skip project clutter?"
                description="These match your ignore list (dependencies, build caches, VCS data). You can change the list in Settings."
            >
                <ul className="grid max-h-56 gap-1 overflow-y-auto rounded-lg border border-border bg-surface p-2 text-sm">
                    {shown.map((group) => (
                        <li
                            key={group.path}
                            className="flex items-center gap-2 px-1 py-0.5"
                        >
                            <FolderXIcon className="size-4 shrink-0 text-muted-foreground" />
                            <span className="truncate font-mono text-[13px]">
                                {group.path}
                            </span>
                            {group.count !== null && (
                                <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                                    {group.count}{' '}
                                    {group.count === 1 ? 'file' : 'files'}
                                </span>
                            )}
                        </li>
                    ))}
                    {skipped.length > shown.length && (
                        <li className="px-1 text-xs text-muted-foreground">
                            and {skipped.length - shown.length} more…
                        </li>
                    )}
                </ul>
                <p className="text-sm text-muted-foreground">
                    {pending?.files.length ?? 0} files will be uploaded
                    {knownCount > 0 && `, ${knownCount} skipped`}.
                </p>
                <DialogFooter>
                    <Button variant="secondary" onClick={() => onConfirm(true)}>
                        Upload everything
                    </Button>
                    <Button onClick={() => onConfirm(false)}>Skip them</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
