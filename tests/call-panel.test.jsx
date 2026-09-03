import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The call panel (module 21.07).
 *
 * Three things here can hurt somebody, and they are what this file guards:
 *
 * 1. **The microphone must not open before consent has been answered.** Not
 *    "we start listening and stop if you object" — nothing is captured until
 *    the question has been answered.
 * 2. **A deployment that cannot transcribe must say so**, rather than offering
 *    a microphone that produces silence.
 * 3. **Turns must not overlap.** The microphone keeps listening while the agent
 *    thinks, so without a lock a caller who carries on talking queues several
 *    questions and hears the answers interleaved.
 */

const calls = vi.hoisted(() => ({ opened: [], utterances: [], consent: [], hungUp: [] }));
const mic = vi.hoisted(() => ({ started: 0, stopped: 0, onUtterance: null, fail: false }));
const state = vi.hoisted(() => ({ turn: null, openError: null }));

vi.mock('@/lib/api/voice.js', async (importOriginal) => {
  const actual = await importOriginal();

  return {
    ...actual,
    openCall: vi.fn(async (params) => {
      calls.opened.push(params);
      if (state.openError) throw state.openError;

      return {
        sessionId: 'call-1',
        agent: { id: 'agent-1', name: 'Support' },
        greeting: 'Hello, you are through to Support. How can I help?',
        recording: params.record,
        consentAnnouncement: params.record ? 'This call may be recorded.' : null,
      };
    }),
    sendUtterance: vi.fn(async (params) => {
      calls.utterances.push(params);
      return state.turn;
    }),
    setConsent: vi.fn(async (sessionId, consented) => calls.consent.push({ sessionId, consented })),
    hangUp: vi.fn(async (sessionId) => {
      calls.hungUp.push(sessionId);
      return { data: { durationSeconds: 42, turns: 2, minutesBilled: 1, recordingUrl: null } };
    }),
    // The real one decodes base64 into a blob URL, which jsdom has no use for.
    speechToUrl: () => null,
  };
});

/**
 * The microphone.
 *
 * `start` is counted rather than performed, so a test can assert that it was
 * *not* called before consent — which is the assertion that matters most here.
 */
vi.mock('@/hooks/useMicrophone.js', () => ({
  useMicrophone: ({ onUtterance }) => {
    mic.onUtterance = onUtterance;

    return {
      supported: true,
      listening: mic.started > mic.stopped,
      speaking: false,
      error: null,
      start: vi.fn(async () => {
        mic.started += 1;
        return !mic.fail;
      }),
      stop: vi.fn(() => {
        mic.stopped += 1;
      }),
    };
  },
}));

const { CallPanel } = await import('@/components/CallPanel.jsx');

const CAPABLE = {
  transcription: { available: true },
  speech: { available: true },
  recording: false,
  available: true,
};

function renderPanel(props = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <CallPanel agentId="agent-1" useDraft={false} capability={CAPABLE} onFallback={() => {}} {...props} />
    </QueryClientProvider>,
  );
}

/** Deliver one finished utterance, as the microphone hook would. */
const speak = async () => mic.onUtterance(new Blob(['audio'], { type: 'audio/webm' }));

beforeEach(() => {
  calls.opened.length = 0;
  calls.utterances.length = 0;
  calls.consent.length = 0;
  calls.hungUp.length = 0;
  mic.started = 0;
  mic.stopped = 0;
  mic.fail = false;

  state.openError = null;
  state.turn = {
    transcript: 'How long do refunds take?',
    reply: 'Thirty days, to the original payment method.',
    answered: true,
    reason: 'answered',
    citations: [{ chunkId: 'c1', marker: 1, label: 'handbook.md, page 2' }],
    transfer: null,
    speech: null,
  };
});

// =============================================================================

