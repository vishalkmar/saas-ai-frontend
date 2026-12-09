import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DOC_PAGES, DOC_SEARCH } from '@/config/docs-catalog.js';
import { DOC_GUIDES } from '@/config/docs-guides.js';
import { a11yViolations } from './a11y.js';

vi.mock('@/lib/api/docs.js', () => ({ useOpenApi: () => ({ data: { paths: {} }, isLoading: false }) }));
const { Guide } = await import('@/pages/docs/Guide.jsx');
const { DocsLayout } = await import('@/layouts/DocsLayout.jsx');
const { DocsSearch, search } = await import('@/components/docs/DocsSearch.jsx');
const { Endpoint } = await import('@/components/docs/EndpointReference.jsx');
const { TryIt } = await import('@/components/docs/TryIt.jsx');

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function guideAt(path, shell = false) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        {shell ? (
          <Route path="docs" element={<DocsLayout />}>
            <Route path=":guide" element={<Guide />} />
          </Route>
        ) : (
          <Route path="docs/:guide" element={<Guide />} />
        )}
      </Routes>
    </MemoryRouter>,
  );
}

describe('complete, reachable guides', () => {
  it.each(DOC_GUIDES.map((page) => [page.slug, page]))('renders every section of %s', (_slug, page) => {
    const { container } = guideAt(`/docs/${page.slug}`);
    expect(screen.getByRole('heading', { level: 1, name: page.title })).toBeInTheDocument();
    for (const section of page.sections) {
      expect(container.querySelector(`[id="${section.id}"]`)).not.toBeNull();
      for (const paragraph of section.paragraphs ?? []) {
        expect(screen.getByText(paragraph)).toBeInTheDocument();
      }
    }
    expect(document.title).toBe(`${page.title} | Agent Platform Docs`);
  });

  it('uses a recoverable docs-specific not-found page', () => {
    guideAt('/docs/not-a-guide');
    expect(screen.getByRole('heading', { name: 'Documentation page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Return to getting started' })).toHaveAttribute('href', '/docs');
  });

  it('finds information from the body, not just a hand-maintained keyword list', () => {
    expect(search(DOC_SEARCH, 'responsePath').some((entry) => entry.path.startsWith('/docs/live-apis'))).toBe(
      true,
    );
    expect(search(DOC_SEARCH, 'BotFather').some((entry) => entry.path.startsWith('/docs/telegram'))).toBe(
      true,
    );
    expect(search(DOC_SEARCH, '1 MiB').some((entry) => entry.path.startsWith('/docs/api-conventions'))).toBe(
      true,
    );
  });

  it('offers every page and working collapsible sections', async () => {
    const user = userEvent.setup();
    guideAt('/docs/widget', true);
    const nav = screen.getByRole('navigation', { name: 'Developer docs navigation' });
    for (const page of DOC_PAGES) {
      expect(within(nav).getByRole('link', { name: page.title, exact: true })).toHaveAttribute(
        'href',
        page.path,
      );
    }
    const toggle = within(nav).getByRole('button', { name: 'Sections in Website widget' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await user.click(toggle);
    expect(within(nav).queryByRole('link', { name: 'Understand the domain list' })).not.toBeInTheDocument();
    await user.click(toggle);
    await user.click(within(nav).getByRole('link', { name: 'Understand the domain list' }));
    expect(within(nav).getByRole('link', { name: 'Understand the domain list' })).toHaveAttribute(
      'aria-current',
      'location',
    );
  });

  it('traps mobile navigation focus and restores it on Escape', async () => {
    const user = userEvent.setup();
    guideAt('/docs/widget', true);
    const opener = screen.getByRole('button', { name: 'Open documentation navigation' });
    await user.click(opener);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Close documentation navigation' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(within(dialog).getByRole('link', { name: 'Dashboard →' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
    expect(document.body.style.overflow).not.toBe('hidden');
  });

  it('search supports keyboard navigation and valid result ownership', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <DocsSearch />
      </MemoryRouter>,
    );
    const box = screen.getByRole('combobox');
    await user.type(box, 'webhook');
    const active = box.getAttribute('aria-activedescendant');
    expect(document.getElementById(active)).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowDown}{Enter}');
    expect(box).toHaveValue('');
    expect(box).toHaveAttribute('aria-expanded', 'false');
  });

  it('has no automated accessibility violations in a content-rich guide', async () => {
    const { container } = guideAt('/docs/knowledge');
    expect(await a11yViolations(container)).toEqual([]);
  });
});

describe('reference and console regressions', () => {
  const operation = {
    summary: 'Read a conversation',
    responses: {
      200: {
        description: 'Conversation',
        content: {
          'application/json': {
            schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/Conversation' } } },
          },
        },
      },
    },
  };
  const spec = {
    components: {
      schemas: {
        Conversation: {
          type: 'object',
          required: ['id'],
          properties: {
            id: { type: 'string', format: 'uuid' },
            name: { type: 'string', maxLength: 60, nullable: true },
          },
        },
      },
    },
  };

  it('opens hash-targeted operations and exposes referenced nested schemas', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/docs/endpoints#get-conversations-id']}>
        <Endpoint method="get" path="/conversations/{id}" operation={operation} spec={spec} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: /read a conversation/i })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await user.click(screen.getByText('200 response schema · application/json'));
    await user.click(screen.getByText('Expand data fields'));
    expect(screen.getByText(/max characters: 60/)).toHaveTextContent('null');
  });

  it('requires and substitutes path IDs while omitting browser credentials', async () => {
    const user = userEvent.setup();
    const fetcher = vi.fn().mockResolvedValue({ status: 200, text: async () => '{"data":{}}' });
    vi.stubGlobal('fetch', fetcher);
    render(<TryIt method="get" path="/conversations/{id}" />);
    await user.type(screen.getByLabelText('Test API key'), 'sk_test_example');
    const send = screen.getByRole('button', { name: /Send GET/ });
    expect(send).toBeDisabled();
    await user.type(screen.getByLabelText('id path parameter'), '8f14e45f-ceea-4c2b-9a3c-1d2e3f4a5b6c');
    await user.click(send);
    expect(fetcher).toHaveBeenCalledWith(
      '/v1/conversations/8f14e45f-ceea-4c2b-9a3c-1d2e3f4a5b6c',
      expect.objectContaining({ credentials: 'omit', redirect: 'error' }),
    );
    expect(window.localStorage.getItem('sk_test_example')).toBeNull();
  });

  it('rejects invalid JSON before sending', async () => {
    const user = userEvent.setup();
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    render(<TryIt method="post" path="/chat" sampleBody="not json" />);
    await user.type(screen.getByLabelText('Test API key'), 'sk_test_example');
    await user.click(screen.getByRole('button', { name: /Send POST/ }));
    expect(fetcher).not.toHaveBeenCalled();
    expect(await screen.findByText(/Request failed:/)).toBeInTheDocument();
  });
});
