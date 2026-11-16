import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { MarketingLayout } from '@/layouts/MarketingLayout.jsx';

import { a11yViolations } from './a11y.js';

/**
 * Phase 34, module 34.04 — the marketing header on a phone. Below `md` the
 * links are hidden; before this phase there was no menu to replace them, so a
 * phone could not reach Pricing.
 */

const renderLayout = () =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route element={<MarketingLayout />}>
          <Route path="/" element={<p>Home</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

describe('the marketing header on a phone', () => {
  it('offers a menu that reaches every page, and closes on Escape', async () => {
    const user = userEvent.setup();
    const { container } = renderLayout();

    const toggle = screen.getByRole('button', { name: 'Open menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);

    const menu = screen.getByRole('navigation', { name: 'Main menu' });
    for (const label of ['Pricing', 'Product', 'Developers', 'Contact']) {
      expect(within(menu).getByRole('link', { name: label })).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'Close menu' })).toHaveAttribute('aria-expanded', 'true');
    expect(await a11yViolations(container)).toEqual([]);

    within(menu).getByRole('link', { name: 'Pricing' }).focus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('navigation', { name: 'Main menu' })).not.toBeInTheDocument();
  });
});
