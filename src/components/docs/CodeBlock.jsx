import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

/**
 * A code sample, with the one affordance that matters: copying it.
 *
 * No syntax highlighter. A highlighter is 40–120 KB on a page whose job is to
 * be readable on a slow connection at a moment when somebody is already
 * frustrated, and it buys colour. If that changes, it goes behind a dynamic
 * import — never in the initial bundle of a documentation site.
 */
export function CodeBlock({ code, language, className = '' }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be refused. The code is on screen to be selected
      // by hand, so nothing is broken and nothing is reported.
    }
  };

  return (
    <div className={`relative overflow-hidden rounded-lg border border-line ${className}`}>
      <div className="flex items-center justify-between border-b border-line bg-surface-sunken px-3 py-1.5">
        <span className="text-xs font-medium uppercase tracking-wide text-ink-subtle">
          {language}
        </span>
        <button
          type="button"
          onClick={copy}
          aria-label={`Copy the ${language} example`}
          className="flex items-center gap-1 text-xs text-ink-muted hover:text-ink"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      <pre className="overflow-x-auto bg-surface-sunken p-3 text-xs leading-relaxed text-ink">
        <code>{code}</code>
      </pre>
    </div>
  );
}

/**
 * The same sample in several languages.
 *
 * The chosen language is remembered for the session, because somebody reading
 * documentation is reading it in one language and re-picking it on every page
 * is the kind of small friction that makes docs feel hostile.
 */
export function CodeTabs({ samples, storageKey = 'docs-language' }) {
  const [language, setLanguage] = useState(() => {
    try {
      const stored = window.sessionStorage.getItem(storageKey);
      if (stored && samples[stored]) return stored;
    } catch {
      // Storage can throw outright in a private window. Not a reason to fail.
    }
    return Object.keys(samples)[0];
  });

  const choose = (value) => {
    setLanguage(value);
    try {
      window.sessionStorage.setItem(storageKey, value);
    } catch {
      // As above.
    }
  };

  const sample = samples[language];

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-2" role="tablist" aria-label="Language">
        {Object.entries(samples).map(([value, entry]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={language === value}
            onClick={() => choose(value)}
            className={`rounded-lg px-3 py-1.5 text-sm ${
              language === value
                ? 'bg-brand-600 text-ink-inverse'
                : 'border border-line text-ink-muted hover:text-ink'
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {sample.install ? (
        <CodeBlock code={sample.install} language="shell" className="mb-2" />
      ) : null}

      <CodeBlock code={sample.code} language={sample.label} />
    </div>
  );
}
