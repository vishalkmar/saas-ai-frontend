/**
 * Request samples and example responses for every endpoint (Phase 33, modules
 * 33.01 and 33.02), generated from the OpenAPI document.
 *
 * ## Why generated
 *
 * Eight languages times every endpoint is too many snippets to write by hand
 * and keep right. The reference already renders paths, parameters and fields
 * from the live `/v1/openapi.json`; the samples come from the same document,
 * so a renamed field changes every language at once and none of them drifts.
 *
 * The Node, Python and PHP samples here use plain HTTP rather than the SDKs on
 * purpose: they work for every endpoint, and they show exactly what goes over
 * the wire. The hand-written guides use the SDKs (docs-samples.js).
 *
 * ## Example values
 *
 * `exampleOf` prefers what the schema says (an `example`, the first `enum`
 * value, a `default`, the `format`) and falls back to a value chosen from the
 * field's name, so a reader sees `"question": "What is your returns policy?"`
 * rather than `"question": "string"`.
 */

export const BASE_URL = 'https://api.yourdomain.com/v1';
export const KEY_VARIABLE = 'AGENT_API_KEY';

/** Display order, and the label on each tab. Shared with the hand-written guides. */
export const LANGUAGES = [
  { id: 'curl', label: 'curl' },
  { id: 'node', label: 'Node.js' },
  { id: 'python', label: 'Python' },
  { id: 'php', label: 'PHP' },
  { id: 'java', label: 'Java' },
  { id: 'go', label: 'Go' },
  { id: 'csharp', label: 'C#' },
  { id: 'ruby', label: 'Ruby' },
];

export const LANGUAGE_IDS = LANGUAGES.map((language) => language.id);
const labelOf = (id) => LANGUAGES.find((language) => language.id === id)?.label ?? id;

// =============================================================================
//  Example values
// =============================================================================

const EXAMPLE_UUID = '8f14e45f-ceea-4c2b-9a3c-1d2e3f4a5b6c';
const EXAMPLE_TIME = '2026-11-16T09:30:00.000Z';

/** Values chosen by field name, for when the schema has nothing better. */
const BY_NAME = {
  question: 'What is your returns policy?',
  answer: 'We accept returns within 30 days of delivery, to the original payment method.',
  title: 'Returns policy',
  content: '# Returns\n\nWe accept returns within 30 days of delivery.',
  name: 'Returns policy',
  label: 'returns-policy.md',
  reason: 'no_relevant_passages',
  externalId: 'ticket-1042',
  url: 'https://example.com/help/returns',
  sourceUrl: 'https://example.com/help/returns',
  email: 'dev@example.com',
  message: 'Something went wrong.',
  text: 'We accept returns within 30 days.',
  slug: 'support',
  model: 'meta/llama-3.3-70b-instruct',
  channel: 'API',
  role: 'assistant',
  prefix: 'sk_live_4f9a',
  quote: 'We accept returns within 30 days of delivery',
};

