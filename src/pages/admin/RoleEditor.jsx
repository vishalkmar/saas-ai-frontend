import { ArrowLeft, Copy, Lock, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states.jsx';
import { isForbidden } from '@/lib/api/console.js';
import { useCan } from '@/lib/permissions.js';
import { ADMIN_ROLE_KIT } from '@/lib/role-kits.js';

/**
 * One role: create, view, edit, clone, delete (Phase 40.2).
 *
 * The permission matrix lists every screen of the console as a row, with its
 * actions split into three columns by what they risk — Read (looks), Write
 * (changes something), Manage (money, access, closing customers). "Manage" is
 * kept apart on purpose, so nobody hands out a refund by ticking "all".
 *
 * Built-in roles open read-only; "Clone" starts a custom role from them.
 * Permissions the signed-in person does not hold are greyed out: the server
 * refuses to let anyone grant what they lack, and the screen says so first.
 *
 * Since Phase 40.6 the same editor serves a workspace's own roles: `kit`
 * (lib/role-kits.js) supplies the data, paths and words for either side.
 */

const LEVELS = [
  { key: 'read', label: 'Read', hint: 'Look, never change' },
  { key: 'write', label: 'Write', hint: 'Create and edit' },
  { key: 'manage', label: 'Manage', hint: 'Money, access, deleting' },
];

export function RoleEditor({ kit = ADMIN_ROLE_KIT }) {
  const { id } = useParams();
  const [params] = useSearchParams();
  const creating = !id;
  const from = creating ? params.get('from') : null;

  const catalogue = kit.useCatalogue();
  const existing = kit.useRole(id ?? from);

  if (catalogue.isPending || ((id || from) && existing.isPending)) {
    return <LoadingState label="Loading role…" />;
  }
  if (isForbidden(catalogue.error) || isForbidden(existing.error)) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        <EmptyState icon={Lock} title="You cannot view roles" description={`Ask ${kit.askWho} for access.`} />
      </div>
    );
  }
  if (catalogue.error || existing.error) {
    return (
      <ErrorState
        error={catalogue.error ?? existing.error}
        onRetry={() => (catalogue.error ? catalogue.refetch() : existing.refetch())}
      />
    );
  }

  const source = existing.data ?? null;
  return (
    <RoleForm
      key={id ?? `new-${from ?? ''}`}
      kit={kit}
      resources={catalogue.data.resources}
      role={creating ? null : source}
      template={creating ? source : null}
    />
  );
}

