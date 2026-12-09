import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, KeyRound, Mail, ShieldCheck, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { useToast } from '@/components/ui/feedback.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { ErrorState, LoadingState } from '@/components/ui/states.jsx';
import { api } from '@/lib/api-client.js';
import { useAuth } from '@/lib/auth-context.jsx';
import { formatDateTime } from '@/lib/format.js';
import { REALM } from '@/lib/realms.js';

/**
 * Your own account: password and two-step sign-in, for staff and workspace
 * people alike (Phase 40.4, widened in the security phase).
 *
 * - Staff always confirm sign-in with a second step: an emailed code by
 *   default, or the authenticator app once they set it up.
 * - Workspace people choose: nothing, an emailed code, or the app.
 * - **Every change** needs the password and a code emailed to the account's
 *   own address right then, so a borrowed laptop or a stolen session cannot
 *   quietly turn protection off or enrol somebody else's phone.
 * - The app switches on only after a code from it matches; recovery codes are
 *   shown once and kept by the server only as hashes.
 */

const STATUS_KEY = ['account', '2fa'];

const fieldErrors = (error) =>
  Object.fromEntries((Array.isArray(error?.details) ? error.details : []).map((d) => [d.path, d.message]));

export function AccountSecurityPage() {
  const { user, realm } = useAuth();
  const isAdmin = realm === REALM.ADMIN;
  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <PageHeader title="Account & security" description="Your password and how you sign in." />
      <Card>
        <CardHeader
          title="Password"
          description={
            user?.loginId
              ? `You sign in as ${user.loginId} or ${user.email}.`
              : `You sign in as ${user?.email}.`
          }
          action={
            <Button size="sm" variant="secondary" to={isAdmin ? '/admin/change-password' : '/app/change-password'}>
              <KeyRound className="size-4" aria-hidden="true" />
              Change password
            </Button>
          }
        />
      </Card>
      <TwoFactorCard isAdmin={isAdmin} />
    </div>
  );
}

/**
 * "Email me a code" plus the box to type it in. The code only ever arrives by
 * email — the API answers with where it went, never with the code.
 */
function EmailCodeField({ purpose, value, onChange, error }) {
  const [note, setNote] = useState(null);
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (wait <= 0) return undefined;
    const timer = setTimeout(() => setWait((left) => left - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  const send = useMutation({
    mutationFn: () => api.post('/auth/2fa/email-code', { purpose }).then((payload) => payload.data),
    onSuccess: (data) => {
      setNote(`Sent to ${data.sentTo}. It works once and expires in ${Math.round(data.expiresInSeconds / 60)} minutes.`);
      setWait(data.retryAfterSeconds ?? 60);
    },
    onError: (err) => {
      setNote(err.message);
      if (err.details?.retryAfterSeconds) setWait(err.details.retryAfterSeconds);
    },
  });
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onClick={() => send.mutate()} disabled={send.isPending || wait > 0}>
          <Mail className="size-4" aria-hidden="true" />
          {wait > 0 ? `Send again in ${wait}s` : send.data ? 'Send a new code' : 'Email me a code'}
        </Button>
        {note ? <span className="text-sm text-ink-muted">{note}</span> : null}
      </div>
      <Field
        label="Code from the email"
        inputMode="numeric"
        autoComplete="one-time-code"
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, 6))}
        error={error}
        required
      />
    </div>
  );
}

