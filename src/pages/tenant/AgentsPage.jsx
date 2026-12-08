import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bot, Check, Copy, GraduationCap, KeyRound, MessageSquare, Pencil, Plus, Trash2 } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody } from '@/components/ui/Card.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import {
  useAiAgents,
  useCreateAgent,
  useDeleteAgent,
  useIssueAgentKey,
  useUpdateAgent,
} from '@/lib/api/agents.js';
import { useCan } from '@/lib/permissions.js';

/**
 * My AI Agents (2026-12-07, at the owner's request).
 *
 * A workspace can run up to five agents, each trained on its own data. Making
 * one issues its own test and live keys in the same step, so the agent is ready
 * to integrate the moment it exists; "Train" opens the Training Studio on that
 * agent alone.
 */
export function AgentsPage() {
  const can = useCan();
  const agents = useAiAgents();
  const [creating, setCreating] = useState(false);
  const [credentials, setCredentials] = useState(null);
  const [renaming, setRenaming] = useState(null);

  if (agents.isPending) {
    return (
      <Shell>
        <SkeletonRows rows={4} />
      </Shell>
    );
  }
  if (agents.error) {
    return (
      <Shell>
        <ErrorState error={agents.error} onRetry={agents.refetch} />
      </Shell>
    );
  }

  const { agents: list, limit } = agents.data;
  const full = list.length >= limit;

  return (
    <Shell
      meta={`${list.length} of ${limit} used`}
      action={
        can('agents:create') ? (
          <Button onClick={() => setCreating(true)} disabled={full}>
            <Plus className="size-4" aria-hidden />
            Create AI
          </Button>
        ) : null
      }
    >
      {full ? (
        <p className="rounded-lg border border-line bg-surface-sunken p-3 text-sm text-ink-muted">
          {limit >= 5
            ? 'You have 5 AI agents, the most a workspace can have. Delete one to create another.'
            : `Your plan allows ${limit} AI agent${limit === 1 ? '' : 's'}. Upgrade to create more — up to 5.`}
        </p>
      ) : null}

      {list.length === 0 ? (
        <Card>
          <CardBody>
            <EmptyState
              icon={Bot}
              title="No AI agents yet"
              description="Create your first AI, give it a name, then train it on your own data."
              action={
                can('agents:create') ? <Button onClick={() => setCreating(true)}>Create AI</Button> : null
              }
            />
          </CardBody>
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {list.map((agent) => (
            <li key={agent.id}>
              <AgentCard
                agent={agent}
                onRename={() => setRenaming(agent)}
                onKey={(issued) => setCredentials({ agent, secrets: [issued] })}
              />
            </li>
          ))}
        </ul>
      )}

      {creating ? (
        <CreateAgentDialog
          onClose={() => setCreating(false)}
          onCreated={(result) => {
            setCreating(false);
            setCredentials(result);
          }}
        />
      ) : null}
      {renaming ? <RenameDialog agent={renaming} onClose={() => setRenaming(null)} /> : null}
      {credentials ? (
        <CredentialsDialog credentials={credentials} onClose={() => setCredentials(null)} />
      ) : null}
    </Shell>
  );
}

function Shell({ meta, action, children }) {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <PageHeader
        title="My AI Agents"
        description="Create up to 5 AI agents. Each one has its own name, its own training and its own API keys — integrate each wherever you like, and they never answer for each other."
        meta={meta}
        actions={action}
      />
      {children}
    </div>
  );
}

const KEY_LABELS = { LIVE: 'Live', TEST: 'Test', PUBLIC_WIDGET: 'Widget' };

// =============================================================================

