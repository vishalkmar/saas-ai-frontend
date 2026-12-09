import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, ChevronRight } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { responseExamples, samplesFor } from '@/lib/code-samples.js';
import { CodeBlock, CodeTabs } from './CodeBlock.jsx';
import { isTryable, TryIt } from './TryIt.jsx';

/**
 * The endpoint reference, rendered from the OpenAPI document (module 27.03).
 *
 * Nothing here is written by hand. The paths, the parameters, their bounds, the
 * status codes and the response shapes all come from `/v1/openapi.json`, which
 * the server generates from the same Zod schemas it validates with. A page that
 * described the API in its own words would be a second description of the API,
 * and it would be wrong within a month in the worst way — by looking right.
 */

const METHOD_TONES = {
  get: 'info',
  post: 'success',
  delete: 'danger',
  put: 'warning',
  patch: 'warning',
};

export function EndpointReference({ document: spec }) {
  const grouped = groupByTag(spec);

  return (
    <div className="space-y-10">
      {grouped.map(({ tag, description, operations }) => (
        <section key={tag} id={slug(tag)} className="scroll-mt-20">
          <h2 className="text-lg font-semibold text-ink">{tag}</h2>
          {description ? <p className="mt-1 text-sm text-ink-muted">{description}</p> : null}

          <div className="mt-4 space-y-3">
            {operations.map((operation) => (
              <Endpoint key={`${operation.method} ${operation.path}`} {...operation} spec={spec} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

// =============================================================================

export function Endpoint({ method, path, operation, spec, defaultOpen = false }) {
  const id = slug(`${method}-${path}`);
  const { hash } = useLocation();
  const [open, setOpen] = useState(defaultOpen || hash === `#${id}`);
  useEffect(() => {
    if (hash === `#${id}`) {
      setOpen(true);
      document.getElementById(id)?.scrollIntoView?.({ block: 'start' });
    }
  }, [hash, id]);

  return (
    <article id={id} className="scroll-mt-20 overflow-hidden rounded-lg border border-line">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={`${id}-content`}
        className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left hover:bg-surface-sunken"
      >
        {open ? (
          <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" />
        )}
        <Badge tone={METHOD_TONES[method] ?? 'neutral'}>{method.toUpperCase()}</Badge>
        <code className="min-w-0 break-all text-sm text-ink">{path}</code>
        <span className="basis-full pl-7 text-xs text-ink-muted sm:ml-auto sm:basis-auto sm:pl-0 sm:text-sm">
          {operation.summary}
        </span>
      </button>

      {open ? (
        <div id={`${id}-content`} className="space-y-4 border-t border-line px-4 py-4">
          <p className="flex flex-wrap justify-between gap-2 text-xs text-ink-muted">
            <span>
              Authorization: Bearer &lt;API key&gt;
              {operation['x-required-scope'] ? ` · Scope: ${operation['x-required-scope']}` : ''}
            </span>
            <Link className="text-link underline" to={`/docs/endpoints#${id}`}>
              Permalink
            </Link>
          </p>
          {operation.description ? (
            <div className="space-y-2 text-sm leading-relaxed text-ink-muted">
              {operation.description.split('\n\n').map((paragraph) => (
                <p key={paragraph}>{stripMarkdown(paragraph)}</p>
              ))}
            </div>
          ) : null}

          <Parameters parameters={operation.parameters} />
          <RequestBody operation={operation} spec={spec} />

          <div>
            <h3 className="mb-2 text-sm font-semibold text-ink">Request</h3>
            {operation.responses?.[200]?.content?.['text/event-stream'] ? (
              <p className="mb-3 text-sm text-ink-muted">
                These HTTP examples print raw SSE as it arrives. Handle complete frames, error events and
                incomplete streams as described in the{' '}
                <Link className="text-link underline" to="/docs/streaming">
                  streaming guide
                </Link>
                .
              </p>
            ) : null}
            <CodeTabs samples={samplesFor({ method, path, operation, spec })} />
          </div>

          <Responses responses={operation.responses} spec={spec} />
          <ResponseExamples method={method} path={path} operation={operation} spec={spec} />

          {isTryable(method, path) ? (
            <TryIt
              method={method}
              path={path}
              parameters={operation.parameters}
              sampleBody={sampleBodyFor(operation)}
            />
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function Parameters({ parameters }) {
  if (!parameters || parameters.length === 0) return null;

  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-ink">Parameters</h3>
      <ul className="space-y-2">
        {parameters.map((parameter) => (
          <li key={parameter.name} className="text-sm">
            <code className="text-ink">{parameter.name}</code>{' '}
            <span className="text-xs text-ink-subtle">
              {describeType(parameter.schema)} · in {parameter.in}
              {parameter.required ? ' · required' : ''}
              {parameter.schema?.default !== undefined
                ? ` · defaults to ${JSON.stringify(parameter.schema.default)}`
                : ''}
              {constraints(parameter.schema)}
            </span>
            {parameter.description ? (
              <span className="block text-ink-muted">{parameter.description}</span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function RequestBody({ operation, spec }) {
  const schema = operation.requestBody?.content?.['application/json']?.schema;
  if (!schema) return null;

  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-ink">Request body</h3>
      <FieldList schema={schema} spec={spec} />

      {schema.additionalProperties === false ? (
        // Worth stating: a caller who typed `agent_id` should learn it from the
        // reference rather than from a 422 they have to decode.
        <p className="mt-2 text-xs text-ink-muted">
          Unrecognised fields are refused with a 422 rather than ignored.
        </p>
      ) : null}
    </div>
  );
}

function Responses({ responses = {}, spec }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-ink">Responses</h3>
      <ul className="space-y-2">
        {Object.entries(responses).map(([status, response]) => (
          <li key={status} className="text-sm">
            <Badge tone={Number(status) < 400 ? 'success' : 'danger'}>{status}</Badge>{' '}
            <span className="text-ink-muted">{response.description}</span>
            {Object.entries(response.content ?? {}).map(([media, content]) => (
              <details key={media} className="mt-2 rounded border border-line p-3">
                <summary className="cursor-pointer text-xs font-medium text-ink">
                  {status} response schema · {media}
                </summary>
                <div className="mt-3">
                  <FieldList schema={content.schema} spec={spec} />
                </div>
              </details>
            ))}
            {response.headers ? (
              <p className="mt-1 text-xs text-ink-muted">
                Headers: {Object.keys(response.headers).join(', ')}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * An example body for every status the endpoint can answer with (Phase 33).
 *
 * Success bodies are built from the response schema with realistic values;
 * errors use the platform's frozen error envelope, so a reader sees exactly
 * what to branch on (`error.code`) and what to quote (`error.requestId`).
 */
function ResponseExamples({ method, path, operation, spec }) {
  const examples = responseExamples({ operation, spec }).filter((example) => example.body !== null);
  const [selected, setSelected] = useState(examples[0]?.status);
  if (examples.length === 0) return null;

  const current = examples.find((example) => example.status === selected) ?? examples[0];
  const id = slug(`${method}-${path}-responses`);

  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-ink">Example responses</h3>
      <div className="mb-2 flex flex-wrap gap-2" role="tablist" aria-label="Response status">
        {examples.map((example) => (
          <button
            key={example.status}
            type="button"
            role="tab"
            id={`${id}-${example.status}`}
            aria-selected={example.status === current.status}
            aria-controls={`${id}-panel`}
            tabIndex={example.status === current.status ? 0 : -1}
            onClick={() => setSelected(example.status)}
            onKeyDown={(event) => {
              const index = examples.findIndex((item) => item.status === current.status);
              const next = {
                ArrowRight: (index + 1) % examples.length,
                ArrowLeft: (index - 1 + examples.length) % examples.length,
                Home: 0,
                End: examples.length - 1,
              }[event.key];
              if (next === undefined) return;
              event.preventDefault();
              setSelected(examples[next].status);
              document.getElementById(`${id}-${examples[next].status}`)?.focus();
            }}
            className={`rounded-lg px-3 py-1.5 text-sm ${
              example.status === current.status
                ? 'bg-surface-inverse text-ink-inverse'
                : 'border border-line text-ink-muted hover:text-ink'
            }`}
          >
            {example.status}
          </button>
        ))}
      </div>
      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${current.status}`}>
        <p className="mb-1 text-xs text-ink-muted">{current.description}</p>
        <CodeBlock code={JSON.stringify(current.body, null, 2)} language="json" />
      </div>
    </div>
  );
}

function FieldList({ schema: input, spec, depth = 0 }) {
  if (!input || depth > 8) return null;
  const schema = input.$ref ? spec?.components?.schemas?.[input.$ref.split('/').pop()] : input;
  if (!schema) return <p className="text-xs text-ink-muted">{input.$ref ?? 'Schema unavailable'}</p>;
  if (schema.allOf) {
    return (
      <>
        {schema.allOf.map((part, i) => (
          <FieldList key={i} schema={part} spec={spec} depth={depth + 1} />
        ))}
      </>
    );
  }
  if (schema.items) {
    return (
      <div className="space-y-2">
        <p className="text-xs text-ink-subtle">Array items{constraints(schema)}</p>
        <FieldList schema={schema.items} spec={spec} depth={depth + 1} />
      </div>
    );
  }
  if (!schema.properties) {
    return (
      <p className="text-xs text-ink-muted">
        {describeType(schema)}
        {constraints(schema)}
        {schema.description ? ` — ${schema.description}` : ''}
      </p>
    );
  }
  const required = new Set(schema.required ?? []);

  return (
    <ul className="space-y-2">
      {Object.entries(schema.properties ?? {}).map(([name, property]) => (
        <li key={name} className="text-sm">
          <code className="text-ink">{name}</code>{' '}
          <span className="text-xs text-ink-subtle">
            {describeType(property)}
            {required.has(name) ? ' · required' : ' · optional'}
            {property.default !== undefined ? ` · defaults to ${JSON.stringify(property.default)}` : ''}
            {constraints(property)}
          </span>
          {property.description ? <span className="block text-ink-muted">{property.description}</span> : null}
          {property.properties ||
          property.$ref ||
          property.items ||
          property.allOf ||
          typeof property.additionalProperties === 'object' ? (
            <details className="mt-2 border-l border-line pl-3">
              <summary className="cursor-pointer text-xs text-link">Expand {name} fields</summary>
              <div className="mt-2">
                <FieldList
                  schema={
                    typeof property.additionalProperties === 'object'
                      ? property.additionalProperties
                      : property
                  }
                  spec={spec}
                  depth={depth + 1}
                />
              </div>
            </details>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

// =============================================================================

function groupByTag(spec) {
  const byTag = new Map();

  for (const [path, operations] of Object.entries(spec.paths ?? {})) {
    for (const [method, operation] of Object.entries(operations)) {
      if (!/^(get|post|put|patch|delete|head|options)$/.test(method)) continue;
      const tag = operation.tags?.[0] ?? 'Other';
      if (!byTag.has(tag)) byTag.set(tag, []);
      byTag.get(tag).push({
        method,
        path,
        operation: {
          ...operation,
          parameters: [...(operations.parameters ?? []), ...(operation.parameters ?? [])],
        },
      });
    }
  }

  /*
   * Declared tag order first, then anything the spec did not declare. The
   * declared order is editorial — Chat before Training, because that is the
   * order somebody meets them in — and alphabetical would lose it.
   */
  const declared = (spec.tags ?? []).map((tag) => tag.name);
  const ordered = [...declared, ...[...byTag.keys()].filter((tag) => !declared.includes(tag))];

  return ordered
    .filter((tag) => byTag.has(tag))
    .map((tag) => ({
      tag,
      description: spec.tags?.find((entry) => entry.name === tag)?.description,
      operations: byTag.get(tag),
    }));
}

function describeType(schema) {
  if (!schema) return 'unknown';
  if (schema.$ref) return schema.$ref.split('/').pop();

  const type = Array.isArray(schema.type) ? schema.type.join(' | ') : (schema.type ?? 'unknown');

  return `${type}${schema.enum ? ` (${schema.enum.join(', ')})` : ''}${schema.format ? ` <${schema.format}>` : ''}${schema.nullable ? ' | null' : ''}`;
}

function constraints(schema = {}) {
  return [
    ['minimum', 'minimum'],
    ['maximum', 'maximum'],
    ['minLength', 'min characters'],
    ['maxLength', 'max characters'],
    ['minItems', 'min items'],
    ['maxItems', 'max items'],
    ['pattern', 'pattern'],
  ]
    .filter(([key]) => schema[key] !== undefined)
    .map(([key, label]) => ` · ${label}: ${schema[key]}`)
    .join('');
}

/** A body pre-filled for the console, from the schema's own field names. */
function sampleBodyFor(operation) {
  const schema = operation.requestBody?.content?.['application/json']?.schema;
  if (!schema?.properties) return '{}';

  const sample = {};
  for (const name of schema.required ?? []) {
    const property = schema.properties[name];
    if (property?.type === 'string') {
      sample[name] = name === 'question' ? 'What are your delivery times?' : '';
    } else if (property?.type === 'integer' || property?.type === 'number') {
      sample[name] = 0;
    }
  }

  return JSON.stringify(sample, null, 2);
}

/** The spec's descriptions carry a little markdown. Render it as plain text. */
function stripMarkdown(text) {
  return text.replace(/\*\*/g, '').replace(/`/g, '');
}

const slug = (value) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export { groupByTag, describeType, slug };
