import {
  useAdminRole,
  useAdminRoles,
  useCreateRole,
  useDeleteRole,
  useRoleCatalogue,
  useUpdateRole,
} from '@/lib/api/console.js';
import {
  useCreateTenantRole,
  useDeleteTenantRole,
  useTenantCatalogue,
  useTenantRole,
  useTenantRoles,
  useUpdateTenantRole,
} from '@/lib/api/tenant.js';

/**
 * What the roles list and editor need to know about the side they serve
 * (Phase 40.6): the admin console's roles (40.2) or a workspace's own. The
 * screens are the same; the data, the paths and the words differ.
 *
 * Each kit's hooks are fixed for its screens, so calling them through the kit
 * keeps the rules of hooks.
 */

export const ADMIN_ROLE_KIT = {
  useRoles: useAdminRoles,
  useRole: useAdminRole,
  useCatalogue: useRoleCatalogue,
  useCreate: useCreateRole,
  useUpdate: useUpdateRole,
  useDelete: useDeleteRole,
  base: '/admin/roles',
  manage: 'roles:manage',
  title: 'Roles & Permissions',
  description:
    'A role is a set of permissions. Give staff a built-in role, or build your own from exactly the permissions they need.',
  askWho: 'a Super Admin',
  holders: 'Staff',
  holdersHint: "Change a person's role on the Staff page.",
  memberCount: (role) => role.memberCount ?? 0,
};

export const TENANT_ROLE_KIT = {
  useRoles: useTenantRoles,
  useRole: useTenantRole,
  useCatalogue: useTenantCatalogue,
  useCreate: useCreateTenantRole,
  useUpdate: useUpdateTenantRole,
  useDelete: useDeleteTenantRole,
  base: '/app/team/roles',
  manage: 'team:manage',
  title: 'Roles',
  description:
    'A role is a set of permissions. Use Owner, Editor or Developer, or build a role with exactly what someone needs.',
  askWho: 'an Owner',
  holders: 'People',
  holdersHint: "Change a person's role on the Team page.",
  memberCount: (role) => role.members?.length ?? 0,
  back: { to: '/app/team', label: 'Team' },
};
