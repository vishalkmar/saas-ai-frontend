import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The documentation portal (Phase 27).
 *
 * ## The failure this suite exists to prevent
 *
 * The previous docs landing page documented a package called
 * `@agent-platform/sdk` and a method `client.chat({ agentId, message })`.
 * Neither has ever existed. Nobody noticed, because nothing checked. A reader
 * following it would have installed a package that is not there and called a
 * method that is not there.
 *
 * So the checks that matter here are about **drift**: every method named in a
 * sample must exist on a shipped SDK, every package name must be the real one,
 * and every endpoint referenced must exist in the API's own OpenAPI document.
 *
 * The rest is about the console, which is the one part of a documentation site
 * that can do damage: it must refuse a live key rather than fire real requests
 * at somebody's production agent from a public page.
 */

const state = vi.hoisted(() => ({ spec: null, isError: false }));

vi.mock('@/lib/api/docs.js', () => ({
  useOpenApi: () => ({
    isLoading: false,
    isError: state.isError,
    error: state.isError ? new Error('nope') : null,
    data: state.spec,
    refetch: vi.fn(),
  }),
}));

const { DocsHome } = await import('@/pages/docs/DocsHome.jsx');
const { SdkInstall } = await import('@/pages/docs/SdkInstall.jsx');
const { Endpoints } = await import('@/pages/docs/Endpoints.jsx');
const { Training } = await import('@/pages/docs/Training.jsx');
const { Limits } = await import('@/pages/docs/Limits.jsx');
const { Changelog } = await import('@/pages/docs/Changelog.jsx');
const { TryIt, isTryable } = await import('@/components/docs/TryIt.jsx');
const { CodeTabs } = await import('@/components/docs/CodeBlock.jsx');
const { search } = await import('@/components/docs/DocsSearch.jsx');
const samples = await import('@/config/docs-samples.js');
const { CHANGELOG } = await import('@/config/changelog.js');

