import { useState } from 'react';
import { Mail, UserPlus, Users } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { Field } from '@/components/ui/Field.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { STATUS_TONES } from '@/components/ui/status-tones.js';
import { useAuth } from '@/lib/auth-context.jsx';
import {
  useChangeRole,
  useInviteMember,
  useRemoveMember,
  useResendInvite,
  useTeam,
} from '@/lib/api/tenant.js';
import { formatDate, formatEnum } from '@/lib/format.js';

const ROLES = [
  { value: 'OWNER', label: 'Owner', description: 'Everything, including billing and the team' },
  { value: 'EDITOR', label: 'Editor', description: 'Train agents and manage content' },
  { value: 'DEVELOPER', label: 'Developer', description: 'API keys, integrations and webhooks' },
];

/**
 * Team & Roles (module 12.04).
 *
 * The roles are explained on the screen rather than in a help article. A
 * dropdown of three words is one where somebody picks Owner because it sounds
 * senior, and the consequence is a workspace where everybody can change billing.
 */
export function TeamPage() {
  const { user } = useAuth();
  const { data, isPending, error, refetch } = useTeam();
  const [inviting, setInviting] = useState(false);
  const [failure, setFailure] = useState(null);

  const changeRole = useChangeRole();
  const removeMember = useRemoveMember();
  const resendInvite = useResendInvite();

  const mayManage = user?.role === 'OWNER';
  const members = data?.data ?? [];
  const seats = data?.seats ?? {};
  const atLimit = seats.limit != null && seats.used >= seats.limit;

  async function run(action) {
    setFailure(null);
    try {
      await action();
    } catch (err) {
      setFailure(err.message ?? 'That did not work.');
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Team</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {seats.limit == null
              ? `${seats.used ?? 0} in this workspace`
              : `${seats.used} of ${seats.limit} seats used`}
          </p>
        </div>
        {mayManage ? (
          <Button onClick={() => setInviting((v) => !v)} disabled={atLimit && !inviting} size="sm">
            <UserPlus className="size-4" aria-hidden />
            Invite somebody
          </Button>
        ) : null}
      </header>

      {failure ? (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          {failure}
        </p>
      ) : null}

      {atLimit ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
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
                <thead className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-700">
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
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {members.map((member) => {
                    const isSelf = member.id === user?.id;

                    return (
                      <tr key={member.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900 dark:text-white">
                            {member.firstName} {member.lastName}
                            {isSelf ? (
                              <span className="ml-2 text-xs font-normal text-slate-400">you</span>
                            ) : null}
                          </p>
                          <p className="text-xs text-slate-500">{member.email}</p>
                        </td>
                        <td className="px-4 py-3">
                          {mayManage && !isSelf ? (
                            <label>
                              <span className="sr-only">Role for {member.email}</span>
                              <select
                                value={member.role}
                                disabled={changeRole.isPending}
                                onChange={(e) =>
                                  run(() => changeRole.mutateAsync({ id: member.id, role: e.target.value }))
                                }
                                className="rounded-lg border border-slate-200 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
                              >
                                {ROLES.map((r) => (
                                  <option key={r.value} value={r.value}>
                                    {r.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                          ) : (
                            <span className="text-slate-600 dark:text-slate-300">
                              {formatEnum(member.role)}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={STATUS_TONES[member.status] ?? 'neutral'}>
                            {formatEnum(member.status)}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-slate-500">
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
                            {mayManage && !isSelf ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  /*
                                   * A confirm, because removal revokes their
                                   * sessions immediately — the person is signed
                                   * out mid-sentence, and there is no undo.
                                   */
                                  if (
                                    window.confirm(
                                      `Remove ${member.firstName} ${member.lastName}? They will be signed out immediately.`,
                                    )
                                  ) {
                                    run(() => removeMember.mutateAsync(member.id));
                                  }
                                }}
                                disabled={removeMember.isPending}
                                className="text-red-600 hover:bg-red-50 dark:text-red-400"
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
        <CardHeader title="What each role can do" />
        <CardBody className="p-0">
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {ROLES.map((role) => (
              <li key={role.value} className="flex gap-4 px-4 py-3">
                <span className="w-24 shrink-0 font-medium text-slate-900 dark:text-white">{role.label}</span>
                <span className="text-slate-500">{role.description}</span>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
    </div>
  );
}

function InviteForm({ onDone, onFailure }) {
  const invite = useInviteMember();
  const [form, setForm] = useState({
    email: '',
    firstName: '',
    lastName: '',
    role: 'EDITOR',
  });

  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }));

  async function handleSubmit(event) {
    event.preventDefault();
    onFailure(null);
    try {
      await invite.mutateAsync(form);
      onDone();
    } catch (err) {
      onFailure(err.message ?? 'Could not send that invitation.');
    }
  }

  return (
    <Card>
      <CardHeader
        title="Invite somebody"
        description="They get a link to set their own password. Nobody, including us, ever sees it."
      />
      <CardBody>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="First name" value={form.firstName} onChange={set('firstName')} required />
            <Field label="Last name" value={form.lastName} onChange={set('lastName')} required />
            <Field label="Email" type="email" value={form.email} onChange={set('email')} required />
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-200">Role</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {ROLES.map((role) => (
                <label
                  key={role.value}
                  className={`cursor-pointer rounded-lg border p-3 transition ${
                    form.role === role.value
                      ? 'border-indigo-400 bg-indigo-50 dark:border-indigo-500 dark:bg-indigo-950/40'
                      : 'border-slate-200 hover:border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="role"
                    value={role.value}
                    checked={form.role === role.value}
                    onChange={set('role')}
                    className="sr-only"
                  />
                  <span className="block text-sm font-medium text-slate-900 dark:text-white">
                    {role.label}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">{role.description}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex gap-2">
            <Button type="submit" disabled={invite.isPending}>
              {invite.isPending ? 'Sending…' : 'Send invitation'}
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
