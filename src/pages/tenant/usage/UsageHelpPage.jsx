import { Link } from 'react-router-dom';

import { Card, CardBody } from '@/components/ui/Card.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';

/**
 * How usage, limits, storage and billing work (Phase 48.18): the customer help
 * page, in plain words, with links to the screens it talks about.
 */
const SECTIONS = [
  {
    id: 'month',
    title: 'Your usage month',
    body: [
      'Monthly allowances (messages, call minutes, pages read, reports, API calls) count from the day your plan started, not from the 1st. My plan shows when the current month resets.',
      'Counts update within a few minutes. Charts are built from hourly totals, so the last hour may still be filling in.',
    ],
    link: { to: '/app/usage/plan', label: 'See your limits' },
  },
  {
    id: 'limits',
    title: 'What happens at a limit',
    body: [
      'Each limit says what happens when you reach it.',
      'Stops at the limit: the action is refused with a message, for example a new agent or a training file over your storage. Nothing already running is lost.',
      'Billed over the plan: work carries on, and what goes over is added to your next invoice at the price shown on My plan. Overview shows the charge so far this month.',
      'Over plan, not billed: work carries on and you see a warning. Nothing is charged.',
    ],
    link: { to: '/app/usage', label: 'See the overview' },
  },
  {
    id: 'storage',
    title: 'What counts as storage',
    body: [
      'Files you upload to train agents, the text learned from them and the search index built from it, bot images and files, call recordings and generated reports.',
      'Deleting a file or a source frees its space. Storage shows the split by type and by agent, and your largest items.',
    ],
    link: { to: '/app/usage/storage', label: 'Open Storage' },
  },
  {
    id: 'who',
    title: 'Who used what',
    body: [
      'The usage explorer groups any metric by agent, feature, channel, person or API key, over any range, and exports it as CSV.',
      'Activity lists every counted action with who did it and when. People chatting with your bots are counted as visitors and never named.',
    ],
    link: { to: '/app/usage/explorer', label: 'Open the usage explorer' },
  },
  {
    id: 'alerts',
    title: 'Alerts and budgets',
    body: [
      'Monitoring lets you set an alarm on any metric, on how full a limit is, or on this month’s estimated charges. You get an email and a notification once when it trips, and again only after it clears.',
      'Workspaces start with alarms at 80% of messages and storage.',
    ],
    link: { to: '/app/usage/monitoring', label: 'Open Monitoring' },
  },
  {
    id: 'more',
    title: 'Getting more',
    body: [
      'Upgrade your plan: the new limits apply as soon as the payment goes through. Downgrades take effect at the end of the month you have paid for.',
      'Add-ons: extra storage or messages on top of your plan, billed monthly, cancel any time.',
      'Ask for more of one limit: send a request with what you need and why, and our team replies here.',
    ],
    link: { to: '/app/usage/plans', label: 'Compare plans and add-ons' },
  },
  {
    id: 'billing',
    title: 'Invoices and payment',
    body: [
      'Payments are taken by Cashfree; card details never reach us. Each invoice lists the plan, add-ons and anything over the plan, with a link to the usage behind each over-plan line.',
    ],
    link: { to: '/app/usage/invoices', label: 'See invoices' },
  },
];

export function UsageHelpPage() {
  return (
    <div>
      <PageHeader title="How usage and billing work" description="Limits, storage, alerts and invoices in plain words." />
      <nav aria-label="On this page" className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {SECTIONS.map((section) => (
          <a key={section.id} href={`#${section.id}`} className="text-link hover:underline">
            {section.title}
          </a>
        ))}
      </nav>
      <div className="space-y-4">
        {SECTIONS.map((section) => (
          <Card key={section.id}>
            <CardBody>
              <h2 id={section.id} className="scroll-mt-20 text-base font-semibold text-ink">
                {section.title}
              </h2>
              <div className="mt-2 space-y-2 text-sm text-ink-muted">
                {section.body.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
              <Link to={section.link.to} className="mt-3 inline-block text-sm text-link hover:underline">
                {section.link.label}
              </Link>
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  );
}
