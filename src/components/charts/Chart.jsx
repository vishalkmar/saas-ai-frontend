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

const PALETTE = ['#4f46e5', '#0891b2', '#7c3aed', '#c026d3', '#e11d48', '#ea580c', '#65a30d'];

export function chartColor(index) {
  return PALETTE[index % PALETTE.length];
}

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

  const width = 640;
  const pad = { top: 12, right: 12, bottom: 26, left: 8 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const max = Math.max(...points.map((p) => p.value), 1);
  /*
   * The baseline is always zero, never the minimum.
   *
   * Starting the axis at the lowest data point is the classic way to make a 2%
   * change look like a cliff. On a revenue chart that is not a styling choice,
   * it is a misleading number.
   */
  const x = (i) => pad.left + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const y = (v) => pad.top + plotH - (v / max) * plotH;

  const line = points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ');
  const area = `${pad.left},${pad.top + plotH} ${line} ${x(points.length - 1)},${pad.top + plotH}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full"
      role="img"
      aria-label={ariaLabel}
      preserveAspectRatio="none"
    >
      {/* Gridlines at quarters, so a value can be read off without a y-axis. */}
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <line
          key={f}
          x1={pad.left}
          x2={width - pad.right}
          y1={pad.top + plotH - f * plotH}
          y2={pad.top + plotH - f * plotH}
          className="stroke-slate-200 dark:stroke-slate-700"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
      ))}

      <polygon points={area} fill="url(#trendFill)" />
      <defs>
        <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#4f46e5" stopOpacity="0" />
        </linearGradient>
      </defs>

      <polyline
        points={line}
        fill="none"
        stroke="#4f46e5"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />

      {points.map((p, i) => (
        <g key={p.label}>
          <circle cx={x(i)} cy={y(p.value)} r="3" fill="#4f46e5" />
          <title>{`${p.label}: ${formatValue(p.value)}`}</title>
        </g>
      ))}

      {/* Only first, middle and last are labelled — twelve month labels at this
          width overlap into an unreadable smear. */}
      {[0, Math.floor(points.length / 2), points.length - 1]
        .filter((i, idx, arr) => arr.indexOf(i) === idx && points[i])
        .map((i) => (
          <text
            key={points[i].label}
            x={x(i)}
            y={height - 8}
            textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}
            className="fill-slate-500 text-[10px]"
          >
            {points[i].label}
          </text>
        ))}
    </svg>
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
    <ul className="space-y-3" role="img" aria-label={ariaLabel}>
      {items.map((item, index) => (
        <li key={item.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-medium text-slate-700 dark:text-slate-200">{item.label}</span>
            <span className="shrink-0 tabular-nums text-slate-600 dark:text-slate-300">
              {formatValue(item.value)}
              {item.hint ? <span className="ml-2 text-xs text-slate-400">{item.hint}</span> : null}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full transition-[width] duration-500"
              style={{
                // `max(2px, …)` so a tiny-but-non-zero value is still visible.
                // A bar of zero width reads as "no data", which is a different
                // and wrong fact.
                width: item.value > 0 ? `max(2px, ${(item.value / max) * 100}%)` : 0,
                backgroundColor: chartColor(index),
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
      className="flex items-center justify-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-400 dark:border-slate-700"
      style={{ height }}
    >
      Nothing to plot yet
    </div>
  );
}