function AgentCard({ agent, onRename, onKey }) {
  const can = useCan();
  const confirm = useConfirm();
  const toast = useToast();
  const remove = useDeleteAgent();
  const issue = useIssueAgentKey();

  const stats = [
    { label: 'Documents', value: agent.counts.documents },
    { label: 'Trained answers', value: agent.counts.answers },
    { label: 'Live APIs', value: agent.counts.liveApis },
    { label: 'Conversations', value: agent.counts.conversations },
  ];

  const newKey = (type) =>
    issue.mutate(
      { id: agent.id, type },
      {
        onSuccess: onKey,
        onError: (error) => toast.error('Could not create the key', { description: error.message }),
      },
    );

  const deleteAgent = async () => {
    const ok = await confirm({
      title: `Delete ${agent.name}?`,
      description:
        'Its API keys stop working immediately, and websites using them stop getting answers. Its training is no longer used. This cannot be undone.',
      confirmLabel: 'Delete AI',
      destructive: true,
    });
    if (!ok) return;
    remove.mutate(agent.id, {
      onSuccess: () => toast.success(`${agent.name} deleted`),
      onError: (error) => toast.error('Could not delete', { description: error.message }),
    });
  };

  return (
    <Card className="flex h-full flex-col">
      <CardBody className="flex flex-1 flex-col gap-4">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-link">
            <Bot className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-semibold text-ink">{agent.name}</h2>
              {agent.isDefault ? <Badge tone="brand">Default</Badge> : null}
              <Badge>{agent.status}</Badge>
            </div>
            <CopyLine label="Agent ID" value={agent.id} />
          </div>
          {can('agents:update') ? (
            <Button variant="ghost" size="sm" onClick={onRename} aria-label={`Rename ${agent.name}`}>
              <Pencil className="size-4" aria-hidden />
            </Button>
          ) : null}
        </div>

        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-lg bg-surface-sunken px-3 py-2">
              <dt className="text-xs text-ink-muted">{stat.label}</dt>
              <dd className="text-lg font-semibold tabular-nums text-ink">{stat.value}</dd>
            </div>
          ))}
        </dl>

        <div>
          <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-subtle">
            <KeyRound className="size-3.5" aria-hidden />
            API keys
          </p>
          {agent.keys.length === 0 ? (
            <p className="text-sm text-ink-muted">No active keys. Create one to integrate this AI.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {agent.keys.map((key) => (
                <li key={key.id} className="flex items-center gap-2">
                  <Badge tone={key.type === 'LIVE' ? 'success' : 'neutral'}>
                    {KEY_LABELS[key.type] ?? key.type}
                  </Badge>
                  <code className="text-ink-muted">{key.keyPrefix}…</code>
                </li>
              ))}
            </ul>
          )}
          {can('agents:manage_keys') ? (
            <div className="mt-2 flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => newKey('TEST')} disabled={issue.isPending}>
                New test key
              </Button>
              <Button variant="secondary" size="sm" onClick={() => newKey('LIVE')} disabled={issue.isPending}>
                New live key
              </Button>
            </div>
          ) : null}
        </div>

        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line pt-4">
          {can('answers:read') ? (
            <Button to={`/app/training?agent=${agent.id}`}>
              <GraduationCap className="size-4" aria-hidden />
              Train
            </Button>
          ) : null}
          {can('playground:use') ? (
            <Button variant="secondary" to={`/app/playground?agent=${agent.id}`}>
              <MessageSquare className="size-4" aria-hidden />
              Try it
            </Button>
          ) : null}
          {can('agents:delete') ? (
            <Button
              variant="ghost"
              className="ml-auto text-danger"
              onClick={deleteAgent}
              disabled={remove.isPending}
            >
              <Trash2 className="size-4" aria-hidden />
              Delete
            </Button>
          ) : null}
        </div>
      </CardBody>
    </Card>
  );
}

function CopyLine({ label, value }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Refused clipboard access: the value is on screen to select by hand.
    }
  };
  return (
    <p className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-ink-muted">
      <span className="shrink-0">{label}</span>
      <code className="truncate">{value}</code>
      <button
        type="button"
        onClick={copy}
        className="shrink-0 rounded p-0.5 text-ink-subtle hover:text-ink"
        aria-label={`Copy ${label}`}
      >
        {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      </button>
    </p>
  );
}

// =============================================================================

