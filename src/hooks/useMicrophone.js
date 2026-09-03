import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Listening to somebody, and knowing when they have stopped (module 21.07).
 *
 * ## Why the turn detection is here and not on the server
 *
 * The server has the same logic for telephone calls, where frames arrive
 * continuously and it has no choice. A browser does have a choice, and doing it
 * here is better on every axis: nothing is uploaded until somebody has actually
 * said something, a caller's silence never leaves their machine, and the
 * network carries one clip per turn instead of a permanent stream.
 *
 * The two implementations agree on the numbers deliberately — a pause of about
 * seven hundred milliseconds ends a turn, and anything shorter than a quarter
 * second of sound is a cough rather than a sentence.
 *
 * ## What `MediaRecorder` gives and does not give
 *
 * It produces a complete, decodable container per recording, which is exactly
 * what a transcription API needs — and it gives no access to the samples, so
 * loudness is measured separately through an `AnalyserNode` on the same stream.
 * Two views of one microphone, which is why both are torn down together.
 */

/** A pause this long ends a turn. Matches the server's `UtteranceDetector`. */
const SILENCE_MS = 700;

/** Shorter than this is a cough, a door, or an "mm". */
const MIN_SPEECH_MS = 250;

/** Loudness above which this counts as speech at all. */
const THRESHOLD = 0.02;

/** How often loudness is sampled. */
const TICK_MS = 50;

/** A hard stop, so one turn cannot run forever. */
const MAX_UTTERANCE_MS = 30_000;

/**
 * @param {object} params
 * @param {(clip: Blob) => void} params.onUtterance  a complete turn
 * @param {(level: number) => void} [params.onLevel] loudness, for a meter
 */
export function useMicrophone({ onUtterance, onLevel }) {
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState(null);

  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const audioContextRef = useRef(null);
  const timerRef = useRef(null);
  const chunksRef = useRef([]);
  const statsRef = useRef({ speechMs: 0, silentMs: 0, totalMs: 0, started: false });
  /*
   * Held in a ref, not state: the meter runs every 50ms and the callback must
   * always be the latest one without restarting the microphone each render.
   */
  const onUtteranceRef = useRef(onUtterance);
  onUtteranceRef.current = onUtterance;

  const supported =
    typeof window !== 'undefined' &&
    typeof window.MediaRecorder !== 'undefined' &&
    Boolean(navigator?.mediaDevices?.getUserMedia);

  const teardown = useCallback(() => {
    clearInterval(timerRef.current);
    timerRef.current = null;

    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    recorderRef.current = null;

    // Every track, not just the first: leaving one open keeps the browser's
    // "this tab is using your microphone" indicator on after a call has ended,
    // which people rightly find alarming.
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    audioContextRef.current?.close().catch(() => {});
    audioContextRef.current = null;

    setListening(false);
    setSpeaking(false);
  }, []);

  // Leaving the page must release the microphone.
  useEffect(() => teardown, [teardown]);

  const start = useCallback(async () => {
    if (!supported) {
      setError('This browser cannot record audio. You can type instead.');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          // The browser's own processing is far better than anything done
          // afterwards, and a call without echo cancellation feeds the agent's
          // voice back into its own ears.
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      streamRef.current = stream;
      setError(null);

      const audioContext = new (window.AudioContext ?? window.webkitAudioContext)();
      audioContextRef.current = audioContext;

      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 512;
      audioContext.createMediaStreamSource(stream).connect(analyser);

      const samples = new Float32Array(analyser.fftSize);

      const beginRecording = () => {
        chunksRef.current = [];
        statsRef.current = { speechMs: 0, silentMs: 0, totalMs: 0, started: true };

        const recorder = new window.MediaRecorder(stream);
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) chunksRef.current.push(event.data);
        };
        recorder.onstop = () => {
          const { speechMs } = statsRef.current;
          const chunks = chunksRef.current;
          chunksRef.current = [];

          /*
           * A short burst followed by a pause is discarded here rather than
           * uploaded. It costs a round trip, a transcription charge and a
           * second of the caller's patience, and it is never a question.
           */
          if (speechMs >= MIN_SPEECH_MS && chunks.length > 0) {
            onUtteranceRef.current(new Blob(chunks, { type: recorder.mimeType }));
          }
        };

        recorder.start();
        recorderRef.current = recorder;
      };

      const endTurn = () => {
        if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
        setSpeaking(false);
        beginRecording();
      };

      beginRecording();

      timerRef.current = setInterval(() => {
        analyser.getFloatTimeDomainData(samples);

        /*
         * Root mean square, not peak — the same measure the server uses. A
         * single click is as loud as it gets and means nothing, so a meter keyed
         * on peaks treats every crackle as somebody speaking.
         */
        let sum = 0;
        for (const sample of samples) sum += sample * sample;
        const level = Math.sqrt(sum / samples.length);

        onLevel?.(level);

        const stats = statsRef.current;
        stats.totalMs += TICK_MS;

        if (level >= THRESHOLD) {
          stats.speechMs += TICK_MS;
          stats.silentMs = 0;
          setSpeaking(true);
        } else {
          stats.silentMs += TICK_MS;
        }

        // Only ends a turn once somebody has actually spoken; silence before
        // the first word simply keeps the recorder running.
        if (stats.speechMs > 0 && stats.silentMs >= SILENCE_MS) endTurn();
        else if (stats.totalMs >= MAX_UTTERANCE_MS) endTurn();
      }, TICK_MS);

      setListening(true);
      return true;
    } catch (cause) {
      /*
       * `NotAllowedError` is the person saying no, which is not a fault and
       * should not read like one. Everything else is a device that is missing,
       * busy, or blocked by the page not being served over HTTPS.
       */
      setError(
        cause?.name === 'NotAllowedError'
          ? 'The microphone was blocked. You can allow it in your browser, or type instead.'
          : 'No microphone was available. You can type instead.',
      );
      teardown();
      return false;
    }
  }, [onLevel, supported, teardown]);

  return { supported, listening, speaking, error, start, stop: teardown };
}
