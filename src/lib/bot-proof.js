/**
 * The browser's side of the API's bot guard (security phase).
 *
 * When a sign-in, reset or contact request looks automated or too frequent,
 * the API answers `428 BOT_CHALLENGE` with a signed puzzle: find a number
 * whose SHA-256 with the puzzle starts with `difficulty` zero bits. This finds
 * it — about a second of work for a person's browser, real cost for a script
 * sending thousands — and the request is sent again with the answer.
 */

const BATCH = 512;
const MAX_TRIES = 1 << 26; // far beyond any difficulty the API asks for

export function leadingZeroBits(bytes) {
  let bits = 0;
  for (const byte of bytes) {
    if (byte === 0) {
      bits += 8;
      continue;
    }
    bits += Math.clz32(byte) - 24;
    break;
  }
  return bits;
}

/**
 * @param {string} challenge
 * @param {number} difficulty
 * @returns {Promise<string>} the `x-bot-proof` header value
 */
export async function solveBotChallenge(challenge, difficulty) {
  const encoder = new TextEncoder();
  for (let start = 0; start < MAX_TRIES; start += BATCH) {
    const digests = await Promise.all(
      Array.from({ length: BATCH }, (_, i) =>
        crypto.subtle.digest('SHA-256', encoder.encode(`${challenge}:${start + i}`)),
      ),
    );
    const hit = digests.findIndex((digest) => leadingZeroBits(new Uint8Array(digest)) >= difficulty);
    if (hit !== -1) return `${challenge}:${start + hit}`;
  }
  throw new Error('Could not complete the browser check.');
}
