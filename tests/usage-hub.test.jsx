import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { a11yViolations } from './a11y.js';

/** Phase 48.9 — the Usage & Billing hub: overview and My plan. */

const GB = 1024 ** 3;
const limit = (overrides) => ({
  unit: 'count',
  kind: 'level',
  group: 'build',
  value: 10,
  unlimited: false,
  mode: 'HARD',
  used: 1,
  remaining: 9,
  percentUsed: 10,
  over: false,
  overagePriceMinor: 0,
  overageUnit: 1,
  source: 'plan',
  addOn: 0,
  ...overrides,
});

const MESSAGES = limit({ key: 'messages_per_period', label: 'Messages', unit: 'messages', kind: 'period', group: 'use', value: 25_000, used: 26_000, percentUsed: 104, over: true, mode: 'OVERAGE', overagePriceMinor: 39_900, overageUnit: 1000 });
const STORAGE = limit({ key: 'storage_bytes', label: 'Storage', unit: 'bytes', group: 'store', value: 10 * GB, used: 9 * GB, percentUsed: 90 });
const BOTS = limit({ key: 'bots', label: 'Bots', value: 5, used: 5, percentUsed: 100, source: 'override' });
const AGENTS = limit({ key: 'ai_agents', label: 'AI agents', unlimited: true, used: 3, percentUsed: null, remaining: null });
const FILE = limit({ key: 'max_file_bytes', label: 'Largest file', unit: 'bytes', kind: 'per_item', group: 'per_item', value: 50 * 1024 ** 2, used: null, percentUsed: null });

const state = vi.hoisted(() => ({ fallback: null }));

vi.mock('@/lib/api/usage.js', () => ({
  useUsageOverview: () => ({
    isPending: false,
    isError: false,
    data: {
      plan: { key: 'growth', name: 'Growth' },
      subscription: { status: 'ACTIVE', billingCycle: 'MONTHLY', amountMinor: 3_999_900, currency: 'INR', renewsAt: '2027-01-10T00:00:00Z' },
      fallback: null,
      period: { start: '2026-12-10T00:00:00Z', end: '2027-01-10T00:00:00Z' },
      kpis: [MESSAGES, STORAGE, limit({ key: 'api_calls_per_period', label: 'API calls', unit: 'calls', kind: 'period', used: 1200, value: 50_000, percentUsed: 2 })],
      estimate: { currency: 'INR', planMinor: 3_999_900, overageMinor: 39_900, totalMinor: 4_039_800, lines: [{ key: 'messages_per_period', label: 'Messages', excess: 1000, amountMinor: 39_900 }] },
      closeToLimit: [MESSAGES, BOTS, STORAGE],
      storage: {
        totalBytes: 9 * GB,
        limit: STORAGE,
        byCategory: [
          { category: 'VECTORS', bytes: 5 * GB, objects: 10 },
          { category: 'TRAINING_FILE', bytes: 4 * GB, objects: 3 },
        ],
      },
      trend: {
        metric: 'MESSAGES',
        current: [{ day: '2026-12-10', value: 800 }, { day: '2026-12-11', value: 1200 }],
        previous: [{ day: '2026-11-10', value: 500 }, { day: '2026-11-11', value: 500 }],
      },
    },
  }),
  useEntitlements: () => ({
    isPending: false,
    isError: false,
    data: {
      plan: state.fallback ? null : { key: 'growth', name: 'Growth' },
      subscription: state.fallback ? null : { status: 'ACTIVE', renewsAt: '2027-01-10T00:00:00Z' },
      fallback: state.fallback,
      period: { start: '2026-12-10T00:00:00Z', end: '2027-01-10T00:00:00Z' },
      limits: [AGENTS, BOTS, MESSAGES, STORAGE, FILE],
    },
  }),
}));

const { UsageHubLayout } = await import('@/components/usage/UsageHubLayout.jsx');
const { UsageOverviewPage } = await import('@/pages/tenant/usage/UsageOverviewPage.jsx');
const { MyPlanPage } = await import('@/pages/tenant/usage/MyPlanPage.jsx');

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/usage" element={<UsageHubLayout />}>
          <Route index element={<UsageOverviewPage />} />
          <Route path="plan" element={<MyPlanPage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('the overview', () => {
  it('leads with the plan, the headline numbers and what is closest to a limit', async () => {
    renderAt('/app/usage');
    expect(screen.getByRole('heading', { level: 1, name: 'Usage & Billing' })).toBeInTheDocument();
    expect(screen.getByText(/₹39,999 \/ month · renews/)).toBeInTheDocument();
    expect(screen.getByText('₹40,398')).toBeInTheDocument();
    expect(screen.getByText('includes ₹399 over plan')).toBeInTheDocument();

    const close = screen.getByRole('progressbar', { name: 'Messages used' });
    expect(close).toHaveAttribute('aria-valuetext', '104% used — Over plan, billed');
    expect(screen.getByRole('progressbar', { name: 'Bots used' })).toHaveAttribute('aria-valuetext', '100% used — Limit reached');
    expect(screen.getAllByText(/going over is billed at ₹399 per 1,000/).length).toBeGreaterThan(0);

    // Storage split, named in plain words, with sizes.
    const storage = screen.getByRole('img', { name: 'Storage by category' });
    expect(storage).toBeInTheDocument();
    expect(screen.getByText('Search index')).toBeInTheDocument();
    expect(screen.getByText('Files you uploaded')).toBeInTheDocument();
  });

  it('shows the trend as a table too', async () => {
    const user = userEvent.setup();
    renderAt('/app/usage');
    expect(screen.getByText(/2,000 this month so far, 100% more than by this day last month/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Table' }));
    const table = screen.getByRole('table');
    expect(within(table).getByText('1,200')).toBeInTheDocument();
  });

  it('has its own navigation, and is accessible', async () => {
    const { container } = renderAt('/app/usage');
    const nav = screen.getByRole('navigation', { name: 'Usage and billing' });
    expect(within(nav).getByRole('link', { name: 'My plan' })).toHaveAttribute('href', '/app/usage/plan');
    expect(await a11yViolations(container)).toEqual([]);
  });
});

describe('My plan', () => {
  it('groups every limit, says what happens at each, and marks a limit support raised', () => {
    renderAt('/app/usage/plan');
    expect(screen.getByRole('heading', { name: 'What you can build' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Per file and per request' })).toBeInTheDocument();
    expect(screen.getByText('3 · unlimited')).toBeInTheDocument();
    expect(screen.getByText('Raised by support')).toBeInTheDocument();
    expect(screen.getAllByText(/adding more stops until you remove some or upgrade/).length).toBeGreaterThan(0);
    expect(screen.getByText(/larger ones are refused/)).toBeInTheDocument();
  });

  it('explains the Free limits when there is no paid plan', () => {
    state.fallback = 'free-defaults';
    renderAt('/app/usage/plan');
    expect(screen.getByText(/so the Free limits apply/)).toBeInTheDocument();
    state.fallback = null;
  });

  it('is accessible', async () => {
    const { container } = renderAt('/app/usage/plan');
    expect(await a11yViolations(container)).toEqual([]);
  });
});
