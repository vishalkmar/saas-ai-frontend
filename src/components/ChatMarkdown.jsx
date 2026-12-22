import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

/**
 * An agent's answer, formatted (2026-12-22).
 *
 * Models answer in Markdown: headings, lists, tables, code. Shown as plain text
 * that is a wall of `**` and `###` with every line run together. This renders
 * it — as React elements only, never as HTML, so whatever a model or a crawled
 * page put in an answer can only ever be text (`<script>` shows as `<script>`).
 *
 * Built for a stream: an answer that is still arriving has an unfinished table
 * or an open code fence, and both render sensibly half-way.
 */

// A single leading slash only: `//evil.example` and `/\evil.example` leave the site.
const SAFE_LINK = /^(https?:\/\/|mailto:|tel:|\/(?![/\\]))/i;

/** Bold, italics, inline code, links, bare URLs and citation markers. */
function inline(text, keyBase) {
  const out = [];
  const pattern =
    /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|(?<![\w*])\*[^*\s][^*]*\*(?![\w*])|\[[^\]]+\]\([^)\s]+\)|https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;
  let last = 0;
  let match;
  let n = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) out.push(text.slice(last, match.index));
    const token = match[0];
    const key = `${keyBase}-${n++}`;
    if (token.startsWith('`')) {
      out.push(
        <code key={key} className="rounded bg-surface-sunken px-1 py-0.5 font-mono text-[0.85em] text-ink">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**') || token.startsWith('__')) {
      out.push(
        <strong key={key} className="font-semibold text-ink">
          {inline(token.slice(2, -2), key)}
        </strong>,
      );
    } else if (token.startsWith('*')) {
      out.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else {
      const [, label, href] = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token) ?? [null, token, token];
      out.push(
        SAFE_LINK.test(href) ? (
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noreferrer noopener"
            className="break-words text-link underline underline-offset-2"
          >
            {label}
          </a>
        ) : (
          label
        ),
      );
    }
    last = match.index + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const TABLE_RULE = /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/;
const cells = (line) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());

/**
 * Lines into blocks. Exported for its tests.
 * @returns {Array<object>}
 */
