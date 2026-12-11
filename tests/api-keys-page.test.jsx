import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { a11yViolations } from './a11y.js';

// Phase 40.6: these screens hide what the viewer may not do; this file is
// about the screen itself, so the viewer here may do everything.
vi.mock('@/lib/permissions.js', async (original) => ({ ...(await original()), useCan: () => () => true }));

/**
 * The API Keys & SDK screen (module 26.07).
 *
 * Two things here can genuinely hurt somebody, and they are what these test:
 *
 * 1. **The key is shown once and cannot be recovered.** Only a hash is stored.
 *    So the screen has to say so before the key is created, keep saying it
 *    while the key is on screen, and refuse to be dismissed until the key has
 *    been copied — the failure mode is somebody closing a panel and losing a
 *    credential nobody can reissue for them.
 * 2. **Revoking is instant and irreversible.** Anything using the key stops
 *    working the moment it is clicked, so it takes a confirmation.
 *
 * Plus the quieter one: a snippet must never carry a real key, because
 * snippets get pasted into public issues.
 */

const calls = vi.hoisted(() => ({ created: [], revoked: [] }));
const state = vi.hoisted(() => ({ keys: [], createError: null, issued: null }));

vi.mock('@/lib/api/tenant.js', () => ({
  useTenantOverview: () => ({
    isLoading: false,
    isError: false,
    data: { agents: { list: [{ id: 'agent-1', name: 'Support' }] } },
  }),
}));

vi.mock('@/lib/api/api-keys.js', () => ({
  apiKeyKeys: { all: ['api-keys'] },
  useApiKeys: () => ({ isLoading: false, isError: false, data: state.keys }),
  useCreateApiKey: () => ({
    mutate: (body, options) => {
      calls.created.push(body);
      if (!state.createError) options?.onSuccess?.({ data: state.issued });
    },
    isPending: false,
    isError: Boolean(state.createError),
    error: state.createError,
  }),
  useRevokeApiKey: () => ({
    mutate: (id, options) => {
      calls.revoked.push(id);
      options?.onSuccess?.();
    },
    isPending: false,
  }),
}));

const { ApiKeysPage } = await import('@/pages/tenant/ApiKeysPage.jsx');

// Obviously not a real key — a credential scan should not have to think about it.
const PLAINTEXT = 'sk_live_EXAMPLE_NOT_A_REAL_KEY_000000';

const EXISTING = {
  id: 'key-1',
  name: 'Production server',
  type: 'LIVE',
  keyPrefix: 'sk_live_EXAMPLE',
  scopes: ['chat', 'read'],
  lastUsedAt: '2026-02-01T09:00:00.000Z',
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <ApiKeysPage />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  calls.created.length = 0;
  calls.revoked.length = 0;
  state.keys = [];
  state.createError = null;
  state.issued = { ...EXISTING, key: PLAINTEXT };
});

// =============================================================================

describe('creating a key', () => {
  it('will not create one without a name', () => {
    // The name is the only way to tell two keys apart later.
    renderPage();

    expect(screen.getByRole('button', { name: /create key/i })).toBeDisabled();
  });

  it('starts with chat only, not with everything', async () => {
    /*
     * Every additional permission should be a deliberate click. A form that
     * defaulted to all four would mean most keys carry `train` — and a `train`
     * key can delete the customer's knowledge base.
     */
    renderPage();

    expect(screen.getByLabelText('Chat')).toBeChecked();
    expect(screen.getByLabelText('Train')).not.toBeChecked();
    expect(screen.getByLabelText('Read')).not.toBeChecked();
    expect(screen.getByLabelText('Reports')).not.toBeChecked();
  });

  it('says what "train" actually allows, next to the box', async () => {
    renderPage();

    expect(screen.getByText(/can erase your knowledge base/i)).toBeInTheDocument();
  });

  it('sends the name, environment and chosen scopes', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText(/^name$/i), 'Production server');
    await user.selectOptions(screen.getByLabelText(/environment/i), 'LIVE');
    await user.click(screen.getByLabelText('Read'));
    await user.click(screen.getByRole('button', { name: /create key/i }));

    expect(calls.created).toHaveLength(1);
    expect(calls.created[0]).toEqual({
      name: 'Production server',
      type: 'LIVE',
      scopes: ['chat', 'read'],
    });
  });

  it('omits the agent rather than sending an empty one', async () => {
    // An empty string is not a uuid, and "no agent" means "any agent here".
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText(/^name$/i), 'Any agent');
    await user.click(screen.getByRole('button', { name: /create key/i }));

    expect(calls.created[0]).not.toHaveProperty('agentId');
  });

  it('sends the agent when one is chosen', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText(/^name$/i), 'Bound');
    await user.selectOptions(screen.getByLabelText(/^agent$/i), 'agent-1');
    await user.click(screen.getByRole('button', { name: /create key/i }));

    expect(calls.created[0].agentId).toBe('agent-1');
  });

  it('reports a refusal from the server', async () => {
    state.createError = { message: 'You have reached your key limit.' };
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText(/^name$/i), 'One too many');
    await user.click(screen.getByRole('button', { name: /create key/i }));

    expect(screen.getByText(/reached your key limit/i)).toBeInTheDocument();
  });
});

