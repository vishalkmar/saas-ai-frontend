import { ArrowLeft, Check, KeyRound, Minus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states.jsx';
import { isForbidden, useStaffMember, useUpdateStaff } from '@/lib/api/console.js';
import { useAuth } from '@/lib/auth-context.jsx';
import { formatDateTime } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';
import { useRoleChoices } from '@/lib/role-choices.js';

import { AccessDialog, CredentialsDialog } from './StaffPage.jsx';

/**
 * One member of staff (Phase 40.4): the roles they hold — several, adding up —
 * and exactly what that lets them do, permission by permission, with the
 * roles each one comes from. The AWS "user" page, for this console.
 */

const SUPER = 'super_admin';
const LEVEL_LABEL = { read: 'Read', write: 'Write', manage: 'Manage' };

export function StaffDetail() {
  const { id } = useParams();
  const member = useStaffMember(id);

  if (member.isLoading) return <LoadingState label="Loading…" />;
  if (isForbidden(member.error)) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <EmptyState title="You cannot view staff" description="Ask a Super Admin for access." />
      </div>
    );
  }
  if (member.error) return <ErrorState error={member.error} onRetry={member.refetch} />;
  return <Person key={member.data.id} member={member.data} />;
}

function Person({ member }) {
  const { user } = useAuth();
  const can = useCan();
  const [managing, setManaging] = useState(false);
  const [credentials, setCredentials] = useState(null);
  const name = `${member.firstName} ${member.lastName}`;
  const self = member.id === user?.id;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div>
        <Link
          to="/admin/staff"
          className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          All staff
        </Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-ink">{name}</h1>
            <p className="mt-1 text-sm text-ink-muted">
              {member.email}
              {member.loginId ? <span className="ml-1.5 font-mono">· {member.loginId}</span> : null}
              {' · '}
              {member.lastLoginAt
                ? `last signed in ${formatDateTime(member.lastLoginAt)}`
                : 'never signed in'}
            </p>
            <div className="mt-2 flex flex-wrap gap-1">
              <Badge>{member.status.toLowerCase()}</Badge>
              {member.locked ? <Badge tone="danger">locked</Badge> : null}
              {member.twoFactorEnabled ? <Badge tone="success">2-step</Badge> : null}
              {member.mustChangePassword ? <Badge tone="warning">temporary password</Badge> : null}
            </div>
          </div>
          {!self && (can('staff:update') || can('staff:reset_password') || can('staff:sessions')) ? (
            <Button variant="secondary" onClick={() => setManaging(true)}>
              <KeyRound className="size-4" aria-hidden="true" />
              Sign-in and sessions
            </Button>
          ) : null}
        </div>
      </div>

      <RolesCard member={member} editable={!self && member.status !== 'DISABLED' && can('staff:update')} />
      <AccessMatrix access={member.access} name={member.firstName} />

      {managing ? (
        <AccessDialog member={member} onClose={() => setManaging(false)} onCredentials={setCredentials} />
      ) : null}
      <CredentialsDialog credentials={credentials} onClose={() => setCredentials(null)} />
    </div>
  );
}

