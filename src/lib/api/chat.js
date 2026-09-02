import { useMutation, useQueryClient } from '@tanstack/react-query';

import { api, getAccessToken } from '../api-client.js';

/**
 * The chat engine, from the browser (Phase 20).
 *
 * ## Why this does not use `EventSource`
 *
 * `EventSource` is the obvious tool for Server-Sent Events and cannot be used
 * here. It only issues GET requests and cannot set headers — so the question
 * would have to travel in a query string and the bearer token with it, into
 * every access log between the browser and the server.
 *
 * `fetch` with a streamed body reads the same protocol, over a POST, with an
 * `Authorization` header. The parsing below is the small price for that.
 */

/**
 * Ask, and call `onEvent` as each event arrives.
 *
 * @param {object} params
 * @param {string} params.agentId
 * @param {string} params.question
 * @param {string} [params.conversationId]
 * @param {boolean} [params.useDraft]
 * @param {(event: object) => void} params.onEvent
 * @param {AbortSignal} [params.signal]
 */
export async function streamChat({
  agentId,
  question,
  conversationId,
  useDraft = false,
  onEvent,
  signal,
}) {
  const response = await fetch('/v1/tenant/chat/stream', {
    method: 'POST',
    signal,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      Authorization: `Bearer ${getAccessToken()}`,
    },
    body: JSON.stringify({
      agentId,
      question,
      useDraft,
      // Omitted rather than sent as null: the schema takes a uuid or nothing,
      // and null is neither.
      ...(conversationId ? { conversationId } : {}),
    }),
  });

  if (!response.ok) {
    /*
     * A failure *before* the stream opens is an ordinary JSON error — an agent
     * that is not this workspace's, or draft mode with no draft. Once the
     * stream has opened the status is 200 forever, and failures arrive as
     * `error` events instead.
     */
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.error?.message ?? `The agent could not be reached (${response.status}).`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      /*
       * Events are separated by a blank line. Everything before the last one is
       * complete; the tail may be half an event and stays in the buffer.
       * Splitting per chunk instead would silently drop the far side of any
       * event that happened to straddle a network boundary.
       */
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';

      for (const block of blocks) {
        const parsed = parseBlock(block);
        if (parsed) onEvent(parsed);
      }
    }
  } finally {
    // Releasing the lock lets the connection be reused, and stops the server
    // generating for a reader that has gone.
    reader.releaseLock();
  }
}

function parseBlock(block) {
  const trimmed = block.trim();
  // A line beginning with a colon is a comment — the server's keep-alive ping.
  if (!trimmed || trimmed.startsWith(':')) return null;

  const type = trimmed.match(/^event: (.+)$/m)?.[1];
  const data = trimmed.match(/^data: (.+)$/m)?.[1];
  if (!type || !data) return null;

  try {
    return { type, ...JSON.parse(data) };
  } catch {
    return null;
  }
}

/** A verdict on one answer (module 20.07). */
export function useMessageFeedback() {
  return useMutation({
    mutationFn: ({ messageId, feedback, comment }) =>
      api.post(`/tenant/messages/${messageId}/feedback`, { feedback, comment }),
  });
}

/** A rating for the whole visit (module 20.07). */
export function useConversationRating() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ conversationId, rating, comment }) =>
      api.post(`/tenant/conversations/${conversationId}/rating`, { rating, comment }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['conversations'] }),
  });
}

/** End the conversation, so its duration is a fact rather than "still open". */
export function useCloseConversation() {
  return useMutation({
    mutationFn: (conversationId) => api.post(`/tenant/conversations/${conversationId}/close`),
  });
}
