import {
  ArrowRight,
  BarChart3,
  Bot,
  BrainCircuit,
  Check,
  Code2,
  Database,
  FileStack,
  Globe,
  Inbox,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  MessagesSquare,
  Phone,
  PlugZap,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
} from 'lucide-react';
import { useEffect, useState } from 'react';

import { SiteButton } from '@/components/marketing/SiteButton.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { api } from '@/lib/api-client.js';
import { useSite, whatsappLink } from '@/lib/site.js';
import { safeHref } from '@/lib/safe-url.js';

/**
 * The public home page (Phase 41).
 *
 * Every claim here is something the platform does today: the features grid
 * maps to screens that exist (agents, training studio, bots, inbox, live
 * APIs, team roles, reports), and the code sample is the real SDK call from
 * the developer docs. No invented customers, logos or numbers.
 */

const FEATURES = [
  {
    icon: BrainCircuit,
    title: 'AI agents with their own voice',
    body: 'Create up to five agents per workspace, each with its own persona, tone, languages and system prompt. Draft, preview and publish changes safely.',
  },
  {
    icon: FileStack,
    title: 'Train on your own documents',
    body: 'Upload PDFs, Word, Excel, slide decks, images, audio, video or a website. The agent learns from your material, not from the internet.',
  },
  {
    icon: Sparkles,
    title: 'Built-in RAG, with sources',
    body: 'Retrieval-augmented answers out of the box: every reply is grounded in your knowledge base and can show where it came from. No vector database to run.',
  },
  {
    icon: Workflow,
    title: 'Visual bot flow builder',
    body: 'Drag in messages, buttons, questions, conditions, delays and API calls. Hand a conversation to a person when the flow says so.',
  },
  {
    icon: PlugZap,
    title: 'Connect your APIs',
    body: 'Let an agent fetch live answers — order status, stock, bookings — from your own endpoints, tested from the dashboard before it goes live.',
  },
  {
    icon: Inbox,
    title: 'One inbox for every chat',
    body: 'Every conversation from every channel in one place. Watch the AI answer, step in with a reply, assign, add notes and close.',
  },
  {
    icon: Database,
    title: 'Answers from live data',
    body: 'Connect a read-only database view so the agent answers about a real order or account, with every query logged and checked.',
  },
  {
    icon: Users,
    title: 'Team members and roles',
    body: 'Invite your team, build your own roles from fine-grained permissions, and give one person more or less than their role. Two-step sign-in included.',
  },
  {
    icon: BarChart3,
    title: 'Reports on request',
    body: 'Ask a question in plain words and get a formatted PDF, Excel workbook or slide deck back — from your conversations or your data.',
  },
];

const CHANNELS = [
  { icon: Globe, name: 'Website widget', body: 'One line of script on any site.' },
  { icon: MessageCircle, name: 'WhatsApp', body: 'Your business number, official API.' },
  { icon: Send, name: 'Telegram', body: 'A bot your customers already use.' },
  { icon: Mail, name: 'Email', body: 'Draft or auto-send replies from your inbox.' },
  { icon: Phone, name: 'Voice', body: 'Answer calls and transfer to a person.' },
  { icon: Code2, name: 'API & SDKs', body: 'Node, Python, PHP and more.' },
];

const STEPS = [
  {
    title: 'Train',
    body: 'Upload documents, add websites and question–answer pairs. The knowledge base builds itself.',
  },
  {
    title: 'Shape',
    body: 'Give your agent a persona and rules, design bot flows, and connect the APIs it may call.',
  },
  {
    title: 'Connect',
    body: 'Switch on the channels you need: website, WhatsApp, Telegram, email, voice or your own app.',
  },
  {
    title: 'Go live and improve',
    body: 'Watch conversations in the inbox, step in when needed, and learn from reports.',
  },
];

