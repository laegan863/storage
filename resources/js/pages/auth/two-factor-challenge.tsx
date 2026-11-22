import { useForm } from '@inertiajs/react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { AuthLayout } from '@/layouts/auth-layout';

export default function TwoFactorChallenge() {
    const [recovery, setRecovery] = useState(false);
    const form = useForm({ code: '', recovery_code: '' });

    return (
        <AuthLayout
            title="Two-factor authentication"
            description={
                recovery
                    ? 'Enter one of your emergency recovery codes.'
                    : 'Enter the 6-digit code from your authenticator app.'
            }
        >
            <form
                className="grid gap-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    form.transform((data) =>
                        recovery
                            ? { recovery_code: data.recovery_code }
                            : { code: data.code },
                    );
                    form.post('/two-factor-challenge');
                }}
            >
                {recovery ? (
                    <Field
                        label="Recovery code"
                        htmlFor="recovery_code"
                        error={form.errors.recovery_code}
                    >
                        <Input
                            id="recovery_code"
                            autoFocus
                            autoComplete="one-time-code"
                            value={form.data.recovery_code}
                            onChange={(e) =>
                                form.setData('recovery_code', e.target.value)
                            }
                        />
                    </Field>
                ) : (
                    <Field label="Code" htmlFor="code" error={form.errors.code}>
                        <Input
                            id="code"
                            autoFocus
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            className="text-center font-mono text-lg tracking-[0.4em]"
                            value={form.data.code}
                            onChange={(e) =>
                                form.setData(
                                    'code',
                                    e.target.value.replace(/\D/g, ''),
                                )
                            }
                        />
                    </Field>
                )}
                <Button type="submit" size="lg" disabled={form.processing}>
                    Verify
                </Button>
                <button
                    type="button"
                    className="text-sm text-accent hover:underline"
                    onClick={() => {
                        setRecovery((r) => !r);
                        form.clearErrors();
                    }}
                >
                    {recovery
                        ? 'Use an authentication code'
                        : 'Use a recovery code'}
                </button>
            </form>
        </AuthLayout>
    );
}
