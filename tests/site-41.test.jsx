import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Phase 41 — the public website's settings.
 *
 * 1. Legal pages are Markdown rendered as React: typed HTML stays text, and
 *    only http, https and mailto links become links.
 * 2. A brand colour becomes a full scale in both themes.
 * 3. The contact form saves a lead and opens WhatsApp with the message typed.
 */

const posts = vi.hoisted(() => []);
vi.mock('@/lib/api-client.js', async (original) => ({
  ...(await original()),
  api: {
    get: async () => {
      throw new Error('offline');
    },
    post: async (path, body) => {
      posts.push({ path, body });
      return { data: { id: 'lead-1' } };
    },
  },
}));

const { Markdown, parseMarkdown } = await import('@/components/Markdown.jsx');
const { brandCss, hexToOklch, whatsappLink } = await import('@/lib/site.js');
const { LandingPage } = await import('@/pages/marketing/LandingPage.jsx');

afterEach(() => {
  posts.length = 0;
  vi.restoreAllMocks();
});

describe('legal pages, as Markdown', () => {
  it('understands headings, lists, rules and inline formatting', () => {
    expect(
      parseMarkdown('# Title\n\nText one\nline two\n\n- a\n- b\n\n1. one\n\n---').map((b) => b.type),
    ).toEqual(['h1', 'p', 'ul', 'ol', 'hr']);
    render(<Markdown source={'Read **this** and *that*, see [our site](https://example.com).'} />);
    expect(screen.getByText('this').tagName).toBe('STRONG');
    expect(screen.getByText('that').tagName).toBe('EM');
    expect(screen.getByRole('link', { name: 'our site' })).toHaveAttribute('href', 'https://example.com');
  });

  it('keeps typed HTML as text, and refuses script links', () => {
    const { container } = render(
      <Markdown
        source={'<script>alert(1)</script> and [click](javascript:alert(1)) <img src=x onerror=alert(1)>'}
      />,
    );
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(container.textContent).toContain('<script>alert(1)</script>');
  });
});

describe('the brand colour', () => {
  it('reads a hex colour as OKLCH, and makes a scale for both themes from it', () => {
    const blue = hexToOklch('#2563eb');
    expect(blue.h).toBeGreaterThan(250);
    expect(blue.h).toBeLessThan(270);
    const css = brandCss('#2563eb');
    expect(css).toContain('--color-brand-600: oklch(0.51');
    expect(css).toContain(":root[data-theme='dark']");
    expect(brandCss('blue')).toBe('');
  });

  it('builds WhatsApp links from any way the number is written', () => {
    expect(whatsappLink('+91 9540 792 427', 'Hi there')).toBe('https://wa.me/919540792427?text=Hi%20there');
    expect(whatsappLink('')).toBeNull();
  });
});

describe('the contact form', () => {
  it('saves the enquiry as a lead and opens WhatsApp with it typed', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue({});
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const form = screen.getByRole('form', { name: 'Contact form' });
    await user.type(screen.getByLabelText('Your name'), 'Kabir Das');
    await user.type(screen.getByLabelText('Company'), 'Das Traders');
    await user.type(screen.getByLabelText('Email'), 'kabir@das.test');
    await user.type(screen.getByLabelText('How can we help?'), 'We need a WhatsApp agent.');
    await user.click(screen.getByRole('button', { name: 'Send on WhatsApp' }));

    expect(open).toHaveBeenCalledTimes(1);
    const url = open.mock.calls[0][0];
    expect(url).toMatch(/^https:\/\/wa\.me\/919540792427\?text=/);
    expect(decodeURIComponent(url)).toContain('I am Kabir Das from Das Traders.');
    expect(posts).toEqual([
      {
        path: '/leads',
        body: {
          companyName: 'Das Traders',
          contactName: 'Kabir Das',
          email: 'kabir@das.test',
          message: 'We need a WhatsApp agent.',
          utmSource: 'website-contact',
        },
      },
    ]);
    expect(await screen.findByText('Thank you, Kabir!')).toBeInTheDocument();
    expect(form).not.toBeInTheDocument();
  });
});
