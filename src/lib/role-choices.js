import { ROLE_OPTIONS, roleLabel, useAdminRoles } from '@/lib/api/console.js';
import { useCan } from '@/lib/permissions.js';

/**
 * Every role the viewer may see, by the ids the API uses (Phase 40.4):
 * built-in roles by key (`sales`), custom roles by id.
 */
export function useRoleChoices() {
  const can = useCan();
  const roles = useAdminRoles({ enabled: can('roles:read') });
  const custom = (roles.data ?? []).filter((role) => !role.system);
  const options = [
    ...ROLE_OPTIONS.map(({ value, label, description }) => ({
      value: value.toLowerCase(),
      label,
      description,
      system: true,
    })),
    ...custom.map((role) => ({
      value: role.id,
      label: role.name,
      description: role.description || `A custom role with ${role.permissions.length} permissions.`,
      system: false,
    })),
  ];
  return { options, find: (value) => options.find((option) => option.value === value) };
}

/** "Sales + Billing viewer". */
export const rolesLabel = (member) =>
  (member.roles ?? []).map((role) => role.name).join(' + ') || roleLabel(member.role);
