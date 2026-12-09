import { describe, expect, it } from 'vitest';

import {
  BASE_URL,
  LANGUAGE_IDS,
  errorExample,
  exampleOf,
  requestFor,
  responseExamples,
  samplesFor,
} from '@/lib/code-samples.js';

/**
 * Phase 33 — request samples and example responses generated from the
 * OpenAPI document (modules 33.01, 33.02, 33.06).
 *
 * These assert what every sample must get right whatever the language: the
 * method, the URL, the key, and the body. Each language's syntax was also
 * checked with its real toolchain against the live document when this was
 * written (see phase-33-developer-docs.md).
 */

const SPEC = {
  components: {
    schemas: {
      Citation: {
        type: 'object',
        required: ['label', 'similarity'],
        properties: { label: { type: 'string' }, similarity: { type: 'number' } },
      },
      Answer: {
        type: 'object',
        required: ['answer', 'answered', 'conversationId'],
        properties: {
          answer: { type: 'string' },
          answered: { type: 'boolean' },
          reason: { type: ['string', 'null'], enum: ['no_relevant_passages', null] },
          conversationId: { type: 'string', format: 'uuid' },
          citations: { type: 'array', items: { $ref: '#/components/schemas/Citation' } },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
    },
  },
};

it('uses the deployment URL supplied by the reference', () => {
  const operation = { responses: {} };
  const result = requestFor({
    method: 'get',
    path: '/me',
    operation,
    spec: { servers: [{ url: 'https://tenant-api.example/v1' }] },
  });
  expect(result.url).toBe('https://tenant-api.example/v1/me');
});

const ASK = {
  method: 'post',
  path: '/chat',
  spec: SPEC,
  operation: {
    requestBody: {
      content: {
        'application/json': {
          schema: {
            type: 'object',
            required: ['question'],
            properties: {
              question: { type: 'string' },
              agentId: { type: 'string', format: 'uuid' },
              stream: { type: 'boolean' },
            },
          },
        },
      },
    },
    responses: {
      200: {
        description: 'The answer.',
        content: {
          'application/json': {
            schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/Answer' } } },
          },
        },
      },
      401: { description: 'No credential.' },
      429: { description: 'Too many requests.' },
    },
  },
};

const READ = {
  method: 'get',
  path: '/conversations/{id}',
  spec: SPEC,
  operation: {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    responses: {},
  },
};

const LIST = {
  method: 'get',
  path: '/documents',
  spec: SPEC,
  operation: {
    parameters: [
      { name: 'limit', in: 'query', schema: { type: 'integer', default: 50 } },
      { name: 'status', in: 'query', schema: { type: 'string' } },
    ],
    responses: {},
  },
};

const REMOVE = { method: 'delete', path: '/documents/{id}', spec: SPEC, operation: { responses: {} } };

describe('the request a sample makes', () => {
  it('sends only the required fields, with a realistic value', () => {
    expect(requestFor(ASK)).toMatchObject({
      method: 'POST',
      url: `${BASE_URL}/chat`,
      body: { question: 'What is your returns policy?' },
    });
  });

  it('names a path placeholder after what it identifies', () => {
    expect(requestFor(READ).url).toBe(`${BASE_URL}/conversations/CONVERSATION_ID`);
    expect(requestFor(REMOVE).url).toBe(`${BASE_URL}/documents/DOCUMENT_ID`);
  });

  it('shows paging on a list, and leaves optional filters out', () => {
    expect(requestFor(LIST).url).toBe(`${BASE_URL}/documents?limit=20`);
    expect(requestFor(LIST).body).toBeUndefined();
  });
});

describe('samples in every language (33.01)', () => {
  const operations = { ASK, READ, LIST, REMOVE };

  it('offers all eight languages for every endpoint', () => {
    for (const operation of Object.values(operations)) {
      expect(Object.keys(samplesFor(operation))).toEqual(LANGUAGE_IDS);
    }
  });

  it('puts the method, the URL and the key in every one of them', () => {
    for (const [name, operation] of Object.entries(operations)) {
      const { method, url } = requestFor(operation);
      for (const [language, sample] of Object.entries(samplesFor(operation))) {
        const where = `${name} / ${language}`;
        expect(sample.code, where).toContain(url);
        expect(sample.code, where).toContain('AGENT_API_KEY');
        expect(sample.code, where).toMatch(/Bearer/);
        // GET is the default in curl and in Go's NewRequest it is spelled out.
        if (!(language === 'curl' && method === 'GET')) {
          expect(sample.code.toUpperCase(), where).toContain(method);
        }
      }
    }
  });

  it('sends the body in every language when there is one, and none when there is not', () => {
    for (const [language, sample] of Object.entries(samplesFor(ASK))) {
      expect(sample.code, language).toContain('What is your returns policy?');
      // requests' `json=` sets the header itself; everything else says so.
      if (language !== 'python') expect(sample.code, language).toMatch(/application\/json/);
    }
    for (const [language, sample] of Object.entries(samplesFor(REMOVE))) {
      expect(sample.code, language).not.toMatch(/Content-Type/i);
    }
  });

  it('writes each language’s own literals, not JSON pasted in', () => {
    const body = { question: 'Q?', urgent: true, note: null };
    const operation = {
      ...ASK,
      operation: {
        ...ASK.operation,
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['question', 'urgent', 'note'],
                properties: {
                  question: { type: 'string', example: body.question },
                  urgent: { type: 'boolean', example: true },
                  note: { type: 'string', example: null },
                },
              },
            },
          },
        },
      },
    };
    const samples = samplesFor(operation);
    expect(samples.python.code).toContain('"urgent": True');
    expect(samples.python.code).toContain('"note": None');
    expect(samples.php.code).toContain("'urgent' => true");
    expect(samples.ruby.code).toContain('urgent: true');
    expect(samples.ruby.code).toContain('note: nil');
    expect(samples.node.code).toContain('urgent: true');
  });

  it('keeps a single quote in the body from breaking the shell', () => {
    const operation = {
      ...ASK,
      operation: {
        ...ASK.operation,
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['question'],
                properties: { question: { type: 'string', example: "What's new?" } },
              },
            },
          },
        },
      },
    };
    expect(samplesFor(operation).curl.code).toContain(`-d '{"question":"What'\\''s new?"}'`);
  });
});

