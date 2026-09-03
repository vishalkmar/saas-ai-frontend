import { useQuery } from '@tanstack/react-query';

import { api, getAccessToken } from '../api-client.js';

/**
 * Calls, from the browser (Phase 21).
 *
 * ## Why the audio does not go through `api`
 *
 * `apiRequest` JSON-serialises everything it is handed, which is right for
 * every other call in this app and wrong for a clip of speech. Base64 inside a
 * JSON envelope inflates each utterance by a third and buffers it twice, on a
 * path where latency is the whole product — a caller notices half a second.
 *
 * So an utterance is posted as the raw request body, exactly as the upload path
 * does for files, and everything else here goes through the normal client.
 */

export const voiceKeys = {
  capability: () => ['voice', 'capability'],
};

/**
 * What this deployment can do, asked before a microphone is ever offered.
 *
 * A button that produces silence is worse than one that is not there, so the UI
 * needs to know whether transcription and speech are configured before it
 * presents either.
 */
export function useVoiceCapability() {
  return useQuery({
    queryKey: voiceKeys.capability(),
    queryFn: ({ signal }) => api.get('/tenant/voice/capability', { signal }),
    select: (payload) => payload.data,
    staleTime: 5 * 60_000,
  });
}

export function openCall({ agentId, useDraft = false, record = false }) {
  return api.post('/tenant/voice/calls', { agentId, useDraft, record });
}

export function hangUp(sessionId) {
  return api.post(`/tenant/voice/calls/${sessionId}/hangup`);
}

export function setConsent(sessionId, consented) {
  return api.post(`/tenant/voice/calls/${sessionId}/consent`, { consented });
}

/**
 * Send one utterance and get the turn back.
 *
 * @param {object} params
 * @param {string} params.sessionId
 * @param {Blob} params.audio
 * @param {boolean} [params.interim]  transcribe only, do not ask the agent
 * @param {AbortSignal} [params.signal]
 */
export async function sendUtterance({ sessionId, audio, interim = false, signal }) {
  const query = new URLSearchParams({
    mimeType: audio.type || 'audio/webm',
    interim: String(interim),
    speak: 'true',
  });

  const response = await fetch(
    `/v1/tenant/voice/calls/${sessionId}/utterance?${query}`,
    {
      method: 'POST',
      signal,
      credentials: 'include',
      headers: {
        'Content-Type': audio.type || 'audio/webm',
        Authorization: `Bearer ${getAccessToken()}`,
      },
      body: audio,
    },
  );

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(payload?.error?.message ?? `The call could not continue (${response.status}).`);
  }

  return payload.data;
}

/**
 * Turn the base64 the server sent into something an `<audio>` element can play.
 *
 * A blob URL rather than a `data:` URI: a data URI of a minute of speech is a
 * megabyte-long string that some browsers refuse outright, and the URL has to
 * be revoked afterwards or every reply leaks memory for as long as the tab is
 * open.
 *
 * @param {{ audio: string, mimeType: string }|null} speech
 * @returns {string|null}
 */
export function speechToUrl(speech) {
  if (!speech?.audio) return null;

  const binary = atob(speech.audio);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);

  return URL.createObjectURL(new Blob([bytes], { type: speech.mimeType }));
}
