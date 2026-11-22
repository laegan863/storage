import { Link, useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { AuthLayout } from '@/layouts/auth-layout';

export default function Login({
    canRegister,
    status,
}: {
    canRegister: boolean;
    status?: string;
}) {
    const form = useForm({ email: '', password: '', remember: true });

    return (
        <AuthLayout title="Sign in" description="Your files, from anywhere.">
            <form
                className="grid gap-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    form.post('/login', {
                        onFinish: () => form.reset('password'),
                    });
                }}
            >
                {status && (
                    <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm">
                        {status}
                    </p>
                )}
                <Field label="Email" htmlFor="email" error={form.errors.email}>
                    <Input
                        id="email"
                        type="email"
                        autoComplete="username"
                        autoFocus
                        required
                        value={form.data.email}
                        onChange={(e) => form.setData('email', e.target.value)}
                        aria-invalid={!!form.errors.email}
                    />
                </Field>
                <Field
                    label="Password"
                    htmlFor="password"
                    error={form.errors.password}
                >
                    <Input
                        id="password"
                        type="password"
                        autoComplete="current-password"
                        required
                        value={form.data.password}
                        onChange={(e) =>
                            form.setData('password', e.target.value)
                        }
                        aria-invalid={!!form.errors.password}
                    />
                </Field>
                <label className="flex items-center gap-2 text-sm">
                    <input
                        type="checkbox"
                        className="size-4 accent-[var(--color-accent)]"
                        checked={form.data.remember}
                        onChange={(e) =>
                            form.setData('remember', e.target.checked)
                        }
                    />
                    Keep me signed in
                </label>
                <Button type="submit" size="lg" disabled={form.processing}>
                    Sign in
                </Button>
                {canRegister && (
                    <p className="text-center text-sm text-muted-foreground">
                        First time here?{' '}
                        <Link
                            href="/register"
                            className="font-medium text-accent hover:underline"
                        >
                            Create your account
                        </Link>
                    </p>
                )}
            </form>
        </AuthLayout>
    );
}
