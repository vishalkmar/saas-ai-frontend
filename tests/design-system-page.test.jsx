import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { FeedbackProvider } from '@/components/ui/feedback.jsx';
import { DesignSystem } from '@/pages/admin/DesignSystem.jsx';

import { a11yViolations } from './a11y.js';

/**
 * Phase 34, module 34.05 — the live design system page. It renders every
 * shared component, so it doubles as an accessibility check of all of them
 * side by side; and every swatch it shows must be a token that exists.
 */

const css = readFileSync(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/styles/index.css'),
  'utf8',
);

const renderPage = () =>
  render(
    <MemoryRouter>
      <FeedbackProvider>
        <DesignSystem />
      </FeedbackProvider>
    </MemoryRouter>,
  );

describe('the design system page', () => {
  it('shows only tokens that exist', () => {
    const { container } = renderPage();
    // Each swatch is a list item whose caption is the token name.
    const swatches = [...container.querySelectorAll('li > p.font-mono')];
    expect(swatches.length).toBeGreaterThan(20);
    for (const swatch of swatches) {
      expect(css, swatch.textContent).toContain(`--color-${swatch.textContent}:`);
    }
  });

  it('has no accessibility violations with every component on screen', async () => {
    const { container } = renderPage();
    expect(await a11yViolations(container)).toEqual([]);
  });

  it('demonstrates the confirmation and the toast it leads to', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Ask to confirm' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }));
    expect(screen.getByText('Removed handbook.pdf')).toBeInTheDocument();
  });
});
