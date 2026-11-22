import { Head, router, useForm, usePage } from '@inertiajs/react';
import { CheckIcon, ShieldCheckIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, FieldError, Input } from '@/components/ui/input';
import { AppLayout } from '@/layouts/app-layout';
import { api, HttpError } from '@/lib/http';
import { formatBytes } from '@/lib/format';
import {
    DEFAULT_IGNORES,
    loadIgnorePatterns,
    saveIgnorePatterns,
} from '@/uploads/ignore';

type Props = {
    twoFactor: { enabled: boolean; confirmed: boolean };
    status?: string | null;
};

export default function Settings({ twoFactor }: Props) {
    return (
        <div className="h-full overflow-y-auto px-3 pb-16 sm:px-5">
            <Head title="Settings" />
            <div className="mx-auto grid max-w-3xl gap-6 py-2">
                <h1 className="px-1 text-2xl font-normal tracking-tight">
                    Settings
                </h1>
                <ProfileSection />
                <PasswordSection />
                <TwoFactorSection status={twoFactor} />
                <IgnoreSection />
                <StorageSection />
            </div>
        </div>
    );
}

Settings.layout = (page: ReactNode) => <AppLayout>{page}</AppLayout>;

function Section({
    title,
    description,
    children,
}: {
    title: string;
    description?: string;
    children: ReactNode;
}) {
    return (
        <section className="grid gap-4 rounded-2xl border border-border bg-elevated p-5 sm:p-6">
            <div className="grid gap-1">
                <h2 className="font-semibold">{title}</h2>
                {description && (
                    <p className="text-sm text-muted-foreground">
                        {description}
                    </p>
                )}
            </div>
            {children}
        </section>
    );
}

function ProfileSection() {
    const user = usePage().props.auth.user;
    const form = useForm({ name: user?.name ?? '', email: user?.email ?? '' });

    return (
        <Section title="Profile">
            <form
                className="grid gap-4 sm:max-w-md"
                onSubmit={(event) => {
                    event.preventDefault();
                    form.put('/user/profile-information', {
                        errorBag: 'updateProfileInformation',
                        preserveScroll: true,
                        onSuccess: () => toast.success('Profile saved'),
                    });
                }}
            >
                <Field label="Name" htmlFor="name" error={form.errors.name}>
                    <Input
                        id="name"
                        value={form.data.name}
                        onChange={(e) => form.setData('name', e.target.value)}
                    />
                </Field>
                <Field label="Email" htmlFor="email" error={form.errors.email}>
                    <Input
                        id="email"
                        type="email"
                        value={form.data.email}
                        onChange={(e) => form.setData('email', e.target.value)}
                    />
                </Field>
                <div>
                    <Button type="submit" disabled={form.processing}>
                        Save
                    </Button>
                </div>
            </form>
        </Section>
    );
}

function PasswordSection() {
    const form = useForm({
        current_password: '',
        password: '',
        password_confirmation: '',
    });

    return (
        <Section title="Password">
            <form
                className="grid gap-4 sm:max-w-md"
                onSubmit={(event) => {
                    event.preventDefault();
                    form.put('/user/password', {
                        errorBag: 'updatePassword',
                        preserveScroll: true,
                        onSuccess: () => {
                            form.reset();
                            toast.success('Password updated');
                        },
                    });
                }}
            >
                <Field
                    label="Current password"
                    htmlFor="current_password"
                    error={form.errors.current_password}
                >
                    <Input
                        id="current_password"
                        type="password"
                        autoComplete="current-password"
                        value={form.data.current_password}
                        onChange={(e) =>
                            form.setData('current_password', e.target.value)
                        }
                    />
                </Field>
                <Field
                    label="New password"
                    htmlFor="password"
                    error={form.errors.password}
                >
                    <Input
                        id="password"
                        type="password"
                        autoComplete="new-password"
                        value={form.data.password}
                        onChange={(e) =>
                            form.setData('password', e.target.value)
                        }
                    />
                </Field>
                <Field
                    label="Confirm new password"
                    htmlFor="password_confirmation"
                >
                    <Input
                        id="password_confirmation"
                        type="password"
                        autoComplete="new-password"
                        value={form.data.password_confirmation}
                        onChange={(e) =>
                            form.setData(
                                'password_confirmation',
                                e.target.value,
                            )
                        }
                    />
                </Field>
                <div>
                    <Button type="submit" disabled={form.processing}>
                        Update password
                    </Button>
                </div>
            </form>
        </Section>
    );
}

