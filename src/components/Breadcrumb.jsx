import { ChevronRight } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

import { resolveCrumbs } from '@/lib/breadcrumbs.js';

/**
 * The "you are here" line under the top bar (module 12.01).
 *
 * Hidden on the console root: a breadcrumb reading only "Dashboard" on the
 * dashboard is a row of chrome that tells nobody anything.
 */
export function Breadcrumb({ nav, homeTo }) {
  const { pathname } = useLocation();
  const crumbs = resolveCrumbs(nav, pathname, homeTo);

  if (crumbs.length < 2) return null;

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1 text-xs text-ink-subtle">
        {crumbs.map((crumb, index) => (
          <li key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-1">
            {index > 0 ? (
              <ChevronRight className="size-3 shrink-0 text-ink-subtle" aria-hidden="true" />
            ) : null}
            {crumb.to ? (
              <Link to={crumb.to} className="truncate hover:text-ink">
                {crumb.label}
              </Link>
            ) : (
              <span
                className="truncate text-ink-muted"
                aria-current={index === crumbs.length - 1 ? 'page' : undefined}
              >
                {crumb.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
