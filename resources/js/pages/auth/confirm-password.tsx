import { useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { AuthLayout } from '@/layouts/auth-layout';

export default function ConfirmPassword() {
    const form = useForm({ password: '' });

    return (
        <AuthLayout
            title="Confirm your password"
            description="This is a secure area. Please confirm your password to continue."
        >
            <form
                className="grid gap-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    form.post('/user/confirm-password', {
                        onFinish: () => form.reset(),
                    });
                }}
            >
                <Field
                    label="Password"
                    htmlFor="password"
                    error={form.errors.password}
                >
                    <Input
                        id="password"
                        type="password"
                        autoComplete="current-password"
                        autoFocus
                        value={form.data.password}
                        onChange={(e) =>
                            form.setData('password', e.target.value)
                        }
                    />
                </Field>
                <Button type="submit" size="lg" disabled={form.processing}>
                    Confirm
                </Button>
            </form>
        </AuthLayout>
    );
}