function CreateAgentDialog({ onClose, onCreated }) {
  const create = useCreateAgent();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const submit = (event) => {
    event.preventDefault();
    create.mutate(
      { name: name.trim(), ...(description.trim() ? { description: description.trim() } : {}) },
      { onSuccess: onCreated },
    );
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Create a new AI"
      description="Give it a name. Its own test and live API keys are created with it."
    >
      <form onSubmit={submit} className="space-y-4">
        <Field
          label="AI name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. Support Assistant"
          maxLength={60}
          autoFocus
          required
        />
        <Field
          label="What is it for? (optional)"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Answers questions about our travel packages"
          maxLength={240}
        />
        {create.error ? <FormError>{create.error.message}</FormError> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={create.isPending || name.trim().length < 2}>
            {create.isPending ? 'Creating…' : 'Create AI'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function RenameDialog({ agent, onClose }) {
  const update = useUpdateAgent();
  const [name, setName] = useState(agent.name);

  const submit = (event) => {
    event.preventDefault();
    update.mutate({ id: agent.id, name: name.trim() }, { onSuccess: onClose });
  };

  return (
    <Dialog open onClose={onClose} title="Rename AI" size="sm">
      <form onSubmit={submit} className="space-y-4">
        <Field
          label="AI name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={60}
          autoFocus
          required
        />
        {update.error ? <FormError>{update.error.message}</FormError> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={update.isPending || name.trim().length < 2}>
            Save
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/**
 * The keys, once.
 *
 * Only a hash is stored, so this is the one time they can be copied. The dialog
 * cannot be clicked away; it closes from its own button.
 */
function CredentialsDialog({ credentials, onClose }) {
  const navigate = useNavigate();
  const { agent, secrets } = credentials;
  const base = typeof window === 'undefined' ? '' : `${window.location.origin}/v1`;
  const sample = secrets.find((secret) => secret.type === 'TEST') ?? secrets[0];

  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={false}
      size="lg"
      title={`${agent.name} — your credentials`}
      description="Copy the keys now. They are stored only as a hash: nobody, including us, can show them again."
    >
      <div className="space-y-4">
        <dl className="space-y-3">
          <Credential label="AI name" value={agent.name} />
          <Credential label="Agent ID" value={agent.id} />
          {secrets.map((secret) => (
            <Credential
              key={secret.id}
              label={
                secret.type === 'LIVE'
                  ? 'Live key — real answers from this AI’s training'
                  : 'Test key — replies “I am working”'
              }
              value={secret.key}
            />
          ))}
          <Credential label="API base URL" value={base} />
        </dl>

        <div>
          <p className="mb-1 text-xs font-medium uppercase tracking-wide text-ink-subtle">Use it (Node.js)</p>
          <pre className="overflow-x-auto rounded-lg bg-surface-sunken p-3 text-xs text-ink">
            {`import { AgentClient } from '@agentsaas/sdk';

const client = new AgentClient({
  apiKey: process.env.AGENT_API_KEY, // ${sample.key.slice(0, 12)}…
  baseUrl: '${base}',
});

const result = await client.ask('Hello!');
console.log(result.answer);`}
          </pre>
          <p className="mt-1 text-xs text-ink-muted">
            Each key only ever answers as <strong>{agent.name}</strong>. More languages are in the{' '}
            <Link to="/docs/sdks" className="text-link underline">
              developer docs
            </Link>
            .
          </p>
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          <Button variant="secondary" onClick={onClose}>
            I have saved them
          </Button>
          <Button
            onClick={() => {
              onClose();
              navigate(`/app/training?agent=${agent.id}`);
            }}
          >
            <GraduationCap className="size-4" aria-hidden />
            Train this AI
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function Credential({ label, value }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Refused clipboard access: the value is on screen to select by hand.
    }
  };
  return (
    <div>
      <dt className="mb-1 text-xs text-ink-muted">{label}</dt>
      <dd className="flex items-center gap-2">
        <code className="flex-1 overflow-x-auto whitespace-nowrap rounded-lg bg-surface-sunken p-2 text-sm text-ink">
          {value}
        </code>
        <Button variant="secondary" size="sm" onClick={copy} aria-label={`Copy ${label}`}>
          {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </dd>
    </div>
  );
}
