import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { a11yViolations } from './a11y.js';

// Phase 40.6: these screens hide what the viewer may not do; this file is
// about the screen itself, so the viewer here may do everything.
vi.mock('@/lib/permissions.js', async (original) => ({ ...(await original()), useCan: () => () => true }));

/**
 * The persona editor (module 19.02).
 *
 * The network is stubbed; what is being tested is the part of this screen that
 * can lose somebody's work or mislead them about what is live:
 *
 * - the form opens holding what the agent is **currently** using, not a blank
 * - Publish sends what is on screen, not what was last saved
 * - preview previews the unsaved form, for the same reason
 * - "Live" says the version the pointer names, not the newest one
 *
 * Everything the backend decides — validation, versioning, the answer itself —
 * has its own coverage there and is not re-asserted through the UI.
 */

const calls = vi.hoisted(() => ({ saved: [], previewed: [], published: 0, rolledBack: [] }));

const state = vi.hoisted(() => ({
  workspace: null,
  previewResult: {
    data: {
      answer: {
        text: 'Refunds take thirty days.',
        answered: true,
        reason: 'answered',
        latencyMs: 42,
        citations: [{ chunkId: 'c1', marker: 1, label: 'handbook.md, page 2', inferred: false }],
        trace: [{ step: 'retrieve', found: 1, tookMs: 8 }],
      },
    },
  },
}));

vi.mock('@/lib/api/tenant.js', () => ({
  useTenantOverview: () => ({
    isLoading: false,
    isError: false,
    data: { agents: { list: [{ id: 'agent-1', name: 'Support', isDefault: true }] } },
  }),
}));

vi.mock('@/lib/api/persona.js', () => ({
  personaKeys: { workspace: (id) => ['persona', id], guidance: () => ['persona', 'guidance'] },
  usePersona: () => ({ isLoading: false, isError: false, data: state.workspace }),
  usePromptGuidance: () => ({ data: [] }),
  useSaveDraft: () => ({
    mutate: (body, options) => {
      calls.saved.push(body);
      options?.onSuccess?.();
    },
    isPending: false,
    error: null,
  }),
  useDiscardDraft: () => ({ mutate: vi.fn(), isPending: false }),
  usePublishDraft: () => ({
    mutate: () => {
      calls.published += 1;
    },
    isPending: false,
    error: null,
  }),
  useRollback: () => ({
    mutate: (version) => calls.rolledBack.push(version),
    isPending: false,
  }),
  usePreview: () => ({
    mutate: (body) => calls.previewed.push(body),
    data: state.previewResult,
    isPending: false,
    isError: false,
    error: null,
  }),
}));

const { PersonaStudio } = await import('@/pages/tenant/PersonaStudio.jsx');

const liveVersion = {
  id: 'v1',
  version: 1,
  personaName: 'Nina',
  tone: 'brisk',
  systemPrompt: 'You are Nina, the support assistant for Northwind Tools.',
  fallbackMessage: 'I do not have that. Email support@northwind.example.',
  restrictedTopics: ['competitor pricing'],
  temperature: 0.2,
  createdAt: '2026-03-01T10:00:00.000Z',
  isLive: true,
};

function renderStudio() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <PersonaStudio />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  calls.saved.length = 0;
  calls.previewed.length = 0;
  calls.rolledBack.length = 0;
  calls.published = 0;

  state.workspace = {
    agent: { id: 'agent-1', name: 'Support' },
    live: liveVersion,
    draft: null,
    versions: [liveVersion],
    guidance: [],
  };
});

// =============================================================================

describe('opening the editor', () => {
  it('is pre-filled with what the agent is currently using', async () => {
    renderStudio();

    // Not an empty box beside an agent that is already answering.
    expect(await screen.findByDisplayValue('Nina')).toBeInTheDocument();
    expect(screen.getByDisplayValue('brisk')).toBeInTheDocument();
    expect(
      screen.getByDisplayValue('You are Nina, the support assistant for Northwind Tools.'),
    ).toBeInTheDocument();
    expect(screen.getByText('competitor pricing')).toBeInTheDocument();
  });

  it('shows the default as the default, not as a published version', async () => {
    state.workspace = { ...state.workspace, live: { ...liveVersion, isDefault: true }, versions: [] };
    renderStudio();

    expect(await screen.findByText('Using the default')).toBeInTheDocument();
  });

  it('prefers the draft over the live version', async () => {
    state.workspace = {
      ...state.workspace,
      draft: { ...liveVersion, id: 'draft', version: 0, personaName: 'Priya', hints: [] },
    };
    renderStudio();

    expect(await screen.findByDisplayValue('Priya')).toBeInTheDocument();
    expect(screen.getByText('Unpublished draft')).toBeInTheDocument();
  });
});

