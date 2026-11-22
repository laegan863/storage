export type NodeKind =
    | 'folder'
    | 'image'
    | 'video'
    | 'audio'
    | 'pdf'
    | 'text'
    | 'archive'
    | 'document'
    | 'spreadsheet'
    | 'presentation'
    | 'other';

export type DriveNode = {
    id: string;
    type: 'file' | 'folder';
    name: string;
    kind: NodeKind;
    mime: string | null;
    extension: string | null;
    size: number;
    parent_id: string | null;
    starred: boolean;
    has_thumbnail: boolean;
    shared: boolean;
    location?: { id: string; name: string } | null;
    created_at: string | null;
    updated_at: string | null;
    last_opened_at: string | null;
    deleted_at: string | null;
};

export type DriveView =
    | 'folder'
    | 'recent'
    | 'starred'
    | 'shared'
    | 'search'
    | 'trash';

export type Crumb = { id: string; name: string };

export type FolderRef = { id: string; name: string; parent_id?: string | null };

/** Where a file's bytes can be fetched from (owner routes or a share link). */
export type FileUrls = {
    view: (node: DriveNode) => string;
    download: (node: DriveNode) => string;
    thumbnail: (node: DriveNode) => string;
    text: (node: DriveNode) => string;
};

export const ownerUrls: FileUrls = {
    view: (node) => `/drive/files/${node.id}/view`,
    download: (node) => `/drive/files/${node.id}/download`,
    thumbnail: (node) => `/drive/files/${node.id}/thumbnail`,
    text: (node) => `/drive/files/${node.id}/text`,
};

export function shareUrls(token: string): FileUrls {
    return {
        view: (node) => `/s/${token}/files/${node.id}/view`,
        download: (node) => `/s/${token}/files/${node.id}/download`,
        thumbnail: (node) => `/s/${token}/files/${node.id}/thumbnail`,
        text: (node) => `/s/${token}/files/${node.id}/text`,
    };
}

export function folderUrl(id: string | null | undefined): string {
    return id ? `/drive/folders/${id}` : '/drive';
}
