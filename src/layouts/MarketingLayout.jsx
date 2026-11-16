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
          </div>
        </div>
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
