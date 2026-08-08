import { useState } from 'react';
import { Download, FileSpreadsheet, Receipt, Search } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader, StatTile } from '@/components/ui/Card.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { STATUS_TONES } from '@/components/ui/status-tones.js';
import { downloadInvoicePdf, exportInvoicesCsv, useAdminInvoices } from '@/lib/api/billing.js';
import { formatDate, formatEnum, money } from '@/lib/format.js';

const STATUSES = ['OPEN', 'PARTIALLY_PAID', 'OVERDUE', 'PAID', 'VOID', 'REFUNDED'];
const TYPES = ['SUBSCRIPTION', 'SETUP_FEE', 'OVERAGE', 'ONE_OFF', 'CREDIT_NOTE'];

/**
 * Admin Payments & Invoices (module 9.03).
 *
 * The screen finance opens to answer one of two questions: "did this customer
 * pay?" and "what is outstanding?". Search is by invoice number *or* customer
 * name, because whoever is asking has one or the other and never both.
 *
 * The export sends the **active filters**, so the CSV is exactly the rows on
 * screen. An export that silently ignores the filter is how a finance team
 * reconciles the wrong period and finds out at year end.
 */
export function PaymentsInvoices() {
  const [filters, setFilters] = useState({
    q: '',
    status: '',
    type: '',
    page: 1,
    pageSize: 25,
    sort: 'issuedAt',
    order: 'desc',
  });
  const [exporting, setExporting] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [failure, setFailure] = useState(null);

  const { data, isPending, error, refetch } = useAdminInvoices(filters);

  const invoices = data?.data ?? [];
  const summary = data?.summary ?? {};
  const pagination = data?.pagination ?? { page: 1, totalPages: 1, total: 0 };

  const update = (patch) => setFilters((f) => ({ ...f, ...patch, page: patch.page ?? 1 }));

  async function handleExport() {
    setExporting(true);
    setFailure(null);
    try {
      await exportInvoicesCsv({
        q: filters.q || undefined,
        status: filters.status || undefined,
        type: filters.type || undefined,
      });
    } catch (err) {
      setFailure(err.message ?? 'Could not build that export.');
    } finally {
      setExporting(false);
    }
  }

  async function handleDownload(invoice) {
    setBusyId(invoice.id);
    setFailure(null);
    try {
      await downloadInvoicePdf(invoice, { admin: true });
    } catch (err) {
      setFailure(err.message ?? 'Could not download that invoice.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Payments &amp; Invoices</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Every invoice across every customer.
          </p>
        </div>
        <Button variant="secondary" onClick={handleExport} disabled={exporting}>
          <FileSpreadsheet className="size-4" aria-hidden />
          {exporting ? 'Building…' : 'Export CSV'}
        </Button>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="Billed" value={money(summary.billedMinor ?? 0)} hint="Matching filter" />
        <StatTile
          label="Collected"
          value={money(summary.collectedMinor ?? 0)}
          tone="success"
          hint="Matching filter"
        />
        <StatTile
          label="Outstanding"
          value={money(summary.outstandingMinor ?? 0)}
          tone={(summary.outstandingMinor ?? 0) > 0 ? 'danger' : 'default'}
          hint="Matching filter"
        />
      </div>

      <Card>
        <CardHeader
          title="Invoices"
          description={`${pagination.total} matching`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative">
                <span className="sr-only">Search invoices</span>
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                  aria-hidden
                />
                <input
                  type="search"
                  value={filters.q}
                  onChange={(e) => update({ q: e.target.value })}
                  placeholder="Invoice number or customer"
                  className="w-60 rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </label>

              <label>
                <span className="sr-only">Filter by status</span>
                <select
                  value={filters.status}
                  onChange={(e) => update({ status: e.target.value })}
                  className="rounded-lg border border-slate-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="">All statuses</option>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {formatEnum(s)}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span className="sr-only">Filter by type</span>
                <select
                  value={filters.type}
                  onChange={(e) => update({ type: e.target.value })}
                  className="rounded-lg border border-slate-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="">All types</option>
                  {TYPES.map((t) => (
                    <option key={t} value={t}>
                      {formatEnum(t)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          }
        />

        <CardBody className="p-0">
          {failure ? (
            <p role="alert" className="border-b border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {failure}
            </p>
          ) : null}

          {isPending ? (
            <SkeletonRows rows={6} className="p-4" />
          ) : error ? (
            <ErrorState error={error} onRetry={refetch} />
          ) : invoices.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No invoices match"
              description="Try a different search or clear the filters."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Invoices across all customers</caption>
                <thead className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-700">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Invoice
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Customer
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Type
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Issued
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Due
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
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {invoices.map((invoice) => {
                    const outstanding = invoice.totalMinor - invoice.amountPaidMinor;
                    return (
                      <tr key={invoice.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                          {invoice.number}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                          {invoice.tenant?.name ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-500">{formatEnum(invoice.type)}</td>
                        <td className="px-4 py-3 text-slate-500">{formatDate(invoice.issuedAt)}</td>
                        <td className="px-4 py-3 text-slate-500">{formatDate(invoice.dueAt)}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-900 dark:text-white">
                          {money(invoice.totalMinor, invoice.currency, { precise: true })}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {outstanding > 0 ? (
                            <span className="font-medium text-red-600 dark:text-red-400">
                              {money(outstanding, invoice.currency, { precise: true })}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={STATUS_TONES[invoice.status] ?? 'neutral'}>
                            {formatEnum(invoice.status)}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => handleDownload(invoice)}
                            disabled={busyId === invoice.id}
                            aria-label={`Download invoice ${invoice.number} as PDF`}
                          >
                            <Download className="size-3.5" aria-hidden />
                            {busyId === invoice.id ? 'Preparing…' : 'PDF'}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {pagination.totalPages > 1 ? (
        <nav className="flex items-center justify-between" aria-label="Pagination">
          <p className="text-sm text-slate-500">
            Page {pagination.page} of {pagination.totalPages}
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={pagination.page <= 1}
              onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
            >
              Next
            </Button>
          </div>
        </nav>
      ) : null}
    </div>
  );
}
