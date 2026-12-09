import { Check, Copy, KeyRound, Lock, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card } from '@/components/ui/Card.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { api } from '@/lib/api-client.js';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states.jsx';
import {
  isForbidden,
  roleLabel,
  useInviteStaff,
  useResendStaffInvite,
  useResetStaffPassword,
  useResetStaffTwoFactor,
  useRevokeStaffSessions,
  useStaff,
  useStaffSessions,
  useUnlockStaff,
  useUpdateStaff,
} from '@/lib/api/console.js';
import { useAuth } from '@/lib/auth-context.jsx';
import { formatDateTime } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';
import { rolesLabel, useRoleChoices } from '@/lib/role-choices.js';

/**
 * Staff (Phase 36; custom roles since Phase 40.2).
 *
 * A member holds one built-in role, or one custom role built on the Roles &
 * Permissions page. In the role menus a built-in role's value is its enum
 * (`SALES`); a custom role's is `custom:<id>`.
 *
 * Phase 40.3: an account can be made ready at once, with a Login ID and a
 * temporary password shown once to the person creating it, or by email
 * invitation as before. "Manage access" on a row resets a password, lifts a
 * lockout, changes the Login ID, and lists or ends their sessions — each part
 * shown only with its permission, and only for somebody within your access
 * (the API checks both).
 *
 * Who works in the console and what each of them may do. Changing a role or
 * disabling somebody signs them out on the spot, so both ask first and say
 * so. Nobody acts on their own row: the API refuses it, and the screen does
 * not offer it.
 */

const STATUS_TONE = { ACTIVE: 'success', INVITED: 'info', DISABLED: 'neutral', SUSPENDED: 'warning' };
const NEW_ROLE = '__new__';
const EMPTY_FORM = {
  setup: 'password',
  email: '',
  firstName: '',
  lastName: '',
  phone: '',
  loginId: '',
  role: 'support_agent',
  newRoleName: '',
  passwordMode: 'generate',
  temporaryPassword: '',
};

/** `Ravi Shah` → `ravi.shah`: a suggestion until they type their own. */
const suggestLoginId = (first, last) =>
  [first, last]
    .map((part) =>
      part
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^a-z0-9]+/g, ''),
    )
    .filter(Boolean)
    .join('.')
    .slice(0, 40);
export function SuperAdminOnly({ what }) {
  return (
    <Card>
      <EmptyState
        icon={Lock}
        title="This is for Super Admins"
        description={`Only a Super Admin can ${what}. Ask one if you need a change made.`}
      />
    </Card>
  );
}

/**
 * The Login ID and temporary password, once. Nothing stores the password:
 * close this and the only way to give them one is another reset.
 */
export function CredentialsDialog({ credentials, onClose }) {
  const [copied, setCopied] = useState(false);
  const navigate = useNavigate();
  if (!credentials) return null;
  const signInUrl = `${window.location.origin}/admin/login`;
  const text = `Sign in at ${signInUrl}\nLogin ID: ${credentials.login}\nTemporary password: ${credentials.password}\nYou will be asked to choose your own password.`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={credentials.title}
      description="This password is shown only now. Hand it over privately; they must change it when they first sign in."
      footer={
        <>
          <Button variant="secondary" onClick={copy}>
            {copied ? (
              <Check className="size-4" aria-hidden="true" />
            ) : (
              <Copy className="size-4" aria-hidden="true" />
            )}
            {copied ? 'Copied' : 'Copy sign-in details'}
          </Button>
          {credentials.next ? (
            <Button
              onClick={() => {
                onClose();
                navigate(credentials.next.to);
              }}
            >
              {credentials.next.label}
            </Button>
          ) : (
            <Button onClick={onClose}>Done</Button>
          )}
        </>
      }
    >
      <dl className="space-y-3 text-sm">
        <div>
          <dt className="text-ink-muted">Sign in at</dt>
          <dd className="font-mono text-ink">{signInUrl}</dd>
        </div>
        <div>
          <dt className="text-ink-muted">Login ID</dt>
          <dd className="font-mono text-ink">{credentials.login}</dd>
        </div>
        <div>
          <dt className="text-ink-muted">Temporary password</dt>
          <dd className="select-all rounded-md bg-surface-sunken px-3 py-2 font-mono text-base tracking-wide text-ink">
            {credentials.password}
          </dd>
        </div>
      </dl>
    </Dialog>
  );
}

