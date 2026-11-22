import type { Auth } from '@/types/auth';

declare module 'react' {
    interface InputHTMLAttributes<T> {
        passwordrules?: string;
        webkitdirectory?: string;
    }
}

declare module '@inertiajs/core' {
    export interface InertiaConfig {
        sharedPageProps: {
            name: string;
            auth: Auth;
            storage: { used: number; quota: number | null } | null;
            uploads: { chunk_size: number; max_file_size: number };
            flash: {
                success: string | null;
                error: string | null;
                key: string | null;
            };
            [key: string]: unknown;
        };
    }
}
