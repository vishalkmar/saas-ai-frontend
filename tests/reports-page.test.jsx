import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { a11yViolations } from './a11y.js';

/**
 * The Reports Generator screen (modules 28.05, 28.06).
 *
 * What it must get right:
 *
 * 1. **The plan, before anything is spent.** A format the plan lacks cannot
 *    be picked, the database source is locked without the connector, and the
 *    month's allowance is on screen — with the button disabled when it is gone.
 * 2. **What is sent.** The question, the format and the source the person
 *    chose, and nothing inferred.
 * 3. **History that explains itself.** A ready report downloads; a failed one
 *    shows the server's reason in full; deleting asks first.
 * 4. **Roles.** A Developer is told why there is no form, rather than shown
 *    one that answers 403.
 */

const calls = vi.hoisted(() => ({ generated: [], rerun: [], deleted: [], downloaded: [] }));
const state = vi.hoisted(() => ({ reports: [], quota: {}, role: 'OWNER' }));

vi.mock('@/lib/auth-context.jsx', () => ({
  useAuth: () => ({
    // Phase 40.5: the page asks for reports:read, which a Developer lacks.
    user: {
      role: state.role,
      permissions: {
        DEVELOPER: [],
        READER: ['reports:read'],
      }[state.role] ?? ['reports:read', 'reports:generate', 'reports:delete'],
    },
  }),
}));

vi.mock('@/lib/api/reports.js', () => ({
  isPending: (r) => r.status === 'QUEUED' || r.status === 'RUNNING',
  useReports: () => ({ isLoading: false, isError: false, data: { data: state.reports, quota: state.quota } }),
  useGenerateReport: () => ({
    mutate: (body, options) => {
      calls.generated.push(body);
      options?.onSuccess?.();
    },
    isPending: false,
    isError: false,
  }),
  useRerunReport: () => ({ mutate: (id) => calls.rerun.push(id), isPending: false }),
  useDeleteReport: () => ({ mutate: (id) => calls.deleted.push(id), isPending: false }),
  downloadReport: async (report) => {
    calls.downloaded.push(report.id);
  },
}));

const { ReportsPage } = await import('@/pages/tenant/ReportsPage.jsx');

const QUOTA = {
  limit: 10,
  used: 1,
  inFlight: 0,
  maxInFlight: 2,
  formats: { PDF: true, XLSX: true, PPTX: false },
  databaseAvailable: false,
  retentionDays: 90,
};

const READY = {
  id: 'r-1',
  title: 'Conversations by channel',
  question: 'Conversations per channel last month',
  format: 'PDF',
  source: 'workspace',
  status: 'COMPLETED',
  rowCount: 3,
  sizeBytes: 6400,
  summary: 'WEB_WIDGET had the most conversations with 40.',
  errorMessage: null,
  generationMs: 2100,
  available: true,
  expired: false,
  requestedBy: 'Meera Nair',
  createdAt: '2026-11-15T10:00:00Z',
};

const FAILED = {
  ...READY,
  id: 'r-2',
  title: 'What is the weather',
  question: 'What is the weather in Pune?',
  status: 'FAILED',
  available: false,
  summary: null,
  errorMessage: 'This question cannot be answered from your workspace data: the weather is not in it',
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <ReportsPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  Object.assign(calls, { generated: [], rerun: [], deleted: [], downloaded: [] });
  state.reports = [];
  state.quota = { ...QUOTA };
  state.role = 'OWNER';
});

describe('what the plan allows', () => {
  it('shows the month’s allowance', () => {
    renderPage();
    expect(screen.getByLabelText('Report allowance')).toHaveTextContent('1 of 10 this month');
  });

  it('locks a format the plan does not include, and the database without the connector', () => {
    renderPage();

    expect(screen.getByRole('radio', { name: 'PowerPoint' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'PDF' })).toBeEnabled();
    expect(screen.getByRole('radio', { name: 'Connected database' })).toBeDisabled();
    expect(screen.getByText('Not on your plan')).toBeInTheDocument();
  });

  it('disables generating once the allowance is used, and says why', () => {
    state.quota = { ...QUOTA, used: 10 };
    renderPage();

    expect(screen.getByRole('button', { name: 'Generate report' })).toBeDisabled();
    expect(screen.getByText('You have used this month’s report allowance.')).toBeInTheDocument();
  });

  it('disables generating while two reports are already running', () => {
    state.quota = { ...QUOTA, inFlight: 2 };
    renderPage();

    expect(screen.getByRole('button', { name: 'Generate report' })).toBeDisabled();
    expect(screen.getByText(/2 reports are generating/)).toBeInTheDocument();
  });

  it('shows a locked card instead of the form when no format is on the plan', () => {
    state.quota = { ...QUOTA, formats: { PDF: false, XLSX: false, PPTX: false } };
    renderPage();

    expect(screen.queryByRole('region', { name: 'New report' })).not.toBeInTheDocument();
    expect(screen.getByText(/Your plan does not include reports/)).toBeInTheDocument();
  });
});