function InviteDialog({ open, onClose, onCreated }) {
  const can = useCan();
  const invite = useInviteStaff();
  const toast = useToast();
  const choices = useRoleChoices();
  const [form, setForm] = useState(EMPTY_FORM);
  const [loginIdTouched, setLoginIdTouched] = useState(false);
  const withPassword = form.setup === 'password';

  const set = (key) => (event) => {
    const next = { ...form, [key]: event.target.value };
    if ((key === 'firstName' || key === 'lastName') && !loginIdTouched) {
      next.loginId = suggestLoginId(next.firstName, next.lastName);
    }
    if (key === 'loginId') setLoginIdTouched(true);
    setForm(next);
  };

  const close = () => {
    setForm(EMPTY_FORM);
    setLoginIdTouched(false);
    invite.reset?.();
    onClose();
  };

  const submit = async (event) => {
    event.preventDefault();
    try {
      const { role, loginId, setup, phone, newRoleName, passwordMode, temporaryPassword, ...person } = form;
      const created = await invite.mutateAsync({
        ...person,
        setup,
        // Untouched, the server makes a free one from the name (40.8).
        ...(loginId && loginIdTouched ? { loginId } : {}),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        // One role to start with, or a new one by name (40.8); more on their page.
        ...(role === NEW_ROLE ? { newRoleName: newRoleName.trim() } : { roles: [role] }),
        ...(withPassword && passwordMode === 'own' ? { temporaryPassword } : {}),
      });
      if (withPassword) {
        onCreated({
          title: `${form.firstName} ${form.lastName} can sign in now`,
          login: created?.loginId ?? loginId,
          password: created?.temporaryPassword,
          // Phase 40.8: straight on to what they may do.
          next: created?.id
            ? { to: `/admin/staff/${created.id}?edit=permissions`, label: 'Set their permissions' }
            : null,
        });
      } else {
        toast.success(`Invited ${form.firstName} ${form.lastName}`, {
          description: 'They get an email to choose a password. The link lasts seven days.',
        });
      }
      close();
    } catch {
      // Shown in the form below.
    }
  };

  const role = form.role === NEW_ROLE ? null : choices.find(form.role);
  const mayMakeRoles = can('roles:manage');
  const fieldError = (path) =>
    Array.isArray(invite.error?.details)
      ? invite.error.details.find((detail) => detail.path === path)?.message
      : undefined;

  return (
    <Dialog
      open={open}
      onClose={close}
      dismissible={!invite.isPending}
      title="Add a member of staff"
      description={
        withPassword
          ? 'The account is ready at once. You get a temporary password to hand over; they choose their own when they first sign in.'
          : 'They get an email with a link to choose a password, and can sign in once they have.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={invite.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="invite-staff" disabled={invite.isPending}>
            {withPassword ? 'Create account' : 'Send invitation'}
          </Button>
        </>
      }
    >
      <form id="invite-staff" onSubmit={submit} className="space-y-4">
        {invite.isError ? <FormError>{invite.error?.message}</FormError> : null}
        <fieldset>
          <legend className="text-sm font-medium text-ink">How will they sign in?</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {[
              ['password', 'Login ID + temporary password', 'Ready now; you hand over the password.'],
              ['invite', 'Email invitation', 'They set a password from a link.'],
            ].map(([value, label, hint]) => (
              <label
                key={value}
                className={`flex cursor-pointer gap-2 rounded-lg border p-3 text-sm ${
                  form.setup === value ? 'border-brand-500 bg-brand-50' : 'border-line'
                }`}
              >
                <input
                  type="radio"
                  name="setup"
                  value={value}
                  checked={form.setup === value}
                  onChange={set('setup')}
                  className="mt-0.5"
                />
                <span>
                  <span className="block font-medium text-ink">{label}</span>
                  <span className="block text-xs text-ink-muted">{hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name" value={form.firstName} onChange={set('firstName')} required />
          <Field label="Last name" value={form.lastName} onChange={set('lastName')} required />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Work email"
            type="email"
            value={form.email}
            onChange={set('email')}
            required
            error={fieldError('email')}
          />
          <Field
            label="Phone (optional)"
            type="tel"
            value={form.phone}
            onChange={set('phone')}
            placeholder="+91 98765 43210"
            error={fieldError('phone')}
          />
        </div>
        <Field
          label={withPassword ? 'Login ID' : 'Login ID (optional)'}
          value={form.loginId}
          onChange={set('loginId')}
          autoCapitalize="none"
          spellCheck={false}
          hint="Made from their name; change it if you like. They can also sign in with their email."
          error={fieldError('loginId')}
        />
        <Select
          label="Role"
          hint={role ? `${role.description} More roles can be added on their page.` : undefined}
          value={form.role}
          onChange={set('role')}
          options={[
            ...choices.options.map(({ value, label }) => ({ value, label })),
            ...(mayMakeRoles ? [{ value: NEW_ROLE, label: '+ New role (type a name)' }] : []),
          ]}
        />
        {form.role === NEW_ROLE ? (
          <Field
            label="New role name"
            value={form.newRoleName}
            onChange={set('newRoleName')}
            required
            placeholder="e.g. Telecaller"
            hint="The role is made empty. You choose exactly what they may do right after."
            error={fieldError('newRoleName')}
          />
        ) : null}
        {withPassword ? (
          <fieldset>
            <legend className="text-sm font-medium text-ink">Password</legend>
            <div className="mt-2 flex flex-wrap gap-4 text-sm">
              {[
                ['generate', 'Make a strong one for me'],
                ['own', 'I will set it'],
              ].map(([value, label]) => (
                <label key={value} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="passwordMode"
                    value={value}
                    checked={form.passwordMode === value}
                    onChange={set('passwordMode')}
                  />
                  {label}
                </label>
              ))}
            </div>
            {form.passwordMode === 'own' ? (
              <Field
                className="mt-3"
                label="Temporary password"
                type="text"
                value={form.temporaryPassword}
                onChange={set('temporaryPassword')}
                required
                autoComplete="off"
                hint="At least 12 characters. They must change it when they first sign in."
                error={fieldError('temporaryPassword')}
              />
            ) : null}
          </fieldset>
        ) : null}
      </form>
    </Dialog>
  );
}

function passwordState(member) {
  if (member.locked) {
    return `Locked after too many wrong passwords, until ${formatDateTime(member.lockedUntil)}.`;
  }
  if (member.mustChangePassword) {
    return 'Using a temporary password; they must change it at their next sign-in.';
  }
  if (member.passwordChangedAt) return `Last changed ${formatDateTime(member.passwordChangedAt)}.`;
  return 'Set when the account was created.';
}

/** Sign-in and sessions for one member of staff (Phase 40.3). */
export function AccessDialog({ member, onClose, onCredentials }) {
  const can = useCan();
  const toast = useToast();
  const confirm = useConfirm();
  const update = useUpdateStaff();
  const reset = useResetStaffPassword();
  const unlock = useUnlockStaff();
  const resetTwoFactor = useResetStaffTwoFactor();
  const revoke = useRevokeStaffSessions();
  const mayCredentials = can('staff:reset_password');
  const maySessions = can('staff:sessions');
  const sessions = useStaffSessions(maySessions ? member?.id : null);
  const [loginId, setLoginId] = useState(member?.loginId ?? '');
  const [twoFactorReset, setTwoFactorReset] = useState(null);

  if (!member) return null;
  const name = `${member.firstName} ${member.lastName}`;
  const fail = (error) => toast.error(error.message ?? 'That did not work.');

  const saveLoginId = async (event) => {
    event.preventDefault();
    try {
      await update.mutateAsync({ id: member.id, loginId: loginId.trim() || null });
      toast.success(
        loginId.trim()
          ? `${member.firstName} now signs in as ${loginId.trim().toLowerCase()}`
          : 'Login ID removed',
      );
    } catch (error) {
      fail(error);
    }
  };

  const resetPassword = async () => {
    const ok = await confirm({
      title: `Reset ${name}'s password?`,
      description:
        'Their current password stops working and they are signed out everywhere. You get a temporary password to hand over; they choose their own when they next sign in.',
      confirmLabel: 'Reset password',
      destructive: true,
    });
    if (!ok) return;
    try {
      const result = await reset.mutateAsync(member.id);
      onClose();
      onCredentials({
        title: `New temporary password for ${name}`,
        login: member.loginId ?? member.email,
        password: result.temporaryPassword,
      });
    } catch (error) {
      fail(error);
    }
  };

  // Security phase: confirmed with a code emailed to *you*, the acting admin.
  const askTwoFactorCode = async () => {
    try {
      const sent = (await api.post('/auth/2fa/email-code', { purpose: 'staff.mfa_reset' })).data;
      setTwoFactorReset({ code: '', note: `We emailed a code to ${sent.sentTo}.` });
    } catch (error) {
      fail(error);
    }
  };

  const turnOffTwoFactor = async (event) => {
    event.preventDefault();
    try {
      await resetTwoFactor.mutateAsync({ id: member.id, emailCode: twoFactorReset.code });
      toast.success(`Two-step sign-in is off for ${member.firstName}`);
      setTwoFactorReset(null);
      onClose();
    } catch (error) {
      fail(error);
    }
  };

  const unlockAccount = async () => {
    try {
      await unlock.mutateAsync(member.id);
      toast.success(`${member.firstName} can sign in again`);
      onClose();
    } catch (error) {
      fail(error);
    }
  };

  const endSessions = async (sessionId) => {
    if (!sessionId) {
      const ok = await confirm({
        title: `Sign ${name} out everywhere?`,
        description: 'Every device they are signed in on is signed out. Their password still works.',
        confirmLabel: 'Sign out everywhere',
        destructive: true,
      });
      if (!ok) return;
    }
    try {
      await revoke.mutateAsync({ id: member.id, sessionId });
      toast.success(sessionId ? 'Session ended' : `${member.firstName} is signed out everywhere`);
    } catch (error) {
      fail(error);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={`Sign-in and sessions: ${name}`}
      description={member.email}
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <div className="space-y-6">
        {can('staff:update') ? (
          <form onSubmit={saveLoginId} className="flex items-end gap-2">
            <Field
              label="Login ID"
              value={loginId}
              onChange={(event) => setLoginId(event.target.value)}
              autoCapitalize="none"
              spellCheck={false}
              hint="Leave empty to sign in with the email only."
              className="flex-1"
            />
            <Button
              type="submit"
              variant="secondary"
              disabled={update.isPending || loginId.trim().toLowerCase() === (member.loginId ?? '')}
            >
              Save
            </Button>
          </form>
        ) : null}

        {mayCredentials ? (
          <section aria-labelledby="password-heading">
            <h3 id="password-heading" className="text-sm font-semibold text-ink">
              Password
            </h3>
            <p className="mt-1 text-sm text-ink-muted">{passwordState(member)}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {member.locked ? (
                <Button size="sm" variant="secondary" onClick={unlockAccount} disabled={unlock.isPending}>
                  Unlock sign-in
                </Button>
              ) : null}
              {member.twoFactorEnabled && !twoFactorReset ? (
                <Button size="sm" variant="secondary" onClick={askTwoFactorCode}>
                  Turn off two-step sign-in
                </Button>
              ) : null}
              {twoFactorReset ? (
                <form onSubmit={turnOffTwoFactor} className="w-full space-y-2 rounded-lg border border-line p-3">
                  <p className="text-sm text-ink-muted">
                    For a lost or replaced phone. {twoFactorReset.note} Enter it to confirm; {member.firstName} is
                    signed out everywhere.
                  </p>
                  <Field
                    label="Code from your email"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={twoFactorReset.code}
                    onChange={(e) =>
                      setTwoFactorReset({ ...twoFactorReset, code: e.target.value.replace(/\D/g, '').slice(0, 6) })
                    }
                    required
                  />
                  <div className="flex gap-2">
                    <Button
                      type="submit"
                      size="sm"
                      variant="danger"
                      disabled={resetTwoFactor.isPending || twoFactorReset.code.length !== 6}
                    >
                      Turn it off
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setTwoFactorReset(null)}>
                      Cancel
                    </Button>
                  </div>
                </form>
              ) : null}
              {member.status === 'ACTIVE' ? (
                <Button size="sm" variant="secondary" onClick={resetPassword} disabled={reset.isPending}>
                  <KeyRound className="size-4" aria-hidden="true" />
                  Reset password
                </Button>
              ) : null}
            </div>
          </section>
        ) : null}

        {maySessions ? (
          <section aria-labelledby="sessions-heading">
            <div className="flex items-center justify-between gap-2">
              <h3 id="sessions-heading" className="text-sm font-semibold text-ink">
                Signed in on
              </h3>
              {sessions.data?.length ? (
                <Button size="sm" variant="ghost" className="text-danger" onClick={() => endSessions()}>
                  Sign out everywhere
                </Button>
              ) : null}
            </div>
            {sessions.isLoading ? <LoadingState label="Loading sessions…" /> : null}
            {sessions.error ? <ErrorState error={sessions.error} onRetry={sessions.refetch} /> : null}
            {sessions.data?.length === 0 ? (
              <p className="mt-1 text-sm text-ink-muted">Not signed in anywhere.</p>
            ) : null}
            {sessions.data?.length ? (
              <ul className="mt-2 divide-y divide-line rounded-lg border border-line text-sm">
                {sessions.data.map((session) => (
                  <li key={session.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span>
                      <span className="block text-ink">{session.device}</span>
                      <span className="block text-xs text-ink-muted">
                        {session.ipAddress ?? 'Unknown address'} · last active{' '}
                        {formatDateTime(session.lastUsedAt ?? session.createdAt)}
                      </span>
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => endSessions(session.id)}
                      aria-label={`End session on ${session.device}`}
                    >
                      End
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : null}
      </div>
    </Dialog>
  );
}

export function StaffPage() {
  const { user } = useAuth();
  const staff = useStaff();
  const update = useUpdateStaff();
  const resend = useResendStaffInvite();
  const confirm = useConfirm();
  const toast = useToast();
  const can = useCan();
  const [inviting, setInviting] = useState(false);
  const [managing, setManaging] = useState(null);
  const [credentials, setCredentials] = useState(null);
  const mayManageAccess = can('staff:update') || can('staff:reset_password') || can('staff:sessions');

  const act = async (action, done) => {
    try {
      await action();
      toast.success(done);
    } catch (error) {
      toast.error(error.message ?? 'That did not work.', {
        description: error.requestId ? `Reference: ${error.requestId}` : undefined,
      });
    }
  };

  const setStatus = async (member, status) => {
    const disabling = status === 'DISABLED';
    const ok = await confirm({
      title: disabling
        ? `Disable ${member.firstName} ${member.lastName}?`
        : `Re-enable ${member.firstName} ${member.lastName}?`,
      description: disabling
        ? 'They are signed out everywhere at once and cannot sign in or reset their password. Their name stays on what they worked on. You can re-enable them later.'
        : 'They can sign in again with their existing password.',
      confirmLabel: disabling ? 'Disable' : 'Re-enable',
      destructive: disabling,
    });
    if (ok) {
      act(
        () => update.mutateAsync({ id: member.id, status }),
        disabling ? `Disabled ${member.firstName}` : `Re-enabled ${member.firstName}`,
      );
    }
  };

  const forbidden = isForbidden(staff.error);

  return (
    <div className="mx-auto max-w-6xl p-6">
      <PageHeader
        title="Staff"
        description={
          <>
            Who works in this console and which role each of them holds. Changes take effect immediately.
            {can('roles:read') ? (
              <>
                {' '}
                <Link to="/admin/roles" className="text-link hover:underline">
                  See what each role can do
                </Link>
                .
              </>
            ) : null}
          </>
        }
        actions={
          forbidden || !can('staff:create') ? null : (
            <Button size="sm" onClick={() => setInviting(true)}>
              <UserPlus className="size-4" aria-hidden="true" />
              Add staff
            </Button>
          )
        }
      />

      {forbidden ? (
        <SuperAdminOnly what="manage staff and roles" />
      ) : (
        <Card>
          <DataTable
            caption="Staff"
            loading={staff.isLoading}
            error={staff.error}
            onRetry={staff.refetch}
            rows={staff.data}
            rowKey={(member) => member.id}
            initialSort={{ key: 'name', direction: 'asc' }}
            empty={{ title: 'No staff yet', description: 'Invite the first member of staff.' }}
            columns={[
              {
                key: 'name',
                header: 'Name',
                sortValue: (member) => `${member.firstName} ${member.lastName}`.toLowerCase(),
                render: (member) => (
                  <div>
                    <p className="font-medium text-ink">
                      <Link to={`/admin/staff/${member.id}`} className="text-link hover:underline">
                        {member.firstName} {member.lastName}
                      </Link>
                      {member.id === user?.id ? (
                        <span className="ml-1.5 text-xs text-ink-subtle">(you)</span>
                      ) : null}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {member.email}
                      {member.loginId ? <span className="ml-1.5 font-mono">· {member.loginId}</span> : null}
                      {member.phone ? <span className="ml-1.5">· {member.phone}</span> : null}
                    </p>
                  </div>
                ),
              },
              {
                key: 'role',
                header: 'Roles',
                sortValue: (member) => rolesLabel(member),
                render: (member) => (
                  <span className="flex flex-wrap gap-1">
                    {(member.roles ?? [{ id: member.role, name: roleLabel(member.role), system: true }]).map(
                      (role) => (
                        <Badge key={role.id} tone={role.system ? 'neutral' : 'brand'}>
                          {role.name}
                        </Badge>
                      ),
                    )}
                    {/* Phase 40.7: permissions changed for this person alone. */}
                    {member.exceptions ? (
                      <Badge tone="warning">
                        {member.exceptions} change{member.exceptions === 1 ? '' : 's'} for them
                      </Badge>
                    ) : null}
                  </span>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                sortValue: (member) => member.status,
                render: (member) => (
                  <span className="flex flex-wrap gap-1">
                    <Badge tone={STATUS_TONE[member.status] ?? 'neutral'}>
                      {member.status.toLowerCase()}
                    </Badge>
                    {member.locked ? <Badge tone="danger">locked</Badge> : null}
                    {member.mustChangePassword && member.status === 'ACTIVE' ? (
                      <Badge tone="warning">temporary password</Badge>
                    ) : null}
                    {member.twoFactorEnabled ? <Badge tone="success">2-step</Badge> : null}
                  </span>
                ),
              },
              {
                key: 'lastLoginAt',
                header: 'Last signed in',
                sortValue: (member) => member.lastLoginAt,
                render: (member) => (member.lastLoginAt ? formatDateTime(member.lastLoginAt) : 'Never'),
              },
              {
                key: 'actions',
                header: <span className="sr-only">Actions</span>,
                align: 'right',
                render: (member) => {
                  if (member.id === user?.id) return null;
                  if (member.status === 'INVITED') {
                    if (!can('staff:create')) return null;
                    return (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          act(
                            () => resend.mutateAsync(member.id),
                            `Sent ${member.firstName} a new invitation`,
                          )
                        }
                      >
                        Resend invite
                      </Button>
                    );
                  }
                  const manage = mayManageAccess ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setManaging(member)}
                      aria-label={`Manage sign-in for ${member.firstName} ${member.lastName}`}
                    >
                      Sign-in
                    </Button>
                  ) : null;
                  if (!can('staff:update')) return manage;
                  // Phase 40.8: what this one person may do, straight from the list.
                  const isSuper = (member.roles ?? []).some((role) => role.id === 'super_admin');
                  return (
                    <span className="inline-flex gap-1">
                      {isSuper ? null : (
                        <Button
                          size="sm"
                          variant="ghost"
                          to={`/admin/staff/${member.id}?edit=permissions`}
                          aria-label={`Manage permissions for ${member.firstName} ${member.lastName}`}
                        >
                          Permissions
                        </Button>
                      )}
                      {manage}
                      {member.status === 'DISABLED' ? (
                        <Button size="sm" variant="ghost" onClick={() => setStatus(member, 'ACTIVE')}>
                          Re-enable
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-danger"
                          onClick={() => setStatus(member, 'DISABLED')}
                        >
                          Disable
                        </Button>
                      )}
                    </span>
                  );
                },
              },
            ]}
          />
        </Card>
      )}

      <InviteDialog open={inviting} onClose={() => setInviting(false)} onCreated={setCredentials} />
      {managing ? (
        <AccessDialog
          key={managing.id}
          // The row as it is now, so a reset or unlock shows at once.
          member={staff.data?.find((row) => row.id === managing.id) ?? managing}
          onClose={() => setManaging(null)}
          onCredentials={setCredentials}
        />
      ) : null}
      <CredentialsDialog credentials={credentials} onClose={() => setCredentials(null)} />
    </div>
  );
}
