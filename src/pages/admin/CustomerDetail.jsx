import { ArrowLeft, Download, KeyRound, Play, Power, RefreshCw, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader, StatTile } from '@/components/ui/Card.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { ErrorState, LoadingState, Spinner } from '@/components/ui/states.jsx';
import {
  downloadTenantExport,
  useActivateTenant,
  useOffboardTenant,
  useReactivateTenant,
  useSuspendTenant,
  useTenant,
  useTenantAudit,
} from '@/lib/api/tenants.js';
import { formatDate, formatDateTime, formatEnum, money } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

/**
 * The 360° customer view (spec §2, "Customer Detail 360°").
 *
 * Which actions appear is driven by status, mirroring the server's state
 * machine. The action that matters most — activation — is deliberately a form
 * rather than a button: it needs a signed contract and an owner's details, and
 * making it one click would hide that those are decisions.
 */
export function CustomerDetail() {
  const { id } = useParams();
  const { data: tenant, isPending, isError, error, refetch } = useTenant(id);
  const audit = useTenantAudit(id);
  const [panel, setPanel] = useState(null);
  const can = useCan();

  if (isPending) return <LoadingState label="Loading customer…" />;
  if (isError) return <ErrorState error={error} onRetry={refetch} />;

  return (
    <div className="mx-auto max-w-5xl px-6 py-6">
      <Link
        to="/admin/customers"
        className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to customers
      </Link>

      <header className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold text-ink">{tenant.name}</h1>
            <Badge>{tenant.status}</Badge>
          </div>
          <p className="mt-1 text-sm text-ink-muted">
            <code>{tenant.slug}</code>
            {tenant.subscription ? ` · ${tenant.subscription.planName}` : ''}
            {tenant.activatedAt ? ` · since ${formatDate(tenant.activatedAt)}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {tenant.status === 'PENDING' && can('customers:activate') ? (
            <Button onClick={() => setPanel(panel === 'activate' ? null : 'activate')}>
              <Play className="size-4" aria-hidden="true" />
              Activate workspace
            </Button>
          ) : null}

          {tenant.status === 'ACTIVE' && can('customers:suspend') ? (
            <Button variant="secondary" onClick={() => setPanel(panel === 'suspend' ? null : 'suspend')}>
              <Power className="size-4" aria-hidden="true" />
              Suspend
            </Button>
          ) : null}

          {(tenant.status === 'SUSPENDED' || tenant.status === 'CHURNED') && can('customers:suspend') ? (
            <Button onClick={() => setPanel(panel === 'reactivate' ? null : 'reactivate')}>
              <RefreshCw className="size-4" aria-hidden="true" />
              Reactivate
            </Button>
          ) : null}

          {can('customers:export_data') ? (
            <Button variant="ghost" onClick={() => downloadTenantExport(tenant.id, tenant.slug)}>
              <Download className="size-4" aria-hidden="true" />
              Export
            </Button>
          ) : null}

          {(tenant.status === 'ACTIVE' || tenant.status === 'SUSPENDED') && can('customers:offboard') ? (
            <Button variant="ghost" onClick={() => setPanel(panel === 'offboard' ? null : 'offboard')}>
              <XCircle className="size-4" aria-hidden="true" />
              Close account
            </Button>
          ) : null}
        </div>
      </header>

      {tenant.status === 'SUSPENDED' ? (
        <div className="mt-4 rounded-card border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
          Suspended {formatDate(tenant.suspendedAt)} — {tenant.suspendedReason}
        </div>
      ) : null}

      {tenant.status === 'CHURNED' ? (
        <div className="mt-4 rounded-card border border-line bg-surface-sunken px-4 py-3 text-sm text-ink-muted">
          Closed {formatDate(tenant.churnedAt)}. Data is retained until{' '}
          <strong className="text-ink">{formatDate(tenant.dataRetentionUntil)}</strong>, after which it is
          removed and the account cannot be restored.
        </div>
      ) : null}

      {panel === 'activate' ? <ActivatePanel tenant={tenant} onDone={() => setPanel(null)} /> : null}
      {panel === 'suspend' ? (
        <ReasonPanel tenant={tenant} kind="suspend" onDone={() => setPanel(null)} />
      ) : null}
      {panel === 'reactivate' ? (
        <ReasonPanel tenant={tenant} kind="reactivate" onDone={() => setPanel(null)} />
      ) : null}
      {panel === 'offboard' ? <OffboardPanel tenant={tenant} onDone={() => setPanel(null)} /> : null}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Users" value={tenant.counts.users} />
        <StatTile label="Agents" value={tenant.counts.agents} />
        <StatTile label="Data sources" value={tenant.counts.dataSources} />
        <StatTile
          label="Open tickets"
          value={tenant.counts.openTickets}
          tone={tenant.counts.openTickets > 0 ? 'negative' : 'default'}
        />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-5">
          <Card>
            <CardHeader title="Subscription" description="Entitlements come from this exact plan version." />
            <CardBody>
              {tenant.subscription ? (
                <>
                  <div className="grid gap-2 text-sm sm:grid-cols-2">
                    <Row
                      label="Plan"
                      value={`${tenant.subscription.planName} v${tenant.subscription.planVersion}`}
                    />
                    <Row label="Status" value={tenant.subscription.status} />
                    <Row
                      label="Amount"
                      value={`${money(tenant.subscription.amountMinor, tenant.subscription.currency)} / ${
                        tenant.subscription.billingCycle === 'YEARLY' ? 'year' : 'month'
                      }`}
                    />
                    <Row label="Renews" value={formatDate(tenant.subscription.currentPeriodEnd)} />
                  </div>

                  <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-ink-subtle">
                    Included features
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {Object.entries(tenant.subscription.features)
                      .filter(([, on]) => on)
                      .map(([key]) => (
                        <Badge key={key} tone="success">
                          {formatEnum(key)}
                        </Badge>
                      ))}
                  </div>

                  <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-ink-subtle">
                    Allowances
                  </h3>
                  <dl className="mt-2 grid gap-1.5 text-sm sm:grid-cols-2">
                    {Object.entries(tenant.subscription.quotas).map(([key, value]) => (
                      <Row
                        key={key}
                        label={formatEnum(key.replace(/([A-Z])/g, ' $1'))}
                        value={value.toLocaleString()}
                      />
                    ))}
                  </dl>
                </>
              ) : (
                <p className="text-sm text-ink-muted">
                  No subscription yet — this workspace has not been activated.
                </p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Activity" description="Who did what to this account, and why." />
            <CardBody>
              {audit.isPending ? <Spinner className="size-4" /> : null}
              <ol className="space-y-3">
                {(audit.data ?? []).slice(0, 20).map((entry) => (
                  <li key={entry.id} className="flex gap-3">
                    <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-500" />
                    <div className="min-w-0">
                      <p className="text-sm text-ink">
                        {formatEnum(entry.action.split('.').slice(1).join(' '))}
                        {entry.reason ? <span className="text-ink-muted"> — {entry.reason}</span> : null}
                      </p>
                      <p className="text-xs text-ink-subtle">
                        {entry.actorEmail ?? formatEnum(entry.actorType)} · {formatDateTime(entry.createdAt)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>
        </div>

        <aside className="space-y-5">
          <Card>
            <CardHeader title="Contact" />
            <CardBody className="space-y-2 text-sm">
              <Row
                label="Owner"
                value={tenant.owner ? `${tenant.owner.firstName} ${tenant.owner.lastName}` : null}
              />
              <Row label="Email" value={tenant.owner?.email ?? tenant.contactEmail} />
              <Row
                label="Last login"
                value={tenant.owner?.lastLoginAt ? formatDate(tenant.owner.lastLoginAt) : 'Never'}
              />
              <Row
                label="Account manager"
                value={
                  tenant.accountManager
                    ? `${tenant.accountManager.firstName} ${tenant.accountManager.lastName}`
                    : null
                }
              />
              <Row label="Industry" value={tenant.industry} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Contracts" />
            <CardBody>
              {tenant.contracts.length === 0 ? (
                <p className="text-sm text-ink-muted">None.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {tenant.contracts.map((contract) => (
                    <li key={contract.id} className="flex items-center justify-between gap-2">
                      <Link
                        to={`/admin/contracts/${contract.id}`}
                        className="font-mono text-xs text-link hover:underline"
                      >
                        {contract.number}
                      </Link>
                      <Badge>{contract.status}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          {tenant.sourceLead ? (
            <Card>
              <CardHeader title="Where they came from" />
              <CardBody className="space-y-2 text-sm">
                <Row label="Source" value={tenant.sourceLead.source} />
                <Row label="Campaign" value={tenant.sourceLead.utmSource} />
                <Link
                  to={`/admin/leads/${tenant.sourceLead.id}`}
                  className="mt-1 block text-sm text-link hover:underline"
                >
                  View the original lead
                </Link>
              </CardBody>
            </Card>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

/**
 * Activation. The signed contract is chosen explicitly rather than inferred:
 * a customer can have several, and the one picked determines what they will be
 * billed.
 */
function ActivatePanel({ tenant, onDone }) {
  const activate = useActivateTenant(tenant.id);
  const signed = tenant.contracts.filter((c) => c.status === 'SIGNED');

  const [form, setForm] = useState({
    contractId: signed[0]?.id ?? '',
    email: tenant.contactEmail ?? '',
    firstName: '',
    lastName: '',
    agentName: 'Support Assistant',
  });
  const [issuedKeys, setIssuedKeys] = useState(null);

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  if (issuedKeys) {
    return (
      <Card className="mt-5 border-success/40 p-5">
        <h2 className="text-sm font-semibold text-ink">Workspace activated</h2>
        <p className="mt-1 text-sm text-ink-muted">
          The owner has been emailed a link to set their password. These API keys are shown once and cannot be
          retrieved again — copy them now if the customer wants them on the call.
        </p>
        <ul className="mt-4 space-y-2">
          {issuedKeys.map((key) => (
            <li key={key.id} className="flex items-center gap-2.5">
              <KeyRound className="size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
              <Badge tone={key.type === 'LIVE' ? 'brand' : 'neutral'}>{key.type}</Badge>
              <code className="min-w-0 flex-1 truncate rounded bg-surface-sunken px-2 py-1 font-mono text-xs text-ink">
                {key.key}
              </code>
              <Button size="sm" variant="ghost" onClick={() => navigator.clipboard?.writeText(key.key)}>
                Copy
              </Button>
            </li>
          ))}
        </ul>
        <Button className="mt-5" variant="secondary" onClick={onDone}>
          Done
        </Button>
      </Card>
    );
  }

  if (signed.length === 0) {
    return (
      <Card className="mt-5 p-5">
        <h2 className="text-sm font-semibold text-ink">No signed contract</h2>
        <p className="mt-1 text-sm text-ink-muted">
          A workspace can only be activated against a signed agreement. Generate one from the customer’s lead
          and send it for signature first.
        </p>
      </Card>
    );
  }

  return (
    <Card className="mt-5 p-5">
      <h2 className="text-sm font-semibold text-ink">Activate {tenant.name}</h2>
      <p className="mt-1 text-sm text-ink-muted">
        This creates the owner account, the first agent, API keys and the subscription — billed at the amount
        on the contract you choose.
      </p>

      <form
        className="mt-4 grid gap-4 sm:grid-cols-2"
        onSubmit={async (event) => {
          event.preventDefault();
          const result = await activate.mutateAsync({
            contractId: form.contractId,
            owner: { email: form.email, firstName: form.firstName, lastName: form.lastName },
            agentName: form.agentName,
          });
          setIssuedKeys(result.data.apiKeys);
        }}
      >
        <div className="sm:col-span-2">
          <FormError>{activate.error?.message}</FormError>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="contract" className="block text-sm font-medium text-ink">
            Signed contract
          </label>
          <select
            id="contract"
            required
            value={form.contractId}
            onChange={set('contractId')}
            className="mt-1.5 block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          >
            {signed.map((contract) => (
              <option key={contract.id} value={contract.id}>
                {contract.number} — signed {formatDate(contract.signedAt)}
                {contract.isCustomPricing ? ' (negotiated pricing)' : ''}
              </option>
            ))}
          </select>
        </div>

        <Field label="Owner email" type="email" required value={form.email} onChange={set('email')} />
        <Field label="Agent name" required value={form.agentName} onChange={set('agentName')} />
        <Field label="Owner first name" required value={form.firstName} onChange={set('firstName')} />
        <Field label="Owner last name" required value={form.lastName} onChange={set('lastName')} />

        <div className="flex items-end gap-2 sm:col-span-2">
          <Button type="submit" disabled={activate.isPending}>
            {activate.isPending ? <Spinner className="size-4" /> : <Play className="size-4" />}
            Activate
          </Button>
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}

const REASON_COPY = {
  suspend: {
    title: 'Suspend this workspace',
    body: 'Everyone in the workspace is signed out immediately and their API keys stop working. Nothing is deleted.',
    action: 'Suspend',
    variant: 'danger',
  },
  reactivate: {
    title: 'Reactivate this workspace',
    body: 'The team can sign in again and their integrations resume.',
    action: 'Reactivate',
    variant: 'primary',
  },
};

function ReasonPanel({ tenant, kind, onDone }) {
  const copy = REASON_COPY[kind];
  const suspend = useSuspendTenant(tenant.id);
  const reactivate = useReactivateTenant(tenant.id);
  const mutation = kind === 'suspend' ? suspend : reactivate;
  const [reason, setReason] = useState('');

  return (
    <Card className="mt-5 p-5">
      <h2 className="text-sm font-semibold text-ink">{copy.title}</h2>
      <p className="mt-1 text-sm text-ink-muted">{copy.body}</p>

      <div className="mt-3 flex flex-wrap gap-2">
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Why? This is recorded in the audit log."
          className="h-9 min-w-[18rem] flex-1 rounded-lg border border-line-strong bg-surface-raised px-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
        />
        <Button
          variant={copy.variant}
          disabled={reason.trim().length < 5 || mutation.isPending}
          onClick={async () => {
            await mutation.mutateAsync({ reason: reason.trim() });
            onDone();
          }}
        >
          {mutation.isPending ? <Spinner className="size-4" /> : null}
          {copy.action}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>

      {mutation.isError ? (
        <div className="mt-3">
          <FormError>{mutation.error.message}</FormError>
        </div>
      ) : null}
    </Card>
  );
}

/**
 * Closing an account. Separated from suspension because it is a different
 * decision: suspension is reversible and expected to be temporary, this ends
 * the relationship and starts a clock on their data.
 */
function OffboardPanel({ tenant, onDone }) {
  const offboard = useOffboardTenant(tenant.id);
  const [reason, setReason] = useState('');
  const [retentionDays, setRetentionDays] = useState(90);

  return (
    <Card className="mt-5 border-danger/30 p-5">
      <h2 className="text-sm font-semibold text-ink">Close {tenant.name}’s account</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Billing is cancelled, every API key is revoked and the team is signed out.{' '}
        <strong className="text-ink">Nothing is deleted yet</strong> — their data is kept for the retention
        window below, during which the account can still be restored and exported.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Why is the account closing?"
          className="h-9 rounded-lg border border-line-strong bg-surface-raised px-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
        />
        <label className="flex items-center gap-2 text-sm text-ink-muted">
          Keep data for
          <input
            type="number"
            min="0"
            max="3650"
            value={retentionDays}
            onChange={(e) => setRetentionDays(Number(e.target.value))}
            className="h-9 w-20 rounded-lg border border-line-strong bg-surface-raised px-2 text-right text-sm tabular-nums text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          />
          days
        </label>
      </div>

      <div className="mt-4 flex gap-2">
        <Button
          variant="danger"
          disabled={reason.trim().length < 5 || offboard.isPending}
          onClick={async () => {
            await offboard.mutateAsync({ reason: reason.trim(), retentionDays });
            onDone();
          }}
        >
          {offboard.isPending ? <Spinner className="size-4" /> : null}
          Close account
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>

      {offboard.isError ? (
        <div className="mt-3">
          <FormError>{offboard.error.message}</FormError>
        </div>
      ) : null}
    </Card>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="shrink-0 text-ink-subtle">{label}</span>
      <span className="truncate text-right text-ink">{value || '—'}</span>
    </div>
  );
}