/**
 * Fortify guards 2FA changes behind a recent password confirmation;
 * ask for it in a dialog instead of a full-page redirect.
 */
function usePasswordConfirmation() {
    const [resolver, setResolver] = useState<((ok: boolean) => void) | null>(
        null,
    );
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const ensure = async (): Promise<boolean> => {
        const { confirmed } = await api<{ confirmed: boolean }>(
            '/user/confirmed-password-status',
        );

        if (confirmed) {
            return true;
        }

        return new Promise((resolve) => setResolver(() => resolve));
    };

    const close = (ok: boolean) => {
        resolver?.(ok);
        setResolver(null);
        setPassword('');
        setError(null);
    };

    const dialog = (
        <Dialog
            open={resolver !== null}
            onOpenChange={(open) => !open && close(false)}
        >
            <DialogContent
                title="Confirm your password"
                description="For your security, confirm your password to continue."
            >
                <form
                    className="grid gap-4"
                    onSubmit={async (event) => {
                        event.preventDefault();
                        setBusy(true);

                        try {
                            await api('/user/confirm-password', {
                                method: 'POST',
                                body: { password },
                            });
                            close(true);
                        } catch (e) {
                            setError(
                                e instanceof HttpError
                                    ? e.message
                                    : 'Could not confirm',
                            );
                        } finally {
                            setBusy(false);
                        }
                    }}
                >
                    <Input
                        type="password"
                        autoFocus
                        autoComplete="current-password"
                        aria-label="Password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                    <FieldError message={error ?? undefined} />
                    <DialogFooter>
                        <Button
                            variant="secondary"
                            onClick={() => close(false)}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" disabled={busy}>
                            Confirm
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );

    return { ensure, dialog };
}

