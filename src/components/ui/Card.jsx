export function Card({ className = '', children, ...props }) {
  return (
    <div className={`rounded-card border border-line bg-surface-raised shadow-sm ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardHeader({ title, description, action, className = '' }) {
  return (
    <div className={`flex items-start justify-between gap-4 border-b border-line px-5 py-4 ${className}`}>
      <div className="min-w-0">
        <h2 className="truncate text-sm font-semibold text-ink">{title}</h2>
        {description ? <p className="mt-0.5 text-sm text-ink-muted">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function CardBody({ className = '', children }) {
  return <div className={`px-5 py-4 ${className}`}>{children}</div>;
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
