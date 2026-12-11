import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { a11yViolations } from './a11y.js';

/**
 * The playground (modules 20.04, 20.05) and the SSE client that feeds it.
 *
 * Two things are worth testing here and the rest is the backend's job:
 *
 * 1. **The stream parser.** It reassembles events from network chunks that cut
 *    them in half. That bug does not appear in development, where a small
 *    response arrives whole — it appears under load, as answers with pieces
 *    missing.
 * 2. **What the screen does with a `replace`.** The server abandons an answer
 *    it had begun when a guardrail catches it; anything already shown has to go,
 *    or the reader is left with half a sentence above the fallback.
 */

const calls = vi.hoisted(() => ({ streams: [], feedback: [], ratings: [], closed: [] }));
const state = vi.hoisted(() => ({ events: [], fail: null }));

vi.mock('@/lib/api/voice.js', () => ({
  voiceKeys: { capability: () => ['voice', 'capability'] },
  useVoiceCapability: () => ({
    isLoading: false,
    data: {
      transcription: { available: false, reason: 'Transcription is not enabled here.' },
      speech: { available: false },
      recording: false,
    },
  }),
}));

vi.mock('@/lib/api/tenant.js', () => ({
  useTenantOverview: () => ({
    isLoading: false,
    isError: false,
    data: { agents: { list: [{ id: 'agent-1', name: 'Support', isDefault: true }] } },
  }),
}));

vi.mock('@/lib/api/chat.js', async (importOriginal) => {
  // The parser is the real one — it is half of what this file tests.
  const actual = await importOriginal();

  return {
    ...actual,
    streamChat: vi.fn(async ({ onEvent, ...params }) => {
      calls.streams.push(params);
      if (state.fail) throw state.fail;
      for (const event of state.events) onEvent(event);
    }),
    useMessageFeedback: () => ({
      mutate: (body) => calls.feedback.push(body),
      isPending: false,
    }),
    useConversationRating: () => ({
      mutate: (body) => calls.ratings.push(body),
      isPending: false,
    }),
    useCloseConversation: () => ({
      mutateAsync: async (id) => calls.closed.push(id),
      isPending: false,
    }),
  };
});

const { Playground } = await import('@/pages/tenant/Playground.jsx');

/** The events a successful answer produces, in order. */
const answered = (text, extra = {}) => [
  { type: 'conversation', conversationId: 'conv-1' },
  ...text.match(/.{1,8}/g).map((piece) => ({ type: 'delta', text: piece })),
  {
    type: 'done',
    result: {
      answer: text,
      answered: true,
      reason: 'answered',
      replace: false,
      citations: [{ chunkId: 'c1', marker: 1, label: 'handbook.md, page 2' }],
      trace: [{ step: 'retrieve', found: 1, tookMs: 8 }],
      latencyMs: 120,
      ...extra,
    },
  },
  { type: 'saved', messageId: 'msg-1' },
];

function renderPlayground() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <Playground />
    </QueryClientProvider>,
  );
}

const ask = async (user, question) => {
  await user.type(screen.getByPlaceholderText(/ask a question/i), question);
  await user.click(screen.getByRole('button', { name: /send/i }));
};

beforeEach(() => {
  calls.streams.length = 0;
  calls.feedback.length = 0;
  calls.ratings.length = 0;
  calls.closed.length = 0;
  state.events = answered('Refunds are accepted within thirty days of delivery [1].');
  state.fail = null;
});

afterEach(() => {
  vi.clearAllMocks();
});

// =============================================================================