describe('saving and publishing', () => {
  it('does not offer to save an untouched form', async () => {
    renderStudio();
    await screen.findByDisplayValue('Nina');

    expect(screen.getByRole('button', { name: /save draft/i })).toBeDisabled();
  });

  it('saves what is on screen', async () => {
    const user = userEvent.setup();
    renderStudio();

    const name = await screen.findByDisplayValue('Nina');
    await user.clear(name);
    await user.type(name, 'Priya');

    await user.click(screen.getByRole('button', { name: /save draft/i }));

    expect(calls.saved).toHaveLength(1);
    expect(calls.saved[0].personaName).toBe('Priya');
    // Untouched fields go along unchanged; a partial send would look like the
    // customer had cleared them.
    expect(calls.saved[0].restrictedTopics).toEqual(['competitor pricing']);
    expect(calls.saved[0].tone).toBe('brisk');
  });

  it('saves before publishing when there are unsaved changes', async () => {
    /*
     * The surprise this prevents: Publish putting the *previously saved* draft
     * live while the customer is looking at a newer edit on screen.
     */
    const user = userEvent.setup();
    renderStudio();

    const name = await screen.findByDisplayValue('Nina');
    await user.clear(name);
    await user.type(name, 'Priya');

    await user.click(screen.getByRole('button', { name: /publish/i }));

    expect(calls.saved).toHaveLength(1);
    expect(calls.saved[0].personaName).toBe('Priya');
    expect(calls.published).toBe(1);
  });

  it('publishes an existing draft without re-saving it', async () => {
    const user = userEvent.setup();
    state.workspace = {
      ...state.workspace,
      draft: { ...liveVersion, id: 'draft', version: 0, hints: [] },
    };
    renderStudio();

    await screen.findByDisplayValue('Nina');
    await user.click(screen.getByRole('button', { name: /publish/i }));

    expect(calls.saved).toHaveLength(0);
    expect(calls.published).toBe(1);
  });

  it('has nothing to publish when there is no draft and no edit', async () => {
    renderStudio();
    await screen.findByDisplayValue('Nina');

    expect(screen.getByRole('button', { name: /publish/i })).toBeDisabled();
  });
});

describe('restricted topics', () => {
  it('adds and removes them', async () => {
    const user = userEvent.setup();
    renderStudio();

    const input = await screen.findByPlaceholderText('competitor pricing');
    await user.type(input, 'legal advice');
    await user.click(screen.getByRole('button', { name: 'Add' }));

    expect(screen.getByText('legal advice')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /remove legal advice/i }));
    expect(screen.queryByText('legal advice')).not.toBeInTheDocument();
  });

  it('sends an added language', async () => {
    const user = userEvent.setup();
    renderStudio();

    await screen.findByDisplayValue('Nina');
    await user.click(screen.getByText('Hindi'));

    await user.click(screen.getByRole('button', { name: /save draft/i }));

    expect(calls.saved).toHaveLength(1);
    expect(calls.saved[0].languages).toEqual(['en', 'hi']);
  });

  it('keeps at least one language', async () => {
    /*
     * An agent told it may answer in no language is one with nothing to say,
     * and the API would refuse it — so the last one cannot be turned off. The
     * form staying clean is the proof nothing changed.
     */
    const user = userEvent.setup();
    renderStudio();

    await screen.findByDisplayValue('Nina');
    await user.click(screen.getByText('English'));

    expect(screen.getByRole('button', { name: /save draft/i })).toBeDisabled();
  });

  it('does not add the same topic twice', async () => {
    const user = userEvent.setup();
    renderStudio();

    const input = await screen.findByPlaceholderText('competitor pricing');
    await user.type(input, 'competitor pricing');
    await user.click(screen.getByRole('button', { name: 'Add' }));

    expect(screen.getAllByText('competitor pricing')).toHaveLength(1);
  });
});

