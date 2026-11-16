import { Monitor, Moon, Sun } from 'lucide-react';

import { useTheme } from '@/lib/theme.js';

const OPTIONS = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

/**
 * Light / dark / system, as three buttons in one group (Phase 34, 34.02).
 *
 * A radio group rather than a single cycling button: a button that cycles
 * hides two of the three states, and "system" is the one people do not
 * discover. Icon-only to stay small in a header, with each option named for
 * screen readers and on hover.
 */
export function ThemeToggle({ className = '' }) {
  const [choice, setChoice] = useTheme();

  return (
    <div
      role="radiogroup"
      aria-label="Colour theme"
      className={`inline-flex items-center rounded-lg border border-line bg-surface-sunken p-0.5 ${className}`}
    >
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const selected = choice === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={label}
            title={label}
            onClick={() => setChoice(value)}
            className={`rounded-md p-1.5 transition-colors ${
              selected ? 'bg-surface-raised text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Icon className="size-4" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
