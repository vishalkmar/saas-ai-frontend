import { Download, Search, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import {
  ALLOWED_TRANSITIONS,
  STAGES,
  downloadLeadsCsv,
  usePipeline,
  useUpdateStage,
} from '@/lib/api/leads.js';
import { useCan } from '@/lib/permissions.js';

/**
 * The onboarding pipeline board (module 3.02).
 *
 * Drag-and-drop uses the native HTML5 API rather than a library — the board has
 * one interaction, and a dependency for it would cost more in bundle size than
 * it saves in code.
 *
 * Dragging is **not** the only way to move a card. Every card also carries a
 * stage `<select>`, because pointer-based drag excludes keyboard and screen
 * reader users entirely, and because on a laptop trackpad it is simply slower
 * than picking from a list.
 */
export function LeadsPipeline() {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({});
  const [draggingId, setDraggingId] = useState(null);
  const [dropTarget, setDropTarget] = useState(null);
  const [lostPrompt, setLostPrompt] = useState(null);

  const pipeline = usePipeline(filters);
  const updateStage = useUpdateStage();
  const can = useCan();
  const mayMove = can('leads:update');

  function applySearch(event) {
    event.preventDefault();
    setFilters((current) => ({ ...current, q: search || undefined }));
  }

  function moveTo(lead, stage) {
    if (stage === lead.stage) return;
    if (!ALLOWED_TRANSITIONS[lead.stage]?.includes(stage)) return;

    // "Lost" is the one transition the API refuses without a reason — asking
    // for it here keeps a lost deal from becoming an unexplained number.
    if (stage === 'LOST') {
      setLostPrompt({ lead, stage });
      return;
    }

    updateStage.mutate({ id: lead.id, stage });
  }

  return (
    <div className="flex h-full min-w-0 flex-col">
      <header className="border-b border-line px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-ink">Leads &amp; Onboarding</h1>
            <p className="mt-0.5 text-sm text-ink-muted">
              Every account starts here. Drag a card, or use the stage menu on it.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={applySearch} className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-subtle"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search company, contact or email"
                aria-label="Search leads"
                className="h-9 w-64 rounded-lg border border-line-strong bg-surface-raised pl-8 pr-3 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              />
            </form>

            <select
              aria-label="Filter by activity"
              className="h-9 rounded-lg border border-line-strong bg-surface-raised px-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              onChange={(e) => {
                const value = e.target.value;
                setFilters((current) => ({
                  ...current,
                  overdue: value === 'overdue' ? 'true' : undefined,
                  stalledDays: value === 'stalled' ? 14 : undefined,
                }));
              }}
            >
              <option value="">All leads</option>
              <option value="overdue">Follow-up overdue</option>
              <option value="stalled">No activity in 14 days</option>
            </select>

            {can('leads:export') ? (
              <Button variant="secondary" size="sm" onClick={() => downloadLeadsCsv(filters)}>
                <Download className="size-4" aria-hidden="true" />
                Export
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      {pipeline.isPending ? <SkeletonRows rows={6} /> : null}

      {pipeline.isError ? <ErrorState error={pipeline.error} onRetry={() => pipeline.refetch()} /> : null}

      {pipeline.data ? (
        <div className="flex-1 overflow-x-auto p-6">
          <div className="flex min-h-full gap-4">
            {STAGES.map((stage) => {
              const leads = pipeline.data.columns[stage.key] ?? [];
              const canDrop =
                draggingId && ALLOWED_TRANSITIONS[findStage(pipeline.data, draggingId)]?.includes(stage.key);

              return (
                <section
                  key={stage.key}
                  aria-label={`${stage.label} — ${leads.length} leads`}
                  onDragOver={(event) => {
                    if (!canDrop) return;
                    // Only calling preventDefault marks a target as droppable,
                    // which is what makes an invalid column visibly refuse.
                    event.preventDefault();
                    setDropTarget(stage.key);
                  }}
                  onDragLeave={() => setDropTarget((current) => (current === stage.key ? null : current))}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDropTarget(null);
                    const lead = findLead(pipeline.data, draggingId);
                    if (lead) moveTo(lead, stage.key);
                    setDraggingId(null);
                  }}
                  className={`flex w-72 shrink-0 flex-col rounded-card border transition-colors ${
                    dropTarget === stage.key
                      ? 'border-brand-500 bg-brand-50'
                      : 'border-line bg-surface-sunken'
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
                    <h2 className="text-sm font-semibold text-ink">{stage.label}</h2>
                    <span className="rounded-full bg-surface-raised px-2 py-0.5 text-xs font-medium tabular-nums text-ink-muted">
                      {leads.length}
                    </span>
                  </div>

                  <div className="flex-1 space-y-2 p-2.5">
                    {leads.length === 0 ? (
                      <p className="px-1 py-6 text-center text-xs text-ink-subtle">Nothing here</p>
                    ) : null}

                    {leads.map((lead) => (
                      <LeadCard
                        key={lead.id}
                        lead={lead}
                        dragging={draggingId === lead.id}
                        mayMove={mayMove}
                        onDragStart={() => setDraggingId(lead.id)}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDropTarget(null);
                        }}
                        onMove={(stageKey) => moveTo(lead, stageKey)}
                      />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>

          {Object.values(pipeline.data.counts).every((n) => n === 0) ? (
            <EmptyState
              icon={Sparkles}
              title="No leads yet"
              description="Submissions from the marketing site land here automatically, and you can add one by hand from a call or an event."
            />
          ) : null}
        </div>
      ) : null}

      {lostPrompt ? (
        <LostReasonDialog
          lead={lostPrompt.lead}
          onCancel={() => setLostPrompt(null)}
          onConfirm={(reason) => {
            updateStage.mutate({ id: lostPrompt.lead.id, stage: 'LOST', reason });
            setLostPrompt(null);
          }}
        />
      ) : null}
    </div>
  );
}

function LeadCard({ lead, dragging, mayMove, onDragStart, onDragEnd, onMove }) {
  // Without leads:update the board is for looking (Phase 40.4).
  const options = mayMove ? (ALLOWED_TRANSITIONS[lead.stage] ?? []) : [];
  const overdue = lead.nextFollowUpAt && new Date(lead.nextFollowUpAt) < new Date();

  return (
    <article
      draggable={mayMove}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={`rounded-lg border border-line bg-surface-raised p-3 shadow-sm transition-opacity ${
        dragging ? 'opacity-40' : ''
      }`}
    >
      <Link to={`/admin/leads/${lead.id}`} className="block text-sm font-medium text-ink hover:text-link">
        {lead.companyName}
      </Link>
      <p className="mt-0.5 truncate text-xs text-ink-muted">
        {lead.contactName} · {lead.email}
      </p>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {lead.interestedPlan ? <Badge tone="brand">{lead.interestedPlan.name}</Badge> : null}
        {lead.utmSource ? <Badge tone="neutral">{lead.utmSource}</Badge> : null}
        {overdue ? <Badge tone="danger">Follow-up overdue</Badge> : null}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="truncate text-xs text-ink-subtle">
          {lead.owner ? `${lead.owner.firstName} ${lead.owner.lastName}` : 'Unassigned'}
        </span>

        {options.length > 0 ? (
          <select
            value=""
            aria-label={`Move ${lead.companyName} to another stage`}
            onChange={(event) => event.target.value && onMove(event.target.value)}
            className="h-7 max-w-[9rem] rounded border border-line-strong bg-surface-raised px-1.5 text-xs text-ink-muted focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          >
            <option value="">Move to…</option>
            {options.map((stageKey) => (
              <option key={stageKey} value={stageKey}>
                {STAGES.find((s) => s.key === stageKey)?.label ?? stageKey}
              </option>
            ))}
          </select>
        ) : null}
      </div>
    </article>
  );
}

function LostReasonDialog({ lead, onCancel, onConfirm }) {
  const [reason, setReason] = useState('');

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="lost-title"
        className="w-full max-w-md rounded-card border border-line bg-surface-raised p-6 shadow-lg"
      >
        <h2 id="lost-title" className="text-base font-semibold text-ink">
          Mark {lead.companyName} as lost
        </h2>
        <p className="mt-1.5 text-sm text-ink-muted">
          Why did this one not close? It feeds the win/loss reporting, so a short honest note is worth more
          than a tidy one.
        </p>

        <textarea
          autoFocus
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Chose a competitor on price"
          className="mt-4 w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
        />

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="danger" disabled={!reason.trim()} onClick={() => onConfirm(reason.trim())}>
            Mark as lost
          </Button>
        </div>
      </div>
    </div>
  );
}

const findLead = (pipeline, id) =>
  Object.values(pipeline.columns)
    .flat()
    .find((l) => l.id === id);
const findStage = (pipeline, id) => findLead(pipeline, id)?.stage;
