import { Check, Minus } from 'lucide-react';

import { Card, CardHeader } from '@/components/ui/Card.jsx';

const LEVEL_LABEL = { read: 'Read', write: 'Write', manage: 'Manage' };

/**
 * "What can this person do, and why" (Phase 40.4, 40.6): the whole permission
 * catalogue by screen, each action marked allowed or not, with the roles that
 * grant it. Used for staff in the console and for members of a workspace.
 *
 * @param {{ access: { roles?: Array<{ name: string }>, role?: { name: string },
 *   permissions: Array<unknown>, resources: Array<{ key: string, label: string,
 *   actions: Array<{ permission: string, label: string, level: string, via: string[] }> }> },
 *   name: string }} props
 */
export function AccessMatrix({ access, name }) {
  const granted = access.permissions.length;
  const roles = access.roles ?? (access.role ? [access.role] : []);
  const total = access.resources.reduce((sum, resource) => sum + resource.actions.length, 0);
  return (
    <Card>
      <CardHeader
        title={`What ${name} can do`}
        description={`${granted} of ${total} permissions, from ${roles.map((role) => role.name).join(' + ')}.`}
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
