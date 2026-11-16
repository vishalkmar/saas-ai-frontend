import { useState } from 'react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader, StatTile } from '@/components/ui/Card.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { Field } from '@/components/ui/Field.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { Tabs } from '@/components/ui/Tabs.jsx';
import { ThemeToggle } from '@/components/ui/ThemeToggle.jsx';
import { HelpTip } from '@/components/ui/Tooltip.jsx';

/**
 * The design system, live (Phase 34, module 34.05).
 *
 * Every token and shared component, rendered by the same code the screens
 * use — so this page cannot drift from them the way a static style guide
 * does. Flip the theme toggle and every swatch below changes with it.
 *
 * The rules a new screen follows are in frontend/docs/design-system.md.
 */

const COLOURS = [
  ['Surfaces', ['surface', 'surface-raised', 'surface-sunken', 'surface-inverse']],
  ['Text', ['ink', 'ink-muted', 'ink-subtle', 'ink-inverse', 'link']],
  ['Lines', ['line', 'line-strong']],
  ['Brand', ['brand-50', 'brand-100', 'brand-500', 'brand-600', 'brand-900']],
  [
    'Status',
    ['success', 'success-soft', 'warning', 'warning-soft', 'danger', 'danger-soft', 'info', 'info-soft'],
  ],
];

const SAMPLE_ROWS = [
  { id: '1', name: 'Acme Retail', plan: 'Growth', mrr: 4900, status: 'ACTIVE' },
  { id: '2', name: 'Beta Co', plan: 'Enterprise', mrr: 12000, status: 'PAST_DUE' },
  { id: '3', name: 'Corner Shop', plan: 'Starter', mrr: 900, status: 'TRIALING' },
];

function Section({ title, description, children }) {
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <CardBody className="space-y-4">{children}</CardBody>
    </Card>
  );
}

export function DesignSystem() {
  const [tab, setTab] = useState('overview');
  const [dialogOpen, setDialogOpen] = useState(false);
  const confirm = useConfirm();
  const toast = useToast();

  return (
    <div className="mx-auto max-w-6xl p-6">
      <PageHeader
        title="Design system"
        description="Every colour token and shared component, rendered live. Change the theme to see both."
        actions={<ThemeToggle />}
      />

      <div className="space-y-6">
        <Section
          title="Colour tokens"
          description="Screens use these names, never raw palette colours. Each text pair is held to WCAG AA in both themes by tests/contrast.test.js."
        >
          {COLOURS.map(([group, names]) => (
            <div key={group}>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-subtle">{group}</h3>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
                {names.map((name) => (
                  <li key={name} className="overflow-hidden rounded-lg border border-line">
                    <div className="h-12" style={{ background: `var(--color-${name})` }} aria-hidden="true" />
                    <p className="px-2 py-1.5 font-mono text-xs text-ink">{name}</p>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </Section>

        <Section
          title="Page header"
          description="One per screen: the h1, one sentence on what the page is for, and its primary actions."
        >
          <div className="rounded-lg border border-dashed border-line p-4">
            <PageHeader
              className="mb-0"
              title="Knowledge"
              meta={<Badge tone="success">12 indexed</Badge>}
              description="What your agent can answer from. Add files, pages or a database."
              actions={<Button size="sm">Add source</Button>}
            />
          </div>
        </Section>

        <Section title="Buttons and badges">
          <div className="flex flex-wrap items-center gap-2">
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Delete</Button>
            <Button disabled>Disabled</Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {['neutral', 'brand', 'success', 'warning', 'danger', 'info'].map((tone) => (
              <Badge key={tone} tone={tone}>
                {tone}
              </Badge>
            ))}
          </div>
        </Section>

        <Section
          title="Form controls"
          description="Every control has a visible label; hints and errors are read with it."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Agent name" hint="Customers see this in the chat widget." placeholder="Nina" />
            <Field label="Contact email" error="That is not an email address." defaultValue="nina@" />
            <Select
              label="Priority"
              hint="Urgent means customers are affected right now."
              options={[
                { value: 'NORMAL', label: 'Normal' },
                { value: 'URGENT', label: 'Urgent' },
              ]}
            />
            <div>
              <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
                Inline help
                <HelpTip content="Opens on hover and on keyboard focus; Escape closes it." />
              </p>
            </div>
          </div>
        </Section>

        <Section title="Tabs" description="Arrow keys, Home and End move between tabs.">
          <Tabs
            label="Example tabs"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'overview', label: 'Overview' },
              { id: 'activity', label: 'Activity', count: 4 },
              { id: 'settings', label: 'Settings' },
            ]}
          >
            <p className="text-sm text-ink-muted">The {tab} panel.</p>
          </Tabs>
        </Section>

        <Section title="Figures">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatTile label="MRR" value="₹17,800" hint="+12% on last month" tone="positive" />
            <StatTile label="Open tickets" value="7" hint="2 breaching SLA" tone="negative" />
            <StatTile label="Documents" value="128" hint="All indexed" />
          </div>
        </Section>

        <Section
          title="Table"
          description="Click a header to sort. Loading, empty and error states are built in."
        >
          <DataTable
            caption="Example customers"
            rowKey={(row) => row.id}
            rows={SAMPLE_ROWS}
            columns={[
              { key: 'name', header: 'Customer', sortValue: (row) => row.name },
              { key: 'plan', header: 'Plan' },
              {
                key: 'mrr',
                header: 'MRR',
                align: 'right',
                sortValue: (row) => row.mrr,
                render: (row) => `₹${row.mrr.toLocaleString('en-IN')}`,
              },
              { key: 'status', header: 'Status', render: (row) => <Badge>{row.status}</Badge> },
            ]}
          />
        </Section>

        <Section
          title="Dialogs and toasts"
          description="Use these instead of window.confirm and silent saves."
        >
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setDialogOpen(true)}>
              Open a dialog
            </Button>
            <Button
              variant="secondary"
              onClick={async () => {
                const ok = await confirm({
                  title: 'Remove handbook.pdf?',
                  description: 'The agent stops using it straight away. This cannot be undone.',
                  confirmLabel: 'Remove',
                  destructive: true,
                });
                if (ok) toast.success('Removed handbook.pdf');
              }}
            >
              Ask to confirm
            </Button>
            <Button variant="secondary" onClick={() => toast.success('Settings saved')}>
              Success toast
            </Button>
            <Button
              variant="secondary"
              onClick={() => toast.error('Could not save', { description: 'Reference: 3d0f9a2e' })}
            >
              Error toast
            </Button>
          </div>
          <Dialog
            open={dialogOpen}
            onClose={() => setDialogOpen(false)}
            title="Rename agent"
            description="Customers see this name in every channel."
            footer={
              <>
                <Button variant="secondary" onClick={() => setDialogOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={() => setDialogOpen(false)}>Save</Button>
              </>
            }
          >
            <Field label="Name" defaultValue="Nina" />
          </Dialog>
        </Section>

        <Section
          title="States"
          description="Every screen shows all three; an empty list and a failed request never look alike."
        >
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-lg border border-line">
              <SkeletonRows rows={3} />
            </div>
            <div className="rounded-lg border border-line">
              <EmptyState
                title="No documents yet"
                description="Upload a file and your agent can answer from it."
                action={<Button size="sm">Upload</Button>}
              />
            </div>
            <div className="rounded-lg border border-line">
              <ErrorState
                error={Object.assign(new Error('The server did not answer.'), { requestId: '3d0f9a2e' })}
                onRetry={() => toast.info('Retried')}
              />
            </div>
          </div>
        </Section>
      </div>
    </div>
  );
}
