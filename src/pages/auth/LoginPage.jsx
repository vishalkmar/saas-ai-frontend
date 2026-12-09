import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';

import { Button } from '@/components/ui/Button.jsx';
import { Card } from '@/components/ui/Card.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { Spinner } from '@/components/ui/states.jsx';
import { useAuth } from '@/lib/auth-context.jsx';
import { REALM } from '@/lib/realms.js';

/**
 * One component serves both sign-in screens.
 *
 * The two realms differ in which endpoint they call, where they land, and the
 * copy around them — not in how the form behaves. Duplicating the component
 * would mean fixing every future bug twice, and an auth bug fixed in only one
 * place is a vulnerability.
 */
export function LoginPage({ realm }) {
  const isAdmin = realm === REALM.ADMIN;
  const { status, realm: currentRealm, loginAdmin, loginTenant, verifyTwoFactor, resendTwoFactorCode } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tenantSlug, setTenantSlug] = useState('');
  const [workspaces, setWorkspaces] = useState(null);
  // Phase 40.4 / security phase: the password was right and the account wants
  // a code — from the authenticator app, or emailed to the account's address.
  const [challenge, setChallenge] = useState(null);
  const [method, setMethod] = useState(null); // 'app' | 'email'
  const [sentTo, setSentTo] = useState(null);
  const [resendNote, setResendNote] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const home = isAdmin ? '/admin' : '/app';
  const submitLabel = challenge ? 'Verify' : 'Sign in';

  // Already signed in to this realm — go where they were headed.
  if (status === 'authenticated' && currentRealm === realm) {
    return <Navigate to={location.state?.from ?? home} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (challenge) {
        await verifyTwoFactor({ realm, challenge, code: code.trim() });
      } else {
        const next = isAdmin
          ? // A Login ID or the work email (Phase 40.3).
            await loginAdmin({ login: email, password })
          : await loginTenant({ email, password, ...(tenantSlug ? { tenantSlug } : {}) });
        if (next?.requiresTenantSelection) {
          setWorkspaces(next.tenants);
          setSubmitting(false);
          return;
        }
        if (next?.requiresTwoFactor) {
          setChallenge(next.challenge);
          setMethod(next.method);
          setSentTo(next.sentTo ?? null);
          setResendNote(null);
          setPassword('');
          setSubmitting(false);
          return;
        }
      }
      navigate(location.state?.from ?? home, { replace: true });
    } catch (err) {
      // An expired challenge means starting again from the password.
      if (challenge && err.status === 401 && /expired/i.test(err.message ?? '')) setChallenge(null);
      setError(err.message ?? 'Something went wrong. Please try again.');
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-surface-sunken px-6 py-12">
      <div className="w-full max-w-sm">
        <Link to="/" className="mb-8 flex items-center justify-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-lg bg-brand-600 text-sm font-bold text-white">
            AI
          </span>
          <span className="text-sm font-semibold text-ink">Agent Platform</span>
        </Link>

        <Card className="p-7">
          <h1 className="text-lg font-semibold text-ink">
            {isAdmin ? 'Admin sign in' : 'Sign in to your workspace'}
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            {isAdmin
              ? 'Staff access to the platform console.'
              : 'Use the credentials sent to you when your account was activated.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <FormError>{error}</FormError>

            {challenge ? (
              <>
                <p className="text-sm text-ink-muted">
                  {method === 'email'
                    ? `We emailed a 6-digit code to ${sentTo ?? 'your address'}. It works once and expires in a few minutes.`
                    : 'Enter the 6-digit code from your authenticator app, or one of your recovery codes.'}
                </p>
                <Field
                  label="Code"
                  name="one-time-code"
                  inputMode={method === 'email' ? 'numeric' : 'text'}
                  autoComplete="one-time-code"
                  autoFocus
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="123456"
                />
                {method === 'email' ? (
                  <div className="text-sm">
                    <button
                      type="button"
                      className="text-link hover:underline"
                      onClick={async () => {
                        setError(null);
                        try {
                          const sent = await resendTwoFactorCode(challenge);
                          setResendNote(
                            sent?.sent
                              ? 'A new code is on its way. Only the newest code works.'
                              : `You can ask for another code in ${sent?.retryAfterSeconds ?? 60} seconds.`,
                          );
                        } catch (err) {
                          setError(err.message);
                        }
                      }}
                    >
                      Send a new code
                    </button>
                    {resendNote ? <p className="mt-1 text-ink-muted">{resendNote}</p> : null}
                  </div>
                ) : null}
                <button
                  type="button"
                  className="text-sm text-link hover:underline"
                  onClick={() => {
                    setChallenge(null);
                    setMethod(null);
                    setCode('');
                    setError(null);
                  }}
                >
                  Use a different account
                </button>
              </>
            ) : null}

            <div hidden={Boolean(challenge)} className="space-y-4">
              <Field
                label={isAdmin ? 'Login ID or email' : 'Email'}
                type={isAdmin ? 'text' : 'email'}
                name={isAdmin ? 'login' : 'email'}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={isAdmin ? 'ravi.shah or you@company.com' : 'you@company.com'}
              />

              <Field
                label="Password"
                type="password"
                name="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {workspaces ? (
              <div>
                <label htmlFor="workspace" className="block text-sm font-medium text-ink">
                  Workspace
                </label>
                <p className="mt-1 text-sm text-ink-muted">
                  This address belongs to more than one workspace.
                </p>
                <select
                  id="workspace"
                  required
                  value={tenantSlug}
                  onChange={(e) => setTenantSlug(e.target.value)}
                  className="mt-1.5 block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
                >
                  <option value="">Choose a workspace…</option>
                  {workspaces.map((workspace) => (
                    <option key={workspace.slug} value={workspace.slug}>
                      {workspace.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? <Spinner className="size-4" /> : submitLabel}
            </Button>
          </form>

          <div className="mt-5 text-center">
            <Link
              to={isAdmin ? '/admin/forgot-password' : '/forgot-password'}
              className="text-sm text-link hover:underline"
            >
              Forgot your password?
            </Link>
          </div>
        </Card>

        {!isAdmin ? (
          <p className="mt-6 text-center text-sm text-ink-muted">
            {/* No signup link: accounts are created by an administrator after a
                contract is signed (spec §7), so offering one would dead-end. */}
            Don’t have an account yet?{' '}
            <Link to="/contact" className="text-link hover:underline">
              Talk to us
            </Link>
          </p>
        ) : null}
      </div>
    </div>
  );
}
