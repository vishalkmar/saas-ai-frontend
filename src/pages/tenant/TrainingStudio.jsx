import { useEffect, useState } from 'react';
import { Bot, HardDrive } from 'lucide-react';

import { UploadZone } from '@/components/UploadZone.jsx';
import { WebSourceForm } from '@/components/WebSourceForm.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { useUploadConfig } from '@/lib/api/training.js';
import { useTenantOverview } from '@/lib/api/tenant.js';
import { formatBytes } from '@/lib/format.js';

/**
 * AI Training Studio — the upload half (modules 13.01, 13.08, 13.11).
 *
 * Parsing, personas and the playground arrive in later phases; what this screen
 * does today is take files and show them entering the pipeline. It says so, so
 * a customer is not left looking for the rest of a studio that is not built.
 */
export function TrainingStudio() {
  const config = useUploadConfig();
  const overview = useTenantOverview(30);
  const [agentId, setAgentId] = useState('');

  const agents = overview.data?.agents?.list ?? [];

  // Pick the default agent as soon as one is known, so the common case — one
  // agent, which is every new workspace — needs no selection at all.
  useEffect(() => {
    if (!agentId && agents.length > 0) {
      setAgentId((agents.find((agent) => agent.isDefault) ?? agents[0]).id);
    }
  }, [agents, agentId]);

  if (config.isPending || overview.isPending) return <SkeletonRows rows={6} />;
  if (config.error) return <ErrorState error={config.error} onRetry={config.refetch} />;

  const { types, maxUploadMb, storage } = config.data;
  const accept = [...new Set(types.flatMap((entry) => entry.extensions))].join(',');
  const full = !storage.unlimited && storage.remainingBytes <= 0;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Training Studio</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Add the documents your agent should answer from. Each one is scanned, then queued for processing.
        </p>
      </header>

      <StorageMeter storage={storage} />

      {agents.length === 0 ? (
        <Card>
          <CardBody>
            <EmptyState
              icon={Bot}
              title="No agent to train yet"
              description="Your first agent is created when your workspace is activated. Contact us if this looks wrong."
            />
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardHeader
            title="Add documents"
            description="They go straight to storage — nothing is sent through the dashboard."
            action={
              agents.length > 1 ? (
                <label className="flex items-center gap-2 text-sm">
                  <span className="text-slate-500">Agent</span>
                  <select
                    value={agentId}
                    onChange={(event) => setAgentId(event.target.value)}
                    className="rounded-lg border border-slate-200 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    {agents.map((agent) => (
                      <option key={agent.id} value={agent.id}>
                        {agent.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null
            }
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
      <p className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
        <HardDrive className="size-4 text-slate-400" aria-hidden />
        {formatBytes(storage.usedBytes)} stored · no limit on your plan
      </p>
    );
  }

  const nearlyFull = storage.percentUsed >= 80;
  const full = storage.remainingBytes <= 0;

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between text-sm">
        <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
          <HardDrive className="size-4 text-slate-400" aria-hidden />
          Storage
        </span>
        <span className="tabular-nums text-slate-500">
          {formatBytes(storage.usedBytes)} of {storage.limitMb} MB
        </span>
      </div>

      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div
          className={`h-full rounded-full transition-[width] duration-500 ${
            full ? 'bg-red-500' : nearlyFull ? 'bg-amber-500' : 'bg-indigo-500'
          }`}
          style={{ width: `${storage.percentUsed}%` }}
        />
      </div>

      {full ? (
        <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          Your storage is full. Remove a document to make room, or upgrade your plan.
        </p>
      ) : nearlyFull ? (
        <p className="text-xs text-amber-700 dark:text-amber-400">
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
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-400">{group.label}</p>
            <ul className="space-y-1 text-xs text-slate-500">
              {rows.map((entry) => (
                <li key={entry.type} className="flex justify-between gap-3">
                  <span className="truncate">{entry.extensions.join(', ')}</span>
                  <span className="shrink-0 tabular-nums text-slate-400">up to {entry.maxMb}MB</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