function TwoFactorCard({ isAdmin }) {
  const status = useQuery({
    queryKey: STATUS_KEY,
    queryFn: ({ signal }) => api.get('/auth/2fa', { signal }).then((payload) => payload.data),
  });
  const [mode, setMode] = useState(null); // null | 'setup' | 'disable' | 'renew' | 'email-on' | 'email-off'
  const [recoveryCodes, setRecoveryCodes] = useState(null);
  const data = status.data;

  let body;
  if (status.error) body = <ErrorState error={status.error} onRetry={status.refetch} />;
  else if (!data) body = <LoadingState label="Loading…" />;
  else if (recoveryCodes) {
    body = <RecoveryCodes codes={recoveryCodes} onDone={() => setRecoveryCodes(null)} />;
  } else if (mode === 'setup') {
    body = (
      <SetupFlow
        onCancel={() => setMode(null)}
        onEnabled={(codes) => {
          setMode(null);
          setRecoveryCodes(codes);
        }}
      />
    );
  } else if (mode === 'disable') body = <DisableForm onDone={() => setMode(null)} />;
  else if (mode === 'renew') {
    body = (
      <RenewForm
        onCancel={() => setMode(null)}
        onRenewed={(codes) => {
          setMode(null);
          setRecoveryCodes(codes);
        }}
      />
    );
  } else if (mode === 'email-on' || mode === 'email-off') {
    body = <EmailMethodForm enable={mode === 'email-on'} onDone={() => setMode(null)} />;
  } else {
    body = (
      <div className="space-y-5 text-sm">
        <section className="space-y-2">
          <h3 className="flex items-center gap-2 font-medium text-ink">
            <Mail className="size-4" aria-hidden="true" /> Code by email
            <Badge tone={data.email.enabled ? 'success' : 'neutral'}>
              {data.email.required ? 'always on' : data.email.enabled ? 'on' : 'off'}
            </Badge>
          </h3>
          <p className="text-ink-muted">
            {data.email.required
              ? `Staff sign-in always asks for a second step. Until you set up an app, a code is emailed to ${data.email.address}.`
              : `After your password, a 6-digit code is emailed to ${data.email.address}.`}
          </p>
          {!data.email.required && !data.app.enabled ? (
            <Button
              size="sm"
              variant={data.email.enabled ? 'ghost' : 'primary'}
              className={data.email.enabled ? 'text-danger' : ''}
              onClick={() => setMode(data.email.enabled ? 'email-off' : 'email-on')}
            >
              {data.email.enabled ? 'Turn off' : 'Turn on'}
            </Button>
          ) : null}
        </section>

        <section className="space-y-2 border-t border-line pt-4">
          <h3 className="flex items-center gap-2 font-medium text-ink">
            <Smartphone className="size-4" aria-hidden="true" /> Authenticator app
            <Badge tone={data.app.enabled ? 'success' : 'neutral'}>{data.app.enabled ? 'on' : 'off'}</Badge>
          </h3>
          {data.app.enabled ? (
            <>
              <p className="text-ink">
                On since {formatDateTime(data.app.enabledAt)}. It replaces the emailed code.{' '}
                {data.app.recoveryCodesLeft} recovery code{data.app.recoveryCodesLeft === 1 ? '' : 's'} left.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => setMode('renew')}>
                  New recovery codes
                </Button>
                <Button size="sm" variant="ghost" className="text-danger" onClick={() => setMode('disable')}>
                  Turn off
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-ink-muted">
                The strongest option: a code from an app on your phone (Google Authenticator, Microsoft
                Authenticator, 1Password…). A stolen password — or a hacked mailbox — is then not enough.
              </p>
              <Button size="sm" onClick={() => setMode('setup')}>
                <Smartphone className="size-4" aria-hidden="true" />
                Set up the app
              </Button>
            </>
          )}
        </section>
      </div>
    );
  }

  const on = data ? Boolean(data.method) : false;
  return (
    <Card>
      <CardHeader
        title="Two-step sign-in"
        description={isAdmin ? 'Required for staff accounts.' : 'A code as well as your password.'}
        action={data ? <Badge tone={on ? 'success' : 'neutral'}>{on ? 'on' : 'off'}</Badge> : null}
      />
      <CardBody>{body}</CardBody>
    </Card>
  );
}

function SetupFlow({ onCancel, onEnabled }) {
  const client = useQueryClient();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [code, setCode] = useState('');
  const begin = useMutation({
    mutationFn: () => api.post('/auth/2fa/setup', { password, emailCode }).then((payload) => payload.data),
  });
  const enable = useMutation({
    mutationFn: () => api.post('/auth/2fa/enable', { code: code.trim() }).then((payload) => payload.data),
    onSuccess: (data) => {
      client.invalidateQueries({ queryKey: STATUS_KEY });
      toast.success('Two-step sign-in with your app is on');
      onEnabled(data.recoveryCodes);
    },
  });

  if (!begin.data) {
    const errors = fieldErrors(begin.error);
    return (
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          begin.mutate();
        }}
      >
        <Field
          label="Your password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errors.password}
          required
        />
        <EmailCodeField purpose="mfa.enable" value={emailCode} onChange={setEmailCode} error={errors.emailCode} />
        {begin.error && !errors.password && !errors.emailCode ? <FormError>{begin.error.message}</FormError> : null}
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={begin.isPending || !password || emailCode.length !== 6}>
            Continue
          </Button>
          <Button size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  const grouped = begin.data.secret.match(/.{1,4}/g).join(' ');
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        enable.mutate();
      }}
    >
      <ol className="list-decimal space-y-3 pl-5 text-sm text-ink">
        <li>
          Scan this with your authenticator app.
          <img
            src={`data:image/svg+xml;utf8,${encodeURIComponent(begin.data.qrSvg)}`}
            alt="QR code for your authenticator app"
            className="mt-2 size-44 rounded-md border border-line bg-white p-1"
          />
          <span className="mt-2 block text-ink-muted">
            Cannot scan? Enter this key instead: <code className="font-mono text-ink">{grouped}</code>
          </span>
        </li>
        <li>Type the 6-digit code it shows.</li>
      </ol>
      <Field
        label="Code from the app"
        inputMode="numeric"
        autoComplete="one-time-code"
        value={code}
        onChange={(event) => setCode(event.target.value)}
        error={fieldErrors(enable.error).code}
        required
      />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={enable.isPending || code.trim().length < 6}>
          Turn on
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function RecoveryCodes({ codes, onDone }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="space-y-3 text-sm">
      <p className="flex items-start gap-2 text-ink">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
        Save these recovery codes somewhere safe. Each one signs you in once if you lose your phone. They are
        shown only now.
      </p>
      <ul
        className="grid grid-cols-2 gap-2 rounded-lg bg-surface-sunken p-3 font-mono text-ink"
        aria-label="Recovery codes"
      >
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" onClick={copy}>
          {copied ? (
            <Check className="size-4" aria-hidden="true" />
          ) : (
            <Copy className="size-4" aria-hidden="true" />
          )}
          {copied ? 'Copied' : 'Copy codes'}
        </Button>
        <Button size="sm" onClick={onDone}>
          I have saved them
        </Button>
      </div>
    </div>
  );
}

