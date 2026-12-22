import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * The browser's own speech, both ways (2026-12-21), for test calls: it reads
 * the agent's lines aloud and turns the person's words into text. Either half
 * may be missing — Firefox cannot listen — and the screen then offers typing.
 *
 * @param {string} language e.g. `hi-IN`
 */
export function useBrowserSpeech(language) {
  const Recognition =
    typeof window === 'undefined' ? undefined : (window.SpeechRecognition ?? window.webkitSpeechRecognition);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const recogniser = useRef(null);
  const [listening, setListening] = useState(false);

  /** Stop talking and stop listening. */
  const stop = useCallback(() => {
    const current = recogniser.current;
    recogniser.current = null;
    if (current) {
      // Cleared first, so nothing it still had to say arrives after this.
      current.onresult = null;
      current.onerror = null;
      current.onend = null;
      current.abort();
    }
    if (canSpeak) window.speechSynthesis.cancel();
    setListening(false);
  }, [canSpeak]);

  // Leaving the page must let go of the microphone.
  useEffect(() => stop, [stop]);

  const speak = useCallback(
    (text, lang = language) => {
      if (!canSpeak) return;
      const utterance = new window.SpeechSynthesisUtterance(text);
      utterance.lang = lang;
      const voice = window.speechSynthesis.getVoices().find((entry) => entry.lang.replace('_', '-') === lang);
      if (voice) utterance.voice = voice;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    },
    [canSpeak, language],
  );

  /** One sentence: `onWords` while they talk, `onFinal` once when they stop. */
  const listen = useCallback(
    ({ onWords, onFinal, onError }) => {
      if (!Recognition) return;
      stop();
      const next = new Recognition();
      next.lang = language;
      next.interimResults = true;
      next.onresult = (event) => {
        const results = [...event.results];
        const words = results.map((result) => result[0].transcript).join('');
        onWords(words);
        if (results.at(-1).isFinal) onFinal(words.trim());
      };
      next.onerror = ({ error }) => {
        if (error === 'not-allowed') onError('The microphone is blocked. Allow it in your browser, or type.');
        else if (error !== 'aborted') onError('Did not catch that. Try again, or type.');
      };
      next.onend = () => {
        recogniser.current = null;
        setListening(false);
      };
      recogniser.current = next;
      setListening(true);
      next.start();
    },
    [Recognition, language, stop],
  );

  return { canListen: Boolean(Recognition), canSpeak, listening, listen, speak, stop };
}
