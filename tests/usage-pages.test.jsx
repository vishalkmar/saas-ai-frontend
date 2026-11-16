import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { a11yViolations } from './a11y.js';

/**
 * Phase 29 — the tenant's Usage & Billing screen (29.06) and the Admin
 * Usage & AI Cost monitor (29.05).
 *
 * Tenant side: every quota shows used against included, and says what happens
 * at the limit — "billed", "stops" or "warned" are three different surprises.
 * Admin side: customers below the margin threshold are marked, and a customer
 * with no revenue reads as that rather than as a 100% or −∞ margin.
 */

const state = vi.hoisted(() => ({ mine: null, platform: null, detail: null }));

vi.mock('@/lib/api/usage.js', () => ({
  useMyUsage: () => ({ isLoading: false, isError: false, data: state.mine }),
  usePlatformUsage: () => ({ isLoading: false, isError: false, data: state.platform }),
  useTenantCost: () => ({ isLoading: false, isError: false, data: state.detail }),
}));

const { UsagePage } = await import('@/pages/tenant/UsagePage.jsx');
const { UsageCostMonitor } = await import('@/pages/admin/UsageCostMonitor.jsx');

const days = Array.from({ length: 30 }, (_, i) => ({
  day: `2026-10-${String(i + 1).padStart(2, '0')}`,
  value: i,
}));

const MINE = {
  plan: { name: 'Growth', currency: 'INR' },
  period: { start: '2026-11-01T00:00:00Z', end: '2026-12-01T00:00:00Z' },
  meters: [
    {
      metric: 'MESSAGES',
      label: 'messages',
      used: 950,
      included: 1000,
      unlimited: false,
      percentUsed: 95,
      period: 'billing',
      atLimit: 'blocked',
    },
    {
      metric: 'CALL_MINUTES',
      label: 'call minutes',
      used: 130,
      included: 100,
      unlimited: false,
      percentUsed: 130,
      period: 'billing',
      atLimit: 'billed',
    },
    {
      metric: 'REPORTS_GENERATED',
      label: 'reports',
      used: 2,
      included: 0,
      unlimited: true,
      percentUsed: null,
      period: 'calendar',
      atLimit: null,
    },
    {
      metric: 'STORAGE_MB',
      label: 'storage',
      used: 40,
      included: 1024,
      unlimited: false,
      percentUsed: 3,
      period: 'level',
      atLimit: 'blocked',
    },
  ],
  overage: {
    totalMinor: 30_000,
    lines: [{ metric: 'CALL_MINUTES', label: 'call minutes', excess: 30, blocks: 30, amountMinor: 30_000 }],
  },
  series: [{ metric: 'MESSAGES', points: days }],
};

const PLATFORM = {
  month: '2026-11',
  elapsedDays: 14.5,
  daysInMonth: 30,
  thresholdPct: 30,
  lastRollupAt: '2026-11-15T12:05:00Z',
  totals: {
    revenueMinor: 300_000,
    costMinor: 90_000,
    projectedCostMinor: 186_000,
    marginPct: 38,
    tenantsBelowThreshold: 1,
  },
  series: days.map((d) => ({ day: d.day, costMinor: d.value * 100 })),
  tenants: [
    {
      tenantId: 't-low',
      name: 'Voice Heavy Ltd',
      planName: 'Starter',
      status: 'ACTIVE',
      revenueMinor: 100_000,
      costMinor: 80_000,
      projectedCostMinor: 165_000,
      marginPct: -65,
      belowThreshold: true,
      usage: { messages: 10, tokens: 1000, callMinutes: 8000, reports: 0, storageMb: 1 },
    },
    {
      tenantId: 't-trial',
      name: 'Trial Co',
      planName: 'Trial',
      status: 'TRIALING',
      revenueMinor: 0,
      costMinor: 500,
      projectedCostMinor: 1000,
      marginPct: null,
      belowThreshold: false,
      usage: { messages: 5, tokens: 500, callMinutes: 0, reports: 0, storageMb: 0 },
    },
  ],
};

const renderIn = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>);

beforeEach(() => {
  state.mine = MINE;
  state.platform = PLATFORM;
  state.detail = {
    byMetric: [{ metric: 'CALL_MINUTES', quantity: 8000, costMinor: 80_000 }],
    byModel: [{ model: 'nvidia/x', tokensIn: 600, tokensOut: 400, embeddingTokens: 0, costMinor: 3 }],
    series: days.map((d) => ({ day: d.day, costMinor: 0 })),
  };
});

describe('the tenant’s usage screen', () => {
  it('shows each quota used against included, and what happens at the limit', () => {
    renderIn(<UsagePage />);

    const messages = screen.getByRole('region', { name: 'messages' });
    expect(within(messages).getByText(/950/)).toBeInTheDocument();
    expect(within(messages).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '95');
    expect(within(messages).getByText('At the limit this stops until the next period.')).toBeInTheDocument();

    const minutes = screen.getByRole('region', { name: 'call minutes' });
    expect(within(minutes).getByText(/Limit reached\./)).toBeInTheDocument();
    expect(within(minutes).getByText(/billed at your plan’s overage rate/)).toBeInTheDocument();

    const reports = screen.getByRole('region', { name: 'reports' });
    expect(within(reports).getByText(/unlimited/)).toBeInTheDocument();
    expect(within(reports).queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('shows overage so far', () => {
    renderIn(<UsagePage />);
    const overage = screen.getByRole('region', { name: 'Overage so far' });
    expect(within(overage).getByText(/30 call minutes over the plan/)).toBeInTheDocument();
    expect(within(overage).getAllByText('₹300.00')).toHaveLength(2);
  });

  it('says so when there is no plan to measure against', () => {
    state.mine = { plan: null, period: null, meters: [], overage: { totalMinor: 0, lines: [] }, series: [] };
    renderIn(<UsagePage />);
    expect(screen.getByText('No active plan')).toBeInTheDocument();
  });
});

describe('the Admin cost monitor', () => {
  it('marks customers below the margin threshold and shows the totals', () => {
    renderIn(<UsageCostMonitor />);

    expect(screen.getByText('38%')).toBeInTheDocument();
    expect(screen.getByLabelText('Below the alert threshold')).toBeInTheDocument();
    expect(screen.getByText('-65%')).toBeInTheDocument();
    expect(screen.getByText(/day 14.5 of 30/)).toBeInTheDocument();
  });

  it('shows "no revenue" for a trial rather than a meaningless margin', () => {
    renderIn(<UsageCostMonitor />);
    const row = screen.getByRole('button', { name: 'Trial Co' }).closest('tr');
    expect(within(row).getByText('no revenue')).toBeInTheDocument();
  });

  it('opens a customer’s cost by metric and by model', async () => {
    const user = userEvent.setup();
    renderIn(<UsageCostMonitor />);

    await user.click(screen.getByRole('button', { name: 'Voice Heavy Ltd' }));

    const detail = screen.getByRole('region', { name: 'Cost detail for Voice Heavy Ltd' });
    expect(within(detail).getByText('nvidia/x')).toBeInTheDocument();
    expect(within(detail).getByText('1,000')).toBeInTheDocument();
  });
});

describe('accessibility (Phase 34)', () => {
  it.each([
    ['the usage screen', () => renderIn(<UsagePage />)],
    ['the cost monitor', () => renderIn(<UsageCostMonitor />)],
  ])('%s has no axe violations as rendered with data', async (_, renderScreen) => {
    const { container } = renderScreen();
    expect(await a11yViolations(container)).toEqual([]);
  });
});
