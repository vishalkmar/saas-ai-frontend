export function Card({ className = '', children, ...props }) {
  return (
    <div className={`min-w-0 rounded-card border border-line bg-surface-raised shadow-sm ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardHeader({ title, description, action, className = '' }) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-x-4 gap-y-3 border-b border-line px-5 py-4 ${className}`}>
      <div className="min-w-0 flex-1 basis-48">
        <h2 className="truncate text-sm font-semibold text-ink">{title}</h2>
        {description ? <p className="mt-0.5 text-sm text-ink-muted">{description}</p> : null}
      </div>
      {action ? <div className="max-w-full">{action}</div> : null}
    </div>
  );
}

/**
 * `p-0` makes the body flush, for a table or list that brings its own padding.
 * The default padding has to go for that: with both classes present the
 * browser kept the larger one, and tables sat indented inside their cards.
 */
export function CardBody({ className = '', children }) {
  const flush = /(^|\s)p-0(\s|$)/.test(className);
  return (
    <div className={`${flush ? '' : 'px-5 py-4 '}${className}`} data-flush={flush || undefined}>
      {children}
    </div>
  );
}

/** A single KPI figure. Used on both the Admin and Tenant overview screens. */
export function StatTile({ label, value, hint, tone = 'default' }) {
  const toneClass =
    { positive: 'text-success', negative: 'text-danger', default: 'text-ink' }[tone] ?? 'text-ink';

  return (
    <Card className="p-5">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-subtle">{label}</p>
      <p className={`mt-2 text-2xl font-semibold tabular-nums ${toneClass}`}>{value}</p>
      {hint ? <p className="mt-1 text-xs text-ink-muted">{hint}</p> : null}
    </Card>
  );
}
