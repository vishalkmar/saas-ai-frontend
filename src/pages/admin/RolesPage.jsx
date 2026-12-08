import { Copy, Lock, Plus, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card } from '@/components/ui/Card.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { EmptyState } from '@/components/ui/states.jsx';
import { isForbidden } from '@/lib/api/console.js';
import { useCan } from '@/lib/permissions.js';
import { ADMIN_ROLE_KIT } from '@/lib/role-kits.js';

/**
 * Roles & Permissions (Phase 40.2).
 *
 * Every role in the console: the four built-in ones (read-only — clone one to
 * change it) and the custom roles built from the permission catalogue. A role
 * is only ever a list of permissions; who holds it is managed on Staff.
 *
 * Since Phase 40.6 the same list serves a workspace's own roles, through
 * `kit` (lib/role-kits.js).
 */
export function RolesPage({ kit = ADMIN_ROLE_KIT }) {
  const can = useCan();
  const roles = kit.useRoles();
  const catalogue = kit.useCatalogue();
  const mayManage = can(kit.manage);
  const total = catalogue.data?.resources.reduce((sum, resource) => sum + resource.actions.length, 0);

  if (isForbidden(roles.error)) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        <PageHeader title={kit.title} />
        <Card>
          <EmptyState
            icon={Lock}
            title="You cannot view roles"
            description={`You do not have permission to view roles. Ask ${kit.askWho}.`}
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl p-6">
      <PageHeader
        title={kit.title}
        description={kit.description}
        actions={
          mayManage ? (
            <Button size="sm" to={`${kit.base}/new`}>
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
                    <Link to={`${kit.base}/${role.id}`} className="text-link hover:underline">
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
              header: kit.holders,
              align: 'right',
              sortValue: kit.memberCount,
              render: (role) => <span className="tabular-nums">{kit.memberCount(role)}</span>,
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
                    to={`${kit.base}/new?from=${role.id}`}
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
