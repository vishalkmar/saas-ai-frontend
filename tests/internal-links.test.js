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
  // Full paths outside the layouts (`admin/login`, `admin/change-password`).
  for (const [, full] of app.matchAll(/<Route path="((?:admin|app|docs)\/[^"]+)"/g)) patterns.add(`/${full}`);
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

describe('sidebar labels (Phase 35–36)', () => {
  /** Component name → the file it is loaded from, static or lazy. */
  const componentFiles = Object.fromEntries([
    ...[...app.matchAll(/import \{ (\w+) \} from '@\/(pages\/[^']+)'/g)].map(([, name, file]) => [
      name,
      file,
    ]),
    ...[...app.matchAll(/const (\w+) = lazy\(\(\) =>\s*import\('@\/(pages\/[^']+)'\)/g)].map(
      ([, name, file]) => [name, file],
    ),
  ]);

  const routeElement = (to) => {
    const [, realm, rest = ''] = to.match(/^\/(admin|app|docs)\/?(.*)$/) ?? [];
    const block = app.slice(app.indexOf(`path="${realm}"`));
    const pattern = rest
      ? new RegExp(`<Route path="${rest}" element=\\{<(\\w+)`)
      : /<Route index element=\{<(\w+)/;
    return block.match(pattern)?.[1] ?? null;
  };

  const items = [...nav.matchAll(/\{\s*to: '(\/(?:app|admin)[^']*)',\s*label: '([^']+)'/g)].map(
    ([, to, label]) => ({
      to,
      label,
    }),
  );

  it('name each page exactly as its own title does', () => {
    const mismatched = [];
    let checked = 0;
    for (const { to, label } of items) {
      if (to === '/app') continue; // the dashboard is titled with the workspace's name
      const component = routeElement(to);
      const file = componentFiles[component];
      if (!file) continue; // a placeholder route
      let source = readFileSync(path.join(root, file), 'utf8');
      // A page shared by both sides takes its title from a kit (Phase 40.6).
      if (source.includes('kit.title')) source += readFileSync(path.join(root, 'lib/role-kits.js'), 'utf8');
      const variants = [label, label.replace(/&/g, '&amp;')];
      const titled = variants.some(
        (text) =>
          source.includes(`>${text}</h1>`) ||
          source.includes(`title="${text}"`) ||
          source.includes(`title: '${text}'`),
      );
      checked += 1;
      if (!titled) mismatched.push(`${label} → ${file}`);
    }
    // Every built page in both consoles, not a handful that happened to resolve.
    expect(checked).toBe(items.length - 1);
    expect(mismatched).toEqual([]);
  });
});