const FAQ = [
  [
    'Do I need developers to use it?',
    'No. Training, bot flows, channels and team management are all done from the dashboard. Developers can use the API and SDKs when they want the agent inside their own product.',
  ],
  [
    'Is my data kept separate from other customers?',
    'Yes. Every workspace has its own isolated knowledge base, and the isolation is checked by automated tests on every release. Your data is never used to answer anyone else.',
  ],
  [
    'Which channels can the agent answer on?',
    'Your website (a one-line widget), WhatsApp, Telegram, email and voice, plus any app of yours through the REST API and SDKs — one trained agent for all of them.',
  ],
  [
    'Can a person take over a conversation?',
    'Yes. Every conversation appears in the shared inbox, where your team can step in, reply, assign it to a colleague and hand it back to the AI.',
  ],
  [
    'Can the agent look up live information?',
    'Yes. Connect your own APIs or a read-only database view, and the agent can answer about real orders, bookings or accounts instead of only documents.',
  ],
  [
    'How do we get started?',
    'Book a demo or message us on WhatsApp. We set up your workspace on the plan that fits, and you can train your first agent the same day.',
  ],
];

export function LandingPage() {
  const site = useSite();
  useEffect(() => {
    document.title = `${site.company.productName} — AI agents, bots and automations | ${site.company.name}`;
  }, [site.company.name, site.company.productName]);
  const chat = whatsappLink(
    site.contact.whatsapp,
    `Hi ${site.company.name}, I would like a demo of ${site.company.productName}.`,
  );

  return (
    <>
      <Hero site={site} chat={chat} />
      <ChannelStrip />
      <Features />
      <HowItWorks />
      <FlowShowcase />
      <Developers />
      <Security />
      <Faq />
      <Contact site={site} />
      <FinalCta chat={chat} />
    </>
  );
}

// -----------------------------------------------------------------------------

function SectionHeading({ eyebrow, title, body, center = true, invert = false }) {
  return (
    <div className={center ? 'mx-auto max-w-2xl text-center' : 'max-w-xl'}>
      <p
        className={`text-xs font-semibold uppercase tracking-[0.18em] ${invert ? 'text-site-deep-ink/70' : 'text-link'}`}
      >
        {eyebrow}
      </p>
      <h2
        className={`mt-4 font-display text-3xl font-medium leading-tight tracking-tight md:text-[2.6rem] ${
          invert ? 'text-site-deep-ink' : 'text-ink'
        }`}
      >
        {title}
      </h2>
      {body ? (
        <p
          className={`mt-4 text-base leading-7 md:text-lg ${invert ? 'text-site-deep-ink/80' : 'text-ink-muted'}`}
        >
          {body}
        </p>
      ) : null}
    </div>
  );
}

/** A soft card, the website's basic surface. */
function Panel({ className = '', children }) {
  return (
    <div
      className={`rounded-2xl border border-line bg-surface-raised shadow-[0_1px_2px_rgb(0_0_0/0.04)] ${className}`}
    >
      {children}
    </div>
  );
}

function IconBadge({ icon: Icon }) {
  return (
    <span className="grid size-10 place-items-center rounded-xl border border-line bg-surface text-link">
      <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
    </span>
  );
}

