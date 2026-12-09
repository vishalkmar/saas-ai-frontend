import { ChevronDown, ChevronRight, Menu, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';

import { DocsSearch } from '@/components/docs/DocsSearch.jsx';
import { ThemeToggle } from '@/components/ui/ThemeToggle.jsx';
import { DOC_GROUPS, DOC_PAGES } from '@/config/docs-catalog.js';
import { useOpenApi } from '@/lib/api/docs.js';
import '@/styles/docs.css';

function PageLink({ page, onNavigate }) {
  const { pathname, hash } = useLocation();
  const active = pathname.replace(/\/$/, '') === page.path;
  const [expanded, setExpanded] = useState(active);
  const id = useId();
  useEffect(() => {
    if (active) setExpanded(true);
  }, [active]);
  return (
    <li>
      <div
        className={`flex items-center rounded-lg ${active ? 'bg-brand-50 text-link' : 'text-ink-muted hover:bg-surface-sunken'}`}
      >
        <NavLink end to={page.path} onClick={onNavigate} className="min-w-0 flex-1 px-3 py-2 text-sm">
          {page.title}
        </NavLink>
        {page.sections.length ? (
          <button
            type="button"
            aria-label={`Sections in ${page.title}`}
            aria-expanded={expanded}
            aria-controls={id}
            onClick={() => setExpanded(!expanded)}
            className="shrink-0 rounded p-2"
          >
            {expanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
          </button>
        ) : null}
      </div>
      {expanded && page.sections.length ? (
        <ul id={id} className="ml-4 border-l border-line pl-2">
          {page.sections.map((section) => (
            <li key={section.id}>
              <Link
                to={`${page.path}#${section.id}`}
                onClick={onNavigate}
                aria-current={active && hash === `#${section.id}` ? 'location' : undefined}
                className={`block rounded px-3 py-1.5 text-xs leading-relaxed hover:text-link ${active && hash === `#${section.id}` ? 'font-semibold text-link' : 'text-ink-subtle'}`}
              >
                {section.title}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function NavGroup({ group, onNavigate, referenceSections }) {
  const { pathname } = useLocation();
  const pages = DOC_PAGES.filter((page) => page.group === group).map((page) =>
    page.slug === 'endpoints' ? { ...page, sections: referenceSections } : page,
  );
  const active = pages.some((page) => page.path === pathname.replace(/\/$/, ''));
  const [open, setOpen] = useState(true);
  const id = useId();
  useEffect(() => {
    if (active) setOpen(true);
  }, [active]);
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between px-3 py-2 text-xs font-semibold uppercase tracking-wide text-ink"
      >
        {group}
        {open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
      </button>
      {open ? (
        <ul id={id} className="space-y-0.5">
          {pages.map((page) => (
            <PageLink key={page.path} page={page} onNavigate={onNavigate} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function DocsLayout() {
  const spec = useOpenApi();
  const referenceSections = Object.entries(spec.data?.paths ?? {}).flatMap(([path, methods]) =>
    Object.keys(methods)
      .filter((method) => /^(get|post|put|patch|delete|head|options)$/.test(method))
      .map((method) => ({
        id: `${method}-${path}`
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, ''),
        title: `${method.toUpperCase()} ${path}`,
      })),
  );
  const [mobile, setMobile] = useState(false);
  const dialog = useRef(null);
  const trigger = useRef(null);
  const { pathname } = useLocation();
  const page = DOC_PAGES.find((entry) => entry.path === pathname.replace(/\/$/, ''));

  useEffect(() => {
    if (!mobile) return undefined;
    const previous = document.body.style.overflow;
    const opener = trigger.current;
    document.body.style.overflow = 'hidden';
    dialog.current?.querySelector('button')?.focus();
    return () => {
      document.body.style.overflow = previous;
      opener?.focus();
    };
  }, [mobile]);

  const navigation = (
    <nav aria-label="Developer docs navigation" className="space-y-5 p-3">
      <Link
        to="/docs"
        className="mb-5 block px-3 py-3 text-lg font-semibold text-ink"
        onClick={() => setMobile(false)}
      >
        Agent Platform
        <span className="mt-1 block text-xs font-normal text-ink-subtle">
          Developer documentation · API v1
        </span>
      </Link>
      {DOC_GROUPS.map((group) => (
        <NavGroup
          key={group}
          group={group}
          referenceSections={referenceSections}
          onNavigate={() => setMobile(false)}
        />
      ))}
      <div className="flex gap-4 border-t border-line px-3 pt-4 text-sm">
        <Link to="/" className="text-ink-muted">
          Website
        </Link>
        <Link to="/app" className="text-link">
          Dashboard →
        </Link>
      </div>
    </nav>
  );

  return (
    <div className="docs-shell flex min-h-dvh bg-surface">
      <a
        className="sr-only z-50 rounded bg-surface-raised p-3 text-link focus:not-sr-only focus:fixed"
        href="#docs-main"
      >
        Skip to documentation
      </a>
      <aside className="hidden w-72 shrink-0 border-r border-line bg-surface-raised lg:block">
        <div className="sticky top-0 h-dvh overflow-y-auto">{navigation}</div>
      </aside>
      {mobile ? (
        <div
          ref={dialog}
          role="dialog"
          aria-modal="true"
          aria-label="Documentation navigation"
          className="fixed inset-0 z-50 flex lg:hidden"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              setMobile(false);
            }
            if (event.key !== 'Tab') return;
            const focusable = [...dialog.current.querySelectorAll('a[href], button')];
            const first = focusable[0];
            const last = focusable.at(-1);
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last?.focus();
            }
            if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first?.focus();
            }
          }}
        >
          <div className="relative z-10 h-full w-80 max-w-[90vw] overflow-y-auto bg-surface-raised">
            <button
              type="button"
              aria-label="Close documentation navigation"
              className="ml-auto block p-4 text-ink"
              onClick={() => setMobile(false)}
            >
              <X className="size-5" />
            </button>
            {navigation}
          </div>
          <div aria-hidden="true" className="absolute inset-0 bg-black/40" onClick={() => setMobile(false)} />
        </div>
      ) : null}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex min-h-16 items-center gap-3 border-b border-line bg-surface-raised/95 px-4 backdrop-blur sm:px-6">
          <button
            ref={trigger}
            type="button"
            aria-label="Open documentation navigation"
            aria-expanded={mobile}
            onClick={() => setMobile(true)}
            className="rounded p-2 text-ink lg:hidden"
          >
            <Menu className="size-5" />
          </button>
          <p className="hidden min-w-0 flex-1 truncate text-xs text-ink-subtle xl:block">
            Documentation / {page?.group ?? 'Reference'}
          </p>
          <div className="min-w-0 flex-1 xl:max-w-md">
            <DocsSearch />
          </div>
          <ThemeToggle />
        </header>
        <main id="docs-main" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
