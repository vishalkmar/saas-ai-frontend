import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ChatMarkdown, parseChatMarkdown } from '@/components/ChatMarkdown.jsx';

/** An agent's answer, formatted (2026-12-22). */
describe('ChatMarkdown', () => {
  it('turns an answer into headings, lists, tables and code', () => {
    const answer = [
      'The site has **3 pages**.',
      '',
      '## Main pages',
      '- **Home** — / — the landing page',
      '- **Accommodation** — /accommodation',
      '',
      '| Hotel | Stars |',
      '| --- | --- |',
      '| Kempinski | 5 |',
      '',
      '```html',
      '<div id="root"></div>',
      '```',
    ].join('\n');
    const { container } = render(<ChatMarkdown source={answer} />);
    expect(screen.getByRole('heading', { name: 'Main pages' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('columnheader', { name: 'Hotel' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Kempinski' })).toBeInTheDocument();
    expect(container.querySelector('pre code').textContent).toBe('<div id="root"></div>');
    expect(screen.getByText('3 pages').tagName).toBe('STRONG');
    expect(container.textContent).not.toContain('**');
  });

  it('never runs markup a model or a page put in an answer', () => {
    const { container } = render(<ChatMarkdown source={'<img src=x onerror=alert(1)> and [a](javascript:alert(1))'} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('a')).toBeNull();
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('shows an answer that is still arriving: an open code fence and a half table', () => {
    const blocks = parseChatMarkdown('Here:\n```js\nconst a = 1;');
    expect(blocks.at(-1)).toMatchObject({ type: 'code', language: 'js', text: 'const a = 1;', open: true });
    expect(() => render(<ChatMarkdown source={'| a | b |\n| --- |'} />)).not.toThrow();
  });

  it('opens real links in a new tab, and keeps numbered lists counting', () => {
    render(<ChatMarkdown source={'See https://example.com/page.\n\n3. third\n4. fourth'} />);
    const link = screen.getByRole('link', { name: 'https://example.com/page' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noreferrer noopener');
    expect(screen.getByRole('list')).toHaveAttribute('start', '3');
  });
});
