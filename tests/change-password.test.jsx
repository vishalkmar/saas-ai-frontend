import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Phase 40.3 — a temporary password opens nothing but the form to replace it.
 */

const state = vi.hoisted(() => ({ user: null, posts: [], updated: [], reply: null }));

vi.mock('@/lib/auth-context.jsx', async (original) => ({
  ...(await original()),
  useAuth: () => ({
    status: 'authenticated',
    realm: 'ADMIN_STAFF',
    user: state.user,
    updateUser: (user) => state.updated.push(user),
    logout: async () => {},
  }),
}));

vi.mock('@/lib/api-client.js', async (original) => ({
  ...(await original()),
  api: {
    post: async (path, body) => {
      state.posts.push({ path, body });
      if (state.reply instanceof Error) throw state.reply;
      return state.reply;
    },
  },
}));

const { FeedbackProvider } = await import('@/components/ui/feedback.jsx');
const { ProtectedRoute } = await import('@/components/ProtectedRoute.jsx');
const { ChangePasswordPage } = await import('@/pages/auth/ChangePasswordPage.jsx');

const show = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <FeedbackProvider>
        <Routes>
          <Route element={<ProtectedRoute realm="ADMIN_STAFF" />}>
            <Route path="/admin/change-password" element={<ChangePasswordPage />} />
            <Route path="/admin" element={<h1>Console home</h1>} />
            <Route path="/admin/leads" element={<h1>Leads</h1>} />
          </Route>
        </Routes>
      </FeedbackProvider>
    </MemoryRouter>,
  );

beforeEach(() => {
  Object.assign(state, {
    user: { id: 'me', loginId: 'ravi.shah', mustChangePassword: true },
    posts: [],
    updated: [],
    reply: { data: { revokedSessions: 0, user: { mustChangePassword: false } } },
  });
});

describe('a temporary password', () => {
  it('sends every console page to the change-password form', () => {
    show('/admin/leads');
    expect(screen.getByRole('heading', { name: 'Choose your own password' })).toBeInTheDocument();
    expect(screen.queryByText('Leads')).toBeNull();
  });

  it('lets the console in once the flag is gone', () => {
    state.user = { ...state.user, mustChangePassword: false };
    show('/admin/leads');
    expect(screen.getByRole('heading', { name: 'Leads' })).toBeInTheDocument();
  });
});

describe('the change-password form', () => {
  it('checks length and that both new passwords match before sending', async () => {
    const user = userEvent.setup();
    show('/admin/change-password');
    await user.type(screen.getByLabelText('Temporary password'), 'Abcd-Efgh-Jkmn-Pqrs');
    await user.type(screen.getByLabelText('New password'), 'short');
    await user.click(screen.getByRole('button', { name: 'Change password' }));
    expect(screen.getByText('Use at least 12 characters.')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('New password'));
    await user.type(screen.getByLabelText('New password'), 'a-long-enough-passphrase');
    await user.type(screen.getByLabelText('Repeat the new password'), 'a-different-passphrase');
    await user.click(screen.getByRole('button', { name: 'Change password' }));
    expect(screen.getByText('The two new passwords do not match.')).toBeInTheDocument();
    expect(state.posts).toEqual([]);
  });

  it('sends the change, updates the user, and goes back where they were headed', async () => {
    const user = userEvent.setup();
    show('/admin/leads');
    await user.type(screen.getByLabelText('Temporary password'), 'Abcd-Efgh-Jkmn-Pqrs');
    await user.type(screen.getByLabelText('New password'), 'a-long-enough-passphrase');
    await user.type(screen.getByLabelText('Repeat the new password'), 'a-long-enough-passphrase');
    await user.click(screen.getByRole('button', { name: 'Change password' }));
    expect(state.posts).toEqual([
      {
        path: '/auth/password',
        body: { currentPassword: 'Abcd-Efgh-Jkmn-Pqrs', newPassword: 'a-long-enough-passphrase' },
      },
    ]);
    expect(state.updated).toEqual([{ mustChangePassword: false }]);
  });

  it('shows the server’s answer against the field it is about', async () => {
    const user = userEvent.setup();
    state.reply = Object.assign(new Error('The request payload failed validation.'), {
      details: [{ path: 'currentPassword', message: 'Your current password is not right.' }],
    });
    show('/admin/change-password');
    await user.type(screen.getByLabelText('Temporary password'), 'wrong-one');
    await user.type(screen.getByLabelText('New password'), 'a-long-enough-passphrase');
    await user.type(screen.getByLabelText('Repeat the new password'), 'a-long-enough-passphrase');
    await user.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText('Your current password is not right.')).toBeInTheDocument();
  });
});
