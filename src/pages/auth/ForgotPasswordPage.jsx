import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { Button } from '@/components/ui/Button.jsx';
import { Card } from '@/components/ui/Card.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { Spinner } from '@/components/ui/states.jsx';
import { REALM } from '@/lib/realms.js';
import { api } from '@/lib/api-client.js';

export function ForgotPasswordPage({ realm }) {
  const isAdmin = realm === REALM.ADMIN;
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await api.post(isAdmin ? '/auth/admin/forgot-password' : '/auth/forgot-password', { email });
      // Shown whether or not the address exists — the API deliberately answers
      // the same either way, and the UI must not undo that by behaving
      // differently for a known address.
      setSent(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell>
      {sent ? (
        <Card className="p-7 text-center">
          <div className="mx-auto mb-4 grid size-11 place-items-center rounded-full bg-success-soft">
            <CheckCircle2 className="size-5 text-success" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-semibold text-ink">Check your inbox</h1>
          <p className="mt-2 text-sm text-ink-muted">
            If <span className="font-medium text-ink">{email}</span> has an account, a reset link is on its
            way. It expires in 30 minutes.
          </p>
          <Button to={isAdmin ? '/admin/login' : '/login'} variant="secondary" className="mt-6 w-full">
            Back to sign in
          </Button>
        </Card>
      ) : (
        <Card className="p-7">
          <h1 className="text-lg font-semibold text-ink">Reset your password</h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Enter your email address and we’ll send you a link to set a new password.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <FormError>{error}</FormError>

            <Field
              label="Email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
            />

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? <Spinner className="size-4" /> : 'Send reset link'}
            </Button>
          </form>

          <div className="mt-5 text-center">
            <Link to={isAdmin ? '/admin/login' : '/login'} className="text-sm text-brand-600 hover:underline">
              Back to sign in
            </Link>
          </div>
        </Card>
      )}
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';

  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const mismatch = confirmation.length > 0 && password !== confirmation;

  async function handleSubmit(event) {
    event.preventDefault();
    if (mismatch) return;

    setError(null);
    setSubmitting(true);
    try {
      await api.post('/auth/reset-password', { token, password });
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (!token) {
    return (
      <AuthShell>
        <Card className="p-7 text-center">
          <h1 className="text-lg font-semibold text-ink">This link is incomplete</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Request a new reset link and open it directly from the email.
          </p>
          <Button to="/forgot-password" className="mt-6 w-full">
            Request a new link
          </Button>
        </Card>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      {done ? (
        <Card className="p-7 text-center">
          <div className="mx-auto mb-4 grid size-11 place-items-center rounded-full bg-success-soft">
            <CheckCircle2 className="size-5 text-success" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-semibold text-ink">Password changed</h1>
          <p className="mt-2 text-sm text-ink-muted">
            You have been signed out on every device. Sign in with your new password.
          </p>
          <Button to="/login" className="mt-6 w-full">
            Sign in
          </Button>
        </Card>
      ) : (
        <Card className="p-7">
          <h1 className="text-lg font-semibold text-ink">Choose a new password</h1>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <FormError>{error}</FormError>

            <Field
              label="New password"
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              hint="At least 12 characters. A memorable phrase beats a short, complicated one."
            />

            <Field
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              required
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              error={mismatch ? 'Both passwords must match' : undefined}
            />

            <Button type="submit" className="w-full" disabled={submitting || mismatch}>
              {submitting ? <Spinner className="size-4" /> : 'Set new password'}
            </Button>
          </form>
        </Card>
      )}
    </AuthShell>
  );
}

function AuthShell({ children }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-surface-sunken px-6 py-12">
      <div className="w-full max-w-sm">
        <Link to="/" className="mb-8 flex items-center justify-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-lg bg-brand-600 text-sm font-bold text-white">
            AI
          </span>
          <span className="text-sm font-semibold text-ink">Agent Platform</span>
        </Link>
        {children}
      </div>
    </div>
  );
}
