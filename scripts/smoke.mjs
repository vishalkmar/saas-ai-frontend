#!/usr/bin/env node
/**
 * Post-deploy smoke test for the web app (Phase 32, modules 32.04 and 32.10).
 *
 *   EXPECT_RELEASE=<sha> node scripts/smoke.mjs https://app.staging.example.com
 *
 * Read-only. Confirms the build just deployed is the one being served, that
 * the security headers from public/_headers reached the edge, that client-side
 * routes fall back to the app shell, and that `/v1` on the app's own origin
 * reaches the API — the app calls it by relative path in every environment.
 */

const base = (process.argv[2] ?? process.env.APP_URL ?? '').replace(/\/+$/, '');
if (!base) {
  console.error('Usage: node scripts/smoke.mjs <app url>');
  process.exit(2);
}

const expectRelease = process.env.EXPECT_RELEASE || null;
const WARMUP_SECONDS = Number(process.env.SMOKE_WARMUP_SECONDS ?? 180);
const results = [];

const get = async (path) => {
  const res = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(15_000), redirect: 'follow' });
  return { status: res.status, headers: res.headers, text: await res.text() };
};

async function check(name, fn) {
  try {
    results.push({ name, ok: true, detail: (await fn()) ?? '' });
  } catch (error) {
    results.push({ name, ok: false, detail: error.message });
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

await check('the expected build is served', async () => {
  const deadline = Date.now() + WARMUP_SECONDS * 1000;
  let last = 'no response';
  while (Date.now() < deadline) {
    try {
      const res = await get(`/version.json?t=${Date.now()}`);
      const version = res.status === 200 ? JSON.parse(res.text) : null;
      if (version && (!expectRelease || version.release === expectRelease)) {
        return `release ${version.release}, built ${version.builtAt}`;
      }
      last = `status ${res.status}, release ${version?.release ?? 'unknown'}`;
    } catch (error) {
      last = error.message;
    }
    await new Promise((resolve) => setTimeout(resolve, 5_000));
  }
  throw new Error(
    `not serving${expectRelease ? ` release ${expectRelease}` : ''} after ${WARMUP_SECONDS}s (${last})`,
  );
});

await check('the app shell loads', async () => {
  const res = await get('/');
  assert(res.status === 200, `status ${res.status}`);
  assert(res.text.includes('<div id="root"'), 'not the app shell');
});

await check('deep links fall back to the app shell', async () => {
  const res = await get('/app/support');
  assert(
    res.status === 200 && res.text.includes('<div id="root"'),
    `status ${res.status} — SPA fallback not configured`,
  );
});

await check('security headers reached the edge', async () => {
  const res = await get('/');
  const csp = res.headers.get('content-security-policy') ?? '';
  assert(
    csp.includes("frame-ancestors 'none'"),
    'Content-Security-Policy missing — public/_headers not applied',
  );
  assert(res.headers.get('x-content-type-options') === 'nosniff', 'nosniff missing');
  assert(res.headers.get('strict-transport-security'), 'HSTS missing');
});

await check('/v1 on this origin reaches the API', async () => {
  const res = await get('/v1/health');
  assert(res.status === 200, `status ${res.status} — the /v1 route to the API is not configured`);
  const body = JSON.parse(res.text);
  assert(body.service === 'api', 'answered, but not by the API');
  return `API release ${body.release ?? 'unset'}`;
});

const width = Math.max(...results.map((r) => r.name.length));
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name.padEnd(width)}  ${r.detail}`);
const failed = results.filter((r) => !r.ok).length;
console.log(
  failed
    ? `\n${failed} check(s) failed against ${base}`
    : `\nAll ${results.length} checks passed against ${base}`,
);
process.exit(failed ? 1 : 0);
