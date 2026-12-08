import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { FeedbackProvider } from '@/components/ui/feedback.jsx';

// Phase 40.6: these screens hide what the viewer may not do; this file is
// about the screen itself, so the viewer here may do everything.
vi.mock('@/lib/permissions.js', async (original) => ({ ...(await original()), useCan: () => () => true }));

/** Training Studio holds the training tabs (2026-11-18); the tab lives in the URL. */

vi.mock('@/lib/api/tenant.js', () => ({
  useTenantOverview: () => ({ isPending: false, isLoading: false, data: { agents: { list: [] } } }),
}));
vi.mock('@/lib/api/training.js', () => ({
  useUploadConfig: () => ({
    isPending: false,
    data: { types: [], maxUploadMb: 10, storage: { unlimited: true, usedBytes: 0 } },
  }),
}));

const { TrainingStudio } = await import('@/pages/tenant/TrainingStudio.jsx');

function Where() {
  return <p data-testid="where">{useLocation().search}</p>;
}

it('opens the tab named in the URL and switches tabs in place', async () => {
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FeedbackProvider>
        <MemoryRouter initialEntries={['/app/training?tab=answers']}>
          <TrainingStudio />
          <Where />
        </MemoryRouter>
      </FeedbackProvider>
    </QueryClientProvider>,
  );
  expect(screen.getByRole('heading', { level: 1, name: 'Training Studio' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'AI Questions Training' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('heading', { level: 2, name: 'AI Questions Training' })).toBeInTheDocument();

  await user.click(screen.getByRole('tab', { name: 'Live API Integration' }));
  expect(screen.getByTestId('where')).toHaveTextContent('?tab=live-apis');
  expect(screen.getByRole('heading', { level: 2, name: 'Live API Integration' })).toBeInTheDocument();

  await user.click(screen.getByRole('tab', { name: 'Documents' }));
  expect(screen.getByTestId('where')).toBeEmptyDOMElement();
});
