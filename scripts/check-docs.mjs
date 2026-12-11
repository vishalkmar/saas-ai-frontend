/** Run with the backend checkout alongside the frontend for a source-grounded documentation audit. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DOC_PAGES, DOC_SEARCH } from '../src/config/docs-catalog.js';
import { DOC_GUIDES } from '../src/config/docs-guides.js';
import { requestFor, samplesFor } from '../src/lib/code-samples.js';
import { SDK_METHODS } from '../src/config/docs-samples.js';

const workspace = new URL('../../', import.meta.url);
assert(
  existsSync(new URL('backend/src/lib/openapi.js', workspace)),
  'Place the backend checkout next to frontend to audit actual API contracts.',
);
const { buildOpenApiDocument } = await import(new URL('backend/src/lib/openapi.js', workspace));
const schemas = await import(new URL('backend/src/schemas/public-api.schemas.js', workspace));
const { webhookEventTypes } = await import(new URL('backend/src/config/events.js', workspace));
const spec = buildOpenApiDocument();
const ids = new Map(
  DOC_PAGES.map((page) => [page.path, new Set(page.sections.map((section) => section.id))]),
);
assert.equal(ids.size, DOC_PAGES.length, 'Duplicate documentation routes');
for (const [path, operations] of Object.entries(spec.paths)) {
  for (const method of Object.keys(operations))
    ids.get('/docs/endpoints').add(
      `${method}-${path}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, ''),
    );
}

const pageFiles = {
  '': 'DocsHome',
  authentication: 'Authentication',
  sdks: 'SdkInstall',
  training: 'Training',
  webhooks: 'Webhooks',
  limits: 'Limits',
  endpoints: 'Endpoints',
  changelog: 'Changelog',
};
const checkLink = (target) => {
  const [path, hash] = target.split('#');
  assert(ids.has(path), `Missing guide ${target}`);
  if (hash) assert(ids.get(path).has(hash), `Missing section ${target}`);
};
let sourceChecks = 0;
for (const page of DOC_PAGES) {
  assert.equal(
    ids.get(page.path).size,
    page.slug === 'endpoints'
      ? Object.values(spec.paths).reduce((count, methods) => count + Object.keys(methods).length, 0)
      : page.sections.length,
    `Duplicate sections in ${page.path}`,
  );
  if (Object.hasOwn(pageFiles, page.slug)) {
    const source = readFileSync(
      new URL(`../src/pages/docs/${pageFiles[page.slug]}.jsx`, import.meta.url),
      'utf8',
    );
    if (page.slug !== 'changelog')
      for (const section of page.sections)
        assert(
          source.includes(`id="${section.id}"`),
          `Navigation points to missing ${page.path}#${section.id}`,
        );
    for (const [, target] of source.matchAll(/to="(\/docs[^"?]*)"/g)) checkLink(target);
  }
}
for (const guide of DOC_GUIDES) {
  for (const source of guide.sources) {
    assert(existsSync(new URL(source, workspace)), `Missing source evidence ${source}`);
    sourceChecks++;
  }
  for (const section of guide.sections) for (const [target] of section.links ?? []) checkLink(target);
}
for (const entry of DOC_SEARCH) checkLink(entry.path);

const requestSchemas = {
  'post /chat': schemas.askSchema,
  'post /chat/stream': schemas.askSchema,
  'post /documents': schemas.addDocumentSchema,
  'post /documents/website': schemas.addWebsiteSchema,
  'post /conversations/{id}/close': schemas.closeConversationSchema,
};
const router = readFileSync(new URL('backend/src/routes/public-api.routes.js', workspace), 'utf8');
const realRoutes = [...router.matchAll(/router\.(get|post|put|patch|delete)\(\s*'([^']+)'/g)]
  .map(([, method, path]) => `${method} ${path.replace(/:(\w+)/g, '{$1}')}`)
  .filter((route) => route !== 'get /openapi.json');
const documented = [];
let sampleCount = 0;
for (const [path, operations] of Object.entries(spec.paths)) {
  for (const [method, operation] of Object.entries(operations)) {
    documented.push(`${method} ${path}`);
    const input = { method, path, operation, spec };
    if (requestSchemas[`${method} ${path}`])
      requestSchemas[`${method} ${path}`].parse(requestFor(input).body);
    sampleCount += Object.keys(samplesFor(input)).length;
  }
}
assert.deepEqual(documented.sort(), realRoutes.sort(), 'Public router and reference drifted');
const nodeSdk = readFileSync(new URL('backend/sdks/node/src/index.js', workspace), 'utf8');
const pythonSdk = readFileSync(new URL('backend/sdks/python/nexatechinnovationagent/client.py', workspace), 'utf8');
const phpSdk = readFileSync(new URL('backend/sdks/php/src/AgentClient.php', workspace), 'utf8');
for (const method of SDK_METHODS.node)
  assert(new RegExp(`\\b${method}\\(`).test(nodeSdk), `Missing Node method ${method}`);
for (const method of SDK_METHODS.python)
  assert(pythonSdk.includes(`def ${method}(`), `Missing Python method ${method}`);
for (const method of SDK_METHODS.php)
  assert(phpSdk.includes(`function ${method}(`), `Missing PHP method ${method}`);
const webhooks = readFileSync(new URL('../src/pages/docs/Webhooks.jsx', import.meta.url), 'utf8');
for (const event of webhookEventTypes())
  assert(webhooks.includes(`'${event}'`), `Undocumented webhook event ${event}`);
const walk = (value) => {
  if (!value || typeof value !== 'object') return;
  assert(!Array.isArray(value.type), 'OpenAPI 3.0 schema type must not be an array');
  if (value.$ref)
    assert(spec.components.schemas[value.$ref.split('/').pop()], `Broken schema reference ${value.$ref}`);
  Object.values(value).forEach(walk);
};
walk(spec);
console.log(
  JSON.stringify(
    {
      pages: DOC_PAGES.length,
      guideSections: DOC_PAGES.reduce((count, page) => count + page.sections.length, 0),
      publicOperations: documented.length,
      languageSamples: sampleCount,
      sourceChecks,
      webhookEvents: webhookEventTypes().length,
      result: 'passed',
      workspace: fileURLToPath(workspace),
    },
    null,
    2,
  ),
);