function RoleForm({ kit, resources, role, template }) {
  const can = useCan();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const create = kit.useCreate();
  const update = kit.useUpdate();
  const remove = kit.useDelete();

  const readOnly = Boolean(role?.system) || !can(kit.manage);
  const initial = role ?? template;
  const [name, setName] = useState(() => {
    if (role) return role.name;
    return template ? `${template.name} (copy)` : '';
  });
  const [description, setDescription] = useState(initial?.description ?? '');
  const [selected, setSelected] = useState(() => new Set(initial?.permissions ?? []));
  const original = useMemo(() => new Set(role?.permissions ?? []), [role]);

  // A stale success message must not survive editing.
  useEffect(() => {
    create.reset?.();
    update.reset?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, description, selected]);

  const all = resources.flatMap((resource) => resource.actions);
  // You may always remove a permission; you may only add one you hold.
  const mayToggle = (permission) => !readOnly && (selected.has(permission) ? true : can(permission));

  const toggle = (permission) => {
    if (!mayToggle(permission)) return;
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(permission)) next.delete(permission);
      else next.add(permission);
      return next;
    });
  };

  const setMany = (permissions, on) =>
    setSelected((previous) => {
      const next = new Set(previous);
      for (const permission of permissions) {
        if (on && can(permission)) next.add(permission);
        if (!on) next.delete(permission);
      }
      return next;
    });

  const columnOf = (level) =>
    all.filter((action) => action.level === level).map((action) => action.permission);

  const save = async (event) => {
    event.preventDefault();
    const body = { name: name.trim(), description: description.trim(), permissions: [...selected].sort() };
    try {
      if (role) {
        await update.mutateAsync({ id: role.id, ...body });
        toast.success('Role saved', {
          description: 'Everyone holding it has the new permissions from their next click.',
        });
      } else {
        const created = await create.mutateAsync(body);
        toast.success(`Created ${created.name}`);
        navigate(`${kit.base}/${created.id}`, { replace: true });
      }
    } catch {
      // Shown above the form.
    }
  };

  const destroy = async () => {
    const ok = await confirm({
      title: `Delete ${role.name}?`,
      description: 'This cannot be undone. A role cannot be deleted while anybody holds it.',
      confirmLabel: 'Delete role',
      destructive: true,
    });
    if (!ok) return;
    try {
      await remove.mutateAsync(role.id);
      toast.success(`Deleted ${role.name}`);
      navigate(kit.base);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const error = create.error ?? update.error;
  const changed =
    !role ||
    name.trim() !== role.name ||
    (description || '') !== (role.description || '') ||
    selected.size !== original.size ||
    [...selected].some((permission) => !original.has(permission));
  const manageCount = [...selected].filter((permission) =>
    all.some((action) => action.permission === permission && action.level === 'manage'),
  ).length;

  return (
    <form onSubmit={save} className="mx-auto max-w-6xl space-y-6 p-6">
      <div>
        <Link to={kit.base} className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden="true" />
          All roles
        </Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold text-ink">
              {role?.system ? <ShieldCheck className="size-6 text-ink-subtle" aria-hidden="true" /> : null}
              {role ? role.name : 'Create role'}
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              {role?.system
                ? 'A built-in role. It cannot be changed — clone it to make a role you can edit.'
                : 'Choose exactly what holders of this role may do. Changes apply on their next click.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {role && can(kit.manage) ? (
              <Button variant="secondary" to={`${kit.base}/new?from=${role.id}`}>
                <Copy className="size-4" aria-hidden="true" />
                Clone
              </Button>
            ) : null}
            {role && !role.system && can(kit.manage) ? (
              <Button variant="ghost" className="text-danger" onClick={destroy} disabled={remove.isPending}>
                <Trash2 className="size-4" aria-hidden="true" />
                Delete
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {error ? (
        <FormError>
          {error.message}
          {error.details?.beyond ? ` (${error.details.beyond.join(', ')})` : ''}
        </FormError>
      ) : null}

      <Card>
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Role name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={60}
            disabled={readOnly}
            required
          />
          <Field
            label="Description (optional)"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={240}
            disabled={readOnly}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Permissions"
          description={`${selected.size} of ${all.length} selected${manageCount ? ` · ${manageCount} high-risk` : ''}`}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Permissions by screen</caption>
            <thead className="border-y border-line bg-surface-sunken text-xs uppercase tracking-wide text-ink-muted">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">
                  Screen
                </th>
                {LEVELS.map((level) => {
                  const column = columnOf(level.key);
                  const on = column.length > 0 && column.every((permission) => selected.has(permission));
                  return (
                    <th key={level.key} scope="col" className="px-4 py-2.5 font-medium">
                      <span className="flex items-center gap-2">
                        {level.label}
                        {readOnly ? null : (
                          <button
                            type="button"
                            className="text-[11px] font-normal normal-case text-link hover:underline"
                            onClick={() => setMany(column, !on)}
                          >
                            {on ? 'clear' : 'all'}
                          </button>
                        )}
                      </span>
                      <span className="block text-[11px] font-normal normal-case text-ink-subtle">
                        {level.hint}
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {resources.map((resource) => {
                const permissions = resource.actions.map((action) => action.permission);
                const every = permissions.every((permission) => selected.has(permission));
                return (
                  <tr key={resource.key} className="align-top">
                    <th scope="row" className="w-64 px-4 py-3 font-normal">
                      <p className="font-medium text-ink">{resource.label}</p>
                      <p className="text-xs text-ink-muted">{resource.description}</p>
                      {readOnly ? null : (
                        <button
                          type="button"
                          className="mt-1 text-xs text-link hover:underline"
                          onClick={() => setMany(permissions, !every)}
                          aria-label={`${every ? 'Clear' : 'Select'} every permission for ${resource.label}`}
                        >
                          {every ? 'Clear all' : 'Select all'}
                        </button>
                      )}
                    </th>
                    {LEVELS.map((level) => (
                      <td key={level.key} className="px-4 py-3">
                        <ul className="space-y-1.5">
                          {resource.actions
                            .filter((action) => action.level === level.key)
                            .map((action) => {
                              const enabled = mayToggle(action.permission);
                              const lacking = !readOnly && !enabled;
                              return (
                                <li key={action.permission}>
                                  <label
                                    className={`flex items-start gap-2 ${enabled ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                                    title={
                                      lacking
                                        ? 'You do not hold this permission, so you cannot grant it.'
                                        : undefined
                                    }
                                  >
                                    <input
                                      type="checkbox"
                                      className="mt-0.5"
                                      checked={selected.has(action.permission)}
                                      onChange={() => toggle(action.permission)}
                                      disabled={!enabled}
                                    />
                                    <span>
                                      <span className="text-ink">{action.label}</span>
                                      {level.key === 'manage' ? (
                                        <Badge tone="warning" className="ml-1.5">
                                          high risk
                                        </Badge>
                                      ) : null}
                                    </span>
                                  </label>
                                </li>
                              );
                            })}
                        </ul>
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {role?.members ? (
        <Card>
          <CardHeader
            title={`Who holds this role (${role.members.length})`}
            description={kit.holdersHint}
          />
          <CardBody>
            {role.members.length === 0 ? (
              <p className="text-sm text-ink-muted">Nobody yet.</p>
            ) : (
              <ul className="divide-y divide-line text-sm">
                {role.members.map((member) => (
                  <li key={member.id} className="flex items-center justify-between py-2">
                    <span>
                      <span className="font-medium text-ink">{member.name}</span>{' '}
                      <span className="text-ink-muted">{member.email}</span>
                    </span>
                    <Badge>{member.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      ) : null}

      {readOnly ? null : (
        <div className="sticky bottom-0 flex justify-end gap-2 border-t border-line bg-surface-raised/90 py-3 backdrop-blur">
          <Button variant="ghost" to={kit.base}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={!changed || name.trim().length < 2 || create.isPending || update.isPending}
          >
            {role ? 'Save role' : 'Create role'}
          </Button>
        </div>
      )}
    </form>
  );
}
