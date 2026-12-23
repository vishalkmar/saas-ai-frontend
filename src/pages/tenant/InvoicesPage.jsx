import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Download, ExternalLink, Receipt } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader, StatTile } from '@/components/ui/Card.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { STATUS_TONES } from '@/components/ui/status-tones.js';
import { downloadInvoicePdf, useMyInvoices, usePayInvoice } from '@/lib/api/billing.js';
import { formatDate, formatEnum, money } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

/**
 * The customer's own invoices (module 9.02).
 *
 * Two things a customer opens this screen to do: find out what they owe, and
 * get a PDF for their accountant. Everything else is secondary, so the
 * outstanding balance leads and every row has a download beside it.
 */
export function InvoicesPage() {
  const { data, isPending, error, refetch } = useMyInvoices();
  const [busyId, setBusyId] = useState(null);
  const [failure, setFailure] = useState(null);

  const invoices = data?.data ?? [];
  const outstanding = data?.summary?.outstandingMinor ?? 0;

  const paid = invoices.filter((i) => i.status === 'PAID');
  const collected = paid.reduce((sum, i) => sum + i.amountPaidMinor, 0);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-ink">Invoices</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Every invoice raised on your workspace, and what is still outstanding.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label="Outstanding"
          value={money(outstanding, 'INR', { precise: true })}
          hint={outstanding > 0 ? 'Due now' : 'Nothing owing'}
          tone={outstanding > 0 ? 'danger' : 'success'}
        />
        <StatTile label="Invoices" value={String(invoices.length)} hint="All time" />
        <StatTile label="Paid to date" value={money(collected)} hint={`${paid.length} settled`} />
      </div>

      {failure ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-danger/30 bg-danger-soft p-4 text-sm text-danger"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{failure}</span>
        </div>
      ) : null}

      <Card>
        <CardHeader title="All invoices" description="Newest first." />
        <CardBody className="p-0">
          {isPending ? (
            <SkeletonRows rows={5} className="p-4" />
          ) : error ? (
            <ErrorState error={error} onRetry={refetch} />
          ) : invoices.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No invoices yet"
              description="Your first invoice appears here once your subscription is billed."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Invoices for this workspace</caption>
                <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Invoice
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Issued
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Period
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">
                      Total
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">
                      Outstanding
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {invoices.map((invoice) => (
                    <InvoiceRow
                      key={invoice.id}
                      invoice={invoice}
                      busy={busyId === invoice.id}
                      onBusy={setBusyId}
                      onFailure={setFailure}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <p className="text-xs text-ink-subtle">
        Payments are handled by Cashfree. Your card details are entered on their secure checkout and never
        reach this platform.
      </p>
    </div>
  );
}

function InvoiceRow({ invoice, busy, onBusy, onFailure }) {
  const usageLines = invoice.periodStart ? (invoice.lineItems ?? []).filter((line) => line.metric) : [];
  const mayPay = useCan()('billing:manage');
  const pay = usePayInvoice();
  const owing = invoice.outstandingMinor > 0 && !['VOID', 'REFUNDED'].includes(invoice.status);

  async function handleDownload() {
    onBusy(invoice.id);
    onFailure(null);
    try {
      await downloadInvoicePdf(invoice);
    } catch (error) {
      onFailure(error.message ?? 'Could not download that invoice.');
    } finally {
      onBusy(null);
    }
  }

  async function handlePay() {
    onFailure(null);
    try {
      const { data } = await pay.mutateAsync(invoice.id);
      // Cashfree's hosted checkout. A full navigation rather than a new tab:
      // popup blockers eat a window opened after an await.
      window.location.href = data.paymentLink ?? data.checkoutUrl;
    } catch (error) {
      onFailure(error.message ?? 'Could not start that payment.');
    }
  }

  return (
    <tr className="hover:bg-surface-sunken">
      <td className="px-4 py-3 font-medium text-ink">
        {invoice.number}
        {usageLines.length ? (
          <ul className="mt-1 space-y-0.5 text-xs font-normal">
            {usageLines.map((line, index) => (
              <li key={`${line.metric}-${index}`}>
                <Link
                  className="text-link hover:underline"
                  to={`/app/usage/explorer?${new URLSearchParams({ metric: line.metric, from: invoice.periodStart, to: invoice.periodEnd })}`}
                >
                  See {line.description.split(' over the plan')[0].toLowerCase()} usage for this invoice
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </td>
      <td className="px-4 py-3 text-ink-muted">{formatDate(invoice.issuedAt)}</td>
      <td className="px-4 py-3 text-ink-muted">
        {invoice.periodStart ? (
          <>
            {formatDate(invoice.periodStart)} – {formatDate(invoice.periodEnd)}
          </>
        ) : (
          '—'
        )}
      </td>
      <td className="px-4 py-3 text-right tabular-nums text-ink">
        {money(invoice.totalMinor, invoice.currency, { precise: true })}
      </td>
      <td className="px-4 py-3 text-right tabular-nums">
        {owing ? (
          <span className="font-medium text-danger">
            {money(invoice.outstandingMinor, invoice.currency, { precise: true })}
          </span>
        ) : (
          <span className="text-ink-subtle">—</span>
        )}
      </td>
      <td className="px-4 py-3">
        <Badge tone={STATUS_TONES[invoice.status] ?? 'neutral'}>{formatEnum(invoice.status)}</Badge>
      </td>
      <td className="px-4 py-3">
        <div className="flex justify-end gap-2">
          {owing && mayPay ? (
            <Button size="sm" onClick={handlePay} disabled={pay.isPending}>
              <ExternalLink className="size-3.5" aria-hidden />
              {pay.isPending ? 'Opening…' : 'Pay'}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="secondary"
            onClick={handleDownload}
            disabled={busy}
            aria-label={`Download invoice ${invoice.number} as PDF`}
          >
            <Download className="size-3.5" aria-hidden />
            {busy ? 'Preparing…' : 'PDF'}
          </Button>
        </div>
      </td>
    </tr>
  );
}
