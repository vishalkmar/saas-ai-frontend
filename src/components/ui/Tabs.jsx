import { useId, useRef } from 'react';

/**
 * Tabs with the keyboard behaviour a screen-reader user expects (34.01).
 *
 * Follows the WAI-ARIA tabs pattern: one tab in the tab order at a time
 * (roving tabindex), arrow keys move between tabs, Home and End jump to the
 * ends. The five tab strips the screens built by hand had none of it — Tab
 * walked through every tab before reaching the content.
 *
 * Controlled: the page owns `value`, so a tab can live in the URL.
 *
 * @param {object} props
 * @param {{id: string, label: import('react').ReactNode, count?: number}[]} props.tabs
 * @param {string} props.value
 * @param {(id: string) => void} props.onChange
 * @param {string} props.label  what the tabs choose between, for screen readers
 * @param {import('react').ReactNode} [props.children]  the panel for `value`
 */
export function Tabs({ tabs, value, onChange, label, children, className = '' }) {
  const base = useId();
  const refs = useRef({});

  const focusTab = (index) => {
    const tab = tabs[(index + tabs.length) % tabs.length];
    onChange(tab.id);
    refs.current[tab.id]?.focus();
  };

  const onKeyDown = (event, index) => {
    const moves = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 };
    if (event.key in moves) {
      event.preventDefault();
      focusTab(moves[event.key]);
    }
  };

  return (
    <div className={className}>
      <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map((tab, index) => {
          const selected = tab.id === value;
          return (
            <button
              key={tab.id}
              ref={(node) => {
                refs.current[tab.id] = node;
              }}
              type="button"
              role="tab"
              id={`${base}-tab-${tab.id}`}
              aria-selected={selected}
              // Only when this component renders the panel; a strip whose
              // content is laid out elsewhere must not point at nothing.
              aria-controls={children !== undefined ? `${base}-panel` : undefined}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                selected
                  ? 'border-brand-600 text-ink'
                  : 'border-transparent text-ink-muted hover:border-line-strong hover:text-ink'
              }`}
            >
              {tab.label}
              {typeof tab.count === 'number' ? (
                <span className="rounded-full bg-surface-sunken px-1.5 text-xs tabular-nums text-ink-muted">
                  {tab.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {children !== undefined ? (
        <div
          role="tabpanel"
          id={`${base}-panel`}
          aria-labelledby={`${base}-tab-${value}`}
          tabIndex={0}
          className="pt-5 focus:outline-none"
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}
