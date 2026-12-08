import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { Button } from '@/components/ui/Button.jsx';
import { Card } from '@/components/ui/Card.jsx';
import { useToast } from '@/components/ui/feedback.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { Spinner } from '@/components/ui/states.jsx';
import { api } from '@/lib/api-client.js';
import { useAuth } from '@/lib/auth-context.jsx';
import { REALM } from '@/lib/realms.js';

/**
 * Change your own password (Phase 40.3).
 *
 * Two ways here: by choice (the key icon in the header), or because the
 * password in use is a temporary one a Super Admin handed over — then this is
 * the only screen the console will show, and the API refuses everything else
 * until it is done. It stands outside the console layout for that reason: the
 * layout's own requests would all be refused.
 */

const MIN_LENGTH = 12;

export function ChangePasswordPage() {
  const { user, updateUser, logout, realm } = useAuth();
  // Phase 40.8: workspace members get this page too.
  const home = realm === REALM.TENANT ? '/app' : '/admin';
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const forced = Boolean(user?.mustChangePassword);

  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  async function submit(event) {
    event.preventDefault();
    const local = {};
    if (form.newPassword.length < MIN_LENGTH) local.newPassword = `Use at least ${MIN_LENGTH} characters.`;
    else if (form.newPassword !== form.confirm) local.confirm = 'The two new passwords do not match.';
    setErrors(local);
    setError(null);
    if (Object.keys(local).length > 0) return;

    setSaving(true);
    try {
      const { data } = await api.post('/auth/password', {
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      updateUser(data.user);
      toast.success('Password changed', {
        description: data.revokedSessions
          ? `Signed out of ${data.revokedSessions} other session${data.revokedSessions === 1 ? '' : 's'}.`
          : undefined,
      });
      const from = location.state?.from;
      navigate(from && from !== location.pathname ? from : home, { replace: true });
    } catch (err) {
      const fieldErrors = Object.fromEntries(
        (Array.isArray(err.details) ? err.details : []).map((detail) => [detail.path, detail.message]),
      );
      setErrors(fieldErrors);
      if (Object.keys(fieldErrors).length === 0) setError(err.message ?? 'That did not work.');
      setSaving(false);
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-surface-sunken px-6 py-12">
      <div className="w-full max-w-sm">
        <Card className="p-7">
          <h1 className="text-lg font-semibold text-ink">
            {forced ? 'Choose your own password' : 'Change your password'}
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            {forced
              ? `You signed in with a temporary password. Choose one only you know before using the ${realm === REALM.TENANT ? 'dashboard' : 'console'}.`
              : 'Every other device you are signed in on is signed out when you change it.'}
          </p>

          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <FormError>{error}</FormError>
            {/* Lets password managers file the new password under the right account. */}
            <input
              type="text"
              name="username"
              autoComplete="username"
              value={user?.loginId ?? user?.email ?? ''}
              readOnly
              hidden
            />
            <Field
              label={forced ? 'Temporary password' : 'Current password'}
              type="password"
              autoComplete="current-password"
              required
              value={form.currentPassword}
              onChange={set('currentPassword')}
              error={errors.currentPassword}
            />
            <Field
              label="New password"
              type="password"
              autoComplete="new-password"
              required
              hint={`At least ${MIN_LENGTH} characters. A few unrelated words make a strong one.`}
              value={form.newPassword}
              onChange={set('newPassword')}
              error={errors.newPassword}
            />
            <Field
              label="Repeat the new password"
              type="password"
              autoComplete="new-password"
              required
              value={form.confirm}
              onChange={set('confirm')}
              error={errors.confirm}
            />
            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? <Spinner className="size-4" /> : 'Change password'}
            </Button>
          </form>

          <div className="mt-5 text-center text-sm">
            {forced ? (
              <button type="button" className="text-link hover:underline" onClick={() => logout()}>
                Sign out instead
              </button>
            ) : (
              <Link to={home} className="text-link hover:underline">
                {realm === REALM.TENANT ? 'Back to the dashboard' : 'Back to the console'}
              </Link>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