describe('chat mode', () => {
  it('shows the question and the streamed answer', async () => {
    const user = userEvent.setup();
    renderPlayground();

    await ask(user, 'How long do refunds take?');

    expect(await screen.findByText('How long do refunds take?')).toBeInTheDocument();
    expect(
      await screen.findByText('Refunds are accepted within thirty days of delivery [1].'),
    ).toBeInTheDocument();
  });

  it('shows the sources the answer used', async () => {
    const user = userEvent.setup();
    renderPlayground();

    await ask(user, 'How long do refunds take?');

    expect(await screen.findByText(/handbook\.md, page 2/)).toBeInTheDocument();
  });

  it('continues the same conversation on the next question', async () => {
    const user = userEvent.setup();
    renderPlayground();

    await ask(user, 'First question');
    await waitFor(() => expect(calls.streams).toHaveLength(1));

    await ask(user, 'Second question');
    await waitFor(() => expect(calls.streams).toHaveLength(2));

    // Nothing on the first turn, then the id the server sent. Without this
    // every turn starts a new thread and the agent forgets what was just said.
    expect(calls.streams[0].conversationId).toBeFalsy();
    expect(calls.streams[1].conversationId).toBe('conv-1');
  });

  it('will not send an empty question', async () => {
    renderPlayground();
    expect(screen.getByRole('button', { name: /send/i })).toBeDisabled();
  });

  it('asks with the draft persona when told to', async () => {
    const user = userEvent.setup();
    renderPlayground();

    await user.click(screen.getByLabelText(/use draft persona/i));
    await ask(user, 'How long do refunds take?');

    await waitFor(() => expect(calls.streams[0].useDraft).toBe(true));
  });
});

describe('when the agent does not answer', () => {
  it('discards what was shown when the server replaces the answer', async () => {
    /*
     * The guardrail case. The server released the opening of an answer, then
     * abandoned it — leaving that opening above the fallback would show the
     * reader the start of something that no longer exists.
     */
    state.events = [
      { type: 'conversation', conversationId: 'conv-1' },
      { type: 'delta', text: 'Refunds are accepted and our ' },
      {
        type: 'done',
        result: {
          answer: 'I do not have that. Email support@example.com.',
          answered: false,
          reason: 'restricted_topic',
          replace: true,
          citations: [],
          trace: [],
          latencyMs: 90,
        },
      },
    ];

    const user = userEvent.setup();
    renderPlayground();

    await ask(user, 'How long do refunds take?');

    expect(await screen.findByText('I do not have that. Email support@example.com.')).toBeInTheDocument();
    expect(screen.queryByText(/Refunds are accepted and our/)).not.toBeInTheDocument();
  });

  it('explains why it fell back', async () => {
    state.events = [
      { type: 'conversation', conversationId: 'conv-1' },
      {
        type: 'done',
        result: {
          answer: 'I do not have that.',
          answered: false,
          reason: 'no_context',
          replace: false,
          citations: [],
          trace: [],
          latencyMs: 30,
        },
      },
    ];

    const user = userEvent.setup();
    renderPlayground();

    await ask(user, 'Something unrelated');

    // A fallback with no explanation reads as a broken agent rather than as an
    // agent correctly declining to guess.
    expect(await screen.findByText(/no matching evidence was available/i)).toBeInTheDocument();
  });

  it('surfaces a failure that arrives mid-stream', async () => {
    state.events = [
      { type: 'conversation', conversationId: 'conv-1' },
      { type: 'delta', text: 'Refunds ' },
      { type: 'error', code: 'STREAM_FAILED', message: 'The answer could not be completed.' },
    ];

    const user = userEvent.setup();
    renderPlayground();

    await ask(user, 'How long do refunds take?');

    expect(await screen.findByText('The answer could not be completed.')).toBeInTheDocument();
  });

  it('reports a failure that happens before the stream opens', async () => {
    state.fail = new Error('No draft has been saved for this agent.');

    const user = userEvent.setup();
    renderPlayground();

    await ask(user, 'How long do refunds take?');

    expect(await screen.findByText('No draft has been saved for this agent.')).toBeInTheDocument();
  });
});

