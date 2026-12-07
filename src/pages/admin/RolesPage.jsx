import { Copy, Lock, Plus, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card } from '@/components/ui/Card.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { EmptyState } from '@/components/ui/states.jsx';
import { isForbidden, useAdminRoles, useRoleCatalogue } from '@/lib/api/console.js';
import { useCan } from '@/lib/permissions.js';

/**
 * Roles & Permissions (Phase 40.2).
 *
 * Every role in the console: the four built-in ones (read-only — clone one to
 * change it) and the custom roles built from the permission catalogue. A role
 * is only ever a list of permissions; who holds it is managed on Staff.
 */
export function RolesPage() {
  const can = useCan();
  const roles = useAdminRoles();
  const catalogue = useRoleCatalogue();
  const mayManage = can('roles:manage');
  const total = catalogue.data?.resources.reduce((sum, resource) => sum + resource.actions.length, 0);

  if (isForbidden(roles.error)) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        <PageHeader title="Roles & Permissions" />
        <Card>
          <EmptyState
            icon={Lock}
            title="You cannot view roles"
            description="Viewing roles needs the “View roles” permission. Ask a Super Admin."
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl p-6">
      <PageHeader
        title="Roles & Permissions"
        description="A role is a set of permissions. Give staff a built-in role, or build your own from exactly the permissions they need."
        actions={
          mayManage ? (
            <Button size="sm" to="/admin/roles/new">
              <Plus className="size-4" aria-hidden="true" />
              Create role
            </Button>
          ) : null
        }
      />

      <Card>
        <DataTable
          caption="Roles"
          loading={roles.isLoading}
          error={roles.error}
          onRetry={roles.refetch}
          rows={roles.data}
          rowKey={(role) => role.id}
          empty={{ title: 'No roles', description: 'Create the first custom role.' }}
          columns={[
            {
              key: 'name',
              header: 'Role',
              sortValue: (role) => role.name.toLowerCase(),
              render: (role) => (
                <div>
                  <p className="flex items-center gap-2 font-medium text-ink">
                    {role.system ? (
                      <ShieldCheck className="size-4 text-ink-subtle" aria-hidden="true" />
                    ) : null}
                    <Link to={`/admin/roles/${role.id}`} className="text-link hover:underline">
                      {role.name}
                    </Link>
                  </p>
                  {role.description ? <p className="text-xs text-ink-muted">{role.description}</p> : null}
                </div>
              ),
            },
            {
              key: 'type',
              header: 'Type',
              sortValue: (role) => (role.system ? 0 : 1),
              render: (role) =>
                role.system ? <Badge tone="neutral">Built-in</Badge> : <Badge tone="brand">Custom</Badge>,
            },
            {
              key: 'permissions',
              header: 'Permissions',
              align: 'right',
              sortValue: (role) => role.permissions.length,
              render: (role) => (
                <span className="tabular-nums">
                  {role.permissions.length}
                  {total ? <span className="text-ink-subtle"> / {total}</span> : null}
                </span>
              ),
            },
            {
              key: 'members',
              header: 'Staff',
              align: 'right',
              sortValue: (role) => role.memberCount,
              render: (role) => <span className="tabular-nums">{role.memberCount}</span>,
            },
            {
              key: 'actions',
              header: <span className="sr-only">Actions</span>,
              align: 'right',
              render: (role) =>
                mayManage ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    to={`/admin/roles/new?from=${role.id}`}
                    aria-label={`Clone ${role.name}`}
                  >
                    <Copy className="size-4" aria-hidden="true" />
                    Clone
                  </Button>
                ) : null,
            },
          ]}
        />
      </Card>
    </div>
  );
}