describe('example values (33.02)', () => {
  it('reads like a real response, not like a type list', () => {
    const answer = exampleOf({ $ref: '#/components/schemas/Answer' }, SPEC);
    expect(answer).toEqual({
      answer: 'We accept returns within 30 days of delivery, to the original payment method.',
      answered: true,
      reason: 'no_relevant_passages',
      conversationId: '8f14e45f-ceea-4c2b-9a3c-1d2e3f4a5b6c',
      citations: [{ label: 'returns-policy.md', similarity: 0.82 }],
      createdAt: '2026-11-16T09:30:00.000Z',
    });
  });

  it('prefers what the schema states over a guess', () => {
    expect(exampleOf({ type: 'string', example: 'given' }, SPEC, { name: 'question' })).toBe('given');
    expect(exampleOf({ type: 'string', enum: ['QUEUED', 'INDEXED'] }, SPEC)).toBe('QUEUED');
    expect(exampleOf({ type: 'integer', default: 50 }, SPEC, { name: 'limit' })).toBe(50);
  });

  it('gives every declared status an example, errors in the frozen envelope', () => {
    const examples = responseExamples(ASK);
    expect(examples.map((example) => example.status)).toEqual(['200', '401', '429']);
    expect(examples[0].body.data.answered).toBe(true);
    expect(examples[1].body).toEqual(errorExample(401));
    expect(examples[2].body.error).toMatchObject({ code: 'RATE_LIMITED' });
    for (const { body } of examples.slice(1)) {
      expect(Object.keys(body.error).sort()).toEqual(['code', 'details', 'message', 'requestId']);
    }
  });
});
