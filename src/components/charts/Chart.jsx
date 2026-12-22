/**
 * Charts, drawn as plain SVG.
 *
 * ## Why not a charting library
 *
 * Recharts is ~400 KB before gzip and brings its own React reconciliation
 * layer. The Revenue Dashboard needs three shapes: a line over months, a
 * horizontal bar breakdown, and a stat with a sparkline. That is a `<polyline>`
 * and some `<rect>`s — an amount of code smaller than the library's type
 * definitions, in a bundle that a customer downloads.
 *
 * The trade-off is real and worth naming: no zooming, no brushing, no
 * animation, and every new chart type is written by hand. If this dashboard
 * grows into genuine data exploration, that is the point to reconsider.
 *
 * ## Accessibility
 *
 * An SVG chart is invisible to a screen reader unless it is told what it shows.
 * Every chart here carries `role="img"` and a summary in `aria-label`, and the
 * underlying numbers are always available as a table on the same screen —
 * because a chart nobody can read is not a smaller problem than no chart.
 */

/**
 * A line chart over an ordered series.
 *
 * @param {object} props
 * @param {Array<{label: string, value: number}>} props.points
 * @param {(value: number) => string} props.formatValue
 * @param {string} props.ariaLabel
 * @param {number} [props.height]
 */
export function LineChart({ points, formatValue, ariaLabel, height = 180 }) {
  if (points.length === 0) return <ChartEmpty height={height} />;

  const max = Math.max(...points.map((p) => p.value), 1);
  /*
   * The baseline is always zero, never the minimum.
   *
   * Starting the axis at the lowest data point is the classic way to make a 2%
   * change look like a cliff. On a revenue chart that is not a styling choice,
   * it is a misleading number.
   */
  const x = (i) => (points.length === 1 ? 50 : (i / (points.length - 1)) * 100);
  const y = (v) => 100 - (v / max) * 100;
  const line = points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ');
  const shown = [0, Math.floor((points.length - 1) / 2), points.length - 1].filter(
    (i, index, all) => all.indexOf(i) === index,
  );

  /*
   * Only the shapes stretch with the card. Text, dots and the height are HTML
   * at their real size: inside the stretched SVG, a wide screen gave a
   * half-screen chart with letters twice the size of the page's.
   */
  return (
    <div role="img" aria-label={ariaLabel} className="text-xs text-ink-muted">
      <p className="mb-1 tabular-nums">{formatValue(max)}</p>
      <div className="relative mx-1 text-brand-500" style={{ height }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          {/* Gridlines at quarters, so a value can be read off without a y-axis. */}
          {[0, 25, 50, 75, 100].map((at) => (
            <line
              key={at}
              x1="0"
              x2="100"
              y1={at}
              y2={at}
              className="stroke-line"
              strokeWidth="1"
              strokeDasharray={at === 100 ? undefined : '3 3'}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <polygon points={`0,100 ${line} 100,100`} fill="currentColor" opacity="0.12" />
          <polyline
            points={line}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {points.map((p, i) => (
          // A full-height strip to hover, wider than the dot it explains.
          <span
            key={p.label}
            title={`${shortDate(p.label)}: ${formatValue(p.value)}`}
            className="group absolute inset-y-0 -translate-x-1/2"
            style={{ left: `${x(i)}%`, width: `${100 / points.length}%` }}
          >
            <span
              className={`absolute left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current group-hover:opacity-100 ${
                points.length > 14 ? 'opacity-0' : ''
              }`}
              style={{ top: `${y(p.value)}%` }}
            />
          </span>
        ))}
      </div>
      {/* Only first, middle and last are labelled: more overlap on a phone. */}
      <div className={`mt-2 flex ${shown.length === 1 ? 'justify-center' : 'justify-between'}`}>
        {shown.map((i) => (
          <span key={points[i].label}>{shortDate(points[i].label)}</span>
        ))}
      </div>
    </div>
  );
}

/** `2026-12-22` → `22 Dec`, `2026-12` → `Dec 2026`; anything else as it is. */
function shortDate(label) {
  const [, year, month, day] = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(label) ?? [];
  if (!year) return label;
  const name = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' }).format(
    new Date(Date.UTC(Number(year), Number(month) - 1, 1)),
  );
  return day ? `${Number(day)} ${name}` : `${name} ${year}`;
}

/**
 * Columns over a day's hours, or any short ordered set (2026-12-22).
 *
 * @param {object} props
 * @param {Array<{label: string, value: number, hint?: string}>} props.items
 */
export function ColumnChart({ items, formatValue, ariaLabel, height = 140 }) {
  if (items.length === 0) return <ChartEmpty height={height} />;
  const max = Math.max(...items.map((item) => item.value), 1);
  return (
    <div className="overflow-x-auto">
      <ul aria-label={ariaLabel} className="flex min-w-max gap-2 text-center text-xs text-ink-muted">
        {items.map((item) => (
          <li key={item.label} className="min-w-10 flex-1" title={item.hint}>
            <span className="block tabular-nums text-ink">{formatValue(item.value)}</span>
            <span className="mt-1 flex items-end border-b border-line" style={{ height }}>
              <span
                className="mx-auto w-full max-w-12 rounded-t bg-brand-500"
                style={{ height: item.value > 0 ? `max(2px, ${(item.value / max) * 100}%)` : 0 }}
              />
            </span>
            <span className="mt-1 block">{item.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A horizontal bar breakdown — plan mix, ageing buckets, churn reasons.
 *
 * Horizontal rather than vertical because the labels are words: a vertical bar
 * chart with seven plan names rotates them 45° and becomes unreadable.
 *
 * @param {object} props
 * @param {Array<{label: string, value: number, hint?: string}>} props.items
 * @param {(value: number) => string} props.formatValue
 */
export function BarBreakdown({ items, formatValue, ariaLabel }) {
  if (items.length === 0) return <ChartEmpty height={120} />;

  const max = Math.max(...items.map((i) => i.value), 1);

  return (
    // A list, not role="img": its labels and numbers are text a reader can walk.
    <ul className="space-y-3" aria-label={ariaLabel}>
      {items.map((item) => (
        <li key={item.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-medium text-ink">{item.label}</span>
            <span className="shrink-0 tabular-nums text-ink-muted">
              {formatValue(item.value)}
              {item.hint ? <span className="ml-2 text-xs text-ink-subtle">{item.hint}</span> : null}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-sunken">
            <div
              className="h-full rounded-full bg-brand-500 transition-[width] duration-500"
              style={{
                // `max(2px, …)` so a tiny-but-non-zero value is still visible.
                // A bar of zero width reads as "no data", which is a different
                // and wrong fact.
                width: item.value > 0 ? `max(2px, ${(item.value / max) * 100}%)` : 0,
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function ChartEmpty({ height }) {
  return (
    <div
      className="flex items-center justify-center rounded-lg border border-dashed border-line text-sm text-ink-subtle"
      style={{ height }}
    >
      Nothing to plot yet
    </div>
  );
}
