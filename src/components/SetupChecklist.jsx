import { Check, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';

/**
 * The way from a new workspace to a live agent (Phase 35, module 35.01).
 *
 * Which steps are done is decided by the API (`overview.setup`), from what the
 * workspace has actually done — a document indexed, a persona published, a
 * question asked in the Playground, a channel connected. This only words the
 * steps and points at the screen for each, in the order they make sense: an
 * agent with nothing to read has nothing to say in the Playground.
 */
const STEPS = {
  train: {
    title: 'Add what your agent should know',
    description: 'Upload documents, add a website or connect a database. Your agent answers only from these.',
    to: '/app/training',
    cta: 'Add knowledge',
    inProgress: 'Your first documents are being processed. This usually takes a minute or two.',
  },
  persona: {
    title: 'Give it a name and a voice',
    description:
      'Publish a persona: how it introduces itself, its tone, and what it says when it does not know.',
    to: '/app/training?tab=prompt',
    cta: 'Write the persona',
  },
  test: {
    title: 'Ask it something in the Playground',
    description: 'Try the questions your customers ask, and see which documents each answer came from.',
    to: '/app/playground',
    cta: 'Open the Playground',
  },
  connect: {
    title: 'Put it where your customers are',
    description:
      'Add the chat widget to your website, connect WhatsApp or email, or call it from your own code.',
    to: '/app/integrations',
    cta: 'Choose a channel',
  },
  team: {
    title: 'Invite your team',
    description: 'Colleagues can review conversations, improve the knowledge and answer support tickets.',
    to: '/app/team',
    cta: 'Invite',
  },
};

export function SetupChecklist({ setup }) {
  if (!setup || setup.complete) return null;

  const percent = Math.round((setup.completed / setup.total) * 100);
  const next = setup.steps.find((step) => !step.done && !step.optional);

  return (
    <Card role="region" aria-labelledby="setup-title">
      <CardHeader
        title={<span id="setup-title">Get your agent live</span>}
        description={`${setup.completed} of ${setup.total} steps done`}
      />
      <CardBody className="space-y-4">
        <div
          role="progressbar"
          aria-label="Setup progress"
          aria-valuemin={0}
          aria-valuemax={setup.total}
          aria-valuenow={setup.completed}
          aria-valuetext={`${setup.completed} of ${setup.total} steps done`}
          className="h-2 overflow-hidden rounded-full bg-surface-sunken"
        >
          <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${percent}%` }} />
        </div>

        <ol className="space-y-1">
          {setup.steps.map((step, index) => {
            const copy = STEPS[step.key];
            if (!copy) return null;
            const isNext = step.key === next?.key;
            return (
              <li
                key={step.key}
                className={`flex flex-wrap items-start gap-3 rounded-lg p-3 sm:flex-nowrap ${isNext ? 'bg-brand-50' : ''}`}
                aria-current={isNext ? 'step' : undefined}
              >
                <span
                  className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                    step.done ? 'bg-success text-white' : 'border border-line-strong text-ink-muted'
                  }`}
                  aria-hidden="true"
                >
                  {step.done ? <Check className="size-3.5" /> : index + 1}
                </span>
                <div className="min-w-0 flex-1 basis-3/4 sm:basis-0">
                  <p
                    className={`text-sm font-medium ${step.done ? 'text-ink-muted line-through' : 'text-ink'}`}
                  >
                    {copy.title}
                    <span className="sr-only">
                      {step.done ? ' (done)' : step.optional ? ' (optional)' : ''}
                    </span>
                    {step.optional && !step.done ? (
                      <span className="ml-2 text-xs font-normal text-ink-subtle" aria-hidden="true">
                        Optional
                      </span>
                    ) : null}
                  </p>
                  {!step.done ? (
                    <p className="mt-0.5 text-sm text-ink-muted">
                      {step.inProgress ? (
                        <span className="inline-flex items-center gap-1.5">
                          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                          {copy.inProgress}
                        </span>
                      ) : (
                        copy.description
                      )}
                    </p>
                  ) : null}
                </div>
                {!step.done ? (
                  <Button to={copy.to} size="sm" className="ml-9 sm:ml-0" variant={isNext ? 'primary' : 'secondary'}>
                    {copy.cta}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ol>
      </CardBody>
    </Card>
  );
}