function resolve(schema, spec) {
  if (!schema) return null;
  if (schema.$ref) return spec?.components?.schemas?.[schema.$ref.split('/').pop()] ?? null;
  if (schema.allOf) {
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
  if (schema.oneOf || schema.anyOf) return resolve((schema.oneOf ?? schema.anyOf)[0], spec);
  return schema;
}

const typeOf = (schema) => (Array.isArray(schema.type) ? schema.type.find((t) => t !== 'null') : schema.type);

function stringExample(schema, name) {
  if (schema.format === 'uuid' || /(^id$|Id$)/.test(name)) return EXAMPLE_UUID;
  if (schema.format === 'date-time' || /At$/.test(name)) return EXAMPLE_TIME;
  if (schema.format === 'date') return EXAMPLE_TIME.slice(0, 10);
  if (schema.format === 'email' || /email$/i.test(name)) return BY_NAME.email;
  if (schema.format === 'uri' || schema.format === 'url' || /url$/i.test(name)) return BY_NAME.url;
  if (BY_NAME[name] !== undefined) return BY_NAME[name];
  return name ? `example ${name}` : 'example';
}

function numberExample(schema, name) {
  if (/score|similarity/i.test(name)) return 0.82;
  if (/count|total|tokens?/i.test(name)) return 42;
  if (schema.minimum !== undefined) return Math.max(schema.minimum, 1);
  return typeOf(schema) === 'integer' ? 1 : 1.5;
}

/**
 * @param {object} schema  an OpenAPI schema (may be a `$ref`)
 * @param {object} spec    the whole document, for `$ref`s
 * @param {{name?: string, requiredOnly?: boolean, depth?: number}} [options]
 */
export function exampleOf(schema, spec, { name = '', requiredOnly = false, depth = 0 } = {}) {
  const resolved = resolve(schema, spec);
  if (!resolved || depth > 5) return null;

  if (resolved.example !== undefined) return resolved.example;
  if (resolved.enum?.length) return resolved.enum[0];
  if (resolved.default !== undefined && typeOf(resolved) !== 'object') return resolved.default;

  const type = typeOf(resolved) ?? (resolved.properties ? 'object' : undefined);

  if (type === 'array') return [exampleOf(resolved.items, spec, { name, depth: depth + 1 })];

  if (type === 'object' || resolved.properties) {
    const required = new Set(resolved.required ?? []);
    const entries = Object.entries(resolved.properties ?? {}).filter(
      ([key]) => !requiredOnly || required.has(key),
    );
    return Object.fromEntries(
      entries.map(([key, property]) => [key, exampleOf(property, spec, { name: key, depth: depth + 1 })]),
    );
  }

  if (type === 'string') return stringExample(resolved, name);
  if (type === 'integer' || type === 'number') return numberExample(resolved, name);
  if (type === 'boolean') return true;
  return null;
}

// =============================================================================
//  The request an operation makes
// =============================================================================

/** `{id}` → `CONVERSATION_ID`, named from the segment before it. */
function placeholderFor(path, parameter) {
  const segments = path.split('/');
  const before = segments[segments.indexOf(`{${parameter}}`) - 1] ?? 'resource';
  const singular = before.replace(/ies$/, 'y').replace(/s$/, '');
  return `${singular}_${parameter}`.replace(/[^a-z0-9]+/gi, '_').toUpperCase();
}

/**
 * The concrete request a sample makes: the URL with placeholders filled, the
 * query string, and the body (required fields only — the smallest call that
 * works, which is what someone copies first).
 */
export function requestFor({ method, path, operation, spec }) {
  let url = path;
  for (const [, parameter] of path.matchAll(/\{(\w+)\}/g)) {
    url = url.replace(`{${parameter}}`, placeholderFor(path, parameter));
  }

  const query = (operation.parameters ?? [])
    .filter((parameter) => parameter.in === 'query')
    .filter((parameter) => parameter.required || parameter.name === 'limit')
    .map((parameter) => {
      const value =
        parameter.name === 'limit' ? 20 : exampleOf(parameter.schema, spec, { name: parameter.name });
      return `${encodeURIComponent(parameter.name)}=${encodeURIComponent(value)}`;
    });

  const schema = operation.requestBody?.content?.['application/json']?.schema;
  const body = schema ? exampleOf(schema, spec, { requiredOnly: true }) : undefined;
  const declared = spec?.servers?.[0]?.url;
  const base =
    declared?.startsWith('/') && typeof window !== 'undefined'
      ? `${window.location.origin}${declared}`
      : declared || BASE_URL;

  return {
    method: method.toUpperCase(),
    url: `${base.replace(/\/$/, '')}${url}${query.length ? `?${query.join('&')}` : ''}`,
    body: body && Object.keys(body).length === 0 && method === 'get' ? undefined : body,
    hasBody: Boolean(schema) || ['post', 'put', 'patch'].includes(method),
    stream: Boolean(operation.responses?.[200]?.content?.['text/event-stream']),
  };
}

// =============================================================================
//  Literals in each language
// =============================================================================

const pad = (level, unit = '  ') => unit.repeat(level);

/**
 * A JSON value as a literal of one language.
 * @param {unknown} value
 * @param {{open: string, close: string, pair: (k: string, v: string) => string,
 *   list: [string, string], str: (s: string) => string, t: string, f: string, nil: string,
 *   unit?: string}} syntax
 */
function literal(value, syntax, level = 0) {
  const unit = syntax.unit ?? '  ';
  if (value === null || value === undefined) return syntax.nil;
  if (value === true) return syntax.t;
  if (value === false) return syntax.f;
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return syntax.str(value);

  if (Array.isArray(value)) {
    if (value.length === 0) return `${syntax.list[0]}${syntax.list[1]}`;
    const items = value.map((item) => `${pad(level + 1, unit)}${literal(item, syntax, level + 1)}`);
    return `${syntax.list[0]}\n${items.join(',\n')},\n${pad(level, unit)}${syntax.list[1]}`;
  }

  const entries = Object.entries(value);
  if (entries.length === 0) return `${syntax.open}${syntax.close}`;
  const lines = entries.map(
    ([key, item]) => `${pad(level + 1, unit)}${syntax.pair(key, literal(item, syntax, level + 1))}`,
  );
  return `${syntax.open}\n${lines.join(',\n')},\n${pad(level, unit)}${syntax.close}`;
}

const doubleQuoted = (s) => JSON.stringify(s);
const singleQuoted = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;

const SYNTAX = {
  js: {
    open: '{',
    close: '}',
    pair: (k, v) => `${/^[a-z_$][\w$]*$/i.test(k) ? k : singleQuoted(k)}: ${v}`,
    list: ['[', ']'],
    str: singleQuoted,
    t: 'true',
    f: 'false',
    nil: 'null',
  },
  python: {
    open: '{',
    close: '}',
    pair: (k, v) => `${doubleQuoted(k)}: ${v}`,
    list: ['[', ']'],
    str: doubleQuoted,
    t: 'True',
    f: 'False',
    nil: 'None',
    unit: '    ',
  },
  php: {
    open: '[',
    close: ']',
    pair: (k, v) => `${singleQuoted(k)} => ${v}`,
    list: ['[', ']'],
    str: (value) => doubleQuoted(value).replace(/\$/g, '\\$'),
    t: 'true',
    f: 'false',
    nil: 'null',
    unit: '    ',
  },
  ruby: {
    open: '{',
    close: '}',
    pair: (k, v) => `${/^[a-z_]\w*$/i.test(k) ? `${k}:` : `${doubleQuoted(k)} =>`} ${v}`,
    list: ['[', ']'],
    str: doubleQuoted,
    t: 'true',
    f: 'false',
    nil: 'nil',
  },
};

const indentBlock = (text, spaces) =>
  text
    .split('\n')
    .map((line, index) => (index === 0 ? line : `${' '.repeat(spaces)}${line}`))
    .join('\n');

// =============================================================================
//  The samples
// =============================================================================

function curl({ method, url, body, stream }) {
  const lines = [
    `curl${stream ? ' -N' : ''} --max-time 60${method === 'GET' ? '' : ` -X ${method}`} "${url}"`,
    `  -H "Authorization: Bearer $${KEY_VARIABLE}"`,
  ];
  if (body !== undefined) {
    lines.push('  -H "Content-Type: application/json"');
    lines.push(`  -d '${JSON.stringify(body).replace(/'/g, "'\\''")}'`);
  }
  return lines.join(' \\\n');
}

function node({ method, url, body, stream }) {
  const options = [
    `  method: '${method}',`,
    '  signal: AbortSignal.timeout(60000),',
    '  headers: {',
    `    Authorization: \`Bearer \${process.env.${KEY_VARIABLE}}\`,`,
    ...(body !== undefined ? ["    'Content-Type': 'application/json',"] : []),
    '  },',
    ...(body !== undefined ? [`  body: JSON.stringify(${indentBlock(literal(body, SYNTAX.js), 2)}),`] : []),
  ];
  return [
    '// Node.js 18+; save as example.mjs. Built-in fetch, no SDK required.',
    `const res = await fetch('${url}', {`,
    ...options,
    '});',
    '',
    ...(stream
      ? [
          'if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);',
          '// Print raw SSE as it arrives. See Streaming responses for event parsing.',
          '// An event: error can arrive after HTTP 200; done is not the saved event.',
          'for await (const chunk of res.body) process.stdout.write(chunk);',
        ]
      : [
          'const payload = await res.json();',
          'if (!res.ok) throw new Error(`${payload.error.code}: ${payload.error.message}`);',
          'console.log(payload.data);',
        ]),
  ].join('\n');
}

function python({ method, url, body, stream }) {
  const verb = method.toLowerCase();
  return [
    '# python -m pip install requests; this example uses HTTP directly.',
    'import os',
    'import requests',
    '',
    `res = requests.${verb}(`,
    `    "${url}",`,
    `    headers={"Authorization": f"Bearer {os.environ['${KEY_VARIABLE}']}"},`,
    ...(body !== undefined ? [`    json=${indentBlock(literal(body, SYNTAX.python), 4)},`] : []),
    '    timeout=30,',
    ...(stream ? ['    stream=True,'] : []),
    ')',
    '',
    ...(stream
      ? [
          'res.raise_for_status()',
          '# Raw SSE lines; see Streaming responses for event parsing and error events.',
          'try:',
          '    for line in res.iter_lines(chunk_size=1, decode_unicode=True):',
          '        print(line, flush=True)',
          'finally:',
          '    res.close()',
        ]
      : [
          'payload = res.json()',
          'if not res.ok:',
          "    raise RuntimeError(f\"{payload['error']['code']}: {payload['error']['message']}\")",
          'print(payload["data"])',
        ]),
  ].join('\n');
}

function php({ method, url, body, stream }) {
  return [
    '<?php',
    '// PHP 8+ with ext-curl. No SDK required.',
    `$ch = curl_init('${url}');`,
    'curl_setopt_array($ch, [',
    `    CURLOPT_CUSTOMREQUEST => '${method}',`,
    `    CURLOPT_RETURNTRANSFER => ${stream ? 'false' : 'true'},`,
    '    CURLOPT_TIMEOUT => 60,',
    ...(stream
      ? [
          '    // Raw SSE chunks; see Streaming responses for event parsing and error events.',
          '    CURLOPT_WRITEFUNCTION => function ($ch, $chunk) {',
          '        echo $chunk;',
          '        flush();',
          '        return strlen($chunk);',
          '    },',
        ]
      : []),
    '    CURLOPT_HTTPHEADER => [',
    `        'Authorization: Bearer ' . getenv('${KEY_VARIABLE}'),`,
    ...(body !== undefined ? ["        'Content-Type: application/json',"] : []),
    '    ],',
    ...(body !== undefined
      ? [
          `    CURLOPT_POSTFIELDS => json_encode(${Object.keys(body).length === 0 ? '(object) []' : indentBlock(literal(body, SYNTAX.php), 4)}),`,
        ]
      : []),
    ']);',
    '',
    '$raw = curl_exec($ch);',
    'if ($raw === false) throw new RuntimeException(curl_error($ch));',
    '$status = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);',
    'curl_close($ch);',
    '',
    ...(stream
      ? ['if ($status >= 400) throw new RuntimeException("HTTP " . $status);']
      : [
          '$payload = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);',
          'if ($status >= 400) {',
          "    throw new RuntimeException($payload['error']['code'] . ': ' . $payload['error']['message']);",
          '}',
          "print_r($payload['data']);",
        ]),
  ].join('\n');
}

function jsonBlock(body, spaces) {
  return JSON.stringify(body, null, 2)
    .split('\n')
    .map((line) => `${' '.repeat(spaces)}${line}`)
    .join('\n');
}

function java({ method, url, body, stream }) {
  let publisher;
  if (body !== undefined) {
    publisher = `HttpRequest.BodyPublishers.ofString("""\n${jsonBlock(body, 12).replace(/\\/g, '\\\\')}\n            """)`;
  }
  const withBody = publisher ?? 'HttpRequest.BodyPublishers.noBody()';
  const verb =
    {
      GET: '.GET()',
      DELETE: '.DELETE()',
      POST: `.POST(${withBody})`,
    }[method] ?? `.method("${method}", ${withBody})`;

  return [
    '// Java 15+ (java.net.http, text blocks). No dependencies.',
    'import java.net.URI;',
    'import java.net.http.HttpClient;',
    'import java.net.http.HttpRequest;',
    'import java.net.http.HttpResponse;',
    '',
    'public class Example {',
    '    public static void main(String[] args) throws Exception {',
    '        HttpClient client = HttpClient.newHttpClient();',
    '',
    '        HttpRequest request = HttpRequest.newBuilder()',
    `            .uri(URI.create("${url}"))`,
    `            .header("Authorization", "Bearer " + System.getenv("${KEY_VARIABLE}"))`,
    ...(body !== undefined ? ['            .header("Content-Type", "application/json")'] : []),
    `            ${verb}`,
    '            .build();',
    '',
    ...(stream
      ? [
          '        var response = client.send(request, HttpResponse.BodyHandlers.ofInputStream());',
          '        try (var input = response.body()) {',
          '            if (response.statusCode() >= 400) throw new RuntimeException("HTTP " + response.statusCode());',
          '            // Raw SSE bytes; see Streaming responses for event parsing and error events.',
          '            input.transferTo(System.out);',
          '        }',
        ]
      : [
          '        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());',
          '',
          '        // 2xx: {"data": ...}   4xx/5xx: {"error": {"code", "message", "requestId"}}',
          '        System.out.println(response.statusCode() + " " + response.body());',
        ]),
    '    }',
    '}',
  ].join('\n');
}

function go({ method, url, body, stream }) {
  const hasBody = body !== undefined;
  const json = hasBody ? JSON.stringify(body, null, 2).replace(/`/g, '\\u0060') : '';
  return [
    'package main',
    '',
    'import (',
    ...(!stream ? ['\t"fmt"'] : []),
    '\t"io"',
    '\t"net/http"',
    '\t"os"',
    '\t"time"',
    ...(hasBody ? ['\t"strings"'] : []),
    ')',
    '',
    'func main() {',
    ...(hasBody ? [`\tbody := strings.NewReader(\`${json}\`)`, ''] : []),
    `\treq, err := http.NewRequest("${method}", "${url}", ${hasBody ? 'body' : 'nil'})`,
    '\tif err != nil {',
    '\t\tpanic(err)',
    '\t}',
    `\treq.Header.Set("Authorization", "Bearer "+os.Getenv("${KEY_VARIABLE}"))`,
    ...(hasBody ? ['\treq.Header.Set("Content-Type", "application/json")'] : []),
    '',
    '\tclient := &http.Client{Timeout: 60 * time.Second}',
    '\tres, err := client.Do(req)',
    '\tif err != nil {',
    '\t\tpanic(err)',
    '\t}',
    '\tdefer res.Body.Close()',
    '',
    ...(stream
      ? [
          '\tif res.StatusCode >= 400 { panic(res.Status) }',
          '\t// Raw SSE bytes; see Streaming responses for event parsing and error events.',
          '\tif _, err := io.Copy(os.Stdout, res.Body); err != nil { panic(err) }',
        ]
      : [
          '\tout, err := io.ReadAll(res.Body)',
          '\tif err != nil { panic(err) }',
          '\t// 2xx: {"data": ...}   4xx/5xx: {"error": {"code", "message", "requestId"}}',
          '\tfmt.Println(res.StatusCode, string(out))',
        ]),
    '}',
  ].join('\n');
}

