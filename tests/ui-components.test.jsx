import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { Button } from '@/components/ui/Button.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { FeedbackProvider, useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { Tabs } from '@/components/ui/Tabs.jsx';
import { HelpTip } from '@/components/ui/Tooltip.jsx';

import { a11yViolations } from './a11y.js';

/**
 * Phase 34, modules 34.01 and 34.03 — the shared components, for behaviour
 * and for accessibility. Every component here is rendered and run through
 * axe; the keyboard behaviour each one promises is exercised directly.
 */

describe('PageHeader', () => {
  it('is the page’s one h1, with what the page is for', async () => {
    const { container } = render(
      <MemoryRouter>
        <PageHeader
          title="Integrations"
          description="Connect the channels your agent answers on."
          back={{ to: '/app', label: 'Overview' }}
          actions={<Button>Add channel</Button>}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Integrations' })).toBeInTheDocument();
    expect(screen.getByText(/channels your agent answers on/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute('href', '/app');
    expect(await a11yViolations(container)).toEqual([]);
  });
});

describe('Tabs', () => {
  function Harness() {
    const [value, setValue] = useState('open');
    return (
      <Tabs
        label="Ticket status"
        value={value}
        onChange={setValue}
        tabs={[
          { id: 'open', label: 'Open', count: 3 },
          { id: 'waiting', label: 'Waiting' },
          { id: 'closed', label: 'Closed' },
        ]}
      >
        <p>Showing {value}</p>
      </Tabs>
    );
  }

  it('moves with the arrow keys, Home and End, keeping one tab in the tab order', async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness />);

    const open = screen.getByRole('tab', { name: /Open/ });
    expect(open).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Waiting' })).toHaveAttribute('tabindex', '-1');

    open.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Waiting' })).toHaveFocus();
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Showing waiting');

    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Closed' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowRight}'); // wraps
    expect(screen.getByRole('tab', { name: /Open/ })).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Closed' })).toHaveFocus();
    await user.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: /Open/ })).toHaveFocus();

    expect(await a11yViolations(container)).toEqual([]);
  });
});

describe('Dialog', () => {
  function Harness() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button onClick={() => setOpen(true)}>Rename</Button>
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          title="Rename agent"
          description="Customers see this name."
          footer={
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button>Save</Button>
            </>
          }
        >
          <input aria-label="Name" />
        </Dialog>
      </>
    );
  }

  it('takes focus, keeps it inside, closes on Escape, and gives it back', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Rename' });

    await user.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'Rename agent' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription('Customers see this name.');
    expect(within(dialog).getByRole('button', { name: 'Close' })).toHaveFocus();

    // Tab from the last control wraps to the first, never out to the page.
    within(dialog).getByRole('button', { name: 'Save' }).focus();
    await user.tab();
    expect(within(dialog).getByRole('button', { name: 'Close' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(within(dialog).getByRole('button', { name: 'Save' })).toHaveFocus();

    expect(await a11yViolations(document.body)).toEqual([]);

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});

describe('confirmations and toasts', () => {
  function Harness() {
    const confirm = useConfirm();
    const toast = useToast();
    const [result, setResult] = useState('none');
    return (
      <>
        <Button
          onClick={async () => {
            const ok = await confirm({
              title: 'Remove handbook.pdf?',
              description: 'The agent stops using it straight away. This cannot be undone.',
              confirmLabel: 'Remove',
              destructive: true,
            });
            setResult(String(ok));
            if (ok) toast.success('Removed handbook.pdf');
          }}
        >
          Remove
        </Button>
        <Button onClick={() => toast.error('Could not save', { description: 'Reference: req-1' })}>
          Fail
        </Button>
        <p>result: {result}</p>
      </>
    );
  }

  const renderWithProvider = () =>
    render(
      <FeedbackProvider>
        <Harness />
      </FeedbackProvider>,
    );

  it('asks in a real dialog that says what will be lost, and resolves true or false', async () => {
    const user = userEvent.setup();
    renderWithProvider();

    await user.click(screen.getByRole('button', { name: 'Remove' }));
    const dialog = screen.getByRole('dialog', { name: 'Remove handbook.pdf?' });
    expect(dialog).toHaveAccessibleDescription(/cannot be undone/);
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('result: false')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }));
    expect(screen.getByText('result: true')).toBeInTheDocument();
    expect(
      within(screen.getByRole('list', { name: 'Notifications' })).getByText('Removed handbook.pdf'),
    ).toBeInTheDocument();
  });

  it('announces errors assertively and keeps them until dismissed', async () => {
    const user = userEvent.setup();
    renderWithProvider();

    await user.click(screen.getByRole('button', { name: 'Fail' }));
    const errors = screen.getByRole('alert', { name: 'Errors' });
    expect(errors).toHaveAttribute('aria-live', 'assertive');
    expect(within(errors).getByText('Could not save')).toBeInTheDocument();

    await user.click(within(errors).getByRole('button', { name: 'Dismiss' }));
    await waitFor(() => expect(within(errors).queryByText('Could not save')).not.toBeInTheDocument());
  });
});

