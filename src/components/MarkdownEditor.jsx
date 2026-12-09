import { Bold, Heading2, Heading3, Italic, Link2, List, ListOrdered, Minus } from 'lucide-react';
import { useId, useRef, useState } from 'react';

import { Markdown } from '@/components/Markdown.jsx';

/**
 * A text editor for long pages such as the legal policies (Phase 41).
 *
 * Writes Markdown, so what is saved is plain text that can never carry
 * script, and shows exactly what the public page will look like. The
 * toolbar wraps or prefixes the selection, so nobody has to learn the syntax.
 */

const TOOLS = [
  { label: 'Heading', icon: Heading2, line: '## ' },
  { label: 'Subheading', icon: Heading3, line: '### ' },
  { label: 'Bold', icon: Bold, wrap: ['**', '**'], placeholder: 'bold text' },
  { label: 'Italic', icon: Italic, wrap: ['*', '*'], placeholder: 'italic text' },
  { label: 'Bulleted list', icon: List, line: '- ' },
  { label: 'Numbered list', icon: ListOrdered, line: '1. ' },
  { label: 'Link', icon: Link2, wrap: ['[', '](https://)'], placeholder: 'link text' },
  { label: 'Divider', icon: Minus, insert: '\n\n---\n\n' },
];

export function MarkdownEditor({ label, value, onChange, hint, rows = 18 }) {
  const id = useId();
  const area = useRef(null);
  const [view, setView] = useState('write');

  const apply = (tool) => {
    const el = area.current;
    if (!el) return;
    const { selectionStart: start, selectionEnd: end } = el;
    const selected = value.slice(start, end);
    let next;
    let cursorStart;
    let cursorEnd;
    if (tool.wrap) {
      const text = selected || tool.placeholder;
      next = value.slice(0, start) + tool.wrap[0] + text + tool.wrap[1] + value.slice(end);
      cursorStart = start + tool.wrap[0].length;
      cursorEnd = cursorStart + text.length;
    } else if (tool.line) {
      // Prefix every selected line, from the start of the first one.
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const block = value.slice(lineStart, end) || '';
      const prefixed = block
        .split('\n')
        .map((line) => tool.line + line.replace(/^(#{1,3}\s+|[-*]\s+|\d+[.)]\s+)/, ''))
        .join('\n');
      next = value.slice(0, lineStart) + prefixed + value.slice(end);
      cursorStart = lineStart + prefixed.length;
      cursorEnd = cursorStart;
    } else {
      next = value.slice(0, start) + tool.insert + value.slice(end);
      cursorStart = start + tool.insert.length;
      cursorEnd = cursorStart;
    }
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(cursorStart, cursorEnd);
    });
  };

  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <label htmlFor={id} className="block text-sm font-medium text-ink">
          {label}
        </label>
        <div
          role="tablist"
          aria-label={`${label} view`}
          className="flex rounded-lg border border-line p-0.5 text-xs"
        >
          {[
            ['write', 'Write'],
            ['preview', 'Preview'],
          ].map(([key, text]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={view === key}
              onClick={() => setView(key)}
              className={`rounded-md px-3 py-1 font-medium ${view === key ? 'bg-brand-600 text-white' : 'text-ink-muted hover:text-ink'}`}
            >
              {text}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-1.5 overflow-hidden rounded-xl border border-line bg-surface-raised">
        {view === 'write' ? (
          <>
            <div
              className="flex flex-wrap gap-0.5 border-b border-line bg-surface-sunken px-2 py-1.5"
              role="toolbar"
              aria-label="Formatting"
            >
              {TOOLS.map((tool) => (
                <button
                  key={tool.label}
                  type="button"
                  title={tool.label}
                  aria-label={tool.label}
                  onClick={() => apply(tool)}
                  className="rounded-md p-1.5 text-ink-muted hover:bg-surface-raised hover:text-ink"
                >
                  <tool.icon className="size-4" aria-hidden="true" />
                </button>
              ))}
            </div>
            <textarea
              id={id}
              ref={area}
              value={value}
              rows={rows}
              onChange={(event) => onChange(event.target.value)}
              className="block w-full resize-y bg-transparent px-4 py-3 font-mono text-sm leading-6 text-ink outline-none"
              placeholder="Start writing… Use the toolbar for headings, lists and links."
              aria-describedby={hint ? `${id}-hint` : undefined}
            />
          </>
        ) : (
          <div className="min-h-64 px-6 py-5">
            {value.trim() ? (
              <Markdown source={value} />
            ) : (
              <p className="text-sm text-ink-subtle">Nothing written yet.</p>
            )}
          </div>
        )}
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
