import { Construction } from 'lucide-react';

import { Card } from './ui/Card.jsx';

/**
 * A screen that exists in the navigation but is scheduled for a later phase.
 *
 * Being explicit about *which* phase owns a screen beats a blank page or a
 * mocked-up one: navigation can be tested end to end from Phase 0, and nobody
 * mistakes a placeholder for a finished feature. Every one of these is deleted
 * by the phase named on it — `grep PhasePlaceholder` is the outstanding-work
 * list for the frontend.
 */
export function PhasePlaceholder({ title, phase, description, modules = [] }) {
  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <Card className="p-8">
        <div className="flex items-start gap-4">
          <div className="rounded-full bg-warning-soft p-3">
            <Construction className="size-5 text-ink" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">
              Scheduled for Phase {phase}
            </p>
            <h1 className="mt-1 text-xl font-semibold text-ink">{title}</h1>
            {description ? <p className="mt-2 text-sm text-ink-muted">{description}</p> : null}

            {modules.length > 0 ? (
              <>
                <p className="mt-6 text-xs font-semibold uppercase tracking-wide text-ink-subtle">
                  Modules this screen depends on
                </p>
                <ul className="mt-2 space-y-1.5">
                  {modules.map((module) => (
                    <li key={module} className="flex gap-2 text-sm text-ink-muted">
                      <span aria-hidden="true" className="text-ink-subtle">
                        —
                      </span>
                      <span>{module}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </div>
        </div>
      </Card>
    </div>
  );
}
