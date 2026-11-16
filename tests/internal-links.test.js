import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * Phase 35 — every in-app link goes somewhere.
 *
 * Four buttons pointed at `/app/billing`, a route that has never existed —
 * among them the "See plans" button on every feature a plan does not
 * include, so a customer trying to upgrade landed on "page not found". This
 * reads the routes out of App.jsx and checks every literal `/app/…`,
 * `/admin/…` and `/docs/…` target in the source against them.
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');
const app = readFileSync(path.join(root, 'App.jsx'), 'utf8');
const nav = readFileSync(path.join(root, 'config/navigation.js'), 'utf8');

/** Route patterns, rebuilt as absolute paths from the three nested trees. */
function routePatterns() {
  const patterns = new Set(['/', '/app', '/admin', '/docs']);
  const sections = [
    ['/admin', app.slice(app.indexOf('path="admin"'), app.indexOf('path="app"'))],
    ['/app', app.slice(app.indexOf('path="app"'), app.indexOf('path="docs"'))],
    ['/docs', app.slice(app.indexOf('path="docs"'))],
  ];
  for (const [base, block] of sections) {
    for (const [, child] of block.matchAll(/<Route path="([^"]+)"/g)) {
      if (['admin', 'app', 'docs'].includes(child)) continue;
      patterns.add(`${base}/${child}`);
    }
  }
  // Nav items become routes too (built screens or the phase placeholder).
  for (const [, to] of nav.matchAll(/to: '(\/(?:app|admin|docs)[^']*)'/g)) patterns.add(to);
  return [...patterns];
}

const matches = (target, pattern) => {
  const t = target.split('?')[0].split('#')[0].replace(/\/$/, '') || '/';
  const regex = new RegExp(`^${pattern.replace(/:[^/]+/g, '[^/]+').replace(/\*$/, '.*')}$`);
  return regex.test(t);
};

function sourceFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(jsx?|tsx?)$/.test(name) ? [full] : [];
  });
}

/** Literal link targets: `to="/app/…"`, `to: '/app/…'`, `navigate('/app/…')`, `href="/docs/…"`. */
function linkTargets() {
  const found = [];
  const pattern =
    /(?:to|href)=?[:=]?\s*["'`](\/(?:app|admin|docs)(?:\/[\w-]+)*\/?)["'`]|navigate\(\s*["'`](\/(?:app|admin|docs)(?:\/[\w-]+)*)["'`]/g;
  for (const file of sourceFiles(root)) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(pattern)) {
      found.push({ target: match[1] ?? match[2], file: path.relative(root, file) });
    }
  }
  return found;
}

describe('internal links', () => {
  const patterns = routePatterns();
  const targets = linkTargets();

  it('finds the routes and the links it is checking', () => {
    expect(patterns.length).toBeGreaterThan(40);
    expect(targets.length).toBeGreaterThan(30);
  });

  it('points every literal /app, /admin and /docs link at a real route', () => {
    const broken = targets
      .filter(({ target }) => !patterns.some((pattern) => matches(target, pattern)))
      .map(({ target, file }) => `${target} (${file})`);
    expect(broken).toEqual([]);
  });
});