function csharp({ method, url, body, stream }) {
  const hasBody = body !== undefined;
  const call = {
    GET: `await http.GetAsync("${url}")`,
    DELETE: `await http.DeleteAsync("${url}")`,
    POST: `await http.PostAsync("${url}", ${hasBody ? 'content' : 'null'})`,
    PUT: `await http.PutAsync("${url}", ${hasBody ? 'content' : 'null'})`,
    PATCH: `await http.PatchAsync("${url}", ${hasBody ? 'content' : 'null'})`,
  }[method];

  return [
    '// .NET 7+ (C# 11 raw string literals). No packages needed.',
    'using System.Net.Http.Headers;',
    'using System.Text;',
    '',
    'using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(60) };',
    'http.DefaultRequestHeaders.Authorization =',
    `    new AuthenticationHeaderValue("Bearer", Environment.GetEnvironmentVariable("${KEY_VARIABLE}"));`,
    '',
    ...(hasBody
      ? [
          'var content = new StringContent("""',
          jsonBlock(body, 4),
          '    """, Encoding.UTF8, "application/json");',
          '',
        ]
      : []),
    ...(stream
      ? [
          `using var request = new HttpRequestMessage(HttpMethod.${method.charAt(0) + method.slice(1).toLowerCase()}, "${url}") { Content = content };`,
          'using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(60));',
          'using var response = await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, deadline.Token);',
          'response.EnsureSuccessStatusCode();',
          'using var input = await response.Content.ReadAsStreamAsync(deadline.Token);',
          '// Raw SSE bytes; see Streaming responses for event parsing and error events.',
          'await input.CopyToAsync(Console.OpenStandardOutput(), deadline.Token);',
        ]
      : [
          `var response = ${call};`,
          '',
          '// 2xx: {"data": ...}   4xx/5xx: {"error": {"code", "message", "requestId"}}',
          'Console.WriteLine($"{(int)response.StatusCode} {await response.Content.ReadAsStringAsync()}");',
        ]),
  ].join('\n');
}

