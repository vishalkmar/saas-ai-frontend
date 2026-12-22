import { ArrowLeftRight, Lock, Menu, X } from 'lucide-react';
import { Suspense, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';

import { Breadcrumb } from '@/components/Breadcrumb.jsx';
import { ErrorBoundary } from '@/components/ErrorBoundary.jsx';
import { GlobalSearch } from '@/components/GlobalSearch.jsx';
import { NotificationBell } from '@/components/NotificationBell.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { EmptyState, LoadingState } from '@/components/ui/states.jsx';
import { ThemeToggle } from '@/components/ui/ThemeToggle.jsx';
import { ImpersonationBanner, UserMenu } from '@/components/UserMenu.jsx';
import { FeatureLock } from '@/lib/entitlements.jsx';
import { pagePermission, useCan, visibleNav } from '@/lib/permissions.js';

/** Screens that are their own workspace, edge to edge: the inbox and the bot canvas. */
const FULL_BLEED = /^\/app\/(inbox|bots\/[^/]+)\/?$/;

/**
 * The shared chrome behind the Admin Console and the Tenant Dashboard.
 *
 * Both surfaces have the same anatomy — branded sidebar, section groups, top
 * bar, scrolling content — so they share one layout rather than two that drift.
 * What differs (nav items, brand label, realm colour) arrives as props.
 */
export function ConsoleLayout({ nav, brand, homeTo, realm, actions = null, showUserMenu = true, switchTo = null }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const can = useCan();
  const { pathname } = useLocation();
  // Phase 40.4: a page the person may not use says so, instead of rendering
  // a screen of refused requests. The API refuses them regardless.
  const needed = pagePermission(nav, pathname, homeTo);
  const allowed = !needed || can(needed);
  // Phase 40.6: a role without the home page (say, inbox only) starts at the
  // first page it may open, rather than on a refusal.
  const shown = visibleNav(nav, can);
  const homeNeeds = pagePermission(nav, homeTo, homeTo);
  const startTo = !homeNeeds || can(homeNeeds) ? homeTo : (shown[0]?.items[0]?.to ?? homeTo);
  const fullBleed = FULL_BLEED.test(pathname);
  const atHome = (pathname.replace(/\/$/, '') || '/') === homeTo;
  const owner = realm === 'Admin Console' ? 'a Super Admin' : 'an Owner of this workspace';

  // The sidebar stays while a page downloads, and when a page breaks.
  const page = (
    <ErrorBoundary resetKey={pathname}>
      <Suspense fallback={<LoadingState />}>
        <Outlet />
      </Suspense>
    </ErrorBoundary>
  );

  const sidebar = (
    <nav className="flex h-full flex-col gap-6 overflow-y-auto px-3 py-5" aria-label={`${realm} navigation`}>
      <Link
        to={startTo}
        className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-surface-sunken"
        onClick={() => setMobileOpen(false)}
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-600 text-sm font-bold text-white shadow-sm ring-1 ring-brand-500">
          AI
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-ink">{brand}</span>
          <span className="block text-xs text-ink-subtle">{realm}</span>
        </span>
      </Link>

      {/* The header hides the theme toggle below `sm`; phones get it here. */}
      <div className="px-2 sm:hidden">
        <ThemeToggle />
      </div>

      {/* 2026-12-21: from one console of the workspace to the other. */}
      {switchTo ? (
        <Link
          to={switchTo.to}
          className="-mt-3 flex items-center gap-2.5 rounded-lg border border-line px-3 py-2 text-sm text-ink-muted hover:bg-surface-sunken hover:text-ink"
          onClick={() => setMobileOpen(false)}
        >
          <ArrowLeftRight className="size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
          {switchTo.label}
        </Link>
      ) : null}

      {shown.map((group) => (
        <div key={group.section}>
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
            {group.section}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `group relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${
                      isActive
                        ? 'bg-brand-50 font-medium text-link'
                        : 'text-ink-muted hover:bg-surface-sunken hover:text-ink'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {/* A bar on the left marks where you are, beside the tint. */}
                      {isActive ? (
                        <span
                          className="absolute inset-y-1.5 left-0 w-1 rounded-r-full bg-brand-500"
                          aria-hidden="true"
                        />
                      ) : null}
                      <item.icon
                        className={`size-4 shrink-0 ${isActive ? '' : 'text-ink-subtle group-hover:text-ink'}`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                      {/* Locked, not hidden: a customer who never sees a feature
                      never discovers the reason to upgrade, and support ends up
                      fielding "does this product do X" about the pricing page. */}
                      {item.feature ? <FeatureLock feature={item.feature} className="ml-auto" /> : null}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-dvh bg-surface">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-line bg-surface-raised lg:block">
        <div className="sticky top-0 h-dvh">{sidebar}</div>
      </aside>

      {/* Mobile drawer. Escape closes it, and focus goes into it on open —
          otherwise a keyboard user opens the menu and keeps tabbing through
          the page behind it (Phase 34). */}
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          onKeyDown={(event) => {
            if (event.key === 'Escape') setMobileOpen(false);
          }}
          ref={(node) => node?.querySelector('nav a')?.focus()}
        >
          <button
            type="button"
            aria-label="Close navigation"
            className="absolute inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative h-full w-72 border-r border-line bg-surface-raised">{sidebar}</aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        {showUserMenu ? <ImpersonationBanner /> : null}

        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-surface-raised/90 px-4 backdrop-blur">
          <button
            type="button"
            className="rounded-lg p-2 text-ink-muted hover:bg-surface-sunken lg:hidden"
            aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((open) => !open)}
          >
            {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <div className="hidden min-w-0 sm:block">
              <Breadcrumb nav={nav} homeTo={homeTo} />
            </div>
            <div className="ml-auto">{homeTo === '/app' ? <GlobalSearch /> : null}</div>
          </div>
          {actions}
          {/*
            The bell lives in the shell, so it is on every screen of both
            consoles rather than on whichever ones remembered it.

            An admin's "see everything" goes to `my-notifications`, not to
            `/admin/notifications` — that path is the Notification Center, which
            configures what *everybody* receives. Two different things, and
            sending somebody from their own bell to a global config screen is
            the obvious wrong turn.
          */}
          {/* Wrapped: the toggle's own display class beat a `hidden` on it, and
              on a phone it sat on top of the search. */}
          <div className="hidden sm:block">
            <ThemeToggle />
          </div>
          {showUserMenu ? (
            <NotificationBell
              allTo={homeTo === '/admin' ? '/admin/my-notifications' : '/app/notifications'}
            />
          ) : null}
          {showUserMenu ? <UserMenu /> : null}
        </header>

        <main className="min-w-0 flex-1">
          {allowed && fullBleed ? page : null}
          {/* The one place a page gets its margins (2026-12-22): every title
              starts on the same line, and no page can forget its padding. */}
          {allowed && !fullBleed ? (
            <div className="mx-auto w-full max-w-[1800px] px-4 py-6 sm:px-6">
              {page}
            </div>
          ) : null}
          {!allowed && atHome && startTo !== homeTo ? <Navigate to={startTo} replace /> : null}
          {!allowed && !(atHome && startTo !== homeTo) ? (
            <div className="max-w-3xl">
              <EmptyState
                icon={Lock}
                title="You do not have access to this page"
                description={`Your role does not include it. Ask ${owner} if you need it.`}
                action={
                  <Button variant="secondary" to={startTo}>
                    Go to the start page
                  </Button>
                }
              />
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
}
