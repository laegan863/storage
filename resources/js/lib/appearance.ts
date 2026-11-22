export type Appearance = 'light' | 'dark' | 'system';

export function getAppearance(): Appearance {
    try {
        return (localStorage.getItem('appearance') as Appearance) || 'system';
    } catch {
        return 'system';
    }
}

export function applyAppearance(appearance: Appearance): void {
    try {
        localStorage.setItem('appearance', appearance);
    } catch {
        // Storage blocked; the choice just won't persist.
    }

    const dark =
        appearance === 'dark' ||
        (appearance === 'system' &&
            window.matchMedia('(prefers-color-scheme: dark)').matches);

    document.documentElement.classList.toggle('dark', dark);
}

export function readLocal<T>(key: string, fallback: T): T {
    try {
        const raw = localStorage.getItem(key);

        return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
        return fallback;
    }
}

export function writeLocal(key: string, value: unknown): void {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Ignore: storage may be unavailable.
    }
}