function TwoFactorSection({ status }: { status: Props['twoFactor'] }) {
    const { ensure, dialog } = usePasswordConfirmation();
    const [qr, setQr] = useState<string | null>(null);
    const [secret, setSecret] = useState<string | null>(null);
    const [codes, setCodes] = useState<string[] | null>(null);
    const confirmForm = useForm({ code: '' });

    const pending = status.enabled && !status.confirmed;

    useEffect(() => {
        if (!pending) {
            return;
        }

        void (async () => {
            const [{ svg }, { secretKey }] = await Promise.all([
                api<{ svg: string }>('/user/two-factor-qr-code'),
                api<{ secretKey: string }>('/user/two-factor-secret-key'),
            ]);
            setQr(svg);
            setSecret(secretKey);
        })().catch(() => undefined);
    }, [pending]);

    const withConfirmation = async (action: () => void) => {
        if (await ensure()) {
            action();
        }
    };

    const showCodes = () =>
        withConfirmation(async () =>
            setCodes(await api<string[]>('/user/two-factor-recovery-codes')),
        );

    return (
        <Section
            title="Two-factor authentication"
            description="Require a code from an authenticator app when signing in. Strongly recommended since this is reachable from the internet."
        >
            {!status.enabled && (
                <div>
                    <Button
                        onClick={() =>
                            withConfirmation(() =>
                                router.post(
                                    '/user/two-factor-authentication',
                                    {},
                                    { preserveScroll: true },
                                ),
                            )
                        }
                    >
                        <ShieldCheckIcon /> Enable two-factor
                    </Button>
                </div>
            )}

            {pending && (
                <div className="grid gap-4">
                    <p className="text-sm">
                        Scan this QR code with your authenticator app
                        (1Password, Google Authenticator, Authy…), then enter
                        the code it shows.
                    </p>
                    <div className="flex flex-wrap items-start gap-6">
                        {qr ? (
                            <div
                                className="rounded-xl bg-white p-3"
                                // SVG generated by our own server.
                                dangerouslySetInnerHTML={{ __html: qr }}
                            />
                        ) : (
                            <div className="size-48 animate-pulse rounded-xl bg-muted" />
                        )}
                        <form
                            className="grid gap-3"
                            onSubmit={(event) => {
                                event.preventDefault();
                                confirmForm.post(
                                    '/user/confirmed-two-factor-authentication',
                                    {
                                        errorBag:
                                            'confirmTwoFactorAuthentication',
                                        preserveScroll: true,
                                        onSuccess: () => {
                                            toast.success('Two-factor enabled');
                                            void showCodes();
                                        },
                                    },
                                );
                            }}
                        >
                            {secret && (
                                <p className="text-xs text-muted-foreground">
                                    Setup key:{' '}
                                    <span className="font-mono text-foreground select-all">
                                        {secret}
                                    </span>
                                </p>
                            )}
                            <Field
                                label="Code"
                                htmlFor="2fa-code"
                                error={confirmForm.errors.code}
                            >
                                <Input
                                    id="2fa-code"
                                    inputMode="numeric"
                                    maxLength={6}
                                    className="w-40 font-mono tracking-[0.3em]"
                                    value={confirmForm.data.code}
                                    onChange={(e) =>
                                        confirmForm.setData(
                                            'code',
                                            e.target.value.replace(/\D/g, ''),
                                        )
                                    }
                                />
                            </Field>
                            <div className="flex gap-2">
                                <Button
                                    type="submit"
                                    disabled={confirmForm.processing}
                                >
                                    Confirm
                                </Button>
                                <Button
                                    variant="ghost"
                                    onClick={() =>
                                        router.delete(
                                            '/user/two-factor-authentication',
                                            { preserveScroll: true },
                                        )
                                    }
                                >
                                    Cancel
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {status.confirmed && (
                <div className="grid gap-4">
                    <p className="flex items-center gap-2 text-sm font-medium text-emerald-600 dark:text-emerald-400">
                        <CheckIcon className="size-4" /> Enabled
                    </p>
                    <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" onClick={showCodes}>
                            Show recovery codes
                        </Button>
                        <Button
                            variant="secondary"
                            onClick={() =>
                                withConfirmation(() =>
                                    router.post(
                                        '/user/two-factor-recovery-codes',
                                        {},
                                        {
                                            preserveScroll: true,
                                            onSuccess: () => void showCodes(),
                                        },
                                    ),
                                )
                            }
                        >
                            Regenerate codes
                        </Button>
                        <Button
                            variant="ghost"
                            className="text-danger"
                            onClick={() =>
                                withConfirmation(() =>
                                    router.delete(
                                        '/user/two-factor-authentication',
                                        {
                                            preserveScroll: true,
                                            onSuccess: () => setCodes(null),
                                        },
                                    ),
                                )
                            }
                        >
                            Disable
                        </Button>
                    </div>
                </div>
            )}

            {codes && status.enabled && (
                <div className="grid gap-2">
                    <p className="text-sm text-muted-foreground">
                        Store these somewhere safe. Each one can be used once if
                        you lose your device.
                    </p>
                    <ul className="grid grid-cols-2 gap-1 rounded-xl bg-surface p-4 font-mono text-sm sm:max-w-md">
                        {codes.map((code) => (
                            <li key={code}>{code}</li>
                        ))}
                    </ul>
                </div>
            )}
            {dialog}
        </Section>
    );
}

function IgnoreSection() {
    const [value, setValue] = useState(() => loadIgnorePatterns().join('\n'));

    return (
        <Section
            title="Skip when uploading folders"
            description="One name per line; * matches anything. Matching folders and files are offered for skipping when you upload a project."
        >
            <textarea
                value={value}
                onChange={(e) => setValue(e.target.value)}
                rows={8}
                spellCheck={false}
                className="w-full rounded-lg border border-border bg-surface p-3 font-mono text-[13px] outline-none focus-visible:ring-3 focus-visible:ring-ring sm:max-w-md"
            />
            <div className="flex gap-2">
                <Button
                    onClick={() => {
                        saveIgnorePatterns(value.split('\n'));
                        toast.success('Ignore list saved');
                    }}
                >
                    Save
                </Button>
                <Button
                    variant="ghost"
                    onClick={() => setValue(DEFAULT_IGNORES.join('\n'))}
                >
                    Reset to defaults
                </Button>
            </div>
        </Section>
    );
}

function StorageSection() {
    const { storage } = usePage().props;

    return (
        <Section title="Storage">
            <p className="text-sm">
                {formatBytes(storage?.used ?? 0)} used
                {storage?.quota
                    ? ` of ${formatBytes(storage.quota)}`
                    : ' · no quota set'}
            </p>
        </Section>
    );
}
