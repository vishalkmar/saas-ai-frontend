import { Fragment } from 'react';

/**
 * A small Markdown renderer for the legal pages (Phase 41).
 *
 * It builds React elements and never sets HTML, so text an admin types can
 * only ever be text: `<script>` in a policy shows as `<script>`. Links keep
 * to http, https and mailto.
 *
 * Supports what a policy needs: `#`–`###` headings, paragraphs, `-` and `1.`
 * lists, `---` rules, `**bold**`, `*italic*`, `` `code` `` and
 * `[text](https://…)` links.
 */

// A single leading slash only: `//evil.example` and `/\evil.example` leave the site.
const SAFE_LINK = /^(https?:\/\/|mailto:|\/(?![/\\]))/i;

/** Inline formatting inside one block of text. */
function inline(text, keyBase) {
  const out = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g;
  let last = 0;
  let match;
  let n = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) out.push(text.slice(last, match.index));
    const token = match[0];
    const key = `${keyBase}-${n++}`;
    if (token.startsWith('**')) out.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    else if (token.startsWith('`')) {
      out.push(
        <code key={key} className="rounded bg-surface-sunken px-1 py-0.5 text-[0.9em]">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('[')) {
      const [, label, href] = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
      out.push(
        SAFE_LINK.test(href) ? (
          <a
            key={key}
            href={href}
            className="text-link underline-offset-2 hover:underline"
            rel="noreferrer noopener"
          >
            {label}
          </a>
        ) : (
          label
        ),
      );
    } else out.push(<em key={key}>{token.slice(1, -1)}</em>);
    last = match.index + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Split into blocks: headings, rules, lists and paragraphs. */
// eslint-disable-next-line react-refresh/only-export-components -- tested on its own
export function parseMarkdown(source) {
  const lines = String(source ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n');
  const blocks = [];
  let paragraph = [];
  let list = null;

  const flushParagraph = () => {
    if (paragraph.length) blocks.push({ type: 'p', text: paragraph.join(' ') });
    paragraph = [];
  };
  const flushList = () => {
    if (list) blocks.push(list);
    list = null;
  };

  for (const raw of lines) {
    const line = raw.trim();
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    const bullet = /^[-*]\s+(.*)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line);

    if (!line) {
      flushParagraph();
      flushList();
    } else if (heading) {
      flushParagraph();
      flushList();
      blocks.push({ type: `h${heading[1].length}`, text: heading[2] });
    } else if (/^(-{3,}|\*{3,})$/.test(line)) {
      flushParagraph();
      flushList();
      blocks.push({ type: 'hr' });
    } else if (bullet || numbered) {
      flushParagraph();
      const type = bullet ? 'ul' : 'ol';
      if (list && list.type !== type) flushList();
      list ??= { type, items: [] };
      list.items.push((bullet ?? numbered)[1]);
    } else {
      flushList();
      paragraph.push(line);
    }
  }
  flushParagraph();
  flushList();
  return blocks;
}

const STYLES = {
  h1: 'mt-10 text-2xl font-semibold text-ink first:mt-0',
  h2: 'mt-8 text-xl font-semibold text-ink first:mt-0',
  h3: 'mt-6 text-base font-semibold text-ink first:mt-0',
  p: 'mt-4 leading-7 text-ink-muted first:mt-0',
  ul: 'mt-4 list-disc space-y-1.5 pl-6 leading-7 text-ink-muted',
  ol: 'mt-4 list-decimal space-y-1.5 pl-6 leading-7 text-ink-muted',
};

export function Markdown({ source, className = '' }) {
  const blocks = parseMarkdown(source);
  return (
    <div className={className}>
      {blocks.map((block, index) => {
        const key = `b${index}`;
        if (block.type === 'hr') return <hr key={key} className="my-8 border-line" />;
        if (block.type === 'ul' || block.type === 'ol') {
          const List = block.type;
          return (
            <List key={key} className={STYLES[block.type]}>
              {block.items.map((item, i) => (
                <li key={`${key}-${i}`}>{inline(item, `${key}-${i}`)}</li>
              ))}
            </List>
          );
        }
        const Tag = block.type;
        return (
          <Tag key={key} className={STYLES[block.type]}>
            <Fragment>{inline(block.text, key)}</Fragment>
          </Tag>
        );
      })}
    </div>
  );
}
