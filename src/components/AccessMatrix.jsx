import { Check, Minus } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Card, CardHeader } from '@/components/ui/Card.jsx';

const LEVEL_LABEL = { read: 'Read', write: 'Write', manage: 'Manage' };

/** Allowed, given the roles and a set of exceptions (Phase 40.7). A denial wins. */
function isGranted(action, { allow, deny }) {
  if (deny.has(action.permission)) return false;
  return allow.has(action.permission) || action.via.length > 0;
}

/**
 * "What can this person do, and why" (Phase 40.4, 40.6): the whole permission
 * catalogue by screen, each action marked allowed or not, with the roles that
 * grant it. Used for staff in the console and for members of a workspace.
 *
 * Phase 40.7: a member of staff may have exceptions to their roles: a
 * permission added for them alone, or one taken from them although a role
 * grants it. With `draft` and `onToggle` the matrix edits those exceptions:
 * each row is a checkbox, and a change is recorded as the exception it needs.
 *
 * @param {{
 *   access: { roles?: Array<{ name: string }>, role?: { name: string },
 *     permissions: Array<unknown>, resources: Array<{ key: string, label: string,
 *     actions: Array<{ permission: string, label: string, level: string, via: string[],
 *       granted?: boolean, override?: 'ALLOW'|'DENY'|null }> }> },
 *   name: string,
 *   draft?: { allow: Set<string>, deny: Set<string> },
 *   onToggle?: (action: object, checked: boolean) => void,
 *   mayGrant?: (permission: string) => boolean,
 *   actions?: import('react').ReactNode,
 * }} props
 */
export function AccessMatrix({
  access,
  name,
  draft = null,
  onToggle,
  mayGrant = () => true,
  actions = null,
}) {
  const editing = Boolean(draft && onToggle);
  const roles = access.roles ?? (access.role ? [access.role] : []);
  const all = access.resources.flatMap((resource) => resource.actions);
  const total = all.length;
  const stateOf = (action) => {
    if (editing) {
      return {
        has: isGranted(action, draft),
        override:
          (draft.deny.has(action.permission) && 'DENY') ||
          (draft.allow.has(action.permission) && 'ALLOW') ||
          null,
      };
    }
    return { has: action.granted ?? action.via.length > 0, override: action.override ?? null };
  };
  const granted = editing ? all.filter((action) => stateOf(action).has).length : access.permissions.length;
  const exceptions = all.filter((action) => stateOf(action).override).length;
  const from = roles.map((role) => role.name).join(' + ');

  return (
    <Card>
      <CardHeader
        title={editing ? `Permissions for ${name}` : `What ${name} can do`}
        description={`${granted} of ${total} permissions, from ${from}${
          exceptions ? `, with ${exceptions} change${exceptions === 1 ? '' : 's'} for ${name} alone.` : '.'
        }`}
        action={actions}
      />
      {editing ? (
        <p className="px-5 py-3 text-sm text-ink-muted">
          Tick or untick a permission to change it for {name} only. {from} itself stays as it is, and so does
          everybody else who holds it.
        </p>
      ) : null}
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
                const { has, override } = stateOf(action);
                const fromRole = action.via.length > 0;
                // Adding a permission needs the viewer to hold it; taking one away does not.
                const locked = editing && !has && !mayGrant(action.permission);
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
                      {editing ? (
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={has}
                            disabled={locked}
                            onChange={(event) => onToggle(action, event.target.checked)}
                            className="size-4 rounded border-line-strong accent-brand-600"
                          />
                          {action.label}
                          <span className="text-xs text-ink-subtle">{LEVEL_LABEL[action.level]}</span>
                        </label>
                      ) : (
                        <span className="flex items-center gap-2">
                          {has ? (
                            <Check className="size-4 text-success" aria-label="Allowed" />
                          ) : (
                            <Minus className="size-4" aria-label="Not allowed" />
                          )}
                          {action.label}
                          <span className="text-xs text-ink-subtle">{LEVEL_LABEL[action.level]}</span>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-ink-muted">
                      <span className="flex flex-wrap items-center gap-1.5">
                        {fromRole ? (
                          <span className={override === 'DENY' ? 'line-through' : ''}>
                            {action.via.join(', ')}
                          </span>
                        ) : null}
                        {override === 'ALLOW' ? <Badge tone="success">Added for {name}</Badge> : null}
                        {override === 'DENY' ? <Badge tone="danger">Taken from {name}</Badge> : null}
                        {!fromRole && !override ? '—' : null}
                        {locked ? <span className="text-xs">You do not hold this</span> : null}
                      </span>
                    </td>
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
