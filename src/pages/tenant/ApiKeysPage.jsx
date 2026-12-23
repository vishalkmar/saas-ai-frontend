import { useState } from 'react';
import { AlertTriangle, Check, Copy, KeyRound, Plus, Trash2 } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states.jsx';
import { useApiKeys, useCreateApiKey, useRevokeApiKey } from '@/lib/api/api-keys.js';
import { useApiUsage } from '@/lib/api/usage.js';
import { formatCount } from '@/lib/format-usage.js';
import { useTenantOverview } from '@/lib/api/tenant.js';
import { useCan } from '@/lib/permissions.js';

/**
 * API Keys & SDK (module 26.07).
 *
 * ## The key is shown once, and the screen is honest about it
 *
 * Only a hash is stored, so a key that is lost is gone. That is stated before
 * the key is created, shown alongside it while it is on screen, and the panel
 * cannot be dismissed by clicking past it — because the failure mode is
 * somebody closing a dialog and losing a credential they cannot recover.
 *
 * ## Scopes are chosen, not defaulted to everything
 *
 * A new key starts with `chat` and nothing else. Every additional permission is
 * a deliberate click, and each one says what it actually allows — "train" means
 * this key can delete the customer's documents, which is worth spelling out
 * next to the checkbox rather than in a document nobody opens.
 */

const SCOPES = [
  { value: 'chat', label: 'Chat', description: 'Ask questions and close conversations.' },
  { value: 'read', label: 'Read', description: 'List agents and read transcripts.' },
  {
    value: 'train',
    label: 'Train',
    description: 'Add and delete documents. A key with this can erase your knowledge base.',
  },
  { value: 'reports', label: 'Reports', description: 'Read usage figures.' },
];

export function ApiKeysPage() {
  const can = useCan();
  const keys = useApiKeys();
  const overview = useTenantOverview();

  const [issued, setIssued] = useState(null);

  if (keys.isLoading) return <LoadingState label="Loading your keys…" />;
  if (keys.isError) return <ErrorState error={keys.error} onRetry={keys.refetch} />;

  const agents = overview.data?.agents?.list ?? [];
  const live = keys.data ?? [];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-ink">API Keys &amp; SDK</h1>
        <p className="mt-1 text-sm text-ink-muted">Talk to your agent from your own code.</p>
      </header>

      {issued ? <IssuedKey issued={issued} onDismiss={() => setIssued(null)} /> : null}

      {can('api_keys:manage') ? <CreateKey agents={agents} onIssued={setIssued} /> : null}
      <KeyList keys={live} mayRevoke={can('api_keys:manage')} />
      <Snippets />
    </div>
  );
}

// =============================================================================

/**
 * The key, once.
 *
 * Rendered above everything else and dismissed only by the button, so it cannot
 * be scrolled past or clicked away by accident.
 */
function IssuedKey({ issued, onDismiss }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(issued.key);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be refused. The key is on screen to be selected
      // by hand, so nothing is broken and nothing is reported.
    }
  };

  return (
    <Card role="region" aria-label="Your new key" className="border-warning">
      <CardHeader
        title="Copy this key now"
        description="It is stored only as a hash. Nobody — including us — can show it to you again."
      />
      <CardBody className="space-y-3">
        <div className="flex items-center gap-2">
          <code className="flex-1 overflow-x-auto rounded-lg bg-surface-sunken p-3 text-sm text-ink">
            {issued.key}
          </code>
          <Button variant="secondary" onClick={copy}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>

        <Button onClick={onDismiss} disabled={!copied}>
          {copied ? 'I have saved it' : 'Copy it first'}
        </Button>
      </CardBody>
    </Card>
  );
}

