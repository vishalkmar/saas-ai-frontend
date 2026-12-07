import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { SetupChecklist } from '@/components/SetupChecklist.jsx';

import { a11yViolations } from './a11y.js';

/**
 * Phase 35, module 35.01 — the setup checklist on the overview. Which steps
 * are done comes from the API (tenant-workspace.test.js covers that); this is
 * what a new customer sees and where each step sends them.
 */

const setup = (done, extra = {}) => ({
  steps: [
    { key: 'train', done: done.includes('train'), inProgress: false, optional: false, ...extra.train },
    { key: 'persona', done: done.includes('persona'), inProgress: false, optional: false },
    { key: 'test', done: done.includes('test'), inProgress: false, optional: false },
    { key: 'connect', done: done.includes('connect'), inProgress: false, optional: false },
    { key: 'team', done: done.includes('team'), inProgress: false, optional: true },
  ],
  completed: done.filter((key) => key !== 'team').length,
  total: 4,
  complete: ['train', 'persona', 'test', 'connect'].every((key) => done.includes(key)),
});

const show = (value) =>
  render(
    <MemoryRouter>
      <SetupChecklist setup={value} />
    </MemoryRouter>,
  );

describe('the setup checklist', () => {
  it('says how far along the workspace is, and points at the next step', async () => {
    const { container } = show(setup(['train']));

    expect(screen.getByRole('progressbar', { name: 'Setup progress' })).toHaveAttribute(
      'aria-valuetext',
      '1 of 4 steps done',
    );

    const steps = screen.getAllByRole('listitem');
    expect(steps[0]).toHaveTextContent('(done)');
    expect(within(steps[0]).queryByRole('link')).toBeNull();

    // The next required step is the highlighted one, with the primary button.
    expect(steps[1]).toHaveAttribute('aria-current', 'step');
    expect(within(steps[1]).getByRole('link', { name: 'Write the persona' })).toHaveAttribute(
      'href',
      '/app/training?tab=prompt',
    );

    expect(within(steps[3]).getByRole('link', { name: 'Choose a channel' })).toHaveAttribute(
      'href',
      '/app/integrations',
    );
    expect(steps[4]).toHaveTextContent(/optional/i);

    expect(await a11yViolations(container)).toEqual([]);
  });

  it('says a document is processing rather than asking for another', () => {
    show(setup([], { train: { inProgress: true } }));
    expect(screen.getByText(/being processed/)).toBeInTheDocument();
  });

  it('gets out of the way once the agent is live, even if the team step is left', () => {
    const { container } = show(setup(['train', 'persona', 'test', 'connect']));
    expect(container).toBeEmptyDOMElement();
  });
});