function ruby({ method, url, body, stream }) {
  const klass = method.charAt(0) + method.slice(1).toLowerCase();
  return [
    'require "net/http"',
    'require "json"',
    '',
    `uri = URI("${url}")`,
    `request = Net::HTTP::${klass}.new(uri)`,
    `request["Authorization"] = "Bearer #{ENV.fetch("${KEY_VARIABLE}")}"`,
    ...(body !== undefined
      ? [
          'request["Content-Type"] = "application/json"',
          `request.body = ${literal(body, SYNTAX.ruby)}.to_json`,
        ]
      : []),
    '',
    ...(stream
      ? [
          'Net::HTTP.start(uri.hostname, uri.port, use_ssl: uri.scheme == "https", read_timeout: 60) do |http|',
          '  http.request(request) do |response|',
          '    raise "HTTP #{response.code}" unless response.is_a?(Net::HTTPSuccess)',
          '    # Raw SSE chunks; see Streaming responses for event parsing and error events.',
          '    response.read_body { |chunk| $stdout.write(chunk); $stdout.flush }',
          '  end',
          'end',
        ]
      : [
          'response = Net::HTTP.start(uri.hostname, uri.port, use_ssl: uri.scheme == "https", read_timeout: 60) { |http| http.request(request) }',
          'payload = JSON.parse(response.body)',
          '',
          'raise "#{payload["error"]["code"]}: #{payload["error"]["message"]}" unless response.is_a?(Net::HTTPSuccess)',
          'pp payload["data"]',
        ]),
  ].join('\n');
}

