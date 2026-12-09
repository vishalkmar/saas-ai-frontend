import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Play } from 'lucide-react';

import { Button } from '@/components/ui/Button.jsx';
import { CodeBlock } from './CodeBlock.jsx';

/**
 * The interactive console (module 27.05).
 *
 * ## Test keys only, and that is enforced, not advised
 *
 * A live key here would fire real requests at a real agent: it would spend the
 * customer's quota, appear in their transcripts as if a customer had asked it,
 * and — on the training endpoints — could delete their documents from a
 * documentation page. So `sk_live_` is refused outright, before the request is
 * built, rather than warned about in prose above the box.
 *
 * A `pk_web_` key is refused too. It is domain-locked, so it would fail here
 * anyway, and "why does my key not work" is a worse first experience than
 * "that is the wrong kind of key".
 *
 * ## The key is never stored
 *
 * Not in `localStorage`, not in the query cache, not in a URL. It lives in this
 * component's state and goes when the page does. A documentation site that
 * remembered API keys would be a credential store nobody signed up for, on the
 * one page that is public.
 *
 * ## Only safe methods
 *
 * The console is offered on `GET` endpoints and on `POST /chat`. Not on
 * `DELETE /documents/{id}` — a "try it" button that destroys somebody's
 * knowledge base is not a feature, however clearly it is labelled.
 */

const TEST_PREFIX = 'sk_test_';

/** Whether an endpoint may be run from the docs at all. */
export function isTryable(method, path) {
  if (method === 'get') return true;
  return method === 'post' && path === '/chat';
}

export function TryIt({ method, path, sampleBody, parameters = [] }) {
  const [apiKey, setApiKey] = useState('');
  const [body, setBody] = useState(sampleBody ?? '');
  const [result, setResult] = useState(null);
  const [running, setRunning] = useState(false);
  const [values, setValues] = useState({});
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  const fields = [...parameters];
  for (const [, name] of path.matchAll(/\{([^}]+)\}/g)) {
    if (!fields.some((field) => field.in === 'path' && field.name === name)) {
      fields.push({ name, in: 'path', required: true, schema: { type: 'string', format: 'uuid' } });
    }
  }
  const missing = fields.some((field) => field.required && !values[field.name]?.trim());

  const trimmed = apiKey.trim();

  /*
   * The refusal is computed from what has been typed, so somebody who pastes a
   * live key is told immediately rather than after pressing the button.
   */
  const rejection = describeKey(trimmed);
  const canRun = trimmed.length > 0 && !rejection && !missing;

  const run = async () => {
    if (!canRun || running || !isTryable(method, path)) return;
    setRunning(true);
    setResult(null);
    const abort = new AbortController();
    controller.current = abort;
    const timeout = setTimeout(() => abort.abort(), 60_000);

    try {
      if (method !== 'get') JSON.parse(body || '{}');
      let resolved = path;
      const query = new URLSearchParams();
      for (const field of fields) {
        const value = values[field.name]?.trim();
        if (!value) continue;
        if (
          field.schema?.format === 'uuid' &&
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
        ) {
          throw new Error(`${field.name} must be a UUID.`);
        }
        if (field.in === 'path') resolved = resolved.replaceAll(`{${field.name}}`, encodeURIComponent(value));
        if (field.in === 'query') query.set(field.name, value);
      }
      const response = await fetch(`/v1${resolved}${query.size ? `?${query}` : ''}`, {
        method: method.toUpperCase(),
        credentials: 'omit',
        redirect: 'error',
        signal: abort.signal,
        headers: {
          Authorization: `Bearer ${trimmed}`,
          'Content-Type': 'application/json',
        },
        body: method === 'get' ? undefined : body || '{}',
      });

      const text = await response.text();
      let pretty = text;
      try {
        pretty = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // Not JSON — a proxy error page, most likely. Show it as it came.
      }

      setResult({ status: response.status, body: pretty });
    } catch (error) {
      setResult({
        status: 0,
        body:
          error.name === 'AbortError'
            ? 'Request cancelled or timed out. No automatic retry was sent.'
            : `Request failed: ${error.message}`,
      });
    } finally {
      clearTimeout(timeout);
      setRunning(false);
    }
  };

  return (
    <div className="rounded-lg border border-line p-4" data-testid="try-it">
      <p className="text-sm font-medium text-ink">Try it</p>
      <p className="mt-1 text-xs text-ink-muted">
        Runs against this deployment with a <strong>test</strong> key. The key is not saved anywhere.
      </p>
      <p className="mt-1 text-xs text-ink-muted">
        Chat is simulated. Read requests return real workspace data allowed by this key. Requests use this
        site’s /v1 API route.
      </p>

      <label className="mt-3 block text-sm">
        <span className="mb-1 block font-medium text-ink">Test API key</span>
        <input
          type="password"
          aria-label="Test API key"
          placeholder="sk_test_…"
          value={apiKey}
          onChange={(event) => setApiKey(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          className="w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 font-mono text-sm text-ink"
        />
      </label>

      {rejection ? (
        <p className="mt-2 flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-ink">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          {rejection}
        </p>
      ) : null}

      {fields.map((field) => (
        <label key={`${field.in}-${field.name}`} className="mt-3 block text-sm text-ink">
          <span className="mb-1 block">
            {field.name} ({field.in}
            {field.required ? ', required' : ', optional'})
          </span>
          <input
            aria-label={`${field.name} ${field.in} parameter`}
            value={values[field.name] ?? ''}
            placeholder={
              field.schema?.default !== undefined ? String(field.schema.default) : field.schema?.format
            }
            onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
            className="w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm"
          />
        </label>
      ))}

      {method !== 'get' ? (
        <label className="mt-3 block text-sm">
          <span className="mb-1 block font-medium text-ink">Request body</span>
          <textarea
            aria-label="Request body"
            rows={5}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            spellCheck={false}
            className="w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 font-mono text-xs text-ink"
          />
        </label>
      ) : null}

      <Button className="mt-3" onClick={run} disabled={!canRun || running}>
        <Play className="h-4 w-4" />
        {running ? 'Running…' : `Send ${method.toUpperCase()} ${path}`}
      </Button>
      {running ? (
        <Button className="ml-2 mt-3" variant="secondary" onClick={() => controller.current?.abort()}>
          Cancel request
        </Button>
      ) : null}

      {result ? (
        <div className="mt-3" aria-live="polite">
          <p className="mb-1 text-xs font-medium text-ink-muted">
            {result.status === 0 ? 'No response' : `${result.status}`}
          </p>
          <CodeBlock code={result.body} language="json" />
        </div>
      ) : null}
    </div>
  );
}

/**
 * Why this key will not be accepted, or null if it will.
 *
 * A key that is simply too short says nothing — somebody halfway through
 * pasting has not made a mistake yet.
 */
function describeKey(key) {
  if (key === '') return null;

  if (key.startsWith('sk_live_')) {
    return 'That is a live key. It would spend your quota and appear in your real transcripts, so this console only accepts test keys.';
  }

  if (key.startsWith('pk_web_')) {
    return 'That is a widget key. It only works from the websites you registered, so it cannot work here.';
  }

  if (!key.startsWith(TEST_PREFIX)) {
    return `A test key starts with ${TEST_PREFIX}. You can create one in API Keys & SDK.`;
  }

  return null;
}
