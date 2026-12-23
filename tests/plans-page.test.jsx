import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FeedbackProvider } from '@/components/ui/feedback.jsx';
import { PlansPage } from '@/pages/tenant/PlansPage.jsx';

/** Phase 48.8 — choosing and buying a plan. */

vi.mock('@/lib/permissions.js', async (original) => ({ ...(await original()), useCan: () => () => true }));

const server = vi.hoisted(() => ({ current: 'growth', sent: [], botsUsed: 30 }));
const CATALOGUE = [
  { key: 'ai_agents', label: 'AI agents', unit: 'count', kind: 'level' },
  { key: 'bots', label: 'Bots', unit: 'count', kind: 'level' },
  { key: 'messages_per_period', label: 'Messages', unit: 'messages', kind: 'period' },
  { key: 'storage_bytes', label: 'Storage', unit: 'bytes', kind: 'level' },
];
const limits = (agents, bots, messages) => ({
  ai_agents: { value: agents, unlimited: false, mode: 'HARD' },
  bots: { value: bots, unlimited: false, mode: 'HARD' },
  messages_per_period: { value: messages, unlimited: false, mode: 'HARD' },
});
const PLANS = [
  { id: 'free', key: 'free', name: 'Free', isFree: true, isEnterprise: false, currency: 'INR', pricing: { monthlyPriceMinor: 0, yearlyPriceMinor: 0 }, limits: limits(1, 1, 500) },
  { id: 'starter', key: 'starter', name: 'Starter', isFree: false, isEnterprise: false, currency: 'INR', pricing: { monthlyPriceMinor: 1_499_900, yearlyPriceMinor: 14_999_000 }, limits: limits(1, 5, 5000) },
  { id: 'growth', key: 'growth', name: 'Growth', isFree: false, isEnterprise: false, currency: 'INR', pricing: { monthlyPriceMinor: 3_999_900, yearlyPriceMinor: 39_999_000 }, limits: limits(5, 25, 25_000) },
  { id: 'scale', key: 'scale', name: 'Scale', isFree: false, isEnterprise: false, currency: 'INR', pricing: { monthlyPriceMinor: 9_999_900, yearlyPriceMinor: 99_999_000 }, limits: limits(10, 100, 100_000) },
];

vi.mock('@/lib/api-client.js', () => ({
  api: {
    get: vi.fn(async (path) => {
      if (path === '/plans') return { plans: PLANS, features: [], limits: CATALOGUE };
      if (path === '/billing/add-ons') {
        return {
          data: {
            available: [{ id: 'ad1', name: '+10 GB storage', limitKey: 'storage_bytes', limitLabel: 'Storage', amount: 10 * 1024 ** 3, priceMinor: 99_900, currency: 'INR' }],
            owned: [{ id: 'own1', quantity: 1, endsAt: null, addOn: { name: '+5 bots', limitKey: 'bots' } }],
          },
        };
      }
      if (path === '/tenant/usage/entitlements') {
        return {
          data: {
            plan: { key: server.current, name: server.current },
            limits: [
              { key: 'ai_agents', used: 2 },
              { key: 'bots', used: server.botsUsed },
              { key: 'messages_per_period', used: 100 },
            ],
          },
        };
      }
      return { data: [] };
    }),
    post: vi.fn(async (path, body) => {
      server.sent.push({ path, body });
      if (path === '/billing/add-ons/checkout') return { data: { kind: 'addon', status: 'OPEN', checkoutUrl: 'https://sandbox.cashfree.com/pg/view?payment_session_id=addon' } };
      if (path.endsWith('/cancel')) return { data: { id: 'own1' } };
      if (body.planId === 'scale') return { data: { kind: 'upgrade', status: 'OPEN', checkoutUrl: 'https://sandbox.cashfree.com/pg/view?payment_session_id=x' } };
      return { data: { kind: 'scheduled', status: 'DONE' } };
    }),
  },
}));

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FeedbackProvider>
        <MemoryRouter>
          <PlansPage />
        </MemoryRouter>
      </FeedbackProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  server.sent = [];
  vi.stubGlobal('location', { ...window.location, assign: vi.fn() });
});

describe('the plans page', () => {
  it('marks the current plan and sends an upgrade to Cashfree, with only the plan and cycle', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(await screen.findByText('Your plan')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Yearly' }));
    await user.click(screen.getByRole('button', { name: 'Upgrade to Scale' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/You pay the difference for the rest of this period now/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Continue to payment' }));

    expect(server.sent).toEqual([{ path: '/billing/checkout', body: { planId: 'scale', billingCycle: 'YEARLY' } }]);
    expect(window.location.assign).toHaveBeenCalledWith('https://sandbox.cashfree.com/pg/view?payment_session_id=x');
  });

  it('warns which limits a cheaper plan would be over, and schedules it for the renewal', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Switch to Starter' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/You keep Growth until your next renewal/)).toBeInTheDocument();
    expect(within(dialog).getByText('You already have more than Starter allows')).toBeInTheDocument();
    expect(within(dialog).getByText(/Bots: you have 30, Starter allows 5/)).toBeInTheDocument();
    expect(within(dialog).getByText(/AI agents: you have 2, Starter allows 1/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Switch at renewal' }));
    expect(await screen.findByText('You move to Starter at your next renewal.')).toBeInTheDocument();
  });

  it('sells add-ons through checkout and cancels one at the renewal', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(await screen.findByText(/\+10 GB storage · ₹999 \/ month/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(server.sent.at(-1)).toEqual({ path: '/billing/add-ons/checkout', body: { addOnId: 'ad1', quantity: 1 } });
    expect(window.location.assign).toHaveBeenCalledWith('https://sandbox.cashfree.com/pg/view?payment_session_id=addon');

    await user.click(screen.getByRole('button', { name: 'Cancel at renewal' }));
    expect(server.sent.at(-1).path).toBe('/billing/add-ons/own1/cancel');
  });
});
