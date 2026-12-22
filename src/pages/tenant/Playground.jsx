import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  MessageSquare,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Send,
  Square,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';

import { CallPanel } from '@/components/CallPanel.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { ChatMarkdown } from '@/components/ChatMarkdown.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { FormError } from '@/components/ui/Field.jsx';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states.jsx';
import {
  streamChat,
  useCloseConversation,
  useConversationRating,
  useMessageFeedback,
} from '@/lib/api/chat.js';
import { useTenantOverview } from '@/lib/api/tenant.js';
import { useVoiceCapability } from '@/lib/api/voice.js';

const EMPTY_AGENTS = [];

/**
 * The playground (modules 20.04 and 20.05).
 *
 * Two modes over one engine. **Chat** is what the widget will do; **Call** is
 * the same conversation with the turn-taking of a phone call, so a customer can
 * hear how their persona sounds before Phase 21 puts it on a real line.
 *
 * The draft toggle is the point of the whole screen: try an unpublished persona
 * against real documents, with real retrieval and real guardrails, before
 * anybody outside the workspace is exposed to it.
 */

export function Playground() {
  const overview = useTenantOverview();
  // `?agent=<id>` (from "Try it" on My AI Agents) picks the agent to talk to.
  const [agentId, setAgentId] = useState(() =>
    typeof window === 'undefined' ? '' : (new URLSearchParams(window.location.search).get('agent') ?? ''),
  );
  const [mode, setMode] = useState('chat');

  const agents = overview.data?.agents?.list ?? EMPTY_AGENTS;

  useEffect(() => {
    if (agents.length > 0 && !agents.some((agent) => agent.id === agentId)) {
      setAgentId((agents.find((agent) => agent.isDefault) ?? agents[0]).id);
    }
  }, [agents, agentId]);

  if (overview.isLoading) return <LoadingState label="Loading your workspace…" />;
  if (overview.isError) return <ErrorState error={overview.error} onRetry={overview.refetch} />;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Playground</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Talk to your agent using its trained answers, documents and enabled live APIs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {agents.length > 1 ? (
            <label className="text-sm">
              <span className="mr-2 text-ink-muted">Agent</span>
              <select
                value={agentId}
                onChange={(event) => setAgentId(event.target.value)}
                className="rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink"
              >
                {agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <div
            role="tablist"
            aria-label="Playground mode"
            className="flex rounded-lg border border-line-strong p-0.5"
          >
            <ModeTab current={mode} value="chat" onSelect={setMode} icon={MessageSquare}>
              Chat
            </ModeTab>
            <ModeTab current={mode} value="call" onSelect={setMode} icon={PhoneCall}>
              Call
            </ModeTab>
          </div>
        </div>
      </header>

      {agents.length === 0 ? (
        <EmptyState
          title="No agents yet"
          description="An agent is created with your workspace. If you are seeing this, contact support."
        />
      ) : (
        <Conversation key={`${agentId}-${mode}`} agentId={agentId} mode={mode} />
      )}
    </div>
  );
}

function ModeTab({ current, value, onSelect, icon: Icon, children }) {
  const active = current === value;

  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={() => onSelect(value)}
      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm ${
        active ? 'bg-brand-50 text-link' : 'text-ink-muted hover:text-ink'
      }`}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
      {children}
    </button>
  );
}

// =============================================================================

/**
 * One conversation, in either mode.
 *
 * `turns` is the transcript. The assistant turn currently being streamed is the
 * last entry with `streaming: true`; text is appended to it as deltas arrive,
 * which is what makes the answer appear a few words at a time.
 */
function Conversation({ agentId, mode }) {
  const [turns, setTurns] = useState([]);
  const [draft, setDraft] = useState('');
  const [useDraft, setUseDraft] = useState(false);
  /*
   * Call mode prefers the real voice engine — the microphone, the same
   * transcription a telephone call uses, the agent, and a spoken reply. The
   * Phase 20 simulation is what is left when a deployment has no transcription
   * configured, or when somebody asks for it explicitly.
   */
  const [forceSimulation, setForceSimulation] = useState(false);
  const voice = useVoiceCapability();
  const [conversationId, setConversationId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [callState, setCallState] = useState('idle');

  const abortRef = useRef(null);
  const bottomRef = useRef(null);

  const feedback = useMessageFeedback();
  const rating = useConversationRating();
  const closeConversation = useCloseConversation();

  const speech = useSpeech();

  useEffect(() => {
    // Optional call, not just an optional ref: `scrollIntoView` is missing from
    // some embedded webviews, and an auto-scroll that throws takes the whole
    // conversation down with it.
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [turns]);

  // Leaving the page must stop the model, not leave it generating for nobody.
  useEffect(() => () => abortRef.current?.abort(), []);

  const send = useCallback(
    async (question) => {
      if (!question.trim() || busy) return;

      setError(null);
      setBusy(true);
      setDraft('');

      setTurns((current) => [
        ...current,
        { role: 'user', text: question },
        { role: 'assistant', text: '', streaming: true, trace: [], citations: [] },
      ]);

      const controller = new AbortController();
      abortRef.current = controller;

      /** Change the assistant turn currently being streamed. */
      const patchLast = (patch) =>
        setTurns((current) =>
          current.map((turn, index) => (index === current.length - 1 ? { ...turn, ...patch(turn) } : turn)),
        );

      try {
        await streamChat({
          agentId,
          question,
          conversationId,
          useDraft,
          signal: controller.signal,
          onEvent: (event) => {
            if (event.type === 'conversation') {
              setConversationId(event.conversationId);
            } else if (event.type === 'delta') {
              patchLast((turn) => ({ text: turn.text + event.text }));
            } else if (event.type === 'done') {
              const { result } = event;
              patchLast(() => ({
                /*
                 * The final answer replaces the accumulated deltas outright.
                 *
                 * On the ordinary path they are identical. When the server sets
                 * `replace` — a guardrail caught the answer, or the model
                 * declined — whatever was released is the opening of an answer
                 * that no longer exists, and this is what discards it rather
                 * than leaving half a sentence above the fallback.
                 */
                text: result.answer,
                streaming: false,
                answered: result.answered,
                reason: result.reason,
                citations: result.citations,
                trace: result.trace,
                latencyMs: result.latencyMs,
              }));
              if (result.answered && mode === 'call') speech.speak(result.answer);
            } else if (event.type === 'saved') {
              patchLast(() => ({ messageId: event.messageId }));
            } else if (event.type === 'error') {
              setError(event.message);
              patchLast(() => ({ streaming: false, failed: true }));
            }
          },
        });
      } catch (cause) {
        if (cause.name !== 'AbortError') setError(cause.message);
        patchLast(() => ({ streaming: false, failed: true }));
      } finally {
        setBusy(false);
        abortRef.current = null;
      }
    },
    [agentId, busy, conversationId, mode, speech, useDraft],
  );

  const stop = () => {
    abortRef.current?.abort();
    setBusy(false);
  };

  const hangUp = async () => {
    stop();
    speech.stop();
    if (conversationId) await closeConversation.mutateAsync(conversationId).catch(() => {});
    setCallState('ended');
  };

  if (mode === 'call' && !forceSimulation && !voice.isLoading) {
    return (
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <CallPanel
          agentId={agentId}
          useDraft={useDraft}
          capability={voice.data}
          onFallback={() => setForceSimulation(true)}
        />

        <aside className="space-y-6">
          <Card>
            <CardHeader
              title="Persona"
              description="Calls use the same persona, retrieval and guardrails as chat."
            />
            <CardBody>
              <label className="flex items-center gap-2 text-sm text-ink-muted">
                <input
                  type="checkbox"
                  checked={useDraft}
                  onChange={(event) => setUseDraft(event.target.checked)}
                  className="rounded border-line-strong"
                />
                Use draft persona
              </label>
            </CardBody>
          </Card>
        </aside>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Card className="flex min-h-[32rem] flex-col lg:h-[calc(100dvh-13rem)]">
        <CardHeader
          title={mode === 'call' ? 'Call simulation' : 'Chat'}
          description={
            mode === 'call'
              ? 'The same agent with the turn-taking of a phone call. Speech uses your browser’s own voice — no audio leaves this page.'
              : 'Exactly what your website widget will do.'
          }
          action={
            <label className="flex items-center gap-2 text-sm text-ink-muted">
              <input
                type="checkbox"
                checked={useDraft}
                onChange={(event) => setUseDraft(event.target.checked)}
                className="rounded border-line-strong"
              />
              Use draft persona
            </label>
          }
        />

        <CardBody className="flex min-h-0 flex-1 flex-col gap-4">
          {mode === 'call' && callState === 'idle' ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4">
              <p className="max-w-sm text-center text-sm text-ink-muted">
                A simulated call. The agent answers out loud and you reply by speaking or typing — the same
                engine, with a call’s rhythm.
              </p>
              <Button onClick={() => setCallState('connected')}>
                <PhoneCall className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Start the call
              </Button>
            </div>
          ) : (
            <>
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1" aria-live="polite" aria-atomic="false">
                {turns.length === 0 ? (
                  <p className="py-12 text-center text-sm text-ink-muted">
                    Ask the question your customers ask most.
                  </p>
                ) : (
                  turns.map((turn, index) => (
                    <Turn
                      key={index}
                      turn={turn}
                      onRate={(verdict) =>
                        turn.messageId && feedback.mutate({ messageId: turn.messageId, feedback: verdict })
                      }
                    />
                  ))
                )}
                <div ref={bottomRef} />
              </div>

              {error ? <FormError>{error}</FormError> : null}

              <Composer
                mode={mode}
                draft={draft}
                setDraft={setDraft}
                busy={busy}
                speech={speech}
                onSend={send}
                onStop={stop}
                onHangUp={hangUp}
                ended={callState === 'ended'}
              />
            </>
          )}
        </CardBody>
      </Card>

      <aside className="space-y-6">
        <Inspector turn={[...turns].reverse().find((turn) => turn.role === 'assistant')} />
        <Rating conversationId={conversationId} rating={rating} />
      </aside>
    </div>
  );
}

// =============================================================================

function Turn({ turn, onRate }) {
  if (turn.role === 'user') {
    return (
      <div className="flex justify-end">
        <p className="max-w-[80%] whitespace-pre-line break-words rounded-2xl rounded-br-sm bg-brand-50 px-3.5 py-2 text-sm text-brand-900">
          {turn.text}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div
        className={`min-w-0 max-w-[92%] rounded-2xl rounded-bl-sm border px-4 py-3 text-sm ${
          turn.answered === false || turn.failed
            ? 'border-warning/30 bg-warning-soft text-ink'
            : 'border-line bg-surface text-ink'
        }`}
      >
        {/* Formatted as it arrives: headings, lists, tables and code, never raw `**`. */}
        {turn.text ? <ChatMarkdown source={turn.text} /> : turn.streaming ? <TypingDots /> : '—'}
        {/* A caret while text is arriving: the difference between "thinking"
            and "frozen", which is the whole reason to stream at all. */}
        {turn.streaming && turn.text ? <span className="ml-0.5 animate-pulse">▌</span> : null}
      </div>

      {!turn.streaming && turn.answered === false ? (
        <p className="text-xs text-ink-muted">
          <AlertTriangle className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
          {reasonText(turn.reason)}
        </p>
      ) : null}

      {!turn.streaming && turn.citations?.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {turn.citations.map((citation) => (
            <li
              key={citation.chunkId}
              className="rounded-full border border-line bg-surface-sunken px-2 py-0.5 text-xs text-ink-muted"
            >
              [{citation.marker}] {citation.label}
            </li>
          ))}
        </ul>
      ) : null}

      {!turn.streaming && turn.messageId ? (
        <div className="flex gap-1">
          <RateButton icon={ThumbsUp} label="Helpful" onClick={() => onRate('POSITIVE')} />
          <RateButton icon={ThumbsDown} label="Not helpful" onClick={() => onRate('NEGATIVE')} />
        </div>
      ) : null}
    </div>
  );
}

function RateButton({ icon: Icon, label, onClick }) {
  const [chosen, setChosen] = useState(false);

  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={() => {
        setChosen(true);
        onClick();
      }}
      className={`rounded p-1 ${chosen ? 'text-link' : 'text-ink-subtle hover:text-ink'}`}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </button>
  );
}

function TypingDots() {
  return (
    <span className="inline-flex gap-1" aria-label="The agent is thinking">
      {[0, 1, 2].map((index) => (
        <span
          key={index}
          className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink-subtle"
          style={{ animationDelay: `${index * 150}ms` }}
        />
      ))}
    </span>
  );
}

function Composer({ mode, draft, setDraft, busy, speech, onSend, onStop, onHangUp, ended }) {
  if (ended) {
    return <p className="text-center text-sm text-ink-muted">The call ended.</p>;
  }

  return (
    <div className="flex gap-2">
      {mode === 'call' && speech.supported ? (
        <Button
          variant={speech.listening ? 'primary' : 'secondary'}
          onClick={() => (speech.listening ? speech.stopListening() : speech.listen(onSend))}
          disabled={busy}
          aria-pressed={speech.listening}
        >
          {speech.listening ? (
            <MicOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Mic className="h-4 w-4" aria-hidden="true" />
          )}
          <span className="sr-only">{speech.listening ? 'Stop listening' : 'Speak'}</span>
        </Button>
      ) : null}

      <input
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            onSend(draft);
          }
        }}
        placeholder={mode === 'call' && speech.supported ? 'Speak, or type your reply' : 'Ask a question'}
        maxLength={4000}
        disabled={busy}
        className="flex-1 rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40 disabled:opacity-60"
      />

      {busy ? (
        <Button variant="secondary" onClick={onStop}>
          <Square className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Stop
        </Button>
      ) : (
        <Button onClick={() => onSend(draft)} disabled={!draft.trim()}>
          <Send className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Send
        </Button>
      )}

      {mode === 'call' ? (
        <Button variant="ghost" onClick={onHangUp}>
          <PhoneOff className="h-4 w-4 text-danger" aria-hidden="true" />
          <span className="sr-only">Hang up</span>
        </Button>
      ) : null}
    </div>
  );
}

/** What the agent did on the most recent answer. */
function Inspector({ turn }) {
  if (turn?.streaming) return null;
  if (!turn) {
    return (
      <Card>
        <CardHeader title="What it did" />
        <CardBody>
          <p className="text-sm text-ink-muted">
            Ask something. The steps it took and how long it needed appear here, so you can see why it answered that
            way.
          </p>
        </CardBody>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader
        title="What it did"
        action={turn.latencyMs ? <Badge tone="neutral">{turn.latencyMs} ms</Badge> : null}
      />
      <CardBody>
        <ol className="space-y-1.5 border-l border-line pl-3">
          {(turn.trace ?? []).map((entry, index) => (
            <li key={`${entry.step}-${index}`} className="text-xs text-ink-muted">
              <span className="font-medium text-ink">{entry.step}</span> · {stepDetail(entry)}
            </li>
          ))}
        </ol>
      </CardBody>
    </Card>
  );
}

function Rating({ conversationId, rating }) {
  const [chosen, setChosen] = useState(null);

  if (!conversationId) return null;

  return (
    <Card>
      <CardHeader title="How was that?" description="Rates the whole conversation, not one reply." />
      <CardBody>
        <div role="group" aria-label="Rate this conversation" className="flex gap-1.5">
          {[1, 2, 3, 4, 5].map((score) => (
            <button
              key={score}
              type="button"
              aria-pressed={chosen === score}
              onClick={() => {
                setChosen(score);
                rating.mutate({ conversationId, rating: score });
              }}
              className={`h-9 w-9 rounded-lg border text-sm ${
                chosen === score
                  ? 'border-brand-500 bg-brand-50 text-link'
                  : 'border-line-strong text-ink-muted hover:text-ink'
              }`}
            >
              {score}
            </button>
          ))}
        </div>
      </CardBody>
    </Card>
  );
}

// =============================================================================

/**
 * Voice, where the browser has it (module 20.05).
 *
 * The Web Speech API is a browser feature, not a service: recognition and
 * synthesis happen on the device and nothing is uploaded. It is also missing
 * from Firefox and unreliable on some mobile browsers, so **every path here
 * degrades to typing** — a call mode that only works in Chrome is a call mode
 * half the customers cannot try.
 *
 * Phase 21 replaces this with real telephony. This is a rehearsal of the
 * turn-taking, not a phone line.
 */
function useSpeech() {
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);

  const Recognition =
    typeof window !== 'undefined' ? (window.SpeechRecognition ?? window.webkitSpeechRecognition) : undefined;

  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const supported = Boolean(Recognition) && canSpeak;

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setListening(false);
  }, []);

  const listen = useCallback(
    (onResult) => {
      if (!Recognition) return;

      const recognition = new Recognition();
      recognition.lang = 'en-GB';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        const said = event.results?.[0]?.[0]?.transcript;
        setListening(false);
        if (said) onResult(said);
      };
      // Both fire in ordinary use — a pause counts as an end — so neither may
      // leave the button stuck showing "listening".
      recognition.onerror = () => setListening(false);
      recognition.onend = () => setListening(false);

      recognitionRef.current = recognition;
      recognition.start();
      setListening(true);
    },
    [Recognition],
  );

  const speak = useCallback(
    (text) => {
      if (!canSpeak || !text) return;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new window.SpeechSynthesisUtterance(text));
    },
    [canSpeak],
  );

  const stop = useCallback(() => {
    if (canSpeak) window.speechSynthesis.cancel();
    stopListening();
  }, [canSpeak, stopListening]);

  return { supported, listening, listen, stopListening, speak, stop };
}

function reasonText(reason) {
  switch (reason) {
    case 'no_context':
      return 'No matching evidence was available from this agent’s configured sources.';
    case 'model_declined':
      return 'Evidence was found, but the agent judged it did not answer this question.';
    case 'live_api_unavailable':
      return 'The selected live API could not be read. Check its connection test and credentials in Training Studio.';
    case 'live_api_response_invalid':
      return 'The live API returned a response that did not match its configured response path. Review its test preview.';
    case 'restricted_topic':
      return 'Blocked by one of your restricted topics.';
    case 'generation_failed':
      return 'The model could not be reached. Your fallback was shown.';
    default:
      return 'The fallback was used.';
  }
}

function stepDetail(entry) {
  if (entry.step === 'retrieve') return entry.skipped ?? `${entry.found} passage(s), ${entry.tookMs} ms`;
  if (entry.step === 'live_api') {
    if (entry.why === 'no_enabled_apis') {
      return 'No APIs enabled for this agent. Enable a tested API in Training Studio → Live API Integration.';
    }
    if (entry.why === 'no_matching_api') {
      return `No matching API selected from ${entry.enabled} enabled source(s). Review the API descriptions.`;
    }
    if (entry.why === 'planner_unavailable' || entry.why === 'planner') {
      return 'API selection could not complete. Check the model connection.';
    }
    if (entry.missing) return `${entry.api}: waiting for ${entry.missing}`;
    if (entry.selection) return `${entry.api}: matched the requested collection`;
    return `${entry.api ?? 'Live API'}: ${entry.status ? `HTTP ${entry.status}` : 'request failed'}${entry.tookMs != null ? `, ${entry.tookMs} ms` : ''}`;
  }
  if (entry.step === 'live_api_context') {
    if (!entry.ready) return `${entry.api}: response path did not match`;
    if (entry.recordsReceived != null) {
      return `${entry.api}: ${entry.recordsIncluded} of ${entry.recordsReceived} returned records available${entry.partial ? ' (partial evidence)' : ''}`;
    }
    return `${entry.api}: evidence ready${entry.partial ? ' (partial evidence)' : ''}`;
  }
  if (entry.step === 'decide') return entry.why ?? `${entry.passages} passage(s)`;
  if (entry.step === 'generate') return entry.failed ? entry.error : (entry.model ?? 'streamed');
  if (entry.step === 'guardrail') return entry.blocked ? `blocked · ${entry.topic}` : 'passed';
  if (entry.step === 'cite') return `${entry.cited} of ${entry.of}`;
  if (entry.step === 'rewrite') return entry.skipped ?? `→ ${entry.to}`;
  if (entry.step === 'refusal') return 'the model declined';
  return '';
}
