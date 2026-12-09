import { Children, isValidElement, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { DOC_PAGES } from '@/config/docs-catalog.js';

/**
 * The shell every documentation page sits in (module 27.01).
 *
 * One column, capped at a readable measure. Documentation is prose, and prose
 * that runs the full width of a monitor is prose nobody finishes.
 */
export function DocPage({ title, intro, children, sections: suppliedSections }) {
  const { pathname, hash } = useLocation();
  const heading = useRef(null);
  const index = DOC_PAGES.findIndex((page) => page.path === pathname.replace(/\/$/, ''));
  const page = DOC_PAGES[index];
  const sections =
    suppliedSections ??
    Children.toArray(children)
      .filter((child) => isValidElement(child) && child.props.id && child.props.title)
      .map((child) => ({ id: child.props.id, title: child.props.title }));
  useEffect(() => {
    document.title = `${title} | Agent Platform Docs`;
    let target = null;
    try {
      target = hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : heading.current;
    } catch {
      target = heading.current;
    }
    target?.scrollIntoView?.({ block: 'start' });
    if (!hash) heading.current?.focus({ preventScroll: true });
  }, [pathname, hash, title]);
  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
      <div className="flex min-w-0 gap-10">
        <article className="min-w-0 flex-1">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-link">
            {page?.group ?? 'Developer documentation'}
          </p>
          <h1
            ref={heading}
            tabIndex={-1}
            className="scroll-mt-24 text-3xl font-semibold tracking-tight text-ink outline-none"
          >
            {title}
          </h1>
          {intro ? <p className="mt-3 text-sm leading-relaxed text-ink-muted">{intro}</p> : null}
          {sections.length ? (
            <details className="mt-6 rounded-lg border border-line p-4 xl:hidden">
              <summary className="cursor-pointer text-sm font-medium text-ink">On this page</summary>
              <Contents sections={sections} pathname={pathname} hash={hash} />
            </details>
          ) : null}
          <div className="mt-8 space-y-8">{children}</div>
          <nav
            aria-label="Adjacent documentation pages"
            className="mt-12 grid gap-4 border-t border-line pt-6 sm:grid-cols-2"
          >
            {index > 0 ? (
              <Link
                className="rounded-lg border border-line p-4 text-sm text-link hover:bg-surface-sunken"
                to={DOC_PAGES[index - 1].path}
              >
                <span className="mb-1 block text-xs text-ink-subtle">← Previous</span>
                {DOC_PAGES[index - 1].title}
              </Link>
            ) : (
              <span />
            )}
            {index >= 0 && index < DOC_PAGES.length - 1 ? (
              <Link
                className="rounded-lg border border-line p-4 text-sm text-link hover:bg-surface-sunken sm:text-right"
                to={DOC_PAGES[index + 1].path}
              >
                <span className="mb-1 block text-xs text-ink-subtle">Next →</span>
                {DOC_PAGES[index + 1].title}
              </Link>
            ) : null}
          </nav>
        </article>
        {sections.length ? (
          <aside className="hidden w-48 shrink-0 xl:block">
            <nav aria-label="On this page" className="sticky top-24">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink">On this page</p>
              <Contents sections={sections} pathname={pathname} hash={hash} />
            </nav>
          </aside>
        ) : null}
      </div>
    </div>
  );
}

function Contents({ sections, pathname, hash }) {
  return (
    <ul className="mt-3 space-y-2 border-l border-line pl-4">
      {sections.map((section) => (
        <li key={section.id}>
          <Link
            aria-current={hash === `#${section.id}` ? 'location' : undefined}
            className={`block py-1 text-xs leading-relaxed hover:text-link ${hash === `#${section.id}` ? 'font-semibold text-link' : 'text-ink-muted'}`}
            to={`${pathname}#${section.id}`}
          >
            {section.title}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function DocSection({ id, title, children }) {
  return (
    <section id={id} className="scroll-mt-20">
      <h2 className="text-lg font-semibold text-ink">
        {title}{' '}
        <a
          href={`#${id}`}
          aria-label={`Link to ${title}`}
          className="ml-1 text-ink-subtle underline decoration-1 underline-offset-4 hover:text-link"
        >
          #
        </a>
      </h2>
      <div className="mt-3 space-y-4 text-sm leading-relaxed text-ink-muted">{children}</div>
    </section>
  );
}

/**
 * Something the reader needs to know before they hit it.
 *
 * `tone="warning"` for the things that cost money or lose data. Used sparingly:
 * a page where everything is highlighted is a page where nothing is.
 */
export function Callout({ tone = 'info', title, children }) {
  const tones = {
    info: 'border-info/30 bg-info-soft',
    warning: 'border-warning/40 bg-warning-soft',
  };

  return (
    <div className={`rounded-card border px-5 py-4 ${tones[tone] ?? tones.info}`}>
      {title ? <p className="text-sm font-semibold text-ink">{title}</p> : null}
      <div className="text-sm leading-relaxed text-ink">{children}</div>
    </div>
  );
}

/** A plain reference table. */
export function DocTable({ head, rows }) {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={`Reference table: ${head.join(', ')}`}
      className="overflow-x-auto rounded-lg border border-line"
    >
      <table className="w-full text-left text-sm">
        <thead className="bg-surface-sunken text-xs uppercase tracking-wide text-ink-subtle">
          <tr>
            {head.map((cell) => (
              <th key={cell} scope="col" className="px-3 py-2 font-medium">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t border-line align-top">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-3 py-2 text-ink">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
