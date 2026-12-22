import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ErrorBoundary } from '@/components/ErrorBoundary.jsx';

/** One broken page must not blank the app (2026-12-22). */

const broken = { with: null };
function Page() {
  if (broken.with) throw broken.with;
  return <p>The page</p>;
}

const reload = vi.fn();
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('location', { ...window.location, reload });
  sessionStorage.clear();
  reload.mockClear();
  broken.with = null;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ErrorBoundary', () => {
  it('shows a message in place of the page, and tries again', async () => {
    broken.with = new TypeError("Cannot read properties of undefined (reading 'name')");
    render(<ErrorBoundary resetKey="/a"><Page /></ErrorBoundary>);
    expect(screen.getByRole('alert')).toHaveTextContent('This page ran into a problem');
    // Never the raw error: it means nothing to a customer.
    expect(screen.queryByText(/undefined/)).toBeNull();
    broken.with = null;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('The page')).toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
  });

  it('clears when another page opens', () => {
    broken.with = new Error('x');
    const { rerender } = render(<ErrorBoundary resetKey="/a"><Page /></ErrorBoundary>);
    broken.with = null;
    rerender(<ErrorBoundary resetKey="/b"><Page /></ErrorBoundary>);
    expect(screen.getByText('The page')).toBeInTheDocument();
  });

  it('reloads once for a page file a deploy replaced, and never in a loop', () => {
    broken.with = new TypeError('Failed to fetch dynamically imported module: /assets/Page-abc.js');
    render(<ErrorBoundary resetKey="/a"><Page /></ErrorBoundary>).unmount();
    expect(reload).toHaveBeenCalledTimes(1);
    render(<ErrorBoundary resetKey="/a"><Page /></ErrorBoundary>);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert')).toHaveTextContent('could not be downloaded');
  });
});
