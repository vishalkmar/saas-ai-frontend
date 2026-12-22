import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Bot, HardDrive } from 'lucide-react';

import { UploadZone } from '@/components/UploadZone.jsx';
import { WebSourceForm } from '@/components/WebSourceForm.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { Tabs } from '@/components/ui/Tabs.jsx';
import { AnswersPage } from './AnswersPage.jsx';
import { DataSyncTab } from './DataSyncTab.jsx';
import { DatabasesTab } from './DatabasesTab.jsx';
import { LiveApisPage } from './LiveApisPage.jsx';
import { PersonaStudio } from './PersonaStudio.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { useUploadConfig } from '@/lib/api/training.js';
import { useAgentChoice } from '@/lib/api/answers.js';
import { formatBytes } from '@/lib/format.js';

/**
 * AI Training Studio — the upload half (modules 13.01, 13.08, 13.11).
 *
 * Parsing, personas and the playground arrive in later phases; what this screen
 * does today is take files and show them entering the pipeline. It says so, so
 * a customer is not left looking for the rest of a studio that is not built.
 */
/** The tabs, in the order an agent is usually trained (2026-11-18). */
export const TRAINING_TABS = [
  { id: 'documents', label: 'Documents' },
  { id: 'answers', label: 'AI Questions Training' },
  { id: 'live-apis', label: 'Live API Integration' },
  // 2026-12-11: stay in step with the customer's own platform.
  { id: 'data-sync', label: 'Data Sync' },
  // 2026-12-22: the customer's own databases, learned table by table.
  { id: 'databases', label: 'Databases' },
  { id: 'prompt', label: 'System Prompt' },
];

/**
 * Training Studio: everything that shapes what the agent says, in one place —
 * documents, trained questions, live APIs and the system prompt — as tabs.
 * The tab is in the URL (`?tab=answers`) so a link can open it directly.
 */
export function TrainingStudio() {
  const { agent, agents, setAgentId } = useAgentChoice();

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link to="/app/agents" className="mb-2 inline-flex items-center gap-1 text-sm text-link">
            <ArrowLeft className="size-4" aria-hidden />
            My AI Agents
          </Link>
          <h1 className="text-2xl font-semibold text-ink">Training Studio</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Teach {agent ? <strong>{agent.name}</strong> : 'your agent'}: the documents it answers from, the
            questions it answers word for word, the live data it may read, and how it should sound. Everything
            here trains this AI only.
          </p>
        </div>
        {agents.length > 1 ? (
          <label className="flex items-center gap-2 text-sm">
            <span className="text-ink-muted">Training</span>
            <select
              aria-label="AI being trained"
              value={agent?.id ?? ''}
              onChange={(event) => setAgentId(event.target.value)}
              className="rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink"
            >
              {agents.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </header>
      <TrainingTabs />
    </div>
  );
}

/**
 * The tabs themselves, for the agent named in the URL. The calling agent's
 * console shows the same ones, minus those a phone call does not use.
 */
export function TrainingTabs({ tabs = TRAINING_TABS, documentsExtra = null }) {
  const [params, setParams] = useSearchParams();
  const asked = params.get('tab');
  const tab = tabs.some((entry) => entry.id === asked) ? asked : 'documents';

  // Switching tab keeps the agent being trained.
  const showTab = (id) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (id === 'documents') next.delete('tab');
        else next.set('tab', id);
        return next;
      },
      { replace: true },
    );

  return (
    <Tabs label="Training" value={tab} onChange={showTab} tabs={tabs}>
      <div className="pt-6">
        {tab === 'documents' ? <DocumentsTab /> : null}
        {tab === 'documents' ? documentsExtra : null}
        {tab === 'answers' ? <AnswersPage embedded /> : null}
        {tab === 'live-apis' ? <LiveApisPage embedded /> : null}
        {tab === 'data-sync' ? <DataSyncTab /> : null}
        {tab === 'databases' ? <DatabasesTab /> : null}
        {tab === 'prompt' ? <PersonaStudio embedded /> : null}
      </div>
    </Tabs>
  );
}