describe('asking for a report', () => {
  it('sends the question, format and source chosen', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText('Question'), 'Messages per day this month');
    await user.click(screen.getByRole('radio', { name: 'Excel' }));
    await user.click(screen.getByRole('button', { name: 'Generate report' }));

    expect(calls.generated).toEqual([
      { question: 'Messages per day this month', format: 'XLSX', source: 'workspace' },
    ]);
    // Cleared on success, ready for the next one.
    expect(screen.getByLabelText('Question')).toHaveValue('');
  });

  it('fills the question from an example', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Conversations per channel last month' }));
    expect(screen.getByLabelText('Question')).toHaveValue('Conversations per channel last month');
  });

  it('will not send a question too short to mean anything', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText('Question'), 'hi');
    expect(screen.getByRole('button', { name: 'Generate report' })).toBeDisabled();
  });
});

describe('history', () => {
  it('offers a download, the summary and a re-run on a ready report', async () => {
    const user = userEvent.setup();
    state.reports = [READY];
    renderPage();

    const row = screen.getByRole('listitem', { name: READY.title });
    expect(within(row).getByText('Ready')).toBeInTheDocument();
    expect(within(row).getByText(READY.summary)).toBeInTheDocument();
    expect(within(row).getByText(/3 rows/)).toBeInTheDocument();

    await user.click(within(row).getByRole('button', { name: `Download ${READY.title}` }));
    expect(calls.downloaded).toEqual(['r-1']);

    await user.click(within(row).getByRole('button', { name: `Run ${READY.title} again` }));
    expect(calls.rerun).toEqual(['r-1']);
  });

  it('shows the server’s reason for a failure in full', () => {
    state.reports = [FAILED];
    renderPage();

    const row = screen.getByRole('listitem', { name: FAILED.title });
    expect(within(row).getByRole('alert')).toHaveTextContent(FAILED.errorMessage);
    expect(within(row).queryByRole('button', { name: /Download/ })).not.toBeInTheDocument();
  });

  it('shows a report still generating without download or delete', () => {
    state.reports = [{ ...READY, id: 'r-3', status: 'RUNNING', available: false, summary: null }];
    renderPage();

    const row = screen.getByRole('listitem', { name: READY.title });
    expect(within(row).getByText('Generating')).toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument();
  });

  it('says a report has expired rather than offering a dead download', () => {
    state.reports = [{ ...READY, available: false, expired: true }];
    renderPage();

    const row = screen.getByRole('listitem', { name: READY.title });
    expect(within(row).getByText('Expired')).toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: /Download/ })).not.toBeInTheDocument();
  });

  it('asks before deleting', async () => {
    const user = userEvent.setup();
    state.reports = [READY];
    renderPage();

    await user.click(screen.getByRole('button', { name: `Delete ${READY.title}` }));
    expect(calls.deleted).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(calls.deleted).toEqual(['r-1']);
  });
});

describe('roles', () => {
  it('tells a Developer why there is no form', () => {
    state.role = 'DEVELOPER';
    renderPage();

    expect(screen.getByText('Your role does not include reports')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'New report' })).not.toBeInTheDocument();
  });
  it('shows a custom read-only role the history, without the form or the buttons that change it', () => {
    state.role = 'READER';
    state.reports = [READY];
    renderPage();

    expect(screen.getByText(READY.title)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'New report' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: `Delete ${READY.title}` })).not.toBeInTheDocument();
  });
});

describe('accessibility (Phase 34)', () => {
  it('has no axe violations as rendered with data', async () => {
    const { container } = renderPage();
    expect(await a11yViolations(container)).toEqual([]);
  });
});
