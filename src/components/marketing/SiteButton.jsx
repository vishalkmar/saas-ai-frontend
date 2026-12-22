import { Link } from 'react-router-dom';
import { safeHref } from '@/lib/safe-url.js';

/**
 * The website's buttons (Phase 41): pill-shaped, in the brand colour or as an
 * outline. The console keeps its own squarer `Button`.
 */
const VARIANTS = {
  solid: 'bg-site-deep text-site-deep-ink shadow-sm hover:opacity-90',
  outline:
    'border border-line-strong bg-surface-raised/60 text-ink hover:border-ink-muted hover:bg-surface-raised',
  light: 'bg-site-deep-ink text-site-deep hover:opacity-90',
  ghostLight: 'border border-site-deep-ink/40 text-site-deep-ink hover:bg-site-deep-ink/10',
};
const SIZES = {
  md: 'px-5 py-2.5 text-sm',
  lg: 'px-6 py-3 text-[15px]',
  sm: 'px-4 py-2 text-sm',
};

export function SiteButton({ to, href, variant = 'solid', size = 'md', className = '', children, ...props }) {
  const classes = `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:opacity-60 ${VARIANTS[variant]} ${SIZES[size]} ${className}`;
  if (to) {
    return (
      <Link to={to} className={classes} {...props}>
        {children}
      </Link>
    );
  }
  if (href) {
    return (
      <a href={safeHref(href)} className={classes} rel="noreferrer noopener" {...props}>
        {children}
      </a>
    );
  }
  return (
    <button type="button" className={classes} {...props}>
      {children}
    </button>
  );
}
