import { Bot, Braces, Database, MessageSquare, Phone, ShieldCheck } from 'lucide-react';

import { Button } from '@/components/ui/Button.jsx';
import { Card } from '@/components/ui/Card.jsx';

const capabilities = [
  {
    icon: Bot,
    title: 'Train on your own material',
    body: 'PDFs, Word, Excel, slide decks, images, audio, video and your website — uploaded through a no-code studio, not a data pipeline you have to build.',
  },
  {
    icon: MessageSquare,
    title: 'Deploy anywhere it is needed',
    body: 'A website widget, WhatsApp, your support inbox, or a voice line. One trained agent, every channel your customers already use.',
  },
  {
    icon: Braces,
    title: 'Call it from your own code',
    body: 'Install the SDK, use your API key, and the same agent answers inside your product — the way you already call a foundation model.',
  },
  {
    icon: Database,
    title: 'Answer from live business data',
    body: 'Connect a read-only view of your database so the agent can answer about a real order, not just a document that describes one.',
  },
  {
    icon: Phone,
    title: 'Reports on request',
    body: 'Ask a question in plain language, get a formatted PDF, Excel workbook or slide deck back.',
  },
  {
    icon: ShieldCheck,
    title: 'Isolated by design',
    body: 'Your knowledge base lives in its own namespace. No blending with anyone else’s data, verified by automated isolation tests.',
  },
];

export function LandingPage() {
  return (
    <>
      <section className="mx-auto max-w-6xl px-6 pb-16 pt-20 md:pt-28">
        <p className="text-sm font-semibold uppercase tracking-wide text-brand-600">
          AI agents, as a service
        </p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-tight text-ink md:text-5xl">
          Your company’s knowledge, answering as an AI agent — on your site, your WhatsApp, your phone line
          and inside your product.
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-ink-muted">
          General-purpose assistants know everything except your business. Train an agent on your own
          documents and data, configure how it speaks, and deploy it through a GUI or an API — without
          building the retrieval stack yourself.
        </p>
        <div className="mt-9 flex flex-wrap gap-3">
          <Button to="/contact" size="lg">
            Book a demo
          </Button>
          <Button to="/docs" variant="secondary" size="lg">
            Read the API docs
          </Button>
        </div>
        <p className="mt-5 text-sm text-ink-subtle">
          Onboarding is guided: a short scoping call, a contract, then we activate your workspace with a plan
          that fits.
        </p>
      </section>

      <section className="border-y border-line bg-surface-sunken">
        <div className="mx-auto grid max-w-6xl gap-4 px-6 py-16 sm:grid-cols-2 lg:grid-cols-3">
          {capabilities.map(({ icon: Icon, title, body }) => (
            <Card key={title} className="p-6">
              <Icon className="size-5 text-brand-600" aria-hidden="true" />
              <h2 className="mt-4 text-sm font-semibold text-ink">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">{body}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-20">
        <h2 className="text-2xl font-semibold text-ink">How onboarding works</h2>
        <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['Talk to us', 'Tell us what your agent needs to know and where it should live.'],
            ['Agree a contract', 'We send it for signature, with the plan and setup scope written down.'],
            ['We activate you', 'Your workspace, first agent and API keys are provisioned on signature.'],
            ['Train and deploy', 'Upload your material, tune the persona, publish to your channels.'],
          ].map(([title, body], index) => (
            <li key={title}>
              <span className="grid size-8 place-items-center rounded-full bg-brand-600 text-sm font-semibold text-white">
                {index + 1}
              </span>
              <h3 className="mt-4 text-sm font-semibold text-ink">{title}</h3>
              <p className="mt-1.5 text-sm text-ink-muted">{body}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