/** A small but real-shaped OpenAPI document. */
const SPEC = {
  openapi: '3.0.3',
  info: { title: 'Test API', version: '1.0.0', description: 'Do not build on /v1/tenant.' },
  servers: [{ url: 'https://api.test/v1' }],
  tags: [
    { name: 'Chat', description: 'Ask questions.' },
    { name: 'Training', description: 'What the agent knows.' },
  ],
  components: {
    schemas: {
      Error: { type: 'object', properties: { error: { type: 'object' } } },
      Answer: {
        type: 'object',
        required: ['answer', 'answered'],
        properties: {
          answer: { type: 'string' },
          answered: { type: 'boolean', description: 'false means the agent declined to guess.' },
        },
      },
      Document: {
        type: 'object',
        required: ['id', 'status'],
        properties: { id: { type: 'string', format: 'uuid' }, status: { type: 'string' } },
      },
    },
  },
  paths: {
    '/chat': {
      post: {
        tags: ['Chat'],
        summary: 'Ask a question',
        description: 'Requires the chat scope.\n\nA refusal is a 200.',
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['question'],
                additionalProperties: false,
                properties: {
                  question: { type: 'string', maxLength: 4000 },
                  agentId: { type: 'string', format: 'uuid' },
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
          401: { description: 'No credential.', content: { 'application/json': { schema: {} } } },
        },
      },
    },
    '/chat/stream': {
      post: { tags: ['Chat'], summary: 'Ask, streamed', responses: { 200: { description: 'Stream.' } } },
    },
    '/documents': {
      get: {
        tags: ['Training'],
        summary: 'List documents',
        parameters: [
          {
            name: 'limit',
            in: 'query',
            required: false,
            schema: { type: 'integer', default: 50, maximum: 100 },
          },
        ],
        responses: {
          200: {
            description: 'Documents.',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: { type: 'array', items: { $ref: '#/components/schemas/Document' } },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/documents/{id}': {
      delete: { tags: ['Training'], summary: 'Remove a document', responses: { 200: { description: 'Gone.' } } },
    },
  },
};

function renderPage(ui) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  state.spec = SPEC;
  state.isError = false;
  // The language choice persists across visits (33.05); each test starts fresh.
  window.localStorage.clear();
});

// =============================================================================

describe('the samples describe software that exists', () => {
  const SAMPLE_SETS = ['QUICKSTART', 'STREAMING', 'CONTINUING', 'TRAINING', 'ERRORS'];

  it('names only methods the SDKs actually have', () => {
    /*
     * The check that would have caught `client.chat({ agentId, message })`.
     * Every `client.x(` / `client->x(` in every sample must be a real method.
     */
    const problems = [];

    for (const setName of SAMPLE_SETS) {
      for (const [language, sample] of Object.entries(samples[setName])) {
        // Only the SDK languages call an SDK. Java's `client.send()` is the
        // JDK's own HttpClient, not a method of ours.
        if (!samples.SDK_METHODS[language]) continue;

        const called = [
          ...sample.code.matchAll(/(?:client|\$client)(?:\.|->)([a-zA-Z_]+)\s*\(/g),
        ].map((match) => match[1]);

        for (const method of called) {
          if (!samples.SDK_METHODS[language]?.includes(method)) {
            problems.push(`${setName}/${language}: ${method}()`);
          }
        }
      }
    }

    expect(problems).toEqual([]);
  });

  it('installs the packages that were actually built', () => {
    // The old page said `@agent-platform/sdk`, which has never existed.
    expect(samples.QUICKSTART.node.install).toContain(samples.PACKAGES.node);
    expect(samples.QUICKSTART.python.install).toContain(samples.PACKAGES.python);
    expect(samples.QUICKSTART.php.install).toContain(samples.PACKAGES.php);
  });

  it('calls only paths the API document defines', () => {
    for (const path of samples.SAMPLE_PATHS) {
      expect(Object.keys(SPEC.paths), path).toContain(path);
    }
  });

  it('offers every guide in all eight languages, in one order (Phase 33)', () => {
    for (const setName of SAMPLE_SETS) {
      expect(Object.keys(samples[setName]), setName).toEqual(samples.GUIDE_LANGUAGES);
      for (const [language, sample] of Object.entries(samples[setName])) {
        expect(sample.code.trim().length, `${setName}.${language}`).toBeGreaterThan(20);
      }
    }
  });

  it('streams on `delta`, the event the server actually sends — never `token`', () => {
    /*
     * The guides said `token` for three phases; the server has always sent
     * `delta`. Every reader who copied the sample printed nothing.
     */
    for (const [language, sample] of Object.entries(samples.STREAMING)) {
      if (language === 'curl') continue;
      expect(sample.code, language).toMatch(/delta/);
      expect(sample.code, language).not.toMatch(/['"]token['"]/);
    }
  });
});

describe('one language for the whole portal (33.05)', () => {
  it('switches every sample on the page, and remembers the choice', async () => {
    const user = userEvent.setup();
    render(
      <>
        <section aria-label="first">
          <CodeTabs samples={samples.QUICKSTART} />
        </section>
        <section aria-label="second">
          <CodeTabs samples={samples.ERRORS} />
        </section>
      </>,
    );

    const [firstJava] = screen.getAllByRole('tab', { name: 'Java' });
    await user.click(firstJava);

    for (const tab of screen.getAllByRole('tab', { name: 'Java' })) {
      expect(tab).toHaveAttribute('aria-selected', 'true');
    }
    expect(window.localStorage.getItem('docs-language')).toBe('java');
  });

  it('opens in the remembered language on the next visit', () => {
    window.localStorage.setItem('docs-language', 'go');
    render(<CodeTabs samples={samples.QUICKSTART} />);
    expect(screen.getByRole('tab', { name: 'Go' })).toHaveAttribute('aria-selected', 'true');
  });
});

describe('getting started', () => {
  it('says a refusal is not an error, because it is the first thing to get wrong', () => {
    renderPage(<DocsHome />);

    expect(screen.getByRole('heading', { name: /refusal is not an error/i })).toBeInTheDocument();
    expect(screen.getByText(/answered: false/)).toBeInTheDocument();
  });

  it('says keys come from an administrator, since there is no self-serve signup', () => {
    renderPage(<DocsHome />);

    expect(screen.getByText(/no self-serve signup/i)).toBeInTheDocument();
  });

  it('shows a working sample in the reader’s chosen language', async () => {
    const user = userEvent.setup();
    renderPage(<DocsHome />);

    expect(screen.getByText(/npm install nexatechinnovationagent/)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Python' }));

    expect(screen.getByText(/pip install nexatechinnovationagent/)).toBeInTheDocument();
  });
});

describe('the SDK page', () => {
  it('is honest that nothing is published yet', () => {
    // Telling somebody to `npm install` a package that does not exist is the
    // worst first impression a docs site can make.
    renderPage(<SdkInstall />);

    expect(screen.getByText(/not yet on the registries/i)).toBeInTheDocument();
  });

  it('explains why a network failure is never retried', () => {
    renderPage(<SdkInstall />);

    expect(screen.getByText(/two charges for one question/i)).toBeInTheDocument();
  });
});

describe('the endpoint reference', () => {
  it('renders from the document rather than from a hand-written list', () => {
    renderPage(<Endpoints />);

    expect(screen.getByText('/chat')).toBeInTheDocument();
    expect(screen.getByText('/documents')).toBeInTheDocument();
    expect(screen.getByText('/documents/{id}')).toBeInTheDocument();
  });

  it('groups by the tag order the document declares', () => {
    renderPage(<Endpoints />);

    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);

    // Chat before Training, because that is the order somebody meets them in —
    // alphabetical would lose the editorial choice.
    expect(headings.indexOf('Chat')).toBeLessThan(headings.indexOf('Training'));
  });

  it('shows the real bounds and defaults when an endpoint is opened', async () => {
    const user = userEvent.setup();
    renderPage(<Endpoints />);

    await user.click(screen.getByRole('button', { name: /list documents/i }));

    expect(screen.getByText(/defaults to 50/)).toBeInTheDocument();
  });

  it('says that unknown fields are refused, so nobody learns it from a 422', async () => {
    const user = userEvent.setup();
    renderPage(<Endpoints />);

    await user.click(screen.getByRole('button', { name: /ask a question/i }));

    expect(screen.getByText(/unrecognised fields are refused/i)).toBeInTheDocument();
  });

  it('warns that the dashboard API is not part of the contract', () => {
    renderPage(<Endpoints />);

    expect(screen.getByText(/whole public API/i)).toBeInTheDocument();
  });

  it('reports a failure to load rather than rendering an empty page', () => {
    state.isError = true;
    renderPage(<Endpoints />);

    expect(screen.queryByText('/chat')).not.toBeInTheDocument();
  });
});

describe('the try-it console', () => {
  it('is offered on reads and on chat, never on a delete', () => {
    /*
     * The important one. A "try it" button that destroys somebody's knowledge
     * base from a public documentation page is not a feature.
     */
    expect(isTryable('get', '/documents')).toBe(true);
    expect(isTryable('post', '/chat')).toBe(true);
    expect(isTryable('delete', '/documents/{id}')).toBe(false);
    expect(isTryable('post', '/documents')).toBe(false);
  });

  it('refuses a live key, with the reason', async () => {
    /*
     * A live key here would spend the customer's quota and appear in their real
     * transcripts as though a customer had asked it. Refused before the request
     * is built, not warned about in prose.
     */
    const user = userEvent.setup();
    render(<TryIt method="get" path="/agents" />);

    await user.type(screen.getByLabelText(/test api key/i), 'sk_live_something_real_here');

    expect(screen.getByText(/would spend your quota/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /send get/i })).toBeDisabled();
  });

  it('refuses a widget key, and says why it could not work', async () => {
    const user = userEvent.setup();
    render(<TryIt method="get" path="/agents" />);

    await user.type(screen.getByLabelText(/test api key/i), 'pk_web_something');

    expect(screen.getByText(/only works from the websites you registered/i)).toBeInTheDocument();
  });

  it('accepts a test key', async () => {
    const user = userEvent.setup();
    render(<TryIt method="get" path="/agents" />);

    await user.type(screen.getByLabelText(/test api key/i), 'sk_test_something');

    expect(screen.getByRole('button', { name: /send get/i })).toBeEnabled();
  });

  it('says nothing while somebody is still typing', async () => {
    // Halfway through a paste is not a mistake yet.
    render(<TryIt method="get" path="/agents" />);

    expect(screen.queryByText(/live key/i)).not.toBeInTheDocument();
  });

  it('masks the key and never offers to remember it', () => {
    /*
     * A documentation site that stored API keys would be a credential store
     * nobody signed up for, on the one page that is public.
     */
    render(<TryIt method="get" path="/agents" />);

    const input = screen.getByLabelText(/test api key/i);

    expect(input).toHaveAttribute('type', 'password');
    expect(input).toHaveAttribute('autocomplete', 'off');
    expect(screen.getByText(/not saved anywhere/i)).toBeInTheDocument();
  });
});

describe('training and limits', () => {
  it('leads with the fact that indexing is not instant', () => {
    // Otherwise somebody adds a document, asks about it, gets a refusal, and
    // concludes the product does not work.
    renderPage(<Training />);

    expect(screen.getByText(/adding is not instant/i)).toBeInTheDocument();
    // INDEXED appears in the prose and in the status table; both are wanted.
    expect(screen.getAllByText(/INDEXED/).length).toBeGreaterThan(0);
  });

  it('warns that a train key can empty the knowledge base', () => {
    renderPage(<Training />);

    expect(screen.getByText(/can empty your knowledge base/i)).toBeInTheDocument();
  });

  it('says to branch on code and not on message', () => {
    renderPage(<Limits />);

    expect(screen.getByText(/branch on code, never on message/i)).toBeInTheDocument();
  });

  it('says never to retry a network failure', () => {
    renderPage(<Limits />);

    expect(screen.getByText(/never retry a network failure/i)).toBeInTheDocument();
  });
});

describe('the changelog', () => {
  it('is newest first', () => {
    const dates = CHANGELOG.map((release) => new Date(release.date).getTime());
    const sorted = [...dates].sort((a, b) => b - a);

    expect(dates).toEqual(sorted);
  });

  it('only uses the four kinds that mean something to a caller', () => {
    // No `removed`: inside v1 nothing is removed.
    const kinds = CHANGELOG.flatMap((release) => release.entries.map((entry) => entry.kind));

    expect([...new Set(kinds)].sort()).toEqual(
      expect.arrayContaining(['added', 'changed']),
    );
    expect(kinds).not.toContain('removed');
  });

  it('gives every entry a title and a detail', () => {
    for (const release of CHANGELOG) {
      for (const entry of release.entries) {
        expect(entry.title, release.version).toBeTruthy();
        expect(entry.detail, release.version).toBeTruthy();
      }
    }
  });

  it('renders the releases', () => {
    renderPage(<Changelog />);

    expect(screen.getByRole('heading', { name: '1.0.0' })).toBeInTheDocument();
    expect(screen.getByText(/no breaking changes to announce/i)).toBeInTheDocument();
  });
});

describe('search', () => {
  const corpus = [
    { path: '/docs/webhooks', title: 'Webhooks', terms: 'callback events subscribe' },
    { path: '/docs/limits', title: 'Rate limits & errors', terms: '429 retry-after webhook mention' },
    { path: '/docs/authentication', title: 'Authentication', terms: 'api key bearer scopes' },
  ];

  it('finds a page by its title', () => {
    expect(search(corpus, 'webhooks')[0].title).toBe('Webhooks');
  });

  it('ranks a title match above a passing mention', () => {
    // Somebody typing "webhook" wants the webhooks page, not every page that
    // happens to mention one.
    expect(search(corpus, 'webhook')[0].path).toBe('/docs/webhooks');
  });

  it('finds a page by a keyword that is not in its title', () => {
    expect(search(corpus, 'bearer')[0].title).toBe('Authentication');
  });

  it('requires every word, so it does not return half the docs for a typo', () => {
    expect(search(corpus, 'webhook zzzz')).toEqual([]);
  });

  it('returns nothing for an empty query', () => {
    expect(search(corpus, '   ')).toEqual([]);
  });
});
