/**
 * The shell every documentation page sits in (module 27.01).
 *
 * One column, capped at a readable measure. Documentation is prose, and prose
 * that runs the full width of a monitor is prose nobody finishes.
 */
export function DocPage({ title, intro, children }) {
  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-ink">{title}</h1>
      {intro ? <p className="mt-3 text-sm leading-relaxed text-ink-muted">{intro}</p> : null}
      <div className="mt-8 space-y-8">{children}</div>
    </div>
  );
}

export function DocSection({ id, title, children }) {
  return (
    <section id={id} className="scroll-mt-20">
      <h2 className="text-lg font-semibold text-ink">{title}</h2>
      <div className="mt-3 space-y-4 text-sm leading-relaxed text-ink-muted">{children}</div>
    </section>
  );
}

/**
 * Something the reader needs to know before they hit it.
 *
 * `tone="warning"` for the things that cost money or lose data. Used sparingly:
 * a page where everything is highlighted is a page where nothing is.
 */
export function Callout({ tone = 'info', title, children }) {
  const tones = {
    info: 'border-info/30 bg-info-soft',
    warning: 'border-warning/40 bg-warning-soft',
  };

  return (
    <div className={`rounded-card border px-5 py-4 ${tones[tone] ?? tones.info}`}>
      {title ? <p className="text-sm font-semibold text-ink">{title}</p> : null}
      <div className="text-sm leading-relaxed text-ink">{children}</div>
    </div>
  );
}

/** A plain reference table. */
export function DocTable({ head, rows }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <table className="w-full text-left text-sm">
        <thead className="bg-surface-sunken text-xs uppercase tracking-wide text-ink-subtle">
          <tr>
            {head.map((cell) => (
              <th key={cell} className="px-3 py-2 font-medium">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t border-line align-top">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-3 py-2 text-ink">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
