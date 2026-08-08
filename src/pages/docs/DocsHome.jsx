import { Card } from '@/components/ui/Card.jsx';

const snippets = [
  {
    language: 'Node.js',
    install: 'npm install @agent-platform/sdk',
    code: `import { AgentClient } from '@agent-platform/sdk';

const client = new AgentClient({ apiKey: process.env.AGENT_API_KEY });

const reply = await client.chat({
  agentId: 'agt_...',
  message: 'What is your return policy?',
});

console.log(reply.text, reply.citations);`,
  },
  {
    language: 'Python',
    install: 'pip install agent-platform',
    code: `from agent_platform import AgentClient

client = AgentClient(api_key=os.environ["AGENT_API_KEY"])

reply = client.chat(
    agent_id="agt_...",
    message="What is your return policy?",
)

print(reply.text, reply.citations)`,
  },
];

/**
 * The docs landing page. Written by hand; the endpoint reference under
 * /docs/endpoints is generated from the OpenAPI spec in Phase 27 so it can
 * never drift from the running API.
 */
export function DocsHome() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-ink">Getting started</h1>
      <p className="mt-3 text-sm leading-relaxed text-ink-muted">
        Your trained agent is reachable over a REST API and through official SDKs. Authentication uses an API
        key issued from <span className="font-medium text-ink">API Keys &amp; SDK</span> in your dashboard.
        Test keys hit the same endpoints against your draft agent version and are never billed.
      </p>

      <div className="mt-8 rounded-card border border-info/30 bg-info-soft px-5 py-4">
        <p className="text-sm text-ink">
          <span className="font-semibold">Before you start:</span> API keys are issued when an administrator
          activates your account. If you do not have one yet, your onboarding contact can arrange it.
        </p>
      </div>

      <h2 className="mt-10 text-lg font-semibold text-ink">Your first request</h2>
      <div className="mt-4 space-y-6">
        {snippets.map((snippet) => (
          <Card key={snippet.language} className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <span className="text-sm font-semibold text-ink">{snippet.language}</span>
              <code className="rounded bg-surface-sunken px-2 py-1 font-mono text-xs text-ink-muted">
                {snippet.install}
              </code>
            </div>
            <pre className="overflow-x-auto px-5 py-4">
              <code className="font-mono text-xs leading-relaxed text-ink">{snippet.code}</code>
            </pre>
          </Card>
        ))}
      </div>

      <h2 className="mt-10 text-lg font-semibold text-ink">Base URL and versioning</h2>
      <p className="mt-3 text-sm leading-relaxed text-ink-muted">
        Every endpoint lives under <code className="font-mono text-ink">/v1</code>. The v1 contract is frozen
        — new fields may be added, but nothing is removed or renamed without a new version and a published
        deprecation window.
      </p>

      <h2 className="mt-10 text-lg font-semibold text-ink">Errors</h2>
      <p className="mt-3 text-sm leading-relaxed text-ink-muted">
        Failures always return the same envelope, so you can branch on{' '}
        <code className="font-mono text-ink">error.code</code> rather than parsing messages:
      </p>
      <Card className="mt-4 overflow-hidden">
        <pre className="overflow-x-auto px-5 py-4">
          <code className="font-mono text-xs leading-relaxed text-ink">{`{
  "error": {
    "code": "QUOTA_EXCEEDED",
    "message": "You have used your plan allowance for this billing period.",
    "details": { "metric": "MESSAGES", "limit": 25000, "used": 25000 },
    "requestId": "6f1c…"
  }
}`}</code>
        </pre>
      </Card>
      <p className="mt-3 text-sm text-ink-muted">
        Always log <code className="font-mono text-ink">requestId</code> — it is what support needs to trace a
        specific failure.
      </p>
    </div>
  );
}
