import { useState } from 'react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { useToast } from '@/components/ui/feedback.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { useAddOns, useCreateAddOn, useFeatureRegistry, useUpdateAddOn } from '@/lib/api/plans.js';
import { formatBytes, money } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

/**
 * Add-ons (Phase 48.6): extra room a workspace can buy on top of its plan.
 * Never deleted — switched off, so owners keep theirs and invoices still read.
 */
const GB = 1024 ** 3;
const EMPTY = { key: '', name: '', limitKey: 'storage_bytes', amount: '10', priceMinor: '999' };

export function AddOnsCard() {
  const addOns = useAddOns();
  const registry = useFeatureRegistry();
  const create = useCreateAddOn();
  const update = useUpdateAddOn();
  const toast = useToast();
  const can = useCan();
  const [form, setForm] = useState(EMPTY);
  const [open, setOpen] = useState(false);

  const sellable = (registry.data?.limits ?? []).filter((limit) => limit.kind !== 'per_item');
  const chosen = sellable.find((limit) => limit.key === form.limitKey);
  const bytes = chosen?.unit === 'bytes';

  async function submit(event) {
    event.preventDefault();
    try {
      await create.mutateAsync({
        key: form.key.trim().toLowerCase(),
        name: form.name.trim(),
        limitKey: form.limitKey,
        amount: Math.round(Number(form.amount) * (bytes ? GB : 1)),
        priceMinor: Math.round(Number(form.priceMinor) * 100),
      });
      toast.success(`${form.name} added.`);
      setForm(EMPTY);
      setOpen(false);
    } catch {
      // shown below
    }
  }

  return (
    <Card className="mt-5">
      <CardHeader
        title="Add-ons"
        description="Extra room on top of a plan, bought monthly. Switching one off stops new purchases; owners keep theirs."
        action={
          can('plans:create') ? (
            <Button size="sm" variant="secondary" onClick={() => setOpen((value) => !value)}>
              {open ? 'Close' : 'New add-on'}
            </Button>
          ) : null
        }
      />
      <CardBody>
        {open ? (
          <form onSubmit={submit} className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
            <Field label="Key" value={form.key} onChange={(event) => setForm({ ...form, key: event.target.value })} hint="e.g. storage-10gb" required />
            <Select
              label="Raises"
              value={form.limitKey}
              onChange={(event) => setForm({ ...form, limitKey: event.target.value })}
              options={sellable.map((limit) => ({ value: limit.key, label: limit.label }))}
            />
            <Field
              label={bytes ? 'Adds (GB)' : 'Adds'}
              type="number"
              min="1"
              value={form.amount}
              onChange={(event) => setForm({ ...form, amount: event.target.value })}
              required
            />
            <Field label="Price a month (₹)" type="number" min="0" value={form.priceMinor} onChange={(event) => setForm({ ...form, priceMinor: event.target.value })} required />
            <div className="flex items-end">
              <Button type="submit" disabled={create.isPending}>
                {create.isPending ? 'Adding…' : 'Add'}
              </Button>
            </div>
            {create.isError ? (
              <div className="sm:col-span-2 lg:col-span-3">
                <FormError>{create.error.message}</FormError>
              </div>
            ) : null}
          </form>
        ) : null}

        {addOns.isPending ? (
          <SkeletonRows rows={2} />
        ) : addOns.isError ? (
          <ErrorState error={addOns.error} onRetry={() => addOns.refetch()} />
        ) : addOns.data.length === 0 ? (
          <EmptyState title="No add-ons yet" description="Create one, such as +10 GB storage, to let workspaces grow without changing plan." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-subtle">
                  <th className="py-2 pr-4 font-medium">Add-on</th>
                  <th className="py-2 pr-4 font-medium">Adds</th>
                  <th className="py-2 pr-4 font-medium">Price</th>
                  <th className="py-2 pr-4 font-medium">Owners</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {addOns.data.map((addOn) => (
                  <tr key={addOn.id}>
                    <td className="py-2 pr-4">
                      <span className="font-medium text-ink">{addOn.name}</span>
                      <code className="ml-2 text-xs text-ink-subtle">{addOn.key}</code>
                    </td>
                    <td className="py-2 pr-4 text-ink-muted">
                      {addOn.unit === 'bytes' ? formatBytes(addOn.amount) : addOn.amount.toLocaleString('en-IN')} {addOn.limitLabel.toLowerCase()}
                    </td>
                    <td className="py-2 pr-4 text-ink-muted">{money(addOn.priceMinor, addOn.currency)} / {addOn.cycle === 'YEARLY' ? 'year' : 'month'}</td>
                    <td className="py-2 pr-4 text-ink-muted">{addOn.owners.toLocaleString('en-IN')}</td>
                    <td className="py-2">
                      <span className="flex items-center gap-2">
                        <Badge tone={addOn.isActive ? 'success' : 'neutral'}>{addOn.isActive ? 'On sale' : 'Off'}</Badge>
                        {can('plans:update_pricing') ? (
                          <Button size="sm" variant="ghost" onClick={() => update.mutate({ id: addOn.id, isActive: !addOn.isActive })}>
                            {addOn.isActive ? 'Switch off' : 'Switch on'}
                          </Button>
                        ) : null}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
