import { SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { AccessMatrix } from '@/components/AccessMatrix.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';

const sameSet = (a, b) => [...a].sort().join() === [...b].sort().join();

/**
 * What one person can do, and the changes for them alone (Phase 40.7 for
 * staff, 40.8 for a workspace's members).
 *
 * Several people can share a role and still need different access: tick a
 * permission their role does not give, or untick one it does. Only the
 * difference from the role is stored; the role itself, and everybody else
 * holding it, is untouched.
 *
 * @param {{
 *   access: object,                 // from the API, with `overrides`
 *   name: string,                   // first name, for the labels
 *   editable: boolean,
 *   startEditing?: boolean,         // opened from "Manage permissions"
 *   mayGrant: (permission: string) => boolean,
 *   save: { mutate: Function, isPending: boolean },
 *   saveArgs: (allow: string[], deny: string[]) => object,
 * }} props
 */
export function PermissionExceptions({
  access,
  name,
  editable,
  startEditing = false,
  mayGrant,
  save,
  saveArgs,
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const saved = access.overrides ?? { allow: [], deny: [] };
  const fresh = () => ({ allow: new Set(saved.allow), deny: new Set(saved.deny) });
  const [draft, setDraft] = useState(() => (editable && startEditing ? fresh() : null));
  const anchor = useRef(null);

  useEffect(() => {
    if (draft && startEditing) anchor.current?.scrollIntoView?.({ block: 'start' });
    // Only on arrival from "Manage permissions".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = (action, checked) =>
    setDraft((current) => {
      const allow = new Set(current.allow);
      const deny = new Set(current.deny);
      allow.delete(action.permission);
      deny.delete(action.permission);
      const fromRole = action.via.length > 0;
      if (checked && !fromRole) allow.add(action.permission);
      if (!checked && fromRole) deny.add(action.permission);
      return { allow, deny };
    });

  const submit = async () => {
    const allow = [...draft.allow].sort();
    const deny = [...draft.deny].sort();
    const losing =
      deny.some((key) => !saved.deny.includes(key)) || saved.allow.some((key) => !allow.includes(key));
    if (
      losing &&
      !(await confirm({
        title: `Take permissions from ${name}?`,
        description: `${name} will be signed out everywhere and will sign in again with the new access.`,
        confirmLabel: 'Save and sign them out',
        destructive: true,
      }))
    ) {
      return;
    }
    save.mutate(saveArgs(allow, deny), {
      onSuccess: () => {
        toast.success(`Permissions for ${name} saved`);
        setDraft(null);
      },
      onError: (error) => toast.error(error.message, { error }),
    });
  };

  const changed = draft && !(sameSet(draft.allow, saved.allow) && sameSet(draft.deny, saved.deny));

  let actions = null;
  if (draft) {
    actions = (
      <div className="flex flex-wrap gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setDraft({ allow: new Set(), deny: new Set() })}
          disabled={draft.allow.size + draft.deny.size === 0}
        >
          Back to the role only
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setDraft(null)}>
          Cancel
        </Button>
        <Button size="sm" onClick={submit} disabled={!changed || save.isPending}>
          {save.isPending ? 'Saving…' : 'Save'}
        </Button>
      </div>
    );
  } else if (editable) {
    actions = (
      <Button variant="secondary" size="sm" onClick={() => setDraft(fresh())}>
        <SlidersHorizontal className="size-4" aria-hidden="true" />
        Change for {name}
      </Button>
    );
  }

  return (
    <div ref={anchor} id="permissions" className="scroll-mt-4">
      <AccessMatrix
        access={access}
        name={name}
        draft={draft}
        onToggle={draft ? toggle : undefined}
        mayGrant={mayGrant}
        actions={actions}
      />
    </div>
  );
}