function RolesCard({ member, editable }) {
  const choices = useRoleChoices();
  const update = useUpdateStaff();
  const confirm = useConfirm();
  const toast = useToast();
  const current = useMemo(() => member.roles.map((role) => role.id), [member.roles]);
  const [selected, setSelected] = useState(current);

  // Roles the viewer cannot list (no roles:read) still show by name.
  const options = [
    ...choices.options,
    ...member.roles
      .filter((role) => !choices.find(role.id))
      .map((role) => ({ value: role.id, label: role.name, description: '', system: role.system })),
  ];
  const changed = selected.length !== current.length || selected.some((id) => !current.includes(id));

  const toggle = (id) => {
    if (id === SUPER) {
      // Super Admin already holds everything; it is never combined.
      setSelected(selected.includes(SUPER) ? [] : [SUPER]);
      return;
    }
    const rest = selected.filter((value) => value !== SUPER);
    setSelected(rest.includes(id) ? rest.filter((value) => value !== id) : [...rest, id]);
  };

  const save = async () => {
    const names = selected.map((id) => options.find((option) => option.value === id)?.label ?? id);
    const ok = await confirm({
      title: `Give ${member.firstName} ${names.join(' + ')}?`,
      description:
        'Their permissions become everything these roles allow, together. They are signed out now and sign in again with the new access.',
      confirmLabel: 'Change roles',
    });
    if (!ok) return;
    try {
      await update.mutateAsync({ id: member.id, roles: selected });
      toast.success(`${member.firstName}'s roles changed`);
    } catch (error) {
      toast.error(error.message ?? 'That did not work.', {
        description: error.details?.beyond
          ? `Beyond your access: ${error.details.beyond.join(', ')}`
          : undefined,
      });
    }
  };

  return (
    <Card>
      <CardHeader
        title="Roles"
        description="Everything the roles allow, added together. Super Admin holds everything and stands alone."
      />
      <CardBody>
        {editable ? (
          <fieldset>
            <legend className="sr-only">Roles held</legend>
            <ul className="grid gap-2 sm:grid-cols-2">
              {options.map((option) => (
                <li key={option.value}>
                  <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-line p-3 text-sm">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={selected.includes(option.value)}
                      onChange={() => toggle(option.value)}
                    />
                    <span>
                      <span className="flex items-center gap-1.5 font-medium text-ink">
                        {option.label}
                        <Badge tone={option.system ? 'neutral' : 'brand'}>
                          {option.system ? 'built-in' : 'custom'}
                        </Badge>
                      </span>
                      {option.description ? (
                        <span className="block text-xs text-ink-muted">{option.description}</span>
                      ) : null}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setSelected(current)} disabled={!changed}>
                Undo
              </Button>
              <Button onClick={save} disabled={!changed || selected.length === 0 || update.isPending}>
                Save roles
              </Button>
            </div>
          </fieldset>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {member.roles.map((role) => (
              <li key={role.id}>
                <Badge tone={role.system ? 'neutral' : 'brand'}>{role.name}</Badge>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

function AccessMatrix({ access, name }) {
  const granted = access.permissions.length;
  const total = access.resources.reduce((sum, resource) => sum + resource.actions.length, 0);
  return (
    <Card>
      <CardHeader
        title={`What ${name} can do`}
        description={`${granted} of ${total} permissions, from ${access.roles.map((role) => role.name).join(' + ')}.`}
      />
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Effective permissions</caption>
          <thead className="border-y border-line bg-surface-sunken text-xs uppercase tracking-wide text-ink-muted">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-medium">
                Screen
              </th>
              <th scope="col" className="px-4 py-2.5 font-medium">
                Permission
              </th>
              <th scope="col" className="px-4 py-2.5 font-medium">
                Granted by
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {access.resources.flatMap((resource) =>
              resource.actions.map((action, index) => {
                const has = action.via.length > 0;
                return (
                  <tr key={action.permission} className={has ? '' : 'text-ink-subtle'}>
                    {index === 0 ? (
                      <th
                        scope="rowgroup"
                        rowSpan={resource.actions.length}
                        className="align-top px-4 py-2 font-medium text-ink"
                      >
                        {resource.label}
                      </th>
                    ) : null}
                    <td className="px-4 py-2">
                      <span className="flex items-center gap-2">
                        {has ? (
                          <Check className="size-4 text-success" aria-label="Allowed" />
                        ) : (
                          <Minus className="size-4" aria-label="Not allowed" />
                        )}
                        {action.label}
                        <span className="text-xs text-ink-subtle">{LEVEL_LABEL[action.level]}</span>
                      </span>
                    </td>
                    <td className="px-4 py-2 text-ink-muted">{has ? action.via.join(', ') : '—'}</td>
                  </tr>
                );
              }),
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