function DisableForm({ onDone }) {
  const client = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState({ password: '', code: '', emailCode: '' });
  const disable = useMutation({
    mutationFn: () =>
      api.post('/auth/2fa/disable', { password: form.password, code: form.code.trim(), emailCode: form.emailCode }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: STATUS_KEY });
      toast.success('The authenticator app is off');
      onDone();
    },
  });
  const errors = fieldErrors(disable.error);
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        disable.mutate();
      }}
    >
      <Field
        label="Your password"
        type="password"
        autoComplete="current-password"
        value={form.password}
        onChange={(event) => setForm({ ...form, password: event.target.value })}
        error={errors.password}
        required
      />
      <Field
        label="Code from the app, or a recovery code"
        autoComplete="one-time-code"
        value={form.code}
        onChange={(event) => setForm({ ...form, code: event.target.value })}
        error={errors.code}
        required
      />
      <EmailCodeField
        purpose="mfa.disable"
        value={form.emailCode}
        onChange={(emailCode) => setForm((current) => ({ ...current, emailCode }))}
        error={errors.emailCode}
      />
      {disable.error && !errors.password && !errors.code && !errors.emailCode ? (
        <FormError>{disable.error.message}</FormError>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" variant="danger" disabled={disable.isPending}>
          Turn off the app
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function RenewForm({ onCancel, onRenewed }) {
  const client = useQueryClient();
  const [code, setCode] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const renew = useMutation({
    mutationFn: () =>
      api.post('/auth/2fa/recovery-codes', { code: code.trim(), emailCode }).then((payload) => payload.data),
    onSuccess: (data) => {
      client.invalidateQueries({ queryKey: STATUS_KEY });
      onRenewed(data.recoveryCodes);
    },
  });
  const errors = fieldErrors(renew.error);
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        renew.mutate();
      }}
    >
      <p className="text-sm text-ink-muted">Your old recovery codes stop working when you make new ones.</p>
      <Field
        label="Code from the app"
        inputMode="numeric"
        autoComplete="one-time-code"
        value={code}
        onChange={(event) => setCode(event.target.value)}
        error={errors.code}
        required
      />
      <EmailCodeField purpose="mfa.recovery" value={emailCode} onChange={setEmailCode} error={errors.emailCode} />
      {renew.error && !errors.code && !errors.emailCode ? <FormError>{renew.error.message}</FormError> : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={renew.isPending}>
          Make new codes
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Workspace people: emailed codes at sign-in, on or off. */
function EmailMethodForm({ enable, onDone }) {
  const client = useQueryClient();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const save = useMutation({
    mutationFn: () => api.post('/auth/2fa/email', { enabled: enable, password, emailCode }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: STATUS_KEY });
      toast.success(enable ? 'Sign-in codes by email are on' : 'Sign-in codes by email are off');
      onDone();
    },
  });
  const errors = fieldErrors(save.error);
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <Field
        label="Your password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={errors.password}
        required
      />
      <EmailCodeField
        purpose={enable ? 'mfa.enable' : 'mfa.disable'}
        value={emailCode}
        onChange={setEmailCode}
        error={errors.emailCode}
      />
      {save.error && !errors.password && !errors.emailCode ? <FormError>{save.error.message}</FormError> : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" variant={enable ? 'primary' : 'danger'} disabled={save.isPending}>
          {enable ? 'Turn on' : 'Turn off'}
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