describe('DataTable', () => {
  const rows = [
    { id: 'a', name: 'Acme Retail', mrr: 4900, renewal: '2026-12-01' },
    { id: 'b', name: 'Beta Co', mrr: 12000, renewal: null },
    { id: 'c', name: 'Corner Shop', mrr: 900, renewal: '2026-11-20' },
  ];
  const columns = [
    { key: 'name', header: 'Customer', sortValue: (row) => row.name },
    { key: 'mrr', header: 'MRR', align: 'right', sortValue: (row) => row.mrr },
    {
      key: 'renewal',
      header: 'Renews',
      sortValue: (row) => row.renewal,
      render: (row) => row.renewal ?? '—',
    },
  ];
  const names = () =>
    screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getAllByRole('cell')[0].textContent);

  it('sorts by a column, says which way, and keeps blanks last', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DataTable caption="Customers" columns={columns} rows={rows} rowKey={(r) => r.id} />,
    );

    await user.click(screen.getByRole('button', { name: /MRR/ }));
    expect(names()).toEqual(['Corner Shop', 'Acme Retail', 'Beta Co']);
    expect(screen.getByRole('columnheader', { name: /MRR/ })).toHaveAttribute('aria-sort', 'ascending');

    await user.click(screen.getByRole('button', { name: /MRR/ }));
    expect(names()).toEqual(['Beta Co', 'Acme Retail', 'Corner Shop']);
    expect(screen.getByRole('columnheader', { name: /MRR/ })).toHaveAttribute('aria-sort', 'descending');

    await user.click(screen.getByRole('button', { name: /Renews/ }));
    expect(names().at(-1)).toBe('Beta Co');
    await user.click(screen.getByRole('button', { name: /Renews/ }));
    expect(names().at(-1)).toBe('Beta Co');

    expect(await a11yViolations(container)).toEqual([]);
  });

  it('shows the empty state with its next step, and the error with a retry', async () => {
    const user = userEvent.setup();
    let retried = 0;
    const { rerender } = render(
      <DataTable
        caption="Customers"
        columns={columns}
        rows={[]}
        rowKey={(r) => r.id}
        empty={{
          title: 'No customers yet',
          description: 'Customers appear here once a lead is provisioned.',
        }}
      />,
    );
    expect(screen.getByText('No customers yet')).toBeInTheDocument();

    rerender(
      <DataTable
        caption="Customers"
        columns={columns}
        rows={undefined}
        rowKey={(r) => r.id}
        error={Object.assign(new Error('The server did not answer.'), { requestId: 'req-42' })}
        onRetry={() => {
          retried += 1;
        }}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('req-42');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retried).toBe(1);
  });
});

describe('Select and HelpTip', () => {
  it('labels the select and links its hint', async () => {
    const { container } = render(
      <Select
        label="Priority"
        hint="Urgent means customers are affected right now."
        options={[
          { value: 'NORMAL', label: 'Normal' },
          { value: 'URGENT', label: 'Urgent' },
        ]}
      />,
    );
    expect(screen.getByRole('combobox', { name: 'Priority' })).toHaveAccessibleDescription(
      /customers are affected/,
    );
    expect(await a11yViolations(container)).toEqual([]);
  });

  it('opens on focus as well as hover, and is read with its trigger', async () => {
    const user = userEvent.setup();
    render(<HelpTip label="What is a widget key?" content="A key that is safe to put in a web page." />);

    await user.tab();
    const trigger = screen.getByRole('button', { name: 'What is a widget key?' });
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAccessibleDescription('A key that is safe to put in a web page.');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });
});

describe('the accessibility check itself', () => {
  it('catches a real problem, so a clean result means something', async () => {
    const { container } = render(
      <div>
        <select>
          <option>Unlabelled</option>
        </select>
        <button type="button">
          <svg aria-hidden="true" />
        </button>
        <img src="x.png" />
      </div>,
    );
    const violations = (await a11yViolations(container)).map((line) => line.split(':')[0]);
    expect(violations).toEqual(expect.arrayContaining(['select-name', 'button-name', 'image-alt']));
  });
});

describe('toasts for plan limits (Phase 48.5)', () => {
  function Trigger({ error }) {
    const toast = useToast();
    return (
      <Button onClick={() => toast.error(error.message, { error })}>Try</Button>
    );
  }

  it('offers the way to the plan when a limit is reached, and nothing extra otherwise', async () => {
    const user = userEvent.setup();
    const quota = { code: 'QUOTA_EXCEEDED', message: 'Your plan allows 3 bots, and you have 3.' };
    const { unmount } = render(
      <FeedbackProvider>
        <Trigger error={quota} />
      </FeedbackProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Try' }));
    expect(await screen.findByText(quota.message)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See your plan and limits' })).toHaveAttribute('href', '/app/usage');
    unmount();

    render(
      <FeedbackProvider>
        <Trigger error={{ code: 'VALIDATION_ERROR', message: 'Name is required.' }} />
      </FeedbackProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Try' }));
    expect(await screen.findByText('Name is required.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'See your plan and limits' })).toBeNull();
  });
});
