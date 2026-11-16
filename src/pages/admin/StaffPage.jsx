import { Lock, UserPlus } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card } from '@/components/ui/Card.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { EmptyState } from '@/components/ui/states.jsx';
import {
  isForbidden,
  ROLE_OPTIONS,
  roleLabel,
  useInviteStaff,
  useResendStaffInvite,
  useStaff,
  useUpdateStaff,
} from '@/lib/api/console.js';
import { useAuth } from '@/lib/auth-context.jsx';
import { formatDateTime } from '@/lib/format.js';

/**
 * Staff & Roles (Phase 36). Super Admin only.
 *
 * Who works in the console and what each of them may do. Changing a role or
 * disabling somebody signs them out on the spot, so both ask first and say
 * so. Nobody acts on their own row: the API refuses it, and the screen does
 * not offer it.
 */

const STATUS_TONE = { ACTIVE: 'success', INVITED: 'info', DISABLED: 'neutral', SUSPENDED: 'warning' };
const EMPTY_FORM = { email: '', firstName: '', lastName: '', role: 'SUPPORT_AGENT' };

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

function InviteDialog({ open, onClose }) {
  const invite = useInviteStaff();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  const close = () => {
    setForm(EMPTY_FORM);
    invite.reset?.();
    onClose();
  };

  const submit = async (event) => {
    event.preventDefault();
    try {
      await invite.mutateAsync(form);
      toast.success(`Invited ${form.firstName} ${form.lastName}`, {
        description: 'They get an email to choose a password. The link lasts seven days.',
      });
      close();
    } catch {
      // Shown in the form below.
    }
  };

  const role = ROLE_OPTIONS.find((option) => option.value === form.role);

  return (
    <Dialog
      open={open}
      onClose={close}
      dismissible={!invite.isPending}
      title="Invite a member of staff"
      description="They get an email with a link to choose a password, and can sign in once they have."
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={invite.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="invite-staff" disabled={invite.isPending}>
            Send invitation
          </Button>
        </>
      }
    >
      <form id="invite-staff" onSubmit={submit} className="space-y-4">
        {invite.isError ? <FormError>{invite.error?.message}</FormError> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name" value={form.firstName} onChange={set('firstName')} required />
          <Field label="Last name" value={form.lastName} onChange={set('lastName')} required />
        </div>
        <Field label="Work email" type="email" value={form.email} onChange={set('email')} required />
        <Select
          label="Role"
          hint={role?.description}
          value={form.role}
          onChange={set('role')}
          options={ROLE_OPTIONS.map(({ value, label }) => ({ value, label }))}
        />
      </form>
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
  const [inviting, setInviting] = useState(false);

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

  const changeRole = async (member, role) => {
    if (role === member.role) return;
    const ok = await confirm({
      title: `Make ${member.firstName} ${roleLabel(role).toLowerCase()}?`,
      description: `${ROLE_OPTIONS.find((o) => o.value === role)?.description} They are signed out now and sign in again with the new role.`,
      confirmLabel: 'Change role',
    });
    if (ok)
      act(
        () => update.mutateAsync({ id: member.id, role }),
        `${member.firstName} is now ${roleLabel(role).toLowerCase()}`,
      );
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
    if (ok)
      act(
        () => update.mutateAsync({ id: member.id, status }),
        disabling ? `Disabled ${member.firstName}` : `Re-enabled ${member.firstName}`,
      );
  };

  const forbidden = isForbidden(staff.error);

  return (
    <div className="mx-auto max-w-6xl p-6">
      <PageHeader
        title="Staff & Roles"
        description="Who works in this console and what each of them may do. Changes take effect immediately."
        actions={
          forbidden ? null : (
            <Button size="sm" onClick={() => setInviting(true)}>
              <UserPlus className="size-4" aria-hidden="true" />
              Invite staff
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
                      {member.firstName} {member.lastName}
                      {member.id === user?.id ? (
                        <span className="ml-1.5 text-xs text-ink-subtle">(you)</span>
                      ) : null}
                    </p>
                    <p className="text-xs text-ink-muted">{member.email}</p>
                  </div>
                ),
              },
              {
                key: 'role',
                header: 'Role',
                sortValue: (member) => member.role,
                render: (member) =>
                  member.id === user?.id || member.status === 'DISABLED' ? (
                    roleLabel(member.role)
                  ) : (
                    <Select
                      label={`Role for ${member.firstName} ${member.lastName}`}
                      hideLabel
                      value={member.role}
                      onChange={(event) => changeRole(member, event.target.value)}
                      options={ROLE_OPTIONS.map(({ value, label }) => ({ value, label }))}
                      className="w-44"
                    />
                  ),
              },
              {
                key: 'status',
                header: 'Status',
                sortValue: (member) => member.status,
                render: (member) => (
                  <Badge tone={STATUS_TONE[member.status] ?? 'neutral'}>{member.status.toLowerCase()}</Badge>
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
                  return member.status === 'DISABLED' ? (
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
                  );
                },
              },
            ]}
          />
        </Card>
      )}

      <InviteDialog open={inviting} onClose={() => setInviting(false)} />
    </div>
  );
}
