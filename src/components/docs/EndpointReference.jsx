import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { CodeBlock } from './CodeBlock.jsx';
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
  const [open, setOpen] = useState(defaultOpen);
  const id = slug(`${method}-${path}`);

  return (
    <article id={id} className="scroll-mt-20 overflow-hidden rounded-lg border border-line">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-sunken"
      >
        {open ? (
          <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" />
        )}
        <Badge tone={METHOD_TONES[method] ?? 'neutral'}>{method.toUpperCase()}</Badge>
        <code className="text-sm text-ink">{path}</code>
        <span className="ml-auto hidden text-sm text-ink-muted sm:block">{operation.summary}</span>
      </button>

      {open ? (
        <div className="space-y-4 border-t border-line px-4 py-4">
          {operation.description ? (
            <div className="space-y-2 text-sm leading-relaxed text-ink-muted">
              {operation.description.split('\n\n').map((paragraph) => (
                <p key={paragraph}>{stripMarkdown(paragraph)}</p>
              ))}
            </div>
          ) : null}

          <Parameters parameters={operation.parameters} />
          <RequestBody operation={operation} />
          <Responses responses={operation.responses} spec={spec} />

          {isTryable(method, path) ? (
            <TryIt method={method} path={path} sampleBody={sampleBodyFor(operation)} />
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

function RequestBody({ operation }) {
  const schema = operation.requestBody?.content?.['application/json']?.schema;
  if (!schema) return null;

  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-ink">Request body</h3>
      <FieldList schema={schema} />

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

function Responses({ responses, spec }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-ink">Responses</h3>
      <ul className="space-y-2">
        {Object.entries(responses).map(([status, response]) => (
          <li key={status} className="text-sm">
            <Badge tone={Number(status) < 400 ? 'success' : 'danger'}>{status}</Badge>{' '}
            <span className="text-ink-muted">{response.description}</span>
          </li>
        ))}
      </ul>

      <ResponseShape responses={responses} spec={spec} />
    </div>
  );
}

/** The success body, resolved through `$ref` so the reader sees real fields. */
function ResponseShape({ responses, spec }) {
  const success = Object.entries(responses).find(([status]) => Number(status) < 400);
  if (!success) return null;

  const schema = success[1].content?.['application/json']?.schema;
  const data = schema?.properties?.data;
  if (!data) return null;

  const resolved = resolve(data, spec);
  if (!resolved) return null;

  return (
    <div className="mt-3">
      <p className="mb-1 text-xs font-medium text-ink-muted">Shape of `data`</p>
      <CodeBlock code={JSON.stringify(shapeOf(resolved, spec), null, 2)} language="json" />
    </div>
  );
}

function FieldList({ schema }) {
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
          </span>
          {property.description ? (
            <span className="block text-ink-muted">{property.description}</span>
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
      const tag = operation.tags?.[0] ?? 'Other';
      if (!byTag.has(tag)) byTag.set(tag, []);
      byTag.get(tag).push({ method, path, operation });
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

function resolve(schema, spec) {
  if (!schema) return null;

  if (schema.$ref) {
    const name = schema.$ref.split('/').pop();
    return spec.components?.schemas?.[name] ?? null;
  }

  if (schema.allOf) {
    // Merge the branches, so a conversation-with-messages reads as one object
    // rather than as a puzzle the reader has to assemble.
    return schema.allOf.reduce(
      (merged, branch) => {
        const part = resolve(branch, spec) ?? branch;
        return {
          ...merged,
          properties: { ...merged.properties, ...part.properties },
          required: [...(merged.required ?? []), ...(part.required ?? [])],
        };
      },
      { type: 'object', properties: {}, required: [] },
    );
  }

  return schema;
}

/** An example-shaped object, so the reader sees the shape rather than a schema. */
function shapeOf(schema, spec, depth = 0) {
  const resolved = resolve(schema, spec);
  if (!resolved || depth > 3) return null;

  if (resolved.type === 'array') {
    return [shapeOf(resolved.items, spec, depth + 1)];
  }

  if (resolved.properties) {
    return Object.fromEntries(
      Object.entries(resolved.properties).map(([name, property]) => [
        name,
        property.properties || property.$ref || property.type === 'array'
          ? shapeOf(property, spec, depth + 1)
          : describeType(property),
      ]),
    );
  }

  return describeType(resolved);
}

function describeType(schema) {
  if (!schema) return 'unknown';
  if (schema.$ref) return schema.$ref.split('/').pop();

  const type = Array.isArray(schema.type) ? schema.type.join(' | ') : (schema.type ?? 'unknown');

  if (schema.enum) return `${type} (${schema.enum.join(', ')})`;
  if (schema.format) return `${type} <${schema.format}>`;
  if (schema.nullable) return `${type} | null`;

  return type;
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

const slug = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export { groupByTag, describeType, slug };
