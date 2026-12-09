import { useEffect, useId, useState } from 'react';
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
        <span className="text-xs font-medium uppercase tracking-wide text-ink-subtle">{language}</span>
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

      <pre
        tabIndex={0}
        role="region"
        aria-label={`${language} code example`}
        className="overflow-x-auto bg-surface-sunken p-3 text-xs leading-relaxed text-ink"
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}

const LANGUAGE_EVENT = 'docs-language-change';

function readLanguage(storageKey) {
  try {
    return window.localStorage.getItem(storageKey);
  } catch {
    // Storage can throw outright in a private window. Not a reason to fail.
    return null;
  }
}

/**
 * The same sample in several languages.
 *
 * One choice for the whole portal (Phase 33, module 33.05): picking Java on
 * one sample switches every sample on the page, and the choice is remembered
 * on the next visit. Somebody reading documentation reads it in one language,
 * and re-picking it on every block is the kind of small friction that makes
 * docs feel hostile. A sample set without the chosen language shows its
 * first one, and says which languages it does have.
 */
export function CodeTabs({ samples, storageKey = 'docs-language' }) {
  const id = useId();
  const pick = (stored) => (stored && samples[stored] ? stored : Object.keys(samples)[0]);
  const [preferred, setPreferred] = useState(() => readLanguage(storageKey));

  useEffect(() => {
    const onChange = (event) => {
      if (event.detail?.storageKey === storageKey) setPreferred(event.detail.language);
    };
    window.addEventListener(LANGUAGE_EVENT, onChange);
    return () => window.removeEventListener(LANGUAGE_EVENT, onChange);
  }, [storageKey]);

  const language = pick(preferred);

  const choose = (value) => {
    setPreferred(value);
    try {
      window.localStorage.setItem(storageKey, value);
    } catch {
      // As above.
    }
    window.dispatchEvent(new CustomEvent(LANGUAGE_EVENT, { detail: { storageKey, language: value } }));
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
            id={`${id}-${value}`}
            aria-controls={`${id}-panel`}
            tabIndex={language === value ? 0 : -1}
            aria-selected={language === value}
            onClick={() => choose(value)}
            onKeyDown={(event) => {
              const keys = Object.keys(samples);
              let next = keys.indexOf(language);
              if (event.key === 'ArrowRight') next = (next + 1) % keys.length;
              else if (event.key === 'ArrowLeft') next = (next - 1 + keys.length) % keys.length;
              else if (event.key === 'Home') next = 0;
              else if (event.key === 'End') next = keys.length - 1;
              else return;
              event.preventDefault();
              choose(keys[next]);
              document.getElementById(`${id}-${keys[next]}`)?.focus();
            }}
            className={`rounded-lg px-3 py-1.5 text-sm ${
              language === value
                ? 'bg-surface-inverse text-ink-inverse'
                : 'border border-line text-ink-muted hover:text-ink'
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${language}`} tabIndex={0}>
        {sample.install ? <CodeBlock code={sample.install} language="shell" className="mb-2" /> : null}

        <CodeBlock code={sample.code} language={sample.label} />
      </div>
    </div>
  );
}
