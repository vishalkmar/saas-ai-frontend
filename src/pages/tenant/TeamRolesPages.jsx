import { ArrowLeft, Lock } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';

import { PermissionExceptions } from '@/components/PermissionExceptions.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states.jsx';
import { STATUS_TONES } from '@/components/ui/status-tones.js';
import { isForbidden } from '@/lib/api/console.js';
import { useMemberAccess, useSetMemberPermissions } from '@/lib/api/tenant.js';
import { useAuth } from '@/lib/auth-context.jsx';
import { formatEnum } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';
import { TENANT_ROLE_KIT } from '@/lib/role-kits.js';
import { RoleEditor } from '@/pages/admin/RoleEditor.jsx';
import { RolesPage } from '@/pages/admin/RolesPage.jsx';

/**
 * A workspace's roles and "who can do what" (Phase 40.6).
 *
 * The list and the editor are the console's own (Phase 40.2) fed with the
 * workspace's data: the same permission matrix, the same rule that nobody
 * grants what they do not hold, the same "clone a built-in role" path.
 */

function BackToTeam() {
  return (
    <Link to="/app/team" className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
      <ArrowLeft className="size-4" aria-hidden="true" />
      Team
    </Link>
  );
}

export function TeamRolesPage() {
  return (
    <div>
      <div className="mx-auto max-w-6xl px-6 pt-6">
        <BackToTeam />
      </div>
      <RolesPage kit={TENANT_ROLE_KIT} />
    </div>
  );
}

export function TeamRoleEditor() {
  return <RoleEditor kit={TENANT_ROLE_KIT} />;
}

/** One member: their role, and exactly what it lets them do. */
/**
 * Phase 40.8: what this member can do, and changes for them alone. Not for an
 * Owner (they hold everything) or for yourself; the API refuses both.
 */
function MemberPermissions({ member, name }) {
  const { user } = useAuth();
  const can = useCan();
  const save = useSetMemberPermissions();
  const [params] = useSearchParams();
  const editable = can('team:manage') && member.id !== user?.id && member.role.id !== 'OWNER';
  return (
    <PermissionExceptions
      access={member}
      name={name}
      editable={editable}
      startEditing={params.get('edit') === 'permissions'}
      mayGrant={can}
      save={save}
      saveArgs={(allow, deny) => ({ id: member.id, allow, deny })}
    />
  );
}

export function TeamMemberPage() {
  const { id } = useParams();
  const access = useMemberAccess(id);

  if (access.isLoading) return <LoadingState label="Loading…" />;
  if (isForbidden(access.error)) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <EmptyState icon={Lock} title="You cannot view the team" description="Ask an Owner for access." />
      </div>
    );
  }
  if (access.error) return <ErrorState error={access.error} onRetry={access.refetch} />;

  const member = access.data;
  const first = member.name.split(' ')[0] || member.name;
  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div>
        <BackToTeam />
        <h1 className="mt-3 text-2xl font-semibold text-ink">{member.name}</h1>
        <p className="mt-1 text-sm text-ink-muted">
          {member.email}
          {member.phone ? ` · ${member.phone}` : null}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Badge tone={STATUS_TONES[member.status] ?? 'neutral'}>{formatEnum(member.status)}</Badge>
          <Link to={`/app/team/roles/${member.role.id}`}>
            <Badge tone={member.role.system ? 'neutral' : 'brand'}>{member.role.name}</Badge>
          </Link>
        </div>
      </div>
      <MemberPermissions member={member} name={first} />
    </div>
  );
}
