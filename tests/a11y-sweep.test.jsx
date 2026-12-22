import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { a11yViolations } from './a11y.js';

/**
 * Phase 34, module 34.03 — every page, in the two states every page has.
 *
 * The per-page tests render a screen with realistic data and run axe on it,
 * but only about a third of the pages have such a test. This sweep renders
 * **every** exported page component while its data is loading and after it
 * failed, with every API hook replaced, and asserts two things:
 *
 * 1. it renders at all — a page that throws while its data is undefined is a
 *    white screen for a customer on a slow connection;
 * 2. axe finds nothing wrong with what it shows.
 *
 * New pages are picked up automatically (import.meta.glob), so a screen
 * cannot be added without passing this.
 */

const mode = vi.hoisted(() => ({ current: 'loading' }));

const stubHooks = vi.hoisted(() => (actual) => {
  const query = () =>
    mode.current === 'loading'
      ? { data: undefined, isLoading: true, isPending: true, isFetching: true, isError: false, error: null }
      : {
          data: undefined,
          isLoading: false,
          isPending: false,
          isFetching: false,
          isError: true,
          error: Object.assign(new Error('The server did not answer.'), {
            status: 500,
            code: 'INTERNAL_ERROR',
            requestId: 'req-sweep',
          }),
        };
  const hook = () => ({
    ...query(),
    refetch: () => {},
    mutate: () => {},
    mutateAsync: async () => {},
    reset: () => {},
  });
  return Object.fromEntries(
    Object.entries(actual).map(([name, value]) => [name, /^use[A-Z]/.test(name) ? hook : value]),
  );
});

vi.mock('@/lib/api/api-keys.js', async (original) => stubHooks(await original()));
vi.mock('@/lib/api/billing.js', async (original) => stubHooks(await original()));
vi.mock('@/lib/api/calling.js', async (original) => stubHooks(await original()));
vi.mock('@/lib/api/chat.js', async (original) => stubHooks(await original()));
vi.mock('@/lib/api/console.js', async (original) => stubHooks(await original()));
vi.mock('@/lib/api/contracts.js', async (original) => stubHooks(await original()));
vi.mock('@/lib/api/docs.js', async (original) => stubHooks(await original()));
vi.mock('@/lib/api/emails.js', async (original) => stubHooks(await original()));
vi.mock('@/lib/api/integrations.js', async (original) => stubHooks(await original()));
vi.mock('@/lib/api/leads.js', async (original) => stubHooks(await original()));
vi.mock('@/lib/api/notifications.js', async (original) => stubHooks(await original()));
vi.mock('@/lib/api/persona.js', async (original) => stubHooks(await original()));
vi.mock('@/lib/api/plans.js', async (original) => stubHooks(await original()));
vi.mock('@/lib/api/reports.js', async (original) => stubHooks(await original()));
vi.mock('@/lib/api/support.js', async (original) => stubHooks(await original()));
vi.mock('@/lib/api/tenant.js', async (original) => stubHooks(await original()));
vi.mock('@/lib/api/tenants.js', async (original) => stubHooks(await original()));
vi.mock('@/lib/api/training.js', async (original) => stubHooks(await original()));
vi.mock('@/lib/api/usage.js', async (original) => stubHooks(await original()));
vi.mock('@/lib/api/voice.js', async (original) => stubHooks(await original()));

vi.mock('@/lib/auth-context.jsx', async (original) => ({
  ...(await original()),
  useAuth: () => ({
    status: 'authenticated',
    user: { id: 'u-1', email: 'owner@acme.test', firstName: 'Meera', lastName: 'Nair', role: 'OWNER' },
    tenant: { id: 't-1', name: 'Acme Retail', slug: 'acme' },
    realm: 'tenant',
    isImpersonating: false,
    impersonatedBy: null,
    loginAdmin: async () => {},
    loginTenant: async () => {},
    logout: async () => {},
  }),
}));

const { FeedbackProvider } = await import('@/components/ui/feedback.jsx');
const modules = import.meta.glob('/src/pages/**/*.jsx', { eager: true });

/** Every exported component (a capitalised function) of every page module. */
const pages = Object.entries(modules).flatMap(([file, exports]) =>
  Object.entries(exports)
    .filter(([name, value]) => /^[A-Z]/.test(name) && typeof value === 'function')
    .map(([name, Component]) => [`${file.replace('/src/pages/', '')} › ${name}`, Component]),
);

function renderPage(Component) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <FeedbackProvider>
          <Component />
        </FeedbackProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeAll(() => {
  window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.scrollTo ??= () => {};
});

describe('every page', () => {
  it('is found by the sweep', () => {
    expect(pages.length).toBeGreaterThan(40);
  });

  describe.each(['loading', 'error'])('while %s', (state) => {
    it.each(pages)('%s renders and has no axe violations', async (_, Component) => {
      mode.current = state;
      const { container } = renderPage(Component);
      expect(await a11yViolations(container)).toEqual([]);
    });
  });
});
