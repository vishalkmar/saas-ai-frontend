import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, KeyRound, ShieldCheck, Smartphone } from 'lucide-react';
import { useState } from 'react';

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

/**
 * Your own account: password and two-step sign-in (Phase 40.4).
 *
 * Two-step sign-in is set up in three moves — prove the password, scan the
 * code, type one code back — and only switches on after the last, so a code
 * that was never scanned cannot lock anybody out. Recovery codes are shown
 * once; the server keeps only their hashes.
 */

const STATUS_KEY = ['account', '2fa'];

const fieldErrors = (error) =>
  Object.fromEntries((Array.isArray(error?.details) ? error.details : []).map((d) => [d.path, d.message]));

export function AccountSecurityPage() {
  const { user } = useAuth();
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
            <Button size="sm" variant="secondary" to="/admin/change-password">
              <KeyRound className="size-4" aria-hidden="true" />
              Change password
            </Button>
          }
        />
      </Card>
      <TwoFactorCard />
    </div>
  );
}

function TwoFactorCard() {
  const status = useQuery({
    queryKey: STATUS_KEY,
    queryFn: ({ signal }) => api.get('/auth/2fa', { signal }).then((payload) => payload.data),
  });
  const [mode, setMode] = useState(null); // null | 'setup' | 'disable' | 'renew'
  const [recoveryCodes, setRecoveryCodes] = useState(null);

  let body;
  if (status.error) body = <ErrorState error={status.error} onRetry={status.refetch} />;
  else if (!status.data) body = <LoadingState label="Loading…" />;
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
  } else if (status.data.enabled) {
    body = (
      <div className="space-y-3 text-sm">
        <p className="text-ink">
          On since {formatDateTime(status.data.enabledAt)}. {status.data.recoveryCodesLeft} recovery code
          {status.data.recoveryCodesLeft === 1 ? '' : 's'} left.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setMode('renew')}>
            New recovery codes
          </Button>
          <Button size="sm" variant="ghost" className="text-danger" onClick={() => setMode('disable')}>
            Turn off
          </Button>
        </div>
      </div>
    );
  } else {
    body = (
      <div className="space-y-3 text-sm">
        <p className="text-ink-muted">
          After your password, sign-in asks for a code from an authenticator app on your phone (Google
          Authenticator, Microsoft Authenticator, 1Password…). A stolen password alone is then not enough.
        </p>
        <Button size="sm" onClick={() => setMode('setup')}>
          <Smartphone className="size-4" aria-hidden="true" />
          Set up two-step sign-in
        </Button>
      </div>
    );
  }

  return (
    <Card>
      <CardHeader
        title="Two-step sign-in"
        description="A code from your phone, as well as your password."
        action={
          status.data ? (
            <Badge tone={status.data.enabled ? 'success' : 'neutral'}>
              {status.data.enabled ? 'on' : 'off'}
            </Badge>
          ) : null
        }
      />
      <CardBody>{body}</CardBody>
    </Card>
  );
}

function SetupFlow({ onCancel, onEnabled }) {
  const client = useQueryClient();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const begin = useMutation({
    mutationFn: () => api.post('/auth/2fa/setup', { password }).then((payload) => payload.data),
  });
  const enable = useMutation({
    mutationFn: () => api.post('/auth/2fa/enable', { code: code.trim() }).then((payload) => payload.data),
    onSuccess: (data) => {
      client.invalidateQueries({ queryKey: STATUS_KEY });
      toast.success('Two-step sign-in is on');
      onEnabled(data.recoveryCodes);
    },
  });

  if (!begin.data) {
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
          error={fieldErrors(begin.error).password}
          required
        />
        {begin.error && !fieldErrors(begin.error).password ? (
          <FormError>{begin.error.message}</FormError>
        ) : null}
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={begin.isPending || !password}>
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
  const [form, setForm] = useState({ password: '', code: '' });
  const disable = useMutation({
    mutationFn: () => api.post('/auth/2fa/disable', { password: form.password, code: form.code.trim() }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: STATUS_KEY });
      toast.success('Two-step sign-in is off');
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
      {disable.error && !errors.password && !errors.code ? (
        <FormError>{disable.error.message}</FormError>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" variant="danger" disabled={disable.isPending}>
          Turn off two-step sign-in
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
  const renew = useMutation({
    mutationFn: () =>
      api.post('/auth/2fa/recovery-codes', { code: code.trim() }).then((payload) => payload.data),
    onSuccess: (data) => {
      client.invalidateQueries({ queryKey: STATUS_KEY });
      onRenewed(data.recoveryCodes);
    },
  });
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
        error={fieldErrors(renew.error).code}
        required
      />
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