function Hero({ site, chat }) {
  return (
    <section className="border-b border-line bg-surface-sunken">
      <div className="mx-auto grid max-w-7xl items-center gap-14 px-6 pb-20 pt-14 md:pt-20 lg:grid-cols-[1.05fr_1fr]">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-line-strong px-3.5 py-1 text-xs font-medium text-ink">
            <span className="size-1.5 rounded-full bg-site-deep" aria-hidden="true" />
            AI agents for modern businesses
          </p>
          <h1 className="mt-6 font-display text-[2.6rem] font-medium leading-[1.05] tracking-tight text-ink md:text-6xl lg:text-[4.2rem]">
            AI agents that know your business, on{' '}
            <em className="font-medium italic text-link underline decoration-2 underline-offset-[10px]">
              every channel
            </em>
            .
          </h1>
          <p className="mt-6 max-w-xl text-[17px] leading-8 text-ink-muted">
            Train an agent on your own documents, design conversations with a visual flow builder, connect
            your APIs, and go live on your website, WhatsApp, Telegram, email and voice — from one dashboard,
            without building the AI stack yourself.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <SiteButton to="/contact" size="lg">
              Book a demo
              <ArrowRight className="size-4" aria-hidden="true" />
            </SiteButton>
            {chat ? (
              <SiteButton href={chat} variant="outline" size="lg" target="_blank">
                <MessageCircle className="size-4" aria-hidden="true" />
                Chat on WhatsApp
              </SiteButton>
            ) : null}
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-muted">
            {['No-code setup', 'Multi-channel', 'Use it with your own data'].map((item) => (
              <li key={item} className="flex items-center gap-2">
                <Check className="size-4 text-link" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
          <p className="mt-6 text-xs text-ink-subtle">A product by {site.company.name}</p>
        </div>

        <LaptopMock productName={site.company.productName} />
      </div>
    </section>
  );
}

/** The product on a laptop, drawn in markup so it follows the theme. */
function LaptopMock({ productName }) {
  return (
    <div className="relative mx-auto w-full max-w-xl" aria-hidden="true">
      <div className="rounded-t-[1.4rem] border-[10px] border-b-[14px] border-ink/90 bg-surface-raised shadow-2xl">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <span className="grid size-7 place-items-center rounded-full bg-site-deep text-site-deep-ink">
            <Bot className="size-3.5" />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold text-ink">{productName}</p>
            <p className="text-[11px] text-ink-muted">Your AI business assistant</p>
          </div>
          <span className="ml-auto flex items-center gap-1 text-[11px] text-ink-muted">
            <span className="size-1.5 rounded-full bg-success" /> Online
          </span>
        </div>
        <div className="space-y-3 bg-surface px-4 py-5 text-[13px]">
          <p className="max-w-[75%] rounded-2xl rounded-tl-md border border-line bg-surface-raised px-3.5 py-2.5 text-ink">
            How can I help you today?
          </p>
          <p className="ml-auto max-w-[80%] rounded-2xl rounded-tr-md bg-site-deep px-3.5 py-2.5 text-site-deep-ink">
            Can I train an agent on my documents and use it on WhatsApp too?
          </p>
          <div className="max-w-[85%] rounded-2xl rounded-tl-md border border-line bg-surface-raised px-3.5 py-2.5 text-ink">
            Yes. Upload your files in the Training Studio, then switch on WhatsApp under Integrations — the
            same agent answers there.
            <p className="mt-2 flex flex-wrap gap-1.5">
              <span className="rounded-full bg-surface-sunken px-2 py-0.5 text-[11px] text-ink-muted">
                Getting-started.pdf · p.3
              </span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {['Train my agent', 'Pricing', 'Use cases'].map((label) => (
              <span
                key={label}
                className="rounded-full border border-line-strong px-3 py-1 text-[11px] font-medium text-ink"
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>
      {/* The laptop's base. */}
      <div className="mx-auto h-3 w-[112%] -translate-x-[5.4%] rounded-b-2xl bg-ink/80 shadow-lg" />
      <div className="mx-auto h-1.5 w-1/4 rounded-b-xl bg-ink/60" />
    </div>
  );
}

function ChannelStrip() {
  return (
    <section id="channels" className="scroll-mt-20">
      <div className="mx-auto max-w-7xl px-6 py-16">
        <p className="text-center text-sm font-medium text-ink">
          Use the same agent, live wherever your customers are
        </p>
        <ul className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {CHANNELS.map((channel) => (
            <li key={channel.name}>
              <Panel className="h-full p-5 text-center transition hover:-translate-y-0.5 hover:shadow-md">
                <channel.icon className="mx-auto size-6 text-ink" strokeWidth={1.5} aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-ink">{channel.name}</p>
                <p className="mt-0.5 text-xs text-ink-muted">{channel.body}</p>
              </Panel>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section id="features" className="scroll-mt-20 border-y border-line bg-surface-sunken">
      <div className="mx-auto max-w-7xl px-6 py-24">
        <SectionHeading
          eyebrow="Everything in one platform"
          title="Build, train and run AI agents — end to end"
          body="From the first document you upload to the conversations your team relies on, every piece is already built."
        />
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <Panel key={feature.title} className="p-7 transition hover:-translate-y-0.5 hover:shadow-md">
              <IconBadge icon={feature.icon} />
              <h3 className="mt-5 text-[17px] font-semibold text-ink">{feature.title}</h3>
              <p className="mt-2 text-sm leading-6 text-ink-muted">{feature.body}</p>
            </Panel>
          ))}
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-20">
      <div className="mx-auto max-w-7xl px-6 py-24">
        <SectionHeading
          eyebrow="How it works"
          title="From your documents to a live agent in four steps"
          body="No retrieval pipeline to assemble, no servers to run. Just a clear flow — from your data to a working agent."
        />
        <ol className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <Panel className="h-full p-7">
                <span className="font-display text-4xl font-medium text-link">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3 className="mt-4 text-[17px] font-semibold text-ink">{step.title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink-muted">{step.body}</p>
              </Panel>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function FlowShowcase() {
  const nodes = [
    { label: 'Ask a quick question', tone: 'bg-danger-soft' },
    { label: 'Get data from your API', tone: 'bg-info-soft' },
    { label: 'Apply logic and set conditions', tone: 'bg-success-soft' },
    { label: 'Respond with a final answer', tone: 'bg-warning-soft' },
  ];
  return (
    <section className="border-y border-line bg-surface-sunken">
      <div className="mx-auto grid max-w-7xl items-center gap-14 px-6 py-24 lg:grid-cols-2">
        <div>
          <SectionHeading
            center={false}
            eyebrow="Conversation design"
            title="Design the conversation, let the AI fill the gaps"
            body="Guide customers with questions, buttons and conditions where you need certainty, call your APIs for live answers, and let the AI agent handle everything in between."
          />
          <ul className="mt-8 space-y-3.5 text-[15px] text-ink-muted">
            {[
              'Drag-and-drop builder for multi-step conversations',
              'Questions, buttons, ratings, dates, conditions and delays',
              'API call steps with success and failure paths',
              'Test any flow in the editor before you publish it',
            ].map((item) => (
              <li key={item} className="flex gap-3">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-site-deep text-site-deep-ink">
                  <Check className="size-3" aria-hidden="true" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>
        <Panel className="p-7 shadow-xl" aria-hidden="true">
          <p className="font-display text-xl font-medium text-ink">Conversation flow</p>
          <div className="mt-6">
            {nodes.map((node, index) => (
              <div key={node.label}>
                <div
                  className={`flex items-center gap-3 rounded-xl px-4 py-3.5 text-sm font-medium text-ink ${node.tone}`}
                >
                  <Workflow className="size-4 opacity-70" />
                  {node.label}
                </div>
                {index < nodes.length - 1 ? <div className="ml-7 h-4 w-px bg-line-strong" /> : null}
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </section>
  );
}

const SNIPPET = `import { AgentClient } from 'nexatechinnovationagent';

const client = new AgentClient({ apiKey: process.env.AGENT_API_KEY });

const result = await client.ask('What is your returns policy?');

console.log(result.answer);
console.log(result.citations.map((c) => c.label));`;

function Developers() {
  return (
    <section className="bg-site-deep">
      <div className="mx-auto grid max-w-7xl items-center gap-14 px-6 py-24 lg:grid-cols-2">
        <div>
          <SectionHeading
            invert
            center={false}
            eyebrow="Embed AI anywhere"
            title="Put the same agent inside your own product"
            body="A REST API with SDKs for Node.js, Python, PHP, Ruby, Go and .NET. Ask questions, stream answers, manage documents and read usage — with scoped API keys and signed webhooks."
          />
          <div className="mt-8">
            <SiteButton to="/docs" variant="light">
              Read the docs
              <ArrowRight className="size-4" aria-hidden="true" />
            </SiteButton>
          </div>
        </div>
        <div className="overflow-hidden rounded-2xl bg-surface-raised shadow-2xl">
          <div className="flex gap-1.5 border-b border-line px-4 py-3" aria-hidden="true">
            <span className="size-2.5 rounded-full bg-danger" />
            <span className="size-2.5 rounded-full bg-warning" />
            <span className="size-2.5 rounded-full bg-success" />
          </div>
          <pre className="whitespace-pre-wrap break-words p-6 text-[13px] leading-7 text-ink">
            <code>{SNIPPET}</code>
          </pre>
        </div>
      </div>
    </section>
  );
}

function Security() {
  const points = [
    {
      icon: Lock,
      title: 'Isolated by workspace',
      body: 'Each workspace has its own knowledge base. Nothing is shared between customers.',
    },
    {
      icon: KeyRound,
      title: 'Role-based access',
      body: 'Fine-grained permissions, custom roles and per-person access for your team.',
    },
    {
      icon: ShieldCheck,
      title: 'Secure sign-in',
      body: 'Optional two-step sign-in, lockout after repeated failures, and sessions you can end.',
    },
    {
      icon: MessagesSquare,
      title: 'A full audit trail',
      body: 'Who changed what and when, kept for every important action.',
    },
  ];
  return (
    <section>
      <div className="mx-auto max-w-7xl px-6 py-24">
        <SectionHeading
          eyebrow="Enterprise-ready control"
          title="Built for businesses that take their data seriously"
          body="Access control, isolation and audit are built in, so you can scale with confidence."
        />
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {points.map((point) => (
            <Panel key={point.title} className="p-7">
              <IconBadge icon={point.icon} />
              <h3 className="mt-5 font-semibold text-ink">{point.title}</h3>
              <p className="mt-2 text-sm leading-6 text-ink-muted">{point.body}</p>
            </Panel>
          ))}
        </div>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section className="border-y border-line bg-surface-sunken">
      <div className="mx-auto max-w-3xl px-6 py-24">
        <SectionHeading eyebrow="Questions" title="Frequently asked" />
        <Panel className="mt-12 divide-y divide-line">
          {FAQ.map(([question, answer]) => (
            <details key={question} className="group px-6 py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium text-ink">
                {question}
                <span
                  className="grid size-6 shrink-0 place-items-center rounded-full border border-line text-ink-muted transition group-open:rotate-45"
                  aria-hidden="true"
                >
                  +
                </span>
              </summary>
              <p className="mt-3 pr-10 text-sm leading-6 text-ink-muted">{answer}</p>
            </details>
          ))}
        </Panel>
      </div>
    </section>
  );
}

/**
 * Contact (Phase 41): the enquiry is saved to the lead pipeline, so Sales is
 * notified and can follow up, and WhatsApp opens with it already typed, so
 * the conversation can start straight away.
 */
function Contact({ site }) {
  const [form, setForm] = useState({ name: '', company: '', email: '', phone: '', message: '' });
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);
  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    setError(null);
    setStatus('sending');
    const text = [
      `Hi ${site.company.name}, I am ${form.name}${form.company ? ` from ${form.company}` : ''}.`,
      form.message,
      form.email ? `Email: ${form.email}` : '',
      form.phone ? `Phone: ${form.phone}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    const chat = whatsappLink(site.contact.whatsapp, text);
    // Open the chat in the same click, before any await, so it is not blocked as a pop-up.
    const opened = chat ? window.open(chat, '_blank', 'noopener') : null;
    try {
      await api.post('/leads', {
        companyName: form.company || form.name,
        contactName: form.name,
        email: form.email,
        ...(form.phone ? { phone: form.phone } : {}),
        message: form.message,
        utmSource: 'website-contact',
      });
      setStatus('sent');
    } catch (err) {
      // The WhatsApp chat already carries the message; saving it is a bonus.
      if (opened || !chat) setStatus('sent');
      else {
        setError(err.message);
        setStatus('idle');
      }
    }
  }

  const cards = [
    site.contact.email && {
      icon: Mail,
      label: 'Email us',
      value: site.contact.email,
      href: `mailto:${site.contact.email}`,
    },
    site.contact.phone && {
      icon: Phone,
      label: 'Call us',
      value: site.contact.phone,
      href: `tel:${site.contact.phone.replace(/[^\d+]/g, '')}`,
    },
    site.contact.address && { icon: MapPin, label: 'Visit us', value: site.contact.address },
  ].filter(Boolean);

  return (
    <section id="contact" className="scroll-mt-20">
      <div className="mx-auto grid max-w-7xl gap-12 px-6 py-24 lg:grid-cols-[1fr_1.15fr]">
        <div>
          <SectionHeading
            center={false}
            eyebrow="Contact"
            title="Talk to us"
            body="Tell us what you want your agent to do. Your message opens in WhatsApp so we can reply straight away, and our team follows up with the right options."
          />
          <ul className="mt-10 space-y-3">
            {cards.map((card) => (
              <li key={card.label}>
                <Panel className="flex items-center gap-4 p-4">
                  <IconBadge icon={card.icon} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">{card.label}</p>
                    {card.href ? (
                      <a href={safeHref(card.href)} className="break-all text-sm text-ink-muted hover:text-link">
                        {card.value}
                      </a>
                    ) : (
                      <p className="text-sm text-ink-muted">{card.value}</p>
                    )}
                  </div>
                </Panel>
              </li>
            ))}
          </ul>
        </div>

        <Panel className="p-8 shadow-xl">
          {status === 'sent' ? (
            <div className="py-10 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-full bg-site-deep text-site-deep-ink">
                <Check className="size-6" aria-hidden="true" />
              </span>
              <p className="mt-4 font-display text-2xl font-medium text-ink">
                Thank you, {form.name.split(' ')[0]}!
              </p>
              <p className="mt-2 text-sm text-ink-muted">
                Your message is with us. If WhatsApp did not open, write to us at {site.contact.email}.
              </p>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4" aria-label="Contact form">
              <FormError>{error}</FormError>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Your name"
                  value={form.name}
                  onChange={set('name')}
                  required
                  autoComplete="name"
                />
                <Field
                  label="Company"
                  value={form.company}
                  onChange={set('company')}
                  autoComplete="organization"
                />
                <Field
                  label="Email"
                  type="email"
                  value={form.email}
                  onChange={set('email')}
                  required
                  autoComplete="email"
                />
                <Field
                  label="Phone"
                  type="tel"
                  value={form.phone}
                  onChange={set('phone')}
                  autoComplete="tel"
                />
              </div>
              <label className="block">
                <span className="block text-sm font-medium text-ink">How can we help?</span>
                <textarea
                  value={form.message}
                  onChange={set('message')}
                  required
                  rows={5}
                  className="mt-1.5 block w-full rounded-lg border border-line bg-surface-raised px-3 py-2 text-sm text-ink outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                  placeholder="Tell us about your use case and what you are looking to build."
                />
              </label>
              <SiteButton type="submit" size="lg" className="w-full" disabled={status === 'sending'}>
                <MessageCircle className="size-4" aria-hidden="true" />
                {status === 'sending' ? 'Sending…' : 'Send on WhatsApp'}
              </SiteButton>
              <p className="text-center text-xs text-ink-subtle">
                Opens WhatsApp with your message ready to send. We also keep a copy so our team can follow up.
              </p>
            </form>
          )}
        </Panel>
      </div>
    </section>
  );
}

function FinalCta({ chat }) {
  return (
    <section className="px-6 pb-24">
      <div className="mx-auto max-w-7xl rounded-3xl border border-line bg-brand-50 px-8 py-16 text-center md:px-16">
        <h2 className="mx-auto max-w-2xl font-display text-3xl font-medium tracking-tight text-ink md:text-[2.6rem]">
          Ready to put an AI agent to work for your business?
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-ink-muted">
          Start by training it on your own documents — in a few clicks.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <SiteButton to="/contact" size="lg">
            Book a demo
            <ArrowRight className="size-4" aria-hidden="true" />
          </SiteButton>
          {chat ? (
            <SiteButton href={chat} variant="outline" size="lg" target="_blank">
              <MessageCircle className="size-4" aria-hidden="true" />
              Chat on WhatsApp
            </SiteButton>
          ) : null}
        </div>
      </div>
    </section>
  );
}
