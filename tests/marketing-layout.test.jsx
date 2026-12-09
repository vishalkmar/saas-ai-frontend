import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } })}
    >
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<MarketingLayout />}>
            <Route path="/" element={<p>Home</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe('the marketing header on a phone', () => {
  it('offers a menu that reaches every page, and closes on Escape', async () => {
    const user = userEvent.setup();
    const { container } = renderLayout();

    const toggle = screen.getByRole('button', { name: 'Open menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);

    const menu = screen.getByRole('navigation', { name: 'Main menu' });
    for (const label of ['Features', 'How it works', 'Pricing', 'Developers', 'Contact']) {
      expect(within(menu).getByRole('link', { name: label })).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'Close menu' })).toHaveAttribute('aria-expanded', 'true');
    expect(await a11yViolations(container)).toEqual([]);

    within(menu).getByRole('link', { name: 'Pricing' }).focus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('navigation', { name: 'Main menu' })).not.toBeInTheDocument();
  });
});

describe('the footer (Phase 41)', () => {
  it('says whose product it is, links the three legal pages, and how to reach us', () => {
    renderLayout();
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByText('A product by Nexatech Innovation')).toBeInTheDocument();
    const legal = within(footer).getByRole('navigation', { name: 'Legal' });
    for (const [name, href] of [
      ['Privacy Policy', '/privacy'],
      ['Terms and Conditions', '/terms'],
      ['Refund Policy', '/refund'],
    ]) {
      expect(within(legal).getByRole('link', { name })).toHaveAttribute('href', href);
    }
    expect(within(footer).getByRole('link', { name: /info@nexatechinnovation\.in/ })).toHaveAttribute(
      'href',
      'mailto:info@nexatechinnovation.in',
    );
    expect(screen.getByRole('link', { name: 'Chat with us on WhatsApp' }).getAttribute('href')).toMatch(
      /^https:\/\/wa\.me\/919540792427\?text=/,
    );
  });
});
