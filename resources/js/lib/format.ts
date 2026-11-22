export function formatBytes(bytes: number, decimals = 1): string {
    if (!bytes) {
        return '0 B';
    }

    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.min(
        Math.floor(Math.log(bytes) / Math.log(1024)),
        units.length - 1,
    );
    const value = bytes / Math.pow(1024, i);

    return `${value.toFixed(i === 0 ? 0 : decimals).replace(/\.0$/, '')} ${units[i]}`;
}

const dateFormatter = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
});

const timeFormatter = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
});

export function formatDate(iso: string | null | undefined): string {
    if (!iso) {
        return '—';
    }

    const date = new Date(iso);
    const now = new Date();

    if (date.toDateString() === now.toDateString()) {
        return timeFormatter.format(date);
    }

    return dateFormatter.format(date);
}

export function splitExtension(name: string): [string, string] {
    const dot = name.lastIndexOf('.');

    return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
}
