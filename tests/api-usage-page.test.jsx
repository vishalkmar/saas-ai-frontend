import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { a11yViolations } from './a11y.js';

/** Phase 48.13 — the API usage page. */
vi.mock('@/lib/api-client.js', () => ({
  api: {
    get: vi.fn(async () => ({
      data: {
        period: { start: '2026-12-10T00:00:00Z', end: '2027-01-10T00:00:00Z' },
        month: { used: 45_000, limit: { value: 50_000, unlimited: false, mode: 'HARD' } },
        week: { calls: 12_000, errorRate: 0.004, clientErrors: 30, serverErrors: 48, p95Ms: 840, peakPerMinute: 95 },
        daily: [{ day: '2026-12-20', ok: 1900, client: 10, server: 5 }],
        byKey: [{ id: 'k1', name: 'Website', type: 'LIVE', revoked: false, callsThisMonth: 45_000, callsThisWeek: 12_000, errorsThisWeek: 78, lastUsedAt: '2026-12-21T10:00:00Z' }],
        byRoute: [{ route: 'POST /v1/chat', calls: 11_000, errors: 70, p95: 900 }],
        recent: [{ at: '2026-12-21T10:00:00Z', key: 'Website', method: 'POST', route: '/v1/chat', status: 502, durationMs: 1200 }],
      },
    })),
  },
}));

const { ApiUsagePage } = await import('@/pages/tenant/usage/ApiUsagePage.jsx');

describe('the API usage page', () => {
  it('shows the month against the plan, the week’s health, and who called what', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container } = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ApiUsagePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole('progressbar', { name: 'API calls this month used' })).toHaveAttribute('aria-valuetext', '90% used — Near limit');
    expect(screen.getByText('0.40%')).toBeInTheDocument();
    expect(screen.getByText('840 ms')).toBeInTheDocument();
    expect(within(screen.getByRole('table', { name: 'API calls by key' })).getByText('45,000')).toBeInTheDocument();
    expect(within(screen.getByRole('table', { name: 'Latest API requests' })).getByText('502')).toBeInTheDocument();
    expect(await a11yViolations(container)).toEqual([]);
  });
});
