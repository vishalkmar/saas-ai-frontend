import { Mail, MapPin, Menu, MessageCircle, Phone, X } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';

import { SiteButton } from '@/components/marketing/SiteButton.jsx';
import { ThemeToggle } from '@/components/ui/ThemeToggle.jsx';
import { logoSrc, useSite, whatsappLink } from '@/lib/site.js';
import { safeHref } from '@/lib/safe-url.js';

/**
 * The public website's frame (Phase 41): header, footer and the WhatsApp
 * button. Company, contact details, logo and legal links all come from Site
 * Configuration, so changing them is an admin edit, not a release.
 */

const links = [
  { to: '/#features', label: 'Features', hash: true },
  { to: '/#how-it-works', label: 'How it works', hash: true },
  { to: '/pricing', label: 'Pricing' },
  { to: '/docs', label: 'Developers' },
  { to: '/#contact', label: 'Contact', hash: true },
];

export function BrandMark({ site, size = 'md' }) {
  const src = logoSrc(site.logoUrl);
  const box = size === 'lg' ? 'size-10 text-base' : 'size-9 text-sm';
  return (
    <span className="flex items-center gap-2.5">
      {src ? (
        <img src={src} alt="" className={`${box} rounded-xl object-contain`} />
      ) : (
        <span
          className={`grid ${box} place-items-center rounded-full bg-site-deep font-display font-semibold text-site-deep-ink`}
        >
          AI
        </span>
      )}
      <span className="text-[15px] font-semibold tracking-tight text-ink">{site.company.productName}</span>
    </span>
  );
}

function NavItem({ link, onClick, className }) {
  if (link.hash) {
    return (
      <a href={link.to} onClick={onClick} className={className({ isActive: false })}>
        {link.label}
      </a>
    );
  }
  return (
    <NavLink to={link.to} onClick={onClick} className={className}>
      {link.label}
    </NavLink>
  );
}

export function MarketingLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const site = useSite();
  const chat = whatsappLink(
    site.contact.whatsapp,
    `Hi ${site.company.name}, I would like to know more about ${site.company.productName}.`,
  );

  return (
    <div className="site-warm flex min-h-dvh flex-col bg-surface text-ink">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-surface/80 backdrop-blur-lg">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-6">
          <Link to="/" aria-label={`${site.company.productName} home`}>
            <BrandMark site={site} />
          </Link>

          <nav className="hidden flex-1 items-center gap-1 lg:flex" aria-label="Main">
            {links.map((link) => (
              <NavItem
                key={link.to}
                link={link}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive ? 'text-ink' : 'text-ink-muted hover:text-ink'
                  }`
                }
              />
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2 lg:ml-0">
            <div className="hidden sm:block">
              <ThemeToggle />
            </div>
            <Link
              to="/login"
              className="hidden whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium text-ink-muted hover:text-ink sm:inline-flex"
            >
              Sign in
            </Link>
            {/* Phase 48.7: anyone can start on the Free plan; custom plans still start with a call. */}
            <SiteButton to="/signup" size="sm">
              Start free
            </SiteButton>
            <button
              type="button"
              className="rounded-lg p-2 text-ink-muted hover:bg-surface-sunken lg:hidden"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              aria-controls="marketing-menu"
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? (
                <X className="size-5" aria-hidden="true" />
              ) : (
                <Menu className="size-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {menuOpen ? (
          <nav
            id="marketing-menu"
            aria-label="Main menu"
            className="border-t border-line px-6 pb-4 pt-2 lg:hidden"
            onKeyDown={(event) => {
              if (event.key === 'Escape') setMenuOpen(false);
            }}
          >
            <ul className="space-y-1">
              {links.map((link) => (
                <li key={link.to}>
                  <NavItem
                    link={link}
                    onClick={() => setMenuOpen(false)}
                    className={({ isActive }) =>
                      `block rounded-lg px-3 py-2 text-sm ${
                        isActive ? 'bg-surface-sunken font-medium text-ink' : 'text-ink-muted hover:text-ink'
                      }`
                    }
                  />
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
        <div className="mx-auto grid max-w-7xl gap-10 px-6 py-14 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Link to="/" aria-label={`${site.company.productName} home`}>
              <BrandMark site={site} />
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-6 text-ink-muted">{site.company.tagline}</p>
          </div>

          <FooterColumn title="Product">
            <FooterLink href="/#features">Features</FooterLink>
            <FooterLink href="/#channels">Channels</FooterLink>
            <FooterLink to="/pricing">Pricing</FooterLink>
            <FooterLink to="/status">System status</FooterLink>
          </FooterColumn>

          <FooterColumn title="Resources">
            <FooterLink to="/docs">Developer docs</FooterLink>
            <FooterLink to="/signup">Start free</FooterLink>
            <FooterLink to="/contact">Book a demo</FooterLink>
            <FooterLink to="/login">Customer sign in</FooterLink>
          </FooterColumn>

          <FooterColumn title="Contact">
            {site.contact.email ? (
              <FooterLink href={`mailto:${site.contact.email}`} icon={Mail}>
                {site.contact.email}
              </FooterLink>
            ) : null}
            {site.contact.phone ? (
              <FooterLink href={`tel:${site.contact.phone.replace(/[^\d+]/g, '')}`} icon={Phone}>
                {site.contact.phone}
              </FooterLink>
            ) : null}
            {site.contact.address ? (
              <li className="flex gap-2 text-sm leading-6 text-ink-muted">
                <MapPin className="mt-1 size-4 shrink-0" aria-hidden="true" />
                <span>{site.contact.address}</span>
              </li>
            ) : null}
          </FooterColumn>
        </div>

        <div className="border-t border-line">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-6 py-6 text-sm text-ink-muted sm:flex-row sm:items-center sm:justify-between">
            <p>
              © {new Date().getFullYear()} {site.company.name}. All rights reserved.
            </p>
            <nav aria-label="Legal" className="flex flex-wrap gap-x-5 gap-y-2">
              {Object.entries(site.legal ?? {}).map(([slug, page]) => (
                <Link key={slug} to={`/${slug}`} className="hover:text-ink">
                  {page.title}
                </Link>
              ))}
            </nav>
            <p className="font-medium text-ink">A product by {site.company.name}</p>
          </div>
        </div>
      </footer>

      {chat ? (
        <a
          href={safeHref(chat, { allow: ['https:'] })}
          target="_blank"
          rel="noreferrer"
          aria-label="Chat with us on WhatsApp"
          className="fixed bottom-5 right-5 z-40 grid size-14 place-items-center rounded-full text-white shadow-lg transition hover:scale-105"
          // WhatsApp's own green, darkened so the white icon reads (4.5:1); a
          // third party's mark, so not a design token.
          style={{ background: '#128c7e' }}
        >
          <MessageCircle className="size-7" aria-hidden="true" />
        </a>
      ) : null}
    </div>
  );
}

function FooterColumn({ title, children }) {
  return (
    <div>
      <p className="text-sm font-semibold text-ink">{title}</p>
      <ul className="mt-4 space-y-2.5">{children}</ul>
    </div>
  );
}

function FooterLink({ to, href, icon: Icon, children }) {
  const className = 'inline-flex items-center gap-2 text-sm text-ink-muted transition-colors hover:text-ink';
  const body = (
    <>
      {Icon ? <Icon className="size-4 shrink-0" aria-hidden="true" /> : null}
      <span className="break-all">{children}</span>
    </>
  );
  return (
    <li>
      {to ? (
        <Link to={to} className={className}>
          {body}
        </Link>
      ) : (
        <a href={safeHref(href)} className={className}>
          {body}
        </a>
      )}
    </li>
  );
}