describe('preview', () => {
  it('sends the unsaved form, not what was last saved', async () => {
    /*
     * A preview of something other than what is on screen is worse than no
     * preview — it is confidently wrong, and it is what makes people stop
     * trusting the feature.
     */
    const user = userEvent.setup();
    renderStudio();

    const name = await screen.findByDisplayValue('Nina');
    await user.clear(name);
    await user.type(name, 'Priya');

    await user.type(screen.getByPlaceholderText(/ask what your customers ask/i), 'Refunds?');
    await user.click(screen.getByRole('button', { name: /^ask$/i }));

    expect(calls.previewed).toHaveLength(1);
    expect(calls.previewed[0].config.personaName).toBe('Priya');
    expect(calls.saved).toHaveLength(0);
  });

  it('will not ask an empty question', async () => {
    renderStudio();
    await screen.findByDisplayValue('Nina');

    expect(screen.getByRole('button', { name: /^ask$/i })).toBeDisabled();
  });

  it('shows the answer with its sources', async () => {
    renderStudio();

    expect(await screen.findByText('Refunds take thirty days.')).toBeInTheDocument();
    expect(screen.getByText(/handbook\.md, page 2/)).toBeInTheDocument();
  });

  it('explains why it did not answer', async () => {
    state.previewResult = {
      data: {
        answer: {
          text: 'I do not have that.',
          answered: false,
          reason: 'no_context',
          latencyMs: 12,
          citations: [],
          trace: [],
        },
      },
    };
    renderStudio();

    // A fallback with no explanation reads as a broken agent rather than as an
    // agent correctly declining to guess.
    expect(await screen.findByText(/nothing in your documents was close enough/i)).toBeInTheDocument();
  });
});

describe('history', () => {
  it('marks the live version and offers the others', async () => {
    state.workspace = {
      ...state.workspace,
      versions: [
        { ...liveVersion, id: 'v2', version: 2, personaName: 'Priya', isLive: false },
        { ...liveVersion, id: 'v1', version: 1, isLive: true },
      ],
    };
    renderStudio();

    /*
     * v2 is newer but v1 is live — the state after a rollback. Showing the
     * newest as live here would be the UI telling the same lie the backend's
     * pointer exists to prevent.
     */
    const history = await screen.findByRole('list', { name: /version history/i });
    const liveRow = within(history).getByText('Live').closest('li');
    expect(within(liveRow).getByText(/^v1$/)).toBeInTheDocument();

    await userEvent.setup().click(within(history).getByRole('button', { name: /use/i }));
    await waitFor(() => expect(calls.rolledBack).toEqual([2]));
  });

  it('says when nothing has been published', async () => {
    state.workspace = { ...state.workspace, versions: [] };
    renderStudio();

    expect(await screen.findByText(/nothing published yet/i)).toBeInTheDocument();
  });
});

describe('hints', () => {
  it('shows what the backend flagged about the draft', async () => {
    state.workspace = {
      ...state.workspace,
      draft: {
        ...liveVersion,
        id: 'draft',
        version: 0,
        hints: [{ key: 'prompt_too_short', message: 'This prompt is very short.' }],
      },
    };
    renderStudio();

    expect(await screen.findByText('This prompt is very short.')).toBeInTheDocument();
  });
});

describe('accessibility (Phase 34)', () => {
  it('has no axe violations as rendered with data', async () => {
    const { container } = renderStudio();
    expect(await a11yViolations(container)).toEqual([]);
  });
});

describe('the System Prompt layers (2026-11-18)', () => {
  it('shows what the agent knows and the core rules it always follows', async () => {
    const { MemoryRouter } = await import('react-router-dom');
    state.workspace = {
      ...state.workspace,
      knowledge: {
        documents: { ready: 4, processing: 1, failed: 0, chunks: 120 },
        trainedAnswers: { published: 12, drafts: 3 },
        liveApis: { enabled: 1, total: 2 },
        databaseConnected: false,
      },
      coreRules: [{ title: 'Only from what you gave it', text: 'Never from general knowledge.' }],
    };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <PersonaStudio />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'System Prompt' })).toBeInTheDocument();
    const layers = screen.getByRole('list', { name: 'How an answer is built' });
    expect(within(layers).getByText('Live version 1')).toBeInTheDocument();
    expect(within(layers).getByText('4 documents · 12 trained answers · 1 live API')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Trained answers' })).toHaveAttribute('href', '/app/training?tab=answers');
    expect(screen.getByText('3 drafts to review')).toBeInTheDocument();
    expect(screen.getByText('1 processing')).toBeInTheDocument();
    expect(screen.getByText('Only from what you gave it.')).toBeInTheDocument();
    expect(await a11yViolations(document.body)).toEqual([]);
  });
});
