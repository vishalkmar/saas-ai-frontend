import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, PhoneCall, PhoneOff } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { FormError } from '@/components/ui/Field.jsx';
import { hangUp, openCall, sendUtterance, setConsent, speechToUrl } from '@/lib/api/voice.js';
import { useMicrophone } from '@/hooks/useMicrophone.js';

/**
 * A call, over the server's voice engine (module 21.07).
 *
 * ## What this is, versus the simulation next to it
 *
 * Phase 20's call mode was a rehearsal: the browser's own speech APIs over the
 * text chat. This is the real path — the microphone's audio is transcribed by
 * the same engine a telephone call uses, answered by the same agent with the
 * same guardrails, and spoken back. It is what a phone caller will get, which
 * is the only thing worth testing a persona against.
 *
 * When the deployment has no transcription configured, this refuses to pretend:
 * it says so and hands back to the simulation.
 *
 * ## Consent comes before the microphone, always
 *
 * If the call is to be recorded, the announcement is shown and answered before
 * `getUserMedia` is called at all. Not "we started listening and will stop if
 * you object" — nothing is captured until the question has been answered.
 */

export function CallPanel({ agentId, useDraft, capability, onFallback }) {
  const [state, setState] = useState('idle');
  const [call, setCall] = useState(null);
  const [turns, setTurns] = useState([]);
  const [interim, setInterim] = useState('');
  const [level, setLevel] = useState(0);
  const [error, setError] = useState(null);
  const [summary, setSummary] = useState(null);
  const [wantsRecording, setWantsRecording] = useState(false);

  const busyRef = useRef(false);

  /**
   * Take the turn, if nobody else has it.
   *
   * A mutex, and deliberately synchronous: the microphone keeps listening while
   * the agent thinks, so a caller who carries on talking would otherwise queue
   * several questions and hear the answers interleaved.
   */
  const claimTurn = useCallback(() => {
    if (busyRef.current) return false;
    busyRef.current = true;
    return true;
  }, []);
  const audioRef = useRef(null);
  const urlsRef = useRef([]);
  const bottomRef = useRef(null);

  const interimSpeech = useInterimTranscript(setInterim);

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [turns, interim]);

  // Every reply's blob URL, released together. Without this each answer leaks
  // for as long as the tab is open.
  useEffect(
    () => () => {
      urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current = [];
    },
    [],
  );

  /** One finished turn: upload it, show the answer, play it. */
  const onUtterance = useCallback(
    async (clip) => {
      if (!call || !claimTurn()) return;
      setInterim('');

      try {
        const turn = await sendUtterance({ sessionId: call.sessionId, audio: clip });

        setTurns((current) => [
          ...current,
          { role: 'caller', text: turn.transcript },
          {
            role: 'agent',
            text: turn.reply,
            answered: turn.answered,
            reason: turn.reason,
            citations: turn.citations ?? [],
            transfer: turn.transfer,
          },
        ]);

        const url = speechToUrl(turn.speech);
        if (url && audioRef.current) {
          urlsRef.current.push(url);
          audioRef.current.src = url;
          // Autoplay can be refused until the page has been interacted with;
          // starting a call is that interaction, so this normally succeeds —
          // and when it does not, the transcript is still on screen.
          audioRef.current.play().catch(() => {});
        }

        if (turn.transfer) setState('transferring');
      } catch (cause) {
        setError(cause.message);
      } finally {
        busyRef.current = false;
      }
    },
    [call, claimTurn],
  );

  const microphone = useMicrophone({ onUtterance, onLevel: setLevel });

  const begin = async () => {
    setError(null);

    try {
      const opened = await openCall({ agentId, useDraft, record: wantsRecording });
      setCall(opened);

      /*
       * The announcement is answered before the microphone is touched. Starting
       * to listen and stopping later if somebody objects is not consent.
       */
      if (opened.consentAnnouncement) {
        setState('consent');
        return;
      }

      await startListening(opened);
    } catch (cause) {
      setError(cause.message);
    }
  };

  const startListening = async (opened = call) => {
    setState('connected');
    setTurns([{ role: 'agent', text: opened.greeting, answered: true, citations: [] }]);

    const started = await microphone.start();
    if (started) interimSpeech.start();
  };

  const answerConsent = async (consented) => {
    await setConsent(call.sessionId, consented).catch(() => {});
    await startListening();
  };

  const end = async () => {
    microphone.stop();
    interimSpeech.stop();
    audioRef.current?.pause();

    if (call) {
      const closed = await hangUp(call.sessionId).catch(() => null);
      setSummary(closed?.data ?? null);
    }

    setState('ended');
  };

  // --- the deployment cannot hear ------------------------------------------

  if (!capability?.transcription?.available) {
    return (
      <Card>
        <CardHeader title="Calls are not enabled here" />
        <CardBody className="space-y-3">
          <p className="text-sm text-ink-muted">{capability?.transcription?.reason}</p>
          <p className="text-sm text-ink-muted">
            You can still try the agent by typing, and hear it read its answers back using your
            browser’s own voice.
          </p>
          <Button variant="secondary" onClick={onFallback}>
            Use the typed simulation
          </Button>
        </CardBody>
      </Card>
    );
  }

  return (
    <Card className="flex min-h-[32rem] flex-col">
      <CardHeader
        title="Call"
        description="Your microphone, transcribed and answered by the same engine a phone call uses."
        action={
          state === 'connected' ? (
            <Badge tone={microphone.speaking ? 'success' : 'neutral'}>
              {microphone.speaking ? 'Listening' : 'Waiting'}
            </Badge>
          ) : null
        }
      />

      <CardBody className="flex flex-1 flex-col gap-4">
        {/* Outside the state branches: a call that fails to open never reaches
            them, and a button that silently does nothing is the worst outcome
            of the three. */}
        {error ? <FormError>{error}</FormError> : null}

        {state === 'idle' ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4">
            <p className="max-w-sm text-center text-sm text-ink-muted">
              Speak to your agent. It answers from your documents, out loud, exactly as it would on
              the phone.
            </p>

            {capability.recording ? (
              <label className="flex items-center gap-2 text-sm text-ink-muted">
                <input
                  type="checkbox"
                  checked={wantsRecording}
                  onChange={(event) => setWantsRecording(event.target.checked)}
                  className="rounded border-line-strong"
                />
                Record this call
              </label>
            ) : null}

            {!capability.speech?.available ? (
              // Said before the call rather than discovered during it.
              <p className="max-w-sm text-center text-xs text-ink-subtle">
                Spoken replies are off on this deployment — the agent will answer in writing.
              </p>
            ) : null}

            <Button onClick={begin} disabled={!microphone.supported}>
              <PhoneCall className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Start the call
            </Button>

            {!microphone.supported ? (
              <p className="text-xs text-ink-subtle">This browser cannot record audio.</p>
            ) : null}
          </div>
        ) : null}

        {state === 'consent' ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4">
            <p className="max-w-md text-center text-sm text-ink">{call.consentAnnouncement}</p>
            <div className="flex gap-2">
              <Button onClick={() => answerConsent(true)}>That’s fine</Button>
              <Button variant="secondary" onClick={() => answerConsent(false)}>
                Don’t record
              </Button>
            </div>
          </div>
        ) : null}

        {state === 'connected' || state === 'transferring' || state === 'ended' ? (
          <>
            <div className="flex-1 space-y-4 overflow-y-auto" aria-live="polite">
              {turns.map((turn, index) => (
                <Turn key={index} turn={turn} />
              ))}

              {interim ? (
                // The browser's own recogniser, shown while somebody speaks.
                // The server's transcript is what the agent actually answers.
                <p className="text-right text-sm italic text-ink-subtle">{interim}…</p>
              ) : null}

              <div ref={bottomRef} />
            </div>

            {microphone.error ? <FormError>{microphone.error}</FormError> : null}

            {state === 'ended' ? (
              <Ended summary={summary} />
            ) : (
              <div className="flex items-center gap-3">
                <LevelMeter level={level} speaking={microphone.speaking} />
                <Button variant="ghost" onClick={end}>
                  <PhoneOff className="mr-1.5 h-4 w-4 text-danger" aria-hidden="true" />
                  Hang up
                </Button>
              </div>
            )}
          </>
        ) : null}

        {/* Not hidden with `display: none` — a hidden audio element still plays,
            and this is the only thing that makes the agent audible. */}
        <audio ref={audioRef} className="sr-only" />
      </CardBody>
    </Card>
  );
}