describe('a deployment that cannot hear', () => {
  it('says so instead of offering a microphone', async () => {
    renderPanel({
      capability: {
        transcription: {
          available: false,
          reason: 'Transcription is not enabled. Set STT_BASE_URL, STT_MODEL and STT_API_KEY.',
        },
        speech: { available: false },
      },
    });

    expect(await screen.findByText(/Calls are not enabled here/i)).toBeInTheDocument();
    // The message names what to set, so somebody can act on it.
    expect(screen.getByText(/STT_BASE_URL/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /start the call/i })).not.toBeInTheDocument();
  });

  it('offers the typed simulation instead', async () => {
    const onFallback = vi.fn();
    const user = userEvent.setup();

    renderPanel({
      capability: { transcription: { available: false, reason: 'nope' }, speech: {} },
      onFallback,
    });

    await user.click(screen.getByRole('button', { name: /typed simulation/i }));
    expect(onFallback).toHaveBeenCalled();
  });
});

describe('starting a call', () => {
  it('waits to be started rather than opening the microphone on arrival', async () => {
    renderPanel();

    expect(screen.getByRole('button', { name: /start the call/i })).toBeInTheDocument();
    expect(mic.started).toBe(0);
    expect(calls.opened).toHaveLength(0);
  });

  it('greets the caller before they have said anything', async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.click(screen.getByRole('button', { name: /start the call/i }));

    // A call that opens in silence is one the caller assumes has not connected.
    expect(
      await screen.findByText('Hello, you are through to Support. How can I help?'),
    ).toBeInTheDocument();
    await waitFor(() => expect(mic.started).toBe(1));
  });

  it('says up front when spoken replies are off', async () => {
    renderPanel({ capability: { ...CAPABLE, speech: { available: false, reason: 'no tts' } } });

    // Said before the call rather than discovered as silence during it.
    expect(await screen.findByText(/answer in writing/i)).toBeInTheDocument();
  });

  it('surfaces a refusal to open the call', async () => {
    state.openError = new Error('No draft has been saved for this agent.');
    const user = userEvent.setup();
    renderPanel();

    await user.click(screen.getByRole('button', { name: /start the call/i }));

    expect(await screen.findByText('No draft has been saved for this agent.')).toBeInTheDocument();
    expect(mic.started).toBe(0);
  });

  it('carries the draft persona through', async () => {
    const user = userEvent.setup();
    renderPanel({ useDraft: true });

    await user.click(screen.getByRole('button', { name: /start the call/i }));
    await waitFor(() => expect(calls.opened[0]).toMatchObject({ useDraft: true }));
  });
});

