import { useForm } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { AuthLayout } from '@/layouts/auth-layout';

export default function SharePassword({
    token,
    name,
}: {
    token: string;
    name: string;
}) {
    const form = useForm({ password: '' });

    return (
        <AuthLayout title={name} description="This link is password protected.">
            <form
                className="grid gap-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    form.post(`/s/${token}/unlock`, {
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
                        autoFocus
                        value={form.data.password}
                        onChange={(e) =>
                            form.setData('password', e.target.value)
                        }
                    />
                </Field>
                <Button type="submit" size="lg" disabled={form.processing}>
                    Open
                </Button>
            </form>
        </AuthLayout>
    );
}