// eslint-disable-next-line react-refresh/only-export-components -- tested on its own
export function parseChatMarkdown(source) {
  const lines = String(source ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n');
  const blocks = [];
  let paragraph = [];
  let list = null;

  const flushParagraph = () => {
    if (paragraph.length) blocks.push({ type: 'p', text: paragraph.join('\n') });
    paragraph = [];
  };
  const flushList = () => {
    if (list) blocks.push(list);
    list = null;
  };
  const flush = () => {
    flushParagraph();
    flushList();
  };

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const line = raw.trim();

    // A fenced code block runs to its closing fence — or to the end, while streaming.
    const fence = /^(```|~~~)\s*([\w+#.-]*)/.exec(line);
    if (fence) {
      flush();
      const code = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith(fence[1])) {
        code.push(lines[i]);
        i += 1;
      }
      blocks.push({ type: 'code', language: fence[2] || '', text: code.join('\n'), open: i >= lines.length });
      continue;
    }

    // A table: a header row, then a rule row.
    if (line.includes('|') && TABLE_RULE.test(lines[i + 1]?.trim() ?? '')) {
      flush();
      const head = cells(line);
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(cells(lines[i]));
        i += 1;
      }
      i -= 1;
      blocks.push({ type: 'table', head, rows });
      continue;
    }

    const heading = /^(#{1,6})\s+(.*?)\s*#*$/.exec(line);
    const bullet = /^([-*+•])\s+(.*)$/.exec(line);
    const numbered = /^(\d+)[.)]\s+(.*)$/.exec(line);
    const quote = /^>\s?(.*)$/.exec(line);
    const depth = Math.min(3, Math.floor((raw.length - raw.trimStart().length) / 2));

    if (!line) {
      flush();
    } else if (heading) {
      flush();
      blocks.push({ type: 'heading', level: heading[1].length, text: heading[2] });
    } else if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flush();
      blocks.push({ type: 'hr' });
    } else if (bullet || numbered) {
      flushParagraph();
      const type = bullet ? 'ul' : 'ol';
      if (list && list.type !== type && depth === 0) flushList();
      list ??= { type, start: numbered ? Number(numbered[1]) : 1, items: [] };
      list.items.push({ text: (bullet ?? numbered)[2], depth });
    } else if (quote) {
      flush();
      const previous = blocks.at(-1);
      if (previous?.type === 'quote') previous.text += `\n${quote[1]}`;
      else blocks.push({ type: 'quote', text: quote[1] });
    } else if (list && raw.startsWith('  ')) {
      // A wrapped line of the item above.
      list.items.at(-1).text += ` ${line}`;
    } else {
      flushList();
      paragraph.push(line);
    }
  }
  flush();
  return blocks;
}

function CodeBlock({ block }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(block.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* the text can still be selected by hand */
    }
  };
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface-sunken">
      <div className="flex items-center justify-between border-b border-line px-3 py-1 text-xs text-ink-muted">
        <span>{block.language || 'code'}</span>
        <button type="button" onClick={copy} className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:text-ink">
          {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="max-h-[28rem] overflow-auto p-3 font-mono text-xs leading-5 text-ink">
        <code>{block.text}</code>
      </pre>
    </div>
  );
}

const HEADING = {
  1: 'text-base font-semibold',
  2: 'text-[0.95rem] font-semibold',
  3: 'text-sm font-semibold',
};

function List({ block, keyBase }) {
  const Tag = block.type;
  return (
    <Tag
      start={block.type === 'ol' && block.start !== 1 ? block.start : undefined}
      className={`space-y-1 pl-5 ${block.type === 'ol' ? 'list-decimal' : 'list-disc'}`}
    >
      {block.items.map((item, index) => (
        <li key={`${keyBase}-${index}`} style={item.depth ? { marginLeft: `${item.depth * 1.1}rem` } : undefined}>
          {inline(item.text, `${keyBase}-${index}`)}
        </li>
      ))}
    </Tag>
  );
}

/** @param {{ source: string, className?: string }} props */
export function ChatMarkdown({ source, className = '' }) {
  const blocks = parseChatMarkdown(source);
  return (
    <div className={`min-w-0 space-y-2.5 break-words leading-6 ${className}`}>
      {blocks.map((block, index) => {
        const key = `b${index}`;
        switch (block.type) {
          case 'heading': {
            const Tag = `h${Math.min(6, block.level + 2)}`;
            return (
              <Tag key={key} className={`pt-1 text-ink ${HEADING[block.level] ?? HEADING[3]}`}>
                {inline(block.text, key)}
              </Tag>
            );
          }
          case 'hr':
            return <hr key={key} className="border-line" />;
          case 'code':
            return <CodeBlock key={key} block={block} />;
          case 'quote':
            return (
              <blockquote key={key} className="whitespace-pre-line border-l-2 border-line-strong pl-3 text-ink-muted">
                {inline(block.text, key)}
              </blockquote>
            );
          case 'table':
            return (
              <div key={key} className="overflow-x-auto rounded-lg border border-line">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-sunken text-ink">
                    <tr>
                      {block.head.map((cell, c) => (
                        <th key={`${key}-h${c}`} scope="col" className="px-2.5 py-1.5 font-semibold">
                          {inline(cell, `${key}-h${c}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {block.rows.map((row, r) => (
                      <tr key={`${key}-r${r}`}>
                        {block.head.map((_, c) => (
                          <td key={`${key}-r${r}-${c}`} className="px-2.5 py-1.5 align-top">
                            {inline(row[c] ?? '', `${key}-r${r}-${c}`)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case 'ul':
          case 'ol':
            return <List key={key} block={block} keyBase={key} />;
          default:
            return (
              <p key={key} className="whitespace-pre-line">
                {inline(block.text, key)}
              </p>
            );
        }
      })}
    </div>
  );
}