describe('consent', () => {
  it('does not touch the microphone until the question is answered', async () => {
    /*
     * The assertion this file exists for. Starting to listen and stopping later
     * if somebody objects is not consent — nothing may be captured before the
     * announcement has been answered.
     */
    const user = userEvent.setup();
    renderPanel({ capability: { ...CAPABLE, recording: true } });

    await user.click(screen.getByLabelText(/record this call/i));
    await user.click(screen.getByRole('button', { name: /start the call/i }));

    expect(await screen.findByText('This call may be recorded.')).toBeInTheDocument();
    expect(mic.started).toBe(0);
  });

  it('starts listening once the caller agrees', async () => {
    const user = userEvent.setup();
    renderPanel({ capability: { ...CAPABLE, recording: true } });

    await user.click(screen.getByLabelText(/record this call/i));
    await user.click(screen.getByRole('button', { name: /start the call/i }));
    await user.click(await screen.findByRole('button', { name: /that’s fine|that's fine/i }));

    await waitFor(() => expect(calls.consent).toEqual([{ sessionId: 'call-1', consented: true }]));
    await waitFor(() => expect(mic.started).toBe(1));
  });

  it('takes the call anyway when the caller declines', async () => {
    // Declining a recording is not hanging up. The call continues; nothing is
    // kept.
    const user = userEvent.setup();
    renderPanel({ capability: { ...CAPABLE, recording: true } });

    await user.click(screen.getByLabelText(/record this call/i));
    await user.click(screen.getByRole('button', { name: /start the call/i }));
    await user.click(await screen.findByRole('button', { name: /don’t record|don't record/i }));

    await waitFor(() => expect(calls.consent).toEqual([{ sessionId: 'call-1', consented: false }]));
    await waitFor(() => expect(mic.started).toBe(1));
  });

  it('does not ask when nothing is being recorded', async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.click(screen.getByRole('button', { name: /start the call/i }));

    expect(screen.queryByText(/may be recorded/i)).not.toBeInTheDocument();
    await waitFor(() => expect(mic.started).toBe(1));
  });
});

describe('taking turns', () => {
  const start = async (user) => {
    await user.click(screen.getByRole('button', { name: /start the call/i }));
    await waitFor(() => expect(mic.started).toBe(1));
  };

  it('shows what was heard and what was answered', async () => {
    const user = userEvent.setup();
    renderPanel();
    await start(user);

    await speak();

    expect(await screen.findByText('How long do refunds take?')).toBeInTheDocument();
    expect(
      await screen.findByText('Thirty days, to the original payment method.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/handbook\.md, page 2/)).toBeInTheDocument();
  });

  it('handles one turn at a time', async () => {
    /*
     * The microphone keeps listening while the agent thinks. Without the lock,
     * a caller who carries on talking queues several questions and hears the
     * answers interleaved.
     */
    let release;
    const { sendUtterance } = await import('@/lib/api/voice.js');
    sendUtterance.mockImplementationOnce(
      (params) =>
        new Promise((resolve) => {
          calls.utterances.push(params);
          release = () => resolve(state.turn);
        }),
    );

    const user = userEvent.setup();
    renderPanel();
    await start(user);

    // Not awaited: this one is held open on purpose, and the point is that the
    // two behind it are refused while it is in flight.
    void speak();
    await speak();
    await speak();

    expect(calls.utterances).toHaveLength(1);

    release();
    await waitFor(() => expect(screen.getByText('How long do refunds take?')).toBeInTheDocument());
  });

  it('reports a turn that failed without ending the call', async () => {
    const { sendUtterance } = await import('@/lib/api/voice.js');
    sendUtterance.mockRejectedValueOnce(new Error('That call has already ended.'));

    const user = userEvent.setup();
    renderPanel();
    await start(user);

    await speak();

    expect(await screen.findByText('That call has already ended.')).toBeInTheDocument();
    // Still on the call: the hang-up button is there.
    expect(screen.getByRole('button', { name: /hang up/i })).toBeInTheDocument();
  });

  it('says when the call was handed to a person', async () => {
    state.turn = {
      ...state.turn,
      answered: false,
      reason: 'requested',
      citations: [],
      reply: 'Of course — let me put you through to someone who can help.',
      transfer: { reason: 'requested', message: 'Of course — let me put you through.' },
    };

    const user = userEvent.setup();
    renderPanel();
    await start(user);

    await speak();

    expect(await screen.findByText(/handed to a person/i)).toBeInTheDocument();
  });
});

describe('hanging up', () => {
  it('releases the microphone and closes the call', async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.click(screen.getByRole('button', { name: /start the call/i }));
    await waitFor(() => expect(mic.started).toBe(1));

    await user.click(screen.getByRole('button', { name: /hang up/i }));

    // Leaving a track open keeps the browser's "this tab is using your
    // microphone" indicator on, which people rightly find alarming.
    await waitFor(() => expect(mic.stopped).toBeGreaterThan(0));
    await waitFor(() => expect(calls.hungUp).toEqual(['call-1']));
    expect(await screen.findByText(/the call ended/i)).toBeInTheDocument();
  });

  it('shows what the call used', async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.click(screen.getByRole('button', { name: /start the call/i }));
    await waitFor(() => expect(mic.started).toBe(1));
    await user.click(screen.getByRole('button', { name: /hang up/i }));

    // Minutes are money; a customer should be able to see what was counted.
    expect(await screen.findByText(/1 minute counted/i)).toBeInTheDocument();
  });
});
