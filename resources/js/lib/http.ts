/**
 * Small JSON client for the endpoints that live outside Inertia visits
 * (uploads, share settings, folder picker). Laravel accepts the
 * XSRF-TOKEN cookie value as the X-XSRF-TOKEN header.
 */

export class HttpError extends Error {
    constructor(
        message: string,
        public status: number,
        public errors: Record<string, string[]> = {},
    ) {
        super(message);
    }

    static async from(response: Response): Promise<HttpError> {
        let message = `Request failed (${response.status})`;
        let errors: Record<string, string[]> = {};

        try {
            const body = (await response.json()) as {
                message?: string;
                errors?: Record<string, string[]>;
            };
            errors = body.errors ?? {};
            message = Object.values(errors)[0]?.[0] ?? body.message ?? message;
        } catch {
            // Non-JSON error body; keep the generic message.
        }

        return new HttpError(message, response.status, errors);
    }
}

export function xsrfToken(): string {
    const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/);

    return match ? decodeURIComponent(match[1]) : '';
}

function baseHeaders(): Record<string, string> {
    return {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        'X-XSRF-TOKEN': xsrfToken(),
    };
}

type ApiOptions = {
    method?: string;
    body?: unknown;
    signal?: AbortSignal;
};

export async function api<T = unknown>(
    url: string,
    { method = 'GET', body, signal }: ApiOptions = {},
): Promise<T> {
    const headers = baseHeaders();
    let payload: BodyInit | undefined;

    if (body instanceof FormData) {
        payload = body;
    } else if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
        payload = JSON.stringify(body);
    }

    const response = await fetch(url, {
        method,
        headers,
        body: payload,
        credentials: 'same-origin',
        signal,
    });

    if (!response.ok) {
        throw await HttpError.from(response);
    }

    if (response.status === 204) {
        return undefined as T;
    }

    return (await response.json()) as T;
}

/**
 * POST a FormData body with upload progress, which fetch can't report.
 */
export function postWithProgress<T = unknown>(
    url: string,
    data: FormData,
    onProgress: (loaded: number) => void,
    signal?: AbortSignal,
): Promise<T> {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', url);

        for (const [key, value] of Object.entries(baseHeaders())) {
            xhr.setRequestHeader(key, value);
        }

        xhr.upload.onprogress = (event) => onProgress(event.loaded);
        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                resolve(
                    (xhr.status === 204 || !xhr.responseText
                        ? undefined
                        : JSON.parse(xhr.responseText)) as T,
                );

                return;
            }

            let message = `Upload failed (${xhr.status})`;
            try {
                const body = JSON.parse(xhr.responseText) as {
                    message?: string;
                    errors?: Record<string, string[]>;
                };
                message =
                    Object.values(body.errors ?? {})[0]?.[0] ??
                    body.message ??
                    message;
            } catch {
                // Keep the generic message.
            }
            reject(new HttpError(message, xhr.status));
        };
        xhr.onerror = () => reject(new HttpError('Network error', 0));
        xhr.onabort = () =>
            reject(new DOMException('Upload canceled', 'AbortError'));

        signal?.addEventListener('abort', () => xhr.abort(), { once: true });
        xhr.send(data);
    });
}
