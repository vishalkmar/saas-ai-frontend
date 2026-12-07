import { ArrowLeft, Ban, Download, Send } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { FormError } from '@/components/ui/Field.jsx';
import { ErrorState, LoadingState, Spinner } from '@/components/ui/states.jsx';
import { openContractPdf, useCancelContract, useContract, useSendContract } from '@/lib/api/contracts.js';
import { formatDate, money } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

/**
 * One contract (module 4.08).
 *
 * Which actions appear depends on status, mirroring the server's state machine.
 * A signed contract offers no destructive action at all — it is a record of
 * what was agreed, and the API would refuse anyway.
 */
export function ContractDetail() {
  const { id } = useParams();
  const { data: contract, isPending, isError, error, refetch } = useContract(id);

  const send = useSendContract(id);
  const cancel = useCancelContract(id);
  const [cancelReason, setCancelReason] = useState('');
  const [showCancel, setShowCancel] = useState(false);
  const can = useCan();

  if (isPending) return <LoadingState label="Loading contract…" />;
  if (isError) return <ErrorState error={error} onRetry={refetch} />;

  const canSend = contract.status === 'DRAFT' && can('contracts:send');
  const canCancel =
    ['DRAFT', 'SENT', 'VIEWED', 'EXPIRED'].includes(contract.status) && can('contracts:cancel');
  const customer = contract.lead?.companyName ?? contract.tenant?.name ?? '—';

  return (
    <div className="mx-auto max-w-4xl px-6 py-6">
      <Link
        to="/admin/contracts"
        className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to contracts
      </Link>

      <header className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-mono text-2xl font-semibold text-ink">{contract.number}</h1>
            <Badge>{contract.status}</Badge>
            {contract.isCustomPricing ? <Badge tone="warning">Negotiated pricing</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-ink-muted">
            {customer} · {contract.plan?.name}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => openContractPdf(contract.id, contract.number)}>
            <Download className="size-4" aria-hidden="true" />
            PDF
          </Button>

          {canSend ? (
            <Button onClick={() => send.mutate({})} disabled={send.isPending}>
              {send.isPending ? <Spinner className="size-4" /> : <Send className="size-4" />}
              Send for signature
            </Button>
          ) : null}

          {canCancel ? (
            <Button variant="ghost" onClick={() => setShowCancel((open) => !open)}>
              <Ban className="size-4" aria-hidden="true" />
              Cancel
            </Button>
          ) : null}
        </div>
      </header>

      {send.isError ? (
        <div className="mt-4">
          <FormError>{send.error.message}</FormError>
        </div>
      ) : null}

      {showCancel ? (
        <Card className="mt-4 border-danger/30 p-5">
          <h2 className="text-sm font-semibold text-ink">Withdraw this contract</h2>
          <p className="mt-1 text-sm text-ink-muted">
            The signing link stops working immediately. The reason is recorded in the audit log.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <input
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Why is it being withdrawn?"
              className="h-9 min-w-[16rem] flex-1 rounded-lg border border-line-strong bg-surface-raised px-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
            />
            <Button
              variant="danger"
              disabled={cancelReason.trim().length < 3 || cancel.isPending}
              onClick={async () => {
                await cancel.mutateAsync({ reason: cancelReason.trim() });
                setShowCancel(false);
                setCancelReason('');
              }}
            >
              Withdraw
            </Button>
          </div>
          {cancel.isError ? (
            <div className="mt-3">
              <FormError>{cancel.error.message}</FormError>
            </div>
          ) : null}
        </Card>
      ) : null}

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_18rem]">
        <Card>
          <CardHeader
            title="Agreement"
            description={
              contract.bodySnapshot
                ? 'Frozen at the moment it was sent — later template edits cannot change it.'
                : 'Rendered from the current template. It is frozen when the contract is sent.'
            }
          />
          <CardBody>
            {contract.bodySnapshot ? (
              <div className="prose-sm max-w-none whitespace-pre-wrap text-sm leading-relaxed text-ink">
                {contract.bodySnapshot}
              </div>
            ) : (
              <p className="text-sm text-ink-muted">
                This contract is still a draft. Open the PDF to preview how it will read, or send it to freeze
                the wording.
              </p>
            )}
          </CardBody>
        </Card>

        <aside className="space-y-5">
          <Card>
            <CardHeader title="Commercial terms" />
            <CardBody className="space-y-2 text-sm">
              <Row label="Setup fee" value={money(contract.setupFeeMinor, contract.currency)} />
              <Row
                label="Recurring"
                value={`${money(contract.recurringAmountMinor, contract.currency)} / ${
                  contract.billingCycle === 'YEARLY' ? 'year' : 'month'
                }`}
              />
              <Row label="Term" value={`${contract.termMonths} months`} />
              <Row label="Starts" value={formatDate(contract.startsAt)} />
              <Row label="Ends" value={formatDate(contract.endsAt)} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Signature" />
            <CardBody className="space-y-2 text-sm">
              <Row label="Signer" value={contract.signerName} />
              <Row label="Email" value={contract.signerEmail} />
              <Row label="Sent" value={formatDate(contract.sentAt)} />
              <Row label="Viewed" value={formatDate(contract.viewedAt)} />
              <Row label="Signed" value={formatDate(contract.signedAt)} />
              <Row label="Offer expires" value={formatDate(contract.expiresAt)} />
              {contract.signedIpAddress ? <Row label="Signed from" value={contract.signedIpAddress} /> : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Documents" description="Every version, oldest last." />
            <CardBody>
              {contract.documents.length === 0 ? (
                <p className="text-sm text-ink-muted">No PDF generated yet.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {contract.documents.map((doc) => (
                    <li key={doc.id} className="flex items-center justify-between gap-3">
                      <span className="text-ink">
                        v{doc.version}
                        {doc.signatureType ? (
                          <span className="ml-1.5 text-xs text-ink-subtle">
                            {doc.signatureType === 'E_SIGNATURE' ? 'signed' : 'uploaded'}
                          </span>
                        ) : null}
                      </span>
                      <span className="text-xs text-ink-subtle">
                        {new Date(doc.createdAt).toLocaleDateString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          {contract.lead ? (
            <Card>
              <CardHeader title="Lead" />
              <CardBody>
                <Link to={`/admin/leads/${contract.lead.id}`} className="text-sm text-link hover:underline">
                  {contract.lead.companyName}
                </Link>
                <p className="mt-1 text-xs text-ink-subtle">Stage: {contract.lead.stage}</p>
              </CardBody>
            </Card>
          ) : null}
        </aside>
      </div>
    </div>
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