describe('feedback', () => {
  it('rates the answer that was actually shown', async () => {
    const user = userEvent.setup();
    renderPlayground();

    await ask(user, 'How long do refunds take?');
    await user.click(await screen.findByRole('button', { name: /^helpful$/i }));

    // Attached to the message id the server sent, not to a position in a list —
    // a rating on the wrong answer is worse than none.
    expect(calls.feedback).toEqual([{ messageId: 'msg-1', feedback: 'POSITIVE' }]);
  });

  it('offers no rating until the turn has been saved', async () => {
    state.events = state.events.filter((event) => event.type !== 'saved');

    const user = userEvent.setup();
    renderPlayground();

    await ask(user, 'How long do refunds take?');
    await screen.findByText('Refunds are accepted within thirty days of delivery [1].');

    // Nothing to attach feedback to, so nothing is offered.
    expect(screen.queryByRole('button', { name: /^helpful$/i })).not.toBeInTheDocument();
  });

  it('rates the conversation separately', async () => {
    const user = userEvent.setup();
    renderPlayground();

    await ask(user, 'How long do refunds take?');

    const scale = await screen.findByRole('group', { name: /rate this conversation/i });
    await user.click(within(scale).getByRole('button', { name: '4' }));

    expect(calls.ratings).toEqual([{ conversationId: 'conv-1', rating: 4 }]);
  });
});

describe('the typed call simulation', () => {
  it('waits to be started rather than dialling on arrival', async () => {
    const user = userEvent.setup();
    renderPlayground();

    await user.click(screen.getByRole('tab', { name: /call/i }));

    // No transcription on this deployment, so the real call path says so rather
    // than offering a microphone that produces silence.
    expect(await screen.findByText(/Calls are not enabled here/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /typed simulation/i }));

    expect(screen.getByRole('button', { name: /start the call/i })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/ask a question/i)).not.toBeInTheDocument();
  });

  it('takes typed turns when the browser has no speech support', async () => {
    /*
     * The Web Speech API is missing from Firefox and unreliable on mobile. A
     * call mode that only works in Chrome is one half the customers cannot try,
     * so typing is always available.
     */
    const user = userEvent.setup();
    renderPlayground();

    await user.click(screen.getByRole('tab', { name: /call/i }));
    await user.click(await screen.findByRole('button', { name: /typed simulation/i }));
    await user.click(screen.getByRole('button', { name: /start the call/i }));

    const box = screen.getByPlaceholderText(/speak, or type your reply|ask a question/i);
    await user.type(box, 'How long do refunds take?');
    await user.click(screen.getByRole('button', { name: /send/i }));

    expect(
      await screen.findByText('Refunds are accepted within thirty days of delivery [1].'),
    ).toBeInTheDocument();
  });

  it('closes the conversation when the call is hung up', async () => {
    const user = userEvent.setup();
    renderPlayground();

    await user.click(screen.getByRole('tab', { name: /call/i }));
    await user.click(await screen.findByRole('button', { name: /typed simulation/i }));
    await user.click(screen.getByRole('button', { name: /start the call/i }));

    const box = screen.getByPlaceholderText(/speak, or type your reply|ask a question/i);
    await user.type(box, 'How long do refunds take?');
    await user.click(screen.getByRole('button', { name: /send/i }));
    await screen.findByText('Refunds are accepted within thirty days of delivery [1].');

    await user.click(screen.getByRole('button', { name: /hang up/i }));

    // So its duration is a fact rather than "still open" forever.
    await waitFor(() => expect(calls.closed).toEqual(['conv-1']));
    expect(await screen.findByText(/the call ended/i)).toBeInTheDocument();
  });
});

