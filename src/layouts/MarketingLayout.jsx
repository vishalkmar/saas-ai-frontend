import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';

import { ThemeToggle } from '@/components/ui/ThemeToggle.jsx';
import { Button } from '@/components/ui/Button.jsx';

const links = [
  { to: '/pricing', label: 'Pricing' },
  { to: '/product', label: 'Product' },
  { to: '/docs', label: 'Developers' },
  { to: '/contact', label: 'Contact' },
];

export function MarketingLayout() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="flex min-h-dvh flex-col bg-surface">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-brand-600 text-sm font-bold text-white">
              AI
            </span>
            <span className="text-sm font-semibold text-ink">Agent Platform</span>
          </Link>

          <nav className="hidden flex-1 items-center gap-1 md:flex" aria-label="Main">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-1.5 text-sm transition-colors ${
                    isActive ? 'text-ink font-medium' : 'text-ink-muted hover:text-ink'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <ThemeToggle className="hidden sm:inline-flex" />
            <Button to="/login" variant="ghost" size="sm">
              Sign in
            </Button>
            {/* There is no "Sign up": the platform is admin-provisioned, so the
                primary call to action routes into the lead pipeline (spec §7). */}
            <Button to="/contact" size="sm">
              Book a demo
            </Button>
            {/* Below `md` the links above are hidden; without this button a
                phone had no way to reach Pricing at all (Phase 34). */}
            <button
              type="button"
              className="rounded-lg p-2 text-ink-muted hover:bg-surface-sunken md:hidden"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              aria-controls="marketing-menu"
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {menuOpen ? (
          <nav
            id="marketing-menu"
            aria-label="Main menu"
            className="border-t border-line px-6 pb-4 pt-2 md:hidden"
            onKeyDown={(event) => {
              if (event.key === 'Escape') setMenuOpen(false);
            }}
          >
            <ul className="space-y-1">
              {links.map((link) => (
                <li key={link.to}>
                  <NavLink
                    to={link.to}
                    onClick={() => setMenuOpen(false)}
                    className={({ isActive }) =>
                      `block rounded-lg px-3 py-2 text-sm ${
                        isActive ? 'bg-surface-sunken font-medium text-ink' : 'text-ink-muted hover:text-ink'
                      }`
                    }
                  >
                    {link.label}
                  </NavLink>
                </li>
              ))}
            </ul>
            <div className="mt-3 px-3 sm:hidden">
              <ThemeToggle />
            </div>
          </nav>
        ) : null}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-line bg-surface-sunken">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-8 text-sm text-ink-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} AI Agent Platform</p>
          <nav className="flex gap-4" aria-label="Footer">
            <Link to="/docs" className="hover:text-ink">
              Documentation
            </Link>
            <Link to="/contact" className="hover:text-ink">
              Contact sales
            </Link>
            <Link to="/status" className="hover:text-ink">
              System status
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
