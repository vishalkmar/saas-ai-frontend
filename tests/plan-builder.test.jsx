import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FeedbackProvider } from '@/components/ui/feedback.jsx';
import { PlanBuilder } from '@/pages/admin/PlanBuilder.jsx';
import { a11yViolations } from './a11y.js';

/** Phase 48.6 — the admin plan builder. */

vi.mock('@/lib/permissions.js', async (original) => ({ ...(await original()), useCan: () => () => true }));

const server = vi.hoisted(() => ({ sent: [] }));
const GB = 1024 ** 3;

const LIMITS = [
  { key: 'ai_agents', unit: 'count', kind: 'level', group: 'build', label: 'AI agents', help: 'AI agents in this workspace.' },
  { key: 'storage_bytes', unit: 'bytes', kind: 'level', group: 'store', label: 'Storage', help: 'Everything stored.' },
  { key: 'messages_per_period', unit: 'messages', kind: 'period', group: 'use', label: 'Messages', help: 'Each month.' },
];
const GROWTH = {
  id: 'p1',
  key: 'growth',
  name: 'Growth',
  description: 'For growing teams.',
  isPublic: true,
  isActive: true,
  sortOrder: 2,
  currency: 'INR',
  subscribers: 3,
  mrrMinor: 11_999_700,
  currentVersion: {
    version: 2,
    pricing: { monthlyPriceMinor: 3_999_900, yearlyPriceMinor: 39_999_000, setupFeeMinor: 0, trialDays: 0 },
    features: { website_widget: true, whatsapp: false },
    limits: [
      { key: 'ai_agents', value: 5, unlimited: false, mode: 'HARD', overageUnit: 1, overagePriceMinor: 0 },
      { key: 'storage_bytes', value: 10 * GB, unlimited: false, mode: 'HARD', overageUnit: 1, overagePriceMinor: 0 },
      { key: 'messages_per_period', value: 25_000, unlimited: false, mode: 'OVERAGE', overageUnit: 1000, overagePriceMinor: 39_900 },
    ],
  },
  versions: [
    { id: 'v2', version: 2, isCurrent: true, effectiveFrom: '2026-12-01T00:00:00Z', author: 'Asha Rao', subscribers: 3, changes: [{ field: 'monthlyPriceMinor', label: 'Monthly price', before: 3_499_900, after: 3_999_900 }] },
    { id: 'v1', version: 1, isCurrent: false, effectiveFrom: '2026-06-01T00:00:00Z', author: 'System', subscribers: 0, changes: [] },
  ],
};

vi.mock('@/lib/api-client.js', () => ({
  api: {
    get: vi.fn(async (path) => {
      if (path === '/admin/plans/registry') {
        return {
          features: [
            { key: 'website_widget', label: 'Website widget', description: 'Chat bubble.', group: 'Channels' },
            { key: 'whatsapp', label: 'WhatsApp', description: 'WhatsApp channel.', group: 'Channels' },
          ],
          quotas: [],
          limits: LIMITS,
        };
      }
      if (path === '/admin/plans') return { data: [GROWTH] };
      if (path === '/admin/plans/p1') return { data: GROWTH };
      return { data: [] };
    }),
    post: vi.fn(async (path, body) => {
      server.sent.push({ method: 'post', path, body });
      return { data: { ...GROWTH, id: 'p2' } };
    }),
    patch: vi.fn(async (path, body) => {
      server.sent.push({ method: 'patch', path, body });
      return { data: GROWTH };
    }),
  },
}));

function renderAt(path) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FeedbackProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/admin/plans" element={<p>Plans list</p>} />
            <Route path="/admin/plans/new" element={<PlanBuilder />} />
            <Route path="/admin/plans/:id" element={<PlanBuilder />} />
          </Routes>
        </MemoryRouter>
      </FeedbackProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  server.sent = [];
});