function CreateKey({ agents, onIssued }) {
  const create = useCreateApiKey();

  const [form, setForm] = useState({
    name: '',
    type: 'TEST',
    scopes: ['chat'],
    agentId: '',
  });

  const toggleScope = (scope) => {
    const next = form.scopes.includes(scope)
      ? form.scopes.filter((s) => s !== scope)
      : [...form.scopes, scope];

    setForm({ ...form, scopes: next });
  };

  const submit = () => {
    create.mutate(
      {
        name: form.name.trim(),
        type: form.type,
        scopes: form.scopes,
        // Omitted rather than sent empty: an empty string is not a uuid, and
        // "no agent" means "any agent in this workspace".
        ...(form.agentId ? { agentId: form.agentId } : {}),
      },
      {
        onSuccess: (response) => {
          onIssued(response.data);
          setForm({ name: '', type: 'TEST', scopes: ['chat'], agentId: '' });
        },
      },
    );
  };

  return (
    <Card role="region" aria-label="Create a key">
      <CardHeader title="Create a key" />
      <CardBody className="space-y-4">
        {create.isError ? <FormError>{create.error.message}</FormError> : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Name"
            hint="What this key is for. It is the only way to tell two keys apart later."
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
          />

          <Select
            label="Environment"
            hint="A test key proves your integration works: chat replies with a fixed “I am working” message — no AI call, no usage, nothing saved. A live key answers from your trained data."
            value={form.type}
            onChange={(event) => setForm({ ...form, type: event.target.value })}
            options={[
              { value: 'TEST', label: 'Test — sk_test_…' },
              { value: 'LIVE', label: 'Live — sk_live_…' },
            ]}
          />

          <Select
            label="Agent"
            hint="Tying a key to one agent means a leak reaches only that agent."
            value={form.agentId}
            onChange={(event) => setForm({ ...form, agentId: event.target.value })}
            options={[
              { value: '', label: 'Any agent in this workspace' },
              ...agents.map((agent) => ({ value: agent.id, label: agent.name })),
            ]}
          />
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">What it may do</legend>
          <div className="space-y-2">
            {SCOPES.map((scope) => (
              <label key={scope.value} className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={form.scopes.includes(scope.value)}
                  onChange={() => toggleScope(scope.value)}
                  aria-label={scope.label}
                />
                <span>
                  <span className="font-medium text-ink">{scope.label}</span>
                  <span className="block text-ink-muted">{scope.description}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <Button onClick={submit} disabled={create.isPending || !form.name.trim() || form.scopes.length === 0}>
          <Plus className="h-4 w-4" />
          Create key
        </Button>
      </CardBody>
    </Card>
  );
}

function KeyList({ keys, mayRevoke }) {
  // Calls per key (Phase 48.18), from the same totals as Usage → API usage.
  const usage = useApiUsage();
  const calls = usage.data ? new Map(usage.data.byKey.map((row) => [row.id, row])) : null;
  const revoke = useRevokeApiKey();
  const [confirming, setConfirming] = useState(null);

  if (keys.length === 0) {
    return (
      <Card>
        <EmptyState
          title="No keys yet"
          description="Create one above to start calling the API from your own code."
        />
      </Card>
    );
  }

  return (
    <Card role="region" aria-label="Your keys">
      <CardHeader title="Your keys" />
      <CardBody className="space-y-2">
        {keys.map((key) => (
          <div
            key={key.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line px-3 py-3"
          >
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-sm font-medium text-ink">
                <KeyRound className="h-4 w-4 text-ink-muted" />
                {key.name}
                <Badge tone={key.type === 'LIVE' ? 'success' : 'neutral'}>{key.type}</Badge>
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                <code>{key.keyPrefix}…</code> · {key.scopes.join(', ')} ·{' '}
                {key.lastUsedAt ? `last used ${new Date(key.lastUsedAt).toLocaleDateString()}` : 'never used'}
              </p>
              {calls ? (
                <p className="mt-0.5 text-xs text-ink-muted">
                  {formatCount(calls.get(key.id)?.callsThisMonth ?? 0)} calls this month ·{' '}
                  {formatCount(calls.get(key.id)?.callsThisWeek ?? 0)} in the last 7 days
                  {calls.get(key.id)?.errorsThisWeek ? ` · ${formatCount(calls.get(key.id).errorsThisWeek)} errors` : ''}
                </p>
              ) : null}
            </div>

            {mayRevoke &&
              (confirming === key.id ? (
                <div className="flex items-center gap-2">
                  {/*
                   * Revoking is instant and cannot be undone — anything using
                   * this key stops working the moment it is clicked. Worth one
                   * extra click.
                   */}
                  <span className="text-sm text-ink-muted">Anything using it stops working.</span>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => revoke.mutate(key.id, { onSuccess: () => setConfirming(null) })}
                    disabled={revoke.isPending}
                  >
                    Revoke
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setConfirming(null)}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirming(key.id)}
                  aria-label={`Revoke ${key.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                  Revoke
                </Button>
              ))}
          </div>
        ))}
      </CardBody>
    </Card>
  );
}

// =============================================================================

/**
 * Copy-paste snippets.
 *
 * `YOUR_API_KEY` rather than a real one, deliberately: a snippet carrying a
 * live key gets pasted into a public issue, a chat, or a commit. The base URL
 * is the real one, because that is the part somebody would otherwise get wrong.
 */
function Snippets() {
  const [language, setLanguage] = useState('node');

  const base = typeof window === 'undefined' ? '' : `${window.location.origin}/v1`;

  const samples = {
    node: {
      label: 'Node.js',
      install: 'npm install nexatechinnovationagent',
      code: `import { AgentClient } from 'nexatechinnovationagent';

const client = new AgentClient({
  apiKey: process.env.AGENT_API_KEY,
  baseUrl: '${base}',
});

const result = await client.ask('Do you deliver on Sundays?');

console.log(result.answer);

// A refusal is not an error — the agent declined to guess.
if (!result.answered) console.log('No answer:', result.reason);`,
    },
    python: {
      label: 'Python',
      install: 'pip install nexatechinnovationagent',
      code: `import os
from nexatechinnovationagent import AgentClient

client = AgentClient(
    api_key=os.environ["AGENT_API_KEY"],
    base_url="${base}",
)

result = client.ask("Do you deliver on Sundays?")

print(result["answer"])

# A refusal is not an error — the agent declined to guess.
if not result["answered"]:
    print("No answer:", result["reason"])`,
    },
    php: {
      label: 'PHP',
      install: 'composer require nexatechinnovationagent/sdk',
      code: `use NexatechInnovationAgent\\AgentClient;

$client = new AgentClient(getenv('AGENT_API_KEY'), [
    'base_url' => '${base}',
]);

$result = $client->ask('Do you deliver on Sundays?');

echo $result['answer'];

// A refusal is not an error — the agent declined to guess.
if (!$result['answered']) {
    echo 'No answer: ' . $result['reason'];
}`,
    },
    curl: {
      label: 'curl',
      install: null,
      code: `curl ${base}/chat \\
  -H "Authorization: Bearer $AGENT_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"question":"Do you deliver on Sundays?"}'`,
    },
  };

  const sample = samples[language];

  return (
    <Card role="region" aria-label="Start calling it">
      <CardHeader
        title="Start calling it"
        description="Replace AGENT_API_KEY with the key you created above."
      />
      <CardBody className="space-y-4">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Language">
          {Object.entries(samples).map(([value, entry]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={language === value}
              onClick={() => setLanguage(value)}
              className={`rounded-lg px-3 py-1.5 text-sm ${
                language === value
                  ? 'bg-brand-600 text-ink-inverse'
                  : 'border border-line text-ink-muted hover:text-ink'
              }`}
            >
              {entry.label}
            </button>
          ))}
        </div>

        {sample.install ? (
          <pre className="overflow-x-auto rounded-lg bg-surface-sunken p-3 text-xs text-ink">
            <code>{sample.install}</code>
          </pre>
        ) : null}

        <pre className="overflow-x-auto rounded-lg bg-surface-sunken p-3 text-xs text-ink">
          <code>{sample.code}</code>
        </pre>

        <p className="flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-ink">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          Keep the key on your server. Anything you put in a browser is public — use the website widget for
          that instead.
        </p>
      </CardBody>
    </Card>
  );
}
