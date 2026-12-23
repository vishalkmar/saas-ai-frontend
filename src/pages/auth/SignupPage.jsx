import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';

import { Button } from '@/components/ui/Button.jsx';
import { Card } from '@/components/ui/Card.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { useAuth } from '@/lib/auth-context.jsx';
import { REALM } from '@/lib/realms.js';

/**
 * Website sign-up on the Free plan (Phase 48.7).
 *
 * Two steps: the details, then the 6-digit code emailed to the address. The
 * workspace exists only once the code is entered, and the owner is signed in
 * straight away. Whether an address already has an account is said only in
 * that inbox, never on this page.
 */
const EMPTY = { firstName: '', lastName: '', company: '', email: '', password: '', acceptTerms: false };

export function SignupPage() {
  const { status, realm, signup, verifySignup, resendSignupCode } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [pending, setPending] = useState(null); // { signupId, sentTo }
  const [code, setCode] = useState('');
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  if (status === 'authenticated' && realm === REALM.TENANT) return <Navigate to="/app" replace />;

  const set = (field) => (event) =>
    setForm((current) => ({ ...current, [field]: field === 'acceptTerms' ? event.target.checked : event.target.value }));

  function check() {
    const problems = {};
    if (!form.firstName.trim()) problems.firstName = 'Enter your first name';
    if (!form.lastName.trim()) problems.lastName = 'Enter your last name';
    if (form.company.trim().length < 2) problems.company = 'Enter your company name';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) problems.email = 'Enter a valid email';
    if (form.password.length < 12) problems.password = 'Use at least 12 characters';
    if (!form.acceptTerms) problems.acceptTerms = 'Accept the terms to continue';
    setFieldErrors(problems);
    return Object.keys(problems).length === 0;
  }

  async function start(event) {
    event.preventDefault();
    setError(null);
    if (!check()) return;
    setBusy(true);
    try {
      setPending(await signup({ ...form, email: form.email.trim() }));
    } catch (failure) {
      const fields = Object.fromEntries((failure.details?.fields ?? failure.details ?? []).map?.((item) => [item.field, item.message]) ?? []);
      setFieldErrors(fields);
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(event) {
    event.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit code from the email.');
      return;
    }
    setBusy(true);
    try {
      await verifySignup({ signupId: pending.signupId, code: code.trim() });
      navigate('/app', { replace: true });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError(null);
    try {
      const sent = await resendSignupCode(pending.signupId);
      setNotice(`A new code is on its way to ${sent.sentTo}.`);
    } catch (failure) {
      setError(failure.message);
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-surface-sunken px-6 py-12">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-8 flex items-center justify-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-lg bg-brand-600 text-sm font-bold text-white">AI</span>
          <span className="text-sm font-semibold text-ink">Agent Platform</span>
        </Link>

        <Card className="p-7">
          {pending ? (
            <>
              <h1 className="text-lg font-semibold text-ink">Check your email</h1>
              <p className="mt-1.5 text-sm text-ink-muted">
                We sent a 6-digit code to {pending.sentTo}. Enter it to create your workspace. It expires in a few minutes.
              </p>
              <form onSubmit={verify} className="mt-6 space-y-4" noValidate>
                <FormError>{error}</FormError>
                {notice ? <p className="text-sm text-ink-muted" role="status">{notice}</p> : null}
                <Field
                  label="Code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
                />
                <Button type="submit" className="w-full" disabled={busy}>
                  {busy ? 'Creating your workspace…' : 'Create my workspace'}
                </Button>
                <div className="flex justify-between text-sm">
                  <button type="button" className="text-link hover:underline" onClick={resend}>
                    Send a new code
                  </button>
                  <button
                    type="button"
                    className="text-link hover:underline"
                    onClick={() => {
                      setPending(null);
                      setCode('');
                      setNotice(null);
                    }}
                  >
                    Change details
                  </button>
                </div>
              </form>
            </>
          ) : (
            <>
              <h1 className="text-lg font-semibold text-ink">Start free</h1>
              <p className="mt-1.5 text-sm text-ink-muted">
                Create your workspace on the Free plan. No card needed; upgrade whenever you like.
              </p>
              <form onSubmit={start} className="mt-6 space-y-4" noValidate>
                <FormError>{error}</FormError>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="First name" autoComplete="given-name" value={form.firstName} onChange={set('firstName')} error={fieldErrors.firstName} />
                  <Field label="Last name" autoComplete="family-name" value={form.lastName} onChange={set('lastName')} error={fieldErrors.lastName} />
                </div>
                <Field label="Company" autoComplete="organization" value={form.company} onChange={set('company')} error={fieldErrors.company} />
                <Field label="Work email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={fieldErrors.email} />
                <Field
                  label="Password"
                  type="password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={set('password')}
                  error={fieldErrors.password}
                  hint="At least 12 characters."
                />
                <label className="flex items-start gap-2 text-sm text-ink-muted">
                  <input type="checkbox" className="mt-1" checked={form.acceptTerms} onChange={set('acceptTerms')} aria-describedby="terms-error" />
                  <span>
                    I agree to the <Link to="/terms" className="text-link hover:underline">terms</Link> and the{' '}
                    <Link to="/privacy" className="text-link hover:underline">privacy policy</Link>.
                  </span>
                </label>
                {fieldErrors.acceptTerms ? (
                  <p id="terms-error" className="text-sm text-danger">{fieldErrors.acceptTerms}</p>
                ) : null}
                <Button type="submit" className="w-full" disabled={busy}>
                  {busy ? 'Sending your code…' : 'Continue'}
                </Button>
              </form>
              <p className="mt-6 text-center text-sm text-ink-muted">
                Already have a workspace?{' '}
                <Link to="/login" className="text-link hover:underline">
                  Sign in
                </Link>
              </p>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