describe('a new plan', () => {
  it('walks the steps, catches what does not add up, and publishes limits in their real units', async () => {
    const user = userEvent.setup();
    renderAt('/admin/plans/new');

    await user.type(await screen.findByLabelText('Key'), 'scale');
    await user.type(screen.getByLabelText('Name'), 'Scale');
    await user.click(screen.getByRole('button', { name: 'Next: Price' }));

    await user.clear(screen.getByLabelText('Monthly price (₹)'));
    await user.type(screen.getByLabelText('Monthly price (₹)'), '100');
    await user.clear(screen.getByLabelText('Yearly price (₹)'));
    await user.type(screen.getByLabelText('Yearly price (₹)'), '2000');
    await user.click(screen.getByRole('button', { name: 'Next: Limits' }));
    expect(screen.getByText('A year cannot cost more than twelve months.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Yearly price (₹)'));
    await user.type(screen.getByLabelText('Yearly price (₹)'), '1000');
    expect(screen.getByText('Saves 17% against paying monthly.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next: Limits' }));

    // Every limit starts unlimited on a new plan; set three.
    const rows = screen.getAllByRole('checkbox', { name: 'Unlimited' });
    for (const box of rows) await user.click(box);
    const [agents, messages, storage] = screen.getAllByLabelText('Limit');
    await user.clear(agents);
    await user.type(agents, '2');
    await user.clear(storage);
    await user.type(storage, '5');
    const sizes = screen.getByLabelText('Size');
    await user.selectOptions(sizes, 'GB');
    await user.clear(messages);
    await user.type(messages, '10000');
    await user.selectOptions(screen.getAllByLabelText('At the limit')[1], 'OVERAGE');
    await user.click(screen.getByRole('button', { name: 'Next: Features' }));
    expect(screen.getByText('Say what going over costs.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Price (₹)'), '4');
    await user.clear(screen.getByLabelText('Per'));
    await user.type(screen.getByLabelText('Per'), '1000');
    await user.click(screen.getByRole('button', { name: 'Next: Features' }));

    await user.click(screen.getByRole('checkbox', { name: /WhatsApp/ }));
    await user.click(screen.getByRole('button', { name: 'Next: Review' }));

    // The preview shows the card the pricing page will show.
    const preview = screen.getByRole('complementary', { name: 'Pricing card preview' });
    expect(within(preview).getByText('Scale')).toBeInTheDocument();
    expect(within(preview).getByText(/10,000 messages, then ₹4 per 1,000/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Publish plan' }));
    expect(await screen.findByText('Plans list')).toBeInTheDocument();

    const [sent] = server.sent;
    expect(sent).toMatchObject({ method: 'post', path: '/admin/plans' });
    expect(sent.body).toMatchObject({
      key: 'scale',
      name: 'Scale',
      pricing: { monthlyPriceMinor: 10_000, yearlyPriceMinor: 100_000 },
      features: { whatsapp: true },
    });
    const limits = Object.fromEntries(sent.body.limits.map((limit) => [limit.key, limit]));
    expect(limits.ai_agents).toMatchObject({ value: 2, unlimited: false, mode: 'HARD' });
    expect(limits.storage_bytes).toMatchObject({ value: 5 * GB, unlimited: false });
    expect(limits.messages_per_period).toMatchObject({ value: 10_000, mode: 'OVERAGE', overagePriceMinor: 400, overageUnit: 1000 });
  });

  it('is accessible', async () => {
    const { container } = renderAt('/admin/plans/new');
    await screen.findByLabelText('Key');
    expect(await a11yViolations(container)).toEqual([]);
  });
});

describe('editing a plan people are on', () => {
  it('says who keeps their terms, lists what changes, and saves a new version', async () => {
    const user = userEvent.setup();
    renderAt('/admin/plans/p1');

    expect(await screen.findByRole('heading', { name: 'Edit Growth' })).toBeInTheDocument();
    expect(screen.getByLabelText('Key')).toBeDisabled();
    // Version history, with who changed what.
    expect(screen.getByText(/Asha Rao · 3 on it/)).toBeInTheDocument();
    expect(screen.getByText(/Monthly price: ₹34,999/)).toBeInTheDocument();

    const steps = screen.getByRole('list', { name: 'Steps' });
    await user.click(within(steps).getByRole('button', { name: /Price/ }));
    await user.clear(screen.getByLabelText('Monthly price (₹)'));
    await user.type(screen.getByLabelText('Monthly price (₹)'), '34999');
    await user.click(within(steps).getByRole('button', { name: /Review/ }));

    expect(screen.getByText(/3 workspaces are on v2\. Saving creates v3: they keep their terms/)).toBeInTheDocument();
    const table = screen.getByRole('table');
    expect(within(table).getByText('Monthly price (₹)')).toBeInTheDocument();
    expect(within(table).getByText('39999')).toBeInTheDocument();
    expect(within(table).getByText('34999')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save plan' }));
    expect(await screen.findByText('Plans list')).toBeInTheDocument();
    const pricing = server.sent.find((call) => call.path === '/admin/plans/p1/pricing');
    expect(pricing.body.pricing.monthlyPriceMinor).toBe(3_499_900);
    expect(pricing.body.limits).toHaveLength(3);
    // Identity did not change, so it was not sent.
    expect(server.sent.some((call) => call.path === '/admin/plans/p1')).toBe(false);
  });
});
