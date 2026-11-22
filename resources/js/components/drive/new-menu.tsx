import { useForm } from '@inertiajs/react';
import {
    FileUpIcon,
    FolderPlusIcon,
    FolderUpIcon,
    PlusIcon,
} from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { FieldError, Input } from '@/components/ui/input';
import { DropdownActions } from '@/components/ui/menu';
import { useUploads } from '@/uploads/upload-provider';

export function NewFolderDialog({
    open,
    onOpenChange,
    parentId,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    parentId: string | null;
}) {
    const form = useForm({ name: 'Untitled folder', parent_id: parentId });

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                if (next) {
                    form.setData({
                        name: 'Untitled folder',
                        parent_id: parentId,
                    });
                    form.clearErrors();
                }

                onOpenChange(next);
            }}
        >
            <DialogContent title="New folder">
                <form
                    className="grid gap-4"
                    onSubmit={(event) => {
                        event.preventDefault();
                        form.transform((data) => ({
                            ...data,
                            parent_id: parentId,
                        }));
                        form.post('/drive/folders', {
                            preserveScroll: true,
                            onSuccess: () => onOpenChange(false),
                        });
                    }}
                >
                    <div className="grid gap-1.5">
                        <Input
                            autoFocus
                            onFocus={(e) => e.currentTarget.select()}
                            value={form.data.name}
                            onChange={(e) =>
                                form.setData('name', e.target.value)
                            }
                            aria-invalid={!!form.errors.name}
                            aria-label="Folder name"
                        />
                        <FieldError
                            message={form.errors.name ?? form.errors.parent_id}
                        />
                    </div>
                    <DialogFooter>
                        <Button
                            variant="secondary"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            Create
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/**
 * "New" button: folder, file upload, folder upload into the given parent.
 */
export function NewMenu({
    parentId,
    children,
}: {
    parentId: string | null;
    children?: ReactNode;
}) {
    const { pick } = useUploads();
    const [folderOpen, setFolderOpen] = useState(false);

    return (
        <>
            <DropdownActions
                align="start"
                actions={[
                    {
                        label: 'New folder',
                        icon: FolderPlusIcon,
                        onSelect: () => setFolderOpen(true),
                    },
                    {
                        label: 'Upload files',
                        icon: FileUpIcon,
                        separatorBefore: true,
                        onSelect: () => pick(parentId),
                    },
                    {
                        label: 'Upload folder',
                        icon: FolderUpIcon,
                        onSelect: () => pick(parentId, true),
                    },
                ]}
            >
                {children ?? (
                    <Button>
                        <PlusIcon /> New
                    </Button>
                )}
            </DropdownActions>
            <NewFolderDialog
                open={folderOpen}
                onOpenChange={setFolderOpen}
                parentId={parentId}
            />
        </>
    );
}
