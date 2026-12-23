import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { SignupPage } from '@/pages/auth/SignupPage.jsx';
import { a11yViolations } from './a11y.js';

/** Phase 48.7 — starting free from the website. */

const auth = vi.hoisted(() => ({
  signup: vi.fn(async () => ({ signupId: 's1', sentTo: 'p•••@shah.in', expiresInSeconds: 600 })),
  verifySignup: vi.fn(async () => undefined),
  resendSignupCode: vi.fn(async () => ({ sentTo: 'p•••@shah.in' })),
}));

vi.mock('@/lib/auth-context.jsx', () => ({
  useAuth: () => ({ status: 'anonymous', realm: null, ...auth }),
}));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/signup']}>
      <Routes>
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/app" element={<p>Workspace home</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('the sign-up page', () => {
  it('checks the form, emails a code, and opens the new workspace', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('Enter your company name')).toBeInTheDocument();
    expect(screen.getByText('Accept the terms to continue')).toBeInTheDocument();
    expect(auth.signup).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('First name'), 'Priya');
    await user.type(screen.getByLabelText('Last name'), 'Shah');
    await user.type(screen.getByLabelText('Company'), 'Shah Traders');
    await user.type(screen.getByLabelText('Work email'), 'priya@shah.in');
    await user.type(screen.getByLabelText('Password'), 'correct-horse-battery');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(auth.signup).toHaveBeenCalledWith(expect.objectContaining({ email: 'priya@shah.in', acceptTerms: true }));
    expect(await screen.findByText(/We sent a 6-digit code to p•••@shah\.in/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Send a new code' }));
    expect(await screen.findByRole('status')).toHaveTextContent('A new code is on its way');

    await user.type(screen.getByLabelText('Code'), '12a3456');
    await user.click(screen.getByRole('button', { name: 'Create my workspace' }));
    expect(auth.verifySignup).toHaveBeenCalledWith({ signupId: 's1', code: '123456' });
    expect(await screen.findByText('Workspace home')).toBeInTheDocument();
  });

  it('shows what the server refused', async () => {
    auth.signup.mockRejectedValueOnce(Object.assign(new Error('Use your work email.'), { details: { fields: [{ field: 'email', message: 'Use your work email. Temporary inboxes cannot be used.' }] } }));
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText('First name'), 'A');
    await user.type(screen.getByLabelText('Last name'), 'B');
    await user.type(screen.getByLabelText('Company'), 'Co');
    await user.type(screen.getByLabelText('Work email'), 'a@mailinator.com');
    await user.type(screen.getByLabelText('Password'), 'correct-horse-battery');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Use your work email. Temporary inboxes cannot be used.')).toBeInTheDocument();
  });

  it('is accessible', async () => {
    const { container } = renderPage();
    expect(await a11yViolations(container)).toEqual([]);
  });
});
