import { useState } from 'react';
import { Mail, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { Field } from '@/components/ui/Field.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { STATUS_TONES } from '@/components/ui/status-tones.js';
import { useAuth } from '@/lib/auth-context.jsx';
import {
  useChangeRole,
  useInviteMember,
  useRemoveMember,
  useResendInvite,
  useTeam,
  useTenantRoles,
} from '@/lib/api/tenant.js';
import { formatDate, formatEnum } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

const BUILT_IN = [
  { value: 'OWNER', label: 'Owner', description: 'Everything, including billing and the team', system: true },
  { value: 'EDITOR', label: 'Editor', description: 'Train agents and manage content', system: true },
  {
    value: 'DEVELOPER',
    label: 'Developer',
    description: 'API keys, integrations and webhooks',
    system: true,
  },
];

/**
 * The roles a person can be given: the built-in three and, since Phase 40.6,
 * the workspace's own. A role that holds something the viewer does not is
 * offered but disabled — the server would refuse it anyway.
 */
function useRoleOptions() {
  const can = useCan();
  const roles = useTenantRoles();
  const options = roles.data
    ? roles.data.map((role) => ({
        value: role.id,
        label: role.name,
        description: role.description ?? '',
        system: role.system,
        permissions: role.permissions,
        members: role.members?.length ?? 0,
      }))
    : BUILT_IN;
  return options.map((option) => ({
    ...option,
    grantable: !option.permissions || option.permissions.every((permission) => can(permission)),
  }));
}

/**
 * Team & Roles (module 12.04; custom roles Phase 40.6).
 *
 * The roles are explained on the screen rather than in a help article. A
 * dropdown of three words is one where somebody picks Owner because it sounds
 * senior, and the consequence is a workspace where everybody can change billing.
 */
export function TeamPage() {
  const { user } = useAuth();
  const can = useCan();
  const { data, isPending, error, refetch } = useTeam();
  const [inviting, setInviting] = useState(false);
  const [failure, setFailure] = useState(null);

  const changeRole = useChangeRole();
  const removeMember = useRemoveMember();
  const resendInvite = useResendInvite();
  const roleOptions = useRoleOptions();

  const mayManage = can('team:manage');
  const members = data?.data ?? [];
  const seats = data?.seats ?? {};
  const atLimit = seats.limit != null && seats.used >= seats.limit;

  const confirm = useConfirm();
  const toast = useToast();

  async function run(action, done) {
    setFailure(null);
    try {
      await action();
      if (done) toast.success(done);
    } catch (err) {
      setFailure(err.message ?? 'That did not work.');
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
      <PageHeader
        className="mb-0"
        title="Team"
        description="Who can use this workspace, and what each person may change."
        meta={
          <Badge tone="neutral">
            {seats.limit == null ? `${seats.used ?? 0} members` : `${seats.used} of ${seats.limit} seats`}
          </Badge>
        }
        actions={
          mayManage ? (
            <Button onClick={() => setInviting((v) => !v)} disabled={atLimit && !inviting} size="sm">
              <UserPlus className="size-4" aria-hidden />
              Add member
            </Button>
          ) : null
        }
      />

      {failure ? (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger-soft p-3 text-sm text-danger">
          {failure}
        </p>
      ) : null}

      {atLimit ? (
        <p className="rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-ink">
          Your plan includes {seats.limit} {seats.limit === 1 ? 'seat' : 'seats'} and they are all used.
          Remove somebody, or upgrade to add more.
        </p>
      ) : null}

      {inviting && mayManage ? <InviteForm onDone={() => setInviting(false)} onFailure={setFailure} /> : null}

      <Card>
        <CardHeader title="Members" description={`${members.length} in this workspace`} />
        <CardBody className="p-0">
          {isPending ? (
            <SkeletonRows rows={4} className="p-4" />
          ) : error ? (
            <ErrorState error={error} onRetry={refetch} />
          ) : members.length === 0 ? (
            <EmptyState icon={Users} title="Nobody here yet" description="Invite your first teammate." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">People in this workspace</caption>
                <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Person
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Role
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Last seen
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {members.map((member) => {
                    const isSelf = member.id === user?.id;

                    return (
                      <tr key={member.id} className="hover:bg-surface-sunken">
                        <td className="px-4 py-3">
                          <p className="font-medium text-ink">
                            <Link to={`/app/team/${member.id}`} className="hover:underline">
                              {member.firstName} {member.lastName}
                            </Link>
                            {isSelf ? (
                              <span className="ml-2 text-xs font-normal text-ink-subtle">you</span>
                            ) : null}
                          </p>
                          <p className="text-xs text-ink-muted">
                            {member.email}
                            {member.phone ? <span className="ml-1.5">· {member.phone}</span> : null}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          {mayManage && !isSelf ? (
                            <label>
                              <span className="sr-only">Role for {member.email}</span>
                              <select
                                value={member.roleId ?? member.role}
                                disabled={changeRole.isPending}
                                onChange={(e) =>
                                  run(() => changeRole.mutateAsync({ id: member.id, role: e.target.value }))
                                }
                                className="rounded-lg border border-line px-2 py-1 text-sm"
                              >
                                {roleOptions.map((r) => (
                                  <option
                                    key={r.value}
                                    value={r.value}
                                    disabled={!r.grantable && r.value !== (member.roleId ?? member.role)}
                                  >
                                    {r.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                          ) : (
                            <span className="text-ink-muted">{member.roleName ?? formatEnum(member.role)}</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={STATUS_TONES[member.status] ?? 'neutral'}>
                            {formatEnum(member.status)}
                          </Badge>
                          {member.exceptions ? (
                            <Badge tone="warning" className="ml-1">
                              {member.exceptions} change{member.exceptions === 1 ? '' : 's'}
                            </Badge>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-ink-muted">
                          {member.lastLoginAt ? formatDate(member.lastLoginAt) : 'Never'}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-2">
                            {mayManage && member.status === 'INVITED' ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => run(() => resendInvite.mutateAsync(member.id))}
                                disabled={resendInvite.isPending}
                              >
                                <Mail className="size-3.5" aria-hidden />
                                Resend
                              </Button>
                            ) : null}
                            {/* Phase 40.8: what this one person may do. An Owner holds everything. */}
                            {mayManage && !isSelf && (member.customRole || member.role !== 'OWNER') ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                to={`/app/team/${member.id}?edit=permissions`}
                                aria-label={`Manage permissions for ${member.firstName} ${member.lastName}`}
                              >
                                Permissions
                              </Button>
                            ) : null}
                            {mayManage && !isSelf ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={async () => {
                                  /*
                                   * A confirm, because removal revokes their
                                   * sessions immediately — the person is signed
                                   * out mid-sentence, and there is no undo.
                                   */
                                  const name = `${member.firstName} ${member.lastName}`;
                                  const ok = await confirm({
                                    title: `Remove ${name}?`,
                                    description:
                                      'They are signed out immediately and lose access to this workspace. You can invite them again later.',
                                    confirmLabel: 'Remove',
                                    destructive: true,
                                  });
                                  if (ok) run(() => removeMember.mutateAsync(member.id), `Removed ${name}`);
                                }}
                                disabled={removeMember.isPending}
                                className="text-danger hover:bg-danger-soft"
                              >
                                Remove
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="What each role can do"
          description="Click a person to see exactly what they can do."
          action={
            <Button size="sm" variant="secondary" to="/app/team/roles">
              <ShieldCheck className="size-4" aria-hidden />
              {mayManage ? 'Manage roles' : 'View roles'}
            </Button>
          }
        />
        <CardBody className="p-0">
          <ul className="divide-y divide-line text-sm">
            {roleOptions.map((role) => (
              <li key={role.value} className="flex gap-4 px-4 py-3">
                <span className="w-32 shrink-0 font-medium text-ink">
                  <Link to={`/app/team/roles/${role.value}`} className="hover:underline">
                    {role.label}
                  </Link>
                </span>
                <span className="flex-1 text-ink-muted">{role.description}</span>
                {role.system ? null : <Badge tone="brand">custom</Badge>}
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
    </div>
  );
}

const NEW_ROLE = '__new__';

/**
 * Add somebody (Phase 40.8): who they are, their role — one of the list, or a
 * new one typed by name — and how they sign in. With a password set now, the
 * account is ready at once and the password is shown here, once.
 */
function InviteForm({ onDone, onFailure }) {
  const invite = useInviteMember();
  const roleOptions = useRoleOptions();
  const [form, setForm] = useState({
    email: '',
    firstName: '',
    lastName: '',
    phone: '',
    role: 'EDITOR',
    newRoleName: '',
    setup: 'password',
    passwordMode: 'generate',
    temporaryPassword: '',
  });
  const [created, setCreated] = useState(null);

  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }));
  const withPassword = form.setup === 'password';
  const chosen = roleOptions.find((role) => role.value === form.role);
  let submitLabel = withPassword ? 'Create account' : 'Send invitation';
  if (invite.isPending) submitLabel = 'Adding…';

  async function handleSubmit(event) {
    event.preventDefault();
    onFailure(null);
    const { phone, role, newRoleName, passwordMode, temporaryPassword, ...person } = form;
    try {
      const reply = await invite.mutateAsync({
        ...person,
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        ...(role === NEW_ROLE ? { newRoleName: newRoleName.trim() } : { role }),
        ...(withPassword && passwordMode === 'own' ? { temporaryPassword } : {}),
      });
      if (withPassword) setCreated(reply?.data ?? null);
      else onDone();
    } catch (err) {
      onFailure(err.message ?? 'Could not add them.');
    }
  }

  if (created) return <Created member={created} onDone={onDone} />;

  return (
    <Card>
      <CardHeader
        title="Add somebody"
        description={
          withPassword
            ? 'Their account is ready at once. You get a temporary password to hand over; they choose their own when they first sign in.'
            : 'They get a link to set their own password. Nobody, including us, ever sees it.'
        }
      />
      <CardBody>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name" value={form.firstName} onChange={set('firstName')} required />
            <Field label="Last name" value={form.lastName} onChange={set('lastName')} required />
            <Field label="Email" type="email" value={form.email} onChange={set('email')} required />
            <Field
              label="Phone (optional)"
              type="tel"
              value={form.phone}
              onChange={set('phone')}
              placeholder="+91 98765 43210"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Role"
              value={form.role}
              onChange={set('role')}
              hint={chosen?.description}
              options={[
                ...roleOptions.map((role) => ({
                  value: role.value,
                  label: role.grantable ? role.label : `${role.label} (more than you can give)`,
                  disabled: !role.grantable,
                })),
                { value: NEW_ROLE, label: '+ New role (type a name)' },
              ]}
            />
            {form.role === NEW_ROLE ? (
              <Field
                label="New role name"
                value={form.newRoleName}
                onChange={set('newRoleName')}
                required
                placeholder="e.g. Chat agent"
                hint="The role is made empty. You choose exactly what they may do right after."
              />
            ) : null}
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-ink">How will they sign in?</legend>
            <div className="flex flex-wrap gap-4 text-sm">
              {[
                ['password', 'Set a password now'],
                ['invite', 'Email them an invitation'],
              ].map(([value, label]) => (
                <label key={value} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="setup"
                    value={value}
                    checked={form.setup === value}
                    onChange={set('setup')}
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          {withPassword ? (
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-ink">Password</legend>
              <div className="flex flex-wrap gap-4 text-sm">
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
                  value={form.temporaryPassword}
                  onChange={set('temporaryPassword')}
                  required
                  autoComplete="off"
                  hint="At least 12 characters. They must change it when they first sign in."
                />
              ) : null}
            </fieldset>
          ) : null}

          <div className="flex gap-2">
            <Button type="submit" disabled={invite.isPending}>
              {submitLabel}
            </Button>
            <Button type="button" variant="secondary" onClick={onDone}>
              Cancel
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}

/** The new account's sign-in details, once. Nothing stores the password. */
function Created({ member, onDone }) {
  const [copied, setCopied] = useState(false);
  const signInUrl = `${window.location.origin}/login`;
  const text = `Sign in at ${signInUrl}\nEmail: ${member.email}\nTemporary password: ${member.temporaryPassword}\nYou will be asked to choose your own password.`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <Card>
      <CardHeader
        title={`${member.firstName} ${member.lastName} can sign in now`}
        description="This password is shown only now. Hand it over privately; they must change it when they first sign in."
      />
      <CardBody className="space-y-4">
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-ink-muted">Sign in at</dt>
            <dd className="font-mono text-ink">{signInUrl}</dd>
          </div>
          <div>
            <dt className="text-ink-muted">Email</dt>
            <dd className="font-mono text-ink">{member.email}</dd>
          </div>
          <div>
            <dt className="text-ink-muted">Temporary password</dt>
            <dd className="select-all rounded-md bg-surface-sunken px-3 py-2 font-mono tracking-wide text-ink">
              {member.temporaryPassword}
            </dd>
          </div>
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={copy}>
            {copied ? 'Copied' : 'Copy sign-in details'}
          </Button>
          <Button to={`/app/team/${member.id}?edit=permissions`}>Set their permissions</Button>
          <Button variant="ghost" onClick={onDone}>
            Done
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