// =============================================================================

function Turn({ turn }) {
  if (turn.role === 'caller') {
    return (
      <div className="flex justify-end">
        <p className="max-w-[80%] rounded-2xl rounded-br-sm bg-brand-50 px-3.5 py-2 text-sm text-brand-900">
          {turn.text}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <p
        className={`max-w-[85%] rounded-2xl rounded-bl-sm border px-3.5 py-2 text-sm ${
          turn.transfer
            ? 'border-warning/40 bg-warning-soft text-ink'
            : turn.answered === false
              ? 'border-warning/30 bg-warning-soft text-ink'
              : 'border-line bg-surface text-ink'
        }`}
      >
        {turn.text}
      </p>

      {turn.transfer ? (
        <p className="text-xs text-ink-muted">
          <AlertTriangle className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
          The call was handed to a person — your team has been notified.
        </p>
      ) : null}

      {turn.citations?.length > 0 ? (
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
    </div>
  );
}

/**
 * How loud the microphone is hearing.
 *
 * Not decoration: without it, a caller whose microphone is muted or picked up
 * the wrong device has no way to tell the difference between "the agent is
 * thinking" and "nothing is being heard at all".
 */
function LevelMeter({ level, speaking }) {
  const bars = 12;
  const lit = Math.min(bars, Math.round(level * 6 * bars));

  return (
    <div
      className="flex flex-1 items-end gap-0.5"
      role="meter"
      aria-label="Microphone level"
      aria-valuenow={Math.round(level * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {Array.from({ length: bars }, (_, index) => (
        <span
          key={index}
          className={`w-1.5 rounded-sm transition-all ${
            index < lit ? (speaking ? 'bg-success' : 'bg-brand-400') : 'bg-line'
          }`}
          style={{ height: `${6 + index}px` }}
        />
      ))}
    </div>
  );
}

function Ended({ summary }) {
  return (
    <div className="rounded-lg border border-line bg-surface-sunken px-3.5 py-3 text-sm text-ink-muted">
      <p className="font-medium text-ink">The call ended.</p>
      {summary ? (
        <p className="mt-1">
          {summary.durationSeconds}s · {summary.turns}{' '}
          {summary.turns === 1 ? 'exchange' : 'exchanges'} ·{' '}
          {summary.minutesBilled} {summary.minutesBilled === 1 ? 'minute' : 'minutes'} counted
          {summary.recordingUrl ? ' · recorded' : ''}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Live words while somebody is still speaking.
 *
 * The browser's own recogniser, which runs on the device and costs nothing —
 * deliberately *only* for display. What the agent answers is the server's
 * transcript of the actual audio, because that is the one a telephone call
 * would produce too, and an agent that answered a different transcript from the
 * one shown would be impossible to debug.
 *
 * Absent in Firefox and unreliable on mobile, so everything degrades to the
 * level meter and the final transcript.
 */
function useInterimTranscript(onText) {
  const recognitionRef = useRef(null);

  const Recognition =
    typeof window !== 'undefined'
      ? (window.SpeechRecognition ?? window.webkitSpeechRecognition)
      : undefined;

  const stop = useCallback(() => {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;

    if (recognition) {
      // Cleared first, so `onend` does not restart something we are stopping.
      recognition.onend = null;
      recognition.stop();
    }
  }, []);

  const start = useCallback(() => {
    if (!Recognition || recognitionRef.current) return;

    const recognition = new Recognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-GB';

    recognition.onresult = (event) => {
      let text = '';
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        text += event.results[index][0].transcript;
      }
      onText(text.trim());
    };

    recognition.onerror = () => onText('');
    // The recogniser stops on its own after a pause. A call lasts longer than
    // that, so it is restarted for as long as the call is up.
    recognition.onend = () => {
      if (recognitionRef.current === recognition) {
        try {
          recognition.start();
        } catch {
          recognitionRef.current = null;
        }
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  }, [Recognition, onText]);

  useEffect(() => stop, [stop]);

  return { start, stop, supported: Boolean(Recognition) };
}