const GENERATORS = { curl, node, python, php, java, go, csharp, ruby };

/**
 * Every language's sample for one operation, in the shape `CodeTabs` takes.
 * @returns {Record<string, {label: string, install: null, code: string}>}
 */
export function samplesFor(operation) {
  const request = requestFor(operation);
  return Object.fromEntries(
    LANGUAGE_IDS.map((id) => [id, { label: labelOf(id), install: null, code: GENERATORS[id](request) }]),
  );
}

// =============================================================================
//  Example responses
// =============================================================================

const ERROR_CODES = {
  400: ['VALIDATION_ERROR', 'The request body is not valid JSON.'],
  401: ['UNAUTHORIZED', 'A valid API key is required.'],
  402: ['QUOTA_EXCEEDED', 'You have used your plan allowance for this billing period.'],
  403: ['FORBIDDEN', 'This key does not have the scope this endpoint needs.'],
  404: ['NOT_FOUND', 'Conversation was not found.'],
  409: ['CONFLICT', 'A record with these details already exists.'],
  413: ['VALIDATION_ERROR', 'The request body is too large.'],
  422: ['VALIDATION_ERROR', 'The request did not pass validation.'],
  429: ['RATE_LIMITED', 'Too many requests. Retry after the time in the retry-after header.'],
  500: ['INTERNAL_ERROR', 'Something went wrong on our side.'],
  502: ['UPSTREAM_ERROR', 'The model provider did not answer. Retry shortly.'],
};

/** The platform's error envelope for a status (frozen in Phase 26). */
export function errorExample(status) {
  const [code, message] = ERROR_CODES[status] ?? ERROR_CODES[500];
  return {
    error: {
      code,
      message,
      details:
        code === 'VALIDATION_ERROR' && status === 422
          ? [{ path: 'question', message: 'A question is required.', code: 'too_small' }]
          : null,
      requestId: '3d0f9a2e-5b1c-4e8f-9a7d-2c6b1e0f4a93',
    },
  };
}

/**
 * Example bodies for an operation's responses: the success body from its
 * schema, and the error envelope for each error status it declares.
 * @returns {{status: string, description: string, body: unknown}[]}
 */
export function responseExamples({ operation, spec }) {
  return Object.entries(operation.responses ?? {}).map(([status, response]) => {
    const schema = response.content?.['application/json']?.schema;
    const code = Number(status);
    let body;
    if (code < 400) body = schema ? exampleOf(schema, spec) : null;
    else body = errorExample(code);
    return { status, description: response.description ?? '', body };
  });
}