describe('the key, once', () => {
  async function create(user) {
    await user.type(screen.getByLabelText(/^name$/i), 'Production server');
    await user.click(screen.getByRole('button', { name: /create key/i }));
  }

  it('shows the whole key and says it cannot be shown again', async () => {
    const user = userEvent.setup();
    renderPage();
    await create(user);

    const panel = screen.getByRole('region', { name: /your new key/i });

    expect(within(panel).getByText(PLAINTEXT)).toBeInTheDocument();
    expect(within(panel).getByText(/can show it to you again/i)).toBeInTheDocument();
  });

  it('cannot be dismissed until it has been copied', async () => {
    /*
     * The failure this prevents: somebody clicks past the panel, and the key
     * is gone. Not recoverable — only a hash is stored.
     */
    const user = userEvent.setup();
    renderPage();
    await create(user);

    const panel = screen.getByRole('region', { name: /your new key/i });
    expect(within(panel).getByRole('button', { name: /copy it first/i })).toBeDisabled();

    await user.click(within(panel).getByRole('button', { name: /^copy$/i }));

    await user.click(within(panel).getByRole('button', { name: /i have saved it/i }));
    expect(screen.queryByRole('region', { name: /your new key/i })).not.toBeInTheDocument();
  });

  it('is not on screen before a key has been created', () => {
    renderPage();

    expect(screen.queryByRole('region', { name: /your new key/i })).not.toBeInTheDocument();
  });
});

describe('existing keys', () => {
  beforeEach(() => {
    state.keys = [EXISTING];
  });

  it('shows the prefix and the scopes, never the key', () => {
    renderPage();

    const list = screen.getByRole('region', { name: /your keys/i });

    expect(within(list).getByText(/sk_live_EXAMPLE/)).toBeInTheDocument();
    expect(within(list).getByText(/chat, read/)).toBeInTheDocument();
    expect(within(list).queryByText(PLAINTEXT)).not.toBeInTheDocument();
  });

  it('distinguishes a key that has never been used', () => {
    state.keys = [{ ...EXISTING, lastUsedAt: null }];
    renderPage();

    expect(screen.getByText(/never used/i)).toBeInTheDocument();
  });

  it('takes a confirmation before revoking', async () => {
    // Instant and irreversible: anything using the key stops working.
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: /revoke production server/i }));

    expect(calls.revoked).toHaveLength(0);
    expect(screen.getByText(/anything using it stops working/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^revoke$/i }));
    expect(calls.revoked).toEqual(['key-1']);
  });

  it('lets somebody back out of revoking', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: /revoke production server/i }));
    await user.click(screen.getByRole('button', { name: /cancel/i }));

    expect(calls.revoked).toHaveLength(0);
  });

  it('says what to do when there are none', () => {
    state.keys = [];
    renderPage();

    expect(screen.getByText(/no keys yet/i)).toBeInTheDocument();
  });
});

describe('the snippets', () => {
  it('offers all three SDKs and curl', () => {
    renderPage();

    const panel = screen.getByRole('region', { name: /start calling it/i });

    for (const label of ['Node.js', 'Python', 'PHP', 'curl']) {
      expect(within(panel).getByRole('tab', { name: label })).toBeInTheDocument();
    }
  });

  it('switches language', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(screen.getByText(/npm install nexatechinnovationagent/)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Python' }));

    expect(screen.getByText(/pip install nexatechinnovationagent/)).toBeInTheDocument();
    expect(screen.queryByText(/npm install/)).not.toBeInTheDocument();
  });

  it('never puts a real key in a snippet', async () => {
    /*
     * Snippets get pasted into public issues, chats and commits. A placeholder
     * costs nothing; a live key in one is a credential leak with a paper trail.
     */
    const user = userEvent.setup();
    state.keys = [EXISTING];
    renderPage();

    await user.type(screen.getByLabelText(/^name$/i), 'Production server');
    await user.click(screen.getByRole('button', { name: /create key/i }));

    const panel = screen.getByRole('region', { name: /start calling it/i });

    expect(panel.textContent).not.toContain(PLAINTEXT);
    expect(panel.textContent).toContain('AGENT_API_KEY');
  });

  it('warns that the key belongs on a server', () => {
    renderPage();

    expect(screen.getByText(/keep the key on your server/i)).toBeInTheDocument();
  });
});

describe('accessibility (Phase 34)', () => {
  it('has no axe violations as rendered with data', async () => {
    const { container } = renderPage();
    expect(await a11yViolations(container)).toEqual([]);
  });
});
