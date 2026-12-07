import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

/**
 * The top of every screen (Phase 34, module 34.01).
 *
 * One `<h1>` per page, always the same size, with a one-line description of
 * what the page is for. Pages had five different title sizes and some had
 * no description at all; a reader landing on "Integrations" should not have
 * to guess what it does from the controls below it.
 *
 * @param {object} props
 * @param {import('react').ReactNode} props.title
 * @param {import('react').ReactNode} [props.description]  what this page is for, in one sentence
 * @param {import('react').ReactNode} [props.actions]      primary actions, right-aligned
 * @param {{to: string, label: string}} [props.back]       for detail pages
 * @param {import('react').ReactNode} [props.meta]          badges or status beside the title
 */
export function PageHeader({ title, description, actions, back, meta, className = '', level = 1 }) {
  // `level={2}` when the page is a tab inside another page that owns the h1.
  const Heading = level === 2 ? 'h2' : 'h1';
  return (
    <header className={`mb-6 ${className}`}>
      {back ? (
        <Link
          to={back.to}
          className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {back.label}
        </Link>
      ) : null}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Heading className={`${level === 2 ? 'text-xl' : 'text-2xl'} font-semibold text-ink`}>
              {title}
            </Heading>
            {meta}
          </div>
          {description ? <p className="mt-1 max-w-2xl text-sm text-ink-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}