function DocumentsTab() {
  const config = useUploadConfig();
  // The agent comes from the URL, shared with every tab (see useAgentChoice).
  const overview = useAgentChoice();
  const { agents, agentId } = overview;

  if (config.isPending || overview.isPending) return <SkeletonRows rows={6} />;
  if (config.error) return <ErrorState error={config.error} onRetry={config.refetch} />;

  const { types, maxUploadMb, storage } = config.data;
  const accept = [...new Set(types.flatMap((entry) => entry.extensions))].join(',');
  const full = !storage.unlimited && storage.remainingBytes <= 0;

  return (
    <div className="space-y-6">
      <p className="text-sm text-ink-muted">
        Add the documents your agent should answer from. Each one is scanned, then queued for processing.
      </p>

      <StorageMeter storage={storage} />

      {agents.length === 0 ? (
        <Card>
          <CardBody>
            <EmptyState
              icon={Bot}
              title="No agent to train yet"
              description="Create an AI on My AI Agents first, then train it here."
            />
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardHeader
            title="Add documents"
            description="They go straight to storage — nothing is sent through the dashboard."
          />
          <CardBody className="space-y-4">
            <UploadZone
              agentId={agentId}
              accept={accept}
              maxUploadMb={maxUploadMb}
              disabled={full || !agentId}
              disabledReason={
                full
                  ? 'Your plan’s storage is full. Remove a document, or upgrade to add more.'
                  : 'Choose an agent to train first.'
              }
            />

            <TypeList types={types} />
          </CardBody>
        </Card>
      )}

      {agents.length > 0 ? (
        <Card>
          <CardHeader
            title="Add a website"
            description="Point at your documentation and it is read the same way an uploaded file is."
          />
          <CardBody>
            {/*
              Not gated on storage. A crawl stores extracted text, not a file,
              so a workspace whose file allowance is full can still add a site
              — and telling them otherwise would be simply wrong.
            */}
            <WebSourceForm
              agentId={agentId}
              disabled={!agentId}
              disabledReason="Choose an agent to train first."
            />
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}

/**
 * The storage meter (module 13.11).
 *
 * Shown before the upload zone, not after: somebody about to add a 40MB file
 * needs to know there are 12MB left *before* they wait for the upload to fail.
 */
function StorageMeter({ storage }) {
  if (storage.unlimited) {
    return (
      <p className="flex items-center gap-2 text-sm text-ink-muted">
        <HardDrive className="size-4 text-ink-subtle" aria-hidden />
        {formatBytes(storage.usedBytes)} stored · no limit on your plan
      </p>
    );
  }

  const nearlyFull = storage.percentUsed >= 80;
  const full = storage.remainingBytes <= 0;

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between text-sm">
        <span className="flex items-center gap-2 text-ink-muted">
          <HardDrive className="size-4 text-ink-subtle" aria-hidden />
          Storage
        </span>
        <span className="tabular-nums text-ink-muted">
          {formatBytes(storage.usedBytes)} of {storage.limitMb} MB
        </span>
      </div>

      <div className="h-1.5 overflow-hidden rounded-full bg-surface-sunken">
        <div
          className={`h-full rounded-full transition-[width] duration-500 ${
            full ? 'bg-danger' : nearlyFull ? 'bg-warning' : 'bg-brand-500'
          }`}
          style={{ width: `${storage.percentUsed}%` }}
        />
      </div>

      {full ? (
        <p className="rounded-lg border border-danger/30 bg-danger-soft p-3 text-sm text-danger">
          Your storage is full. Remove a document to make room, or upgrade your plan.
        </p>
      ) : nearlyFull ? (
        <p className="text-xs text-ink">
          {formatBytes(storage.remainingBytes)} left. Uploads will start failing once it runs out.
        </p>
      ) : null}
    </div>
  );
}

/** What can be uploaded, with the real per-type limits rather than one number. */
function TypeList({ types }) {
  const groups = [
    { key: 'documents', label: 'Documents' },
    { key: 'media', label: 'Images, audio and video' },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {groups.map((group) => {
        const rows = types.filter((entry) => entry.category === group.key);
        if (rows.length === 0) return null;

        return (
          <div key={group.key}>
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-ink-subtle">
              {group.label}
            </p>
            <ul className="space-y-1 text-xs text-ink-muted">
              {rows.map((entry) => (
                <li key={entry.type} className="flex justify-between gap-3">
                  <span className="truncate">{entry.extensions.join(', ')}</span>
                  <span className="shrink-0 tabular-nums text-ink-subtle">up to {entry.maxMb}MB</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
