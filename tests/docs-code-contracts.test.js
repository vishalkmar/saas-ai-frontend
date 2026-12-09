// @vitest-environment node
import crypto from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { buildOpenApiDocument } from '../../backend/src/lib/openapi.js';
import * as schemas from '../../backend/src/schemas/public-api.schemas.js';
import { samplesFor } from '../src/lib/code-samples.js';
import { WEBHOOK_VERIFY } from '../src/config/docs-samples-http.js';

const spec = buildOpenApiDocument({ serverUrl: 'https://api.example.test/v1' });
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const validators = {
  '/chat': schemas.askSchema,
  '/chat/stream': schemas.askSchema,
  '/documents': schemas.addDocumentSchema,
  '/documents/website': schemas.addWebsiteSchema,
  '/conversations/{id}/close': schemas.closeConversationSchema,
};

describe('executable published HTTP examples', () => {
  for (const [path, methods] of Object.entries(spec.paths)) {
    for (const [method, operation] of Object.entries(methods)) {
      it(`${method.toUpperCase()} ${path} sends valid JSON and reads its actual response format`, async () => {
        const output = [];
        const stream = path.endsWith('/stream');
        const frame = 'event: delta\ndata: {"type":"delta","text":"hello"}\n\n';
        const fetcher = async (url, request) => {
          expect(url).toContain('https://api.example.test/v1/');
          expect(request.method).toBe(method.toUpperCase());
          expect(request.headers.Authorization).toBe('Bearer sk_test_example');
          if (method === 'post') validators[path].parse(JSON.parse(request.body));
          return {
            ok: true,
            body: (async function* () {
              yield Buffer.from(frame);
            })(),
            json: async () => {
              if (stream) throw new Error('SSE cannot be parsed as one JSON document');
              return { data: { accepted: true } };
            },
          };
        };
        const sample = samplesFor({ method, path, operation, spec }).node.code;
        await new AsyncFunction('fetch', 'process', 'console', 'AbortSignal', sample)(
          fetcher,
          {
            env: { AGENT_API_KEY: 'sk_test_example' },
            stdout: { write: (chunk) => output.push(chunk.toString()) },
          },
          { log: (value) => output.push(value) },
          AbortSignal,
        );
        expect(output).toEqual(stream ? [frame] : [{ accepted: true }]);
      });
    }
  }

  it('preserves JSON newline escapes in Java and an empty JSON object in PHP', () => {
    const training = samplesFor({
      method: 'post',
      path: '/documents',
      operation: spec.paths['/documents'].post,
      spec,
    });
    expect(training.java.code).toContain('Returns\\\\n\\\\n');
    const close = samplesFor({
      method: 'post',
      path: '/conversations/{id}/close',
      operation: spec.paths['/conversations/{id}/close'].post,
      spec,
    });
    expect(close.php.code).toContain('json_encode((object) [])');
  });
});

describe('published webhook verification example', () => {
  const verify = runInNewContext(
    `${WEBHOOK_VERIFY.node.code.replace("import crypto from 'node:crypto';", '').replace('export function', 'function')}\nverify;`,
    { crypto, Buffer },
  );
  const body = Buffer.from('{"message":"नमस्ते"}');
  const secret = 'local-test-secret';
  const signature = (timestamp, raw = body) =>
    `t=${timestamp},v1=${crypto
      .createHmac('sha256', secret)
      .update(`${timestamp}.`)
      .update(raw)
      .digest('hex')}`;

  it('accepts only the signed original bytes within the timestamp window', () => {
    const now = Math.floor(Date.now() / 1000);
    expect(verify(body, signature(now), secret)).toBe(true);
    expect(verify(Buffer.from('{}'), signature(now), secret)).toBe(false);
    expect(verify(body, signature(now - 600), secret)).toBe(false);
    expect(verify(body, signature(now + 600), secret)).toBe(false);
  });

  it('rejects malformed headers without throwing, including a signed nonnumeric timestamp', () => {
    for (const header of [
      undefined,
      '',
      'bad',
      't=1',
      't=NaN,v1=bad',
      signature('NaN'),
      signature('999999999999999999999999'),
    ]) {
      expect(verify(body, header, secret)).toBe(false);
    }
  });
});