describe('the trace', () => {
  it('explains why a tested but disabled API was not called', async () => {
    state.events = answered('I cannot verify that.', {
      answered: false,
      reason: 'no_context',
      trace: [{ step: 'live_api', used: false, why: 'no_enabled_apis' }],
    });
    renderPlayground();
    await ask(userEvent.setup(), 'Tell me about users');
    expect(await screen.findByText(/No APIs enabled for this agent/)).toBeInTheDocument();
  });

  it('shows the API result, bounded evidence and an actionable upstream failure', async () => {
    state.events = answered('Unable to verify the live data.', {
      answered: false,
      reason: 'live_api_unavailable',
      trace: [
        { step: 'live_api', api: 'Users', status: 503, tookMs: 24 },
        {
          step: 'live_api_context',
          api: 'Users',
          ready: true,
          recordsReceived: 100,
          recordsIncluded: 12,
          partial: true,
        },
      ],
    });
    renderPlayground();
    await ask(userEvent.setup(), 'Tell me about users');
    expect(await screen.findByText(/Users: HTTP 503/)).toBeInTheDocument();
    expect(screen.getByText(/12 of 100 returned records available \(partial evidence\)/)).toBeInTheDocument();
    expect(screen.getByText(/Check its connection test and credentials/)).toBeInTheDocument();
  });

  it('shows what the agent did', async () => {
    const user = userEvent.setup();
    renderPlayground();

    await ask(user, 'How long do refunds take?');

    expect(await screen.findByText('What it did')).toBeInTheDocument();
    expect(screen.getByText(/1 passage\(s\), 8 ms/)).toBeInTheDocument();
    expect(screen.getByText('120 ms')).toBeInTheDocument();
  });
});

// =============================================================================
//  The stream parser
// =============================================================================

describe('reading the event stream', () => {
  /** A response whose body yields exactly the chunks given. */
  const bodyOf = (chunks) => ({
    ok: true,
    status: 200,
    body: {
      getReader() {
        const encoder = new TextEncoder();
        let index = 0;
        return {
          read: async () =>
            index < chunks.length
              ? { done: false, value: encoder.encode(chunks[index++]) }
              : { done: true, value: undefined },
          releaseLock() {},
        };
      },
    },
  });

  const frame = (type, data) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads one event per frame', async () => {
    const { streamChat: real } = await vi.importActual('@/lib/api/chat.js');

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        bodyOf([
          frame('conversation', { conversationId: 'c1' }),
          frame('delta', { text: 'Refunds ' }),
          frame('delta', { text: 'take thirty days.' }),
        ]),
      ),
    );

    const seen = [];
    await real({ agentId: 'a', question: 'q', onEvent: (event) => seen.push(event) });

    expect(seen.map((event) => event.type)).toEqual(['conversation', 'delta', 'delta']);
    expect(seen[2].text).toBe('take thirty days.');
  });

  it('reassembles an event split across two network chunks', async () => {
    /*
     * The bug this catches only appears under load, where a frame is cut in
     * half at an arbitrary byte. A parser that handles each chunk on its own
     * loses both halves and the answer arrives with pieces missing.
     */
    const { streamChat: real } = await vi.importActual('@/lib/api/chat.js');

    const whole = frame('delta', { text: 'Refunds take thirty days.' });
    const cut = Math.floor(whole.length / 2);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => bodyOf([whole.slice(0, cut), whole.slice(cut)])),
    );

    const seen = [];
    await real({ agentId: 'a', question: 'q', onEvent: (event) => seen.push(event) });

    expect(seen).toEqual([{ type: 'delta', text: 'Refunds take thirty days.' }]);
  });

  it('ignores the keep-alive pings', async () => {
    const { streamChat: real } = await vi.importActual('@/lib/api/chat.js');

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => bodyOf([': open\n\n', ': ping\n\n', frame('delta', { text: 'Hello.' })])),
    );

    const seen = [];
    await real({ agentId: 'a', question: 'q', onEvent: (event) => seen.push(event) });

    // Comment lines exist to stop a proxy closing an idle connection; a client
    // that mistook one for an event would show a blank message.
    expect(seen).toEqual([{ type: 'delta', text: 'Hello.' }]);
  });

  it('throws the server’s own message when the stream never opens', async () => {
    const { streamChat: real } = await vi.importActual('@/lib/api/chat.js');

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 404,
        json: async () => ({ error: { message: 'No draft has been saved for this agent.' } }),
      })),
    );

    await expect(real({ agentId: 'a', question: 'q', onEvent: () => {} })).rejects.toThrow(
      'No draft has been saved for this agent.',
    );
  });
});

describe('accessibility (Phase 34)', () => {
  it('has no axe violations as rendered with data', async () => {
    const { container } = renderPlayground();
    expect(await a11yViolations(container)).toEqual([]);
  });
});
