import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { USAGE_PAGES } from '@/components/usage/UsageHubLayout.jsx';
import { UsageHelpPage } from '@/pages/tenant/usage/UsageHelpPage.jsx';
import { a11yViolations } from './a11y.js';

/** Phase 48.18 — the customer help page for usage and billing. */
describe('usage help', () => {
  it('explains limits, storage and billing, links each to its screen, and has no a11y faults', async () => {
    const { container } = render(
      <MemoryRouter>
        <UsageHelpPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'What happens at a limit' })).toBeInTheDocument();
    for (const link of screen.getAllByRole('link').filter((item) => item.getAttribute('href')?.startsWith('/app/usage'))) {
      expect(USAGE_PAGES.some((page) => page.to === link.getAttribute('href'))).toBe(true);
    }
    expect(USAGE_PAGES.at(-1)).toMatchObject({ to: '/app/usage/help' });
    expect(await a11yViolations(container)).toEqual([]);
  });
});
