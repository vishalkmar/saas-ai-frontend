import { useState } from 'react';

/**
 * Charts for the usage pages (Phase 48.10), following the dataviz rules: thin
 * marks with a 2px gap between fills, one axis, a legend for every stacked
 * series and direct labels where they fit, a hover/focus tooltip on every
 * mark, and the numbers always one click away in the card's table view.
 * Colours are the `--viz-*` slots, assigned by a fixed key order, never by rank.
 */

/**
 * Columns over time, stacked by series (≤ 6; callers fold the rest).
 *
 * @param {object} props
 * @param {Array<{ label: string, values: Record<string, number> }>} props.points
 * @param {Array<{ key: string, label: string }>} props.series  fixed order → fixed colour
 * @param {(value: number) => string} props.formatValue
 * @param {number|null} [props.limit]  drawn as a labelled reference line
 * @param {string} props.ariaLabel
 */
export function StackedColumns({ points, series, formatValue, limit = null, ariaLabel, height = 220 }) {
  const [active, setActive] = useState(null);
  const totals = points.map((point) => series.reduce((sum, item) => sum + (point.values[item.key] ?? 0), 0));
  const max = Math.max(1, ...totals, limit ?? 0) * 1.08;
  const width = Math.max(points.length * 14, 280);
  const gap = 2;
  const columnWidth = Math.max(4, width / Math.max(points.length, 1) - 4);
  const y = (value) => height - (value / max) * height;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${width} ${height + 18}`} className="h-auto w-full" role="group" aria-label={ariaLabel}>
        <line x1="0" x2={width} y1={height} y2={height} className="stroke-line" strokeWidth="1" />
        {limit ? (
          <g>
            <line x1="0" x2={width} y1={y(limit)} y2={y(limit)} className="stroke-ink-subtle" strokeWidth="1" strokeDasharray="4 3" />
            <text x={width - 2} y={y(limit) - 4} textAnchor="end" className="fill-ink-muted text-[10px]">
              Limit {formatValue(limit)}
            </text>
          </g>
        ) : null}
        {points.map((point, index) => {
          let base = height;
          const x = index * (width / points.length) + 2;
          return (
            <g
              key={point.label}
              tabIndex={0}
              role="img"
              aria-label={`${point.label}: ${formatValue(totals[index])}`}
              onMouseEnter={() => setActive(index)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
              className="outline-none"
            >
              <rect x={x - 2} y="0" width={columnWidth + 4} height={height} fill="transparent" />
              {series.map((item, seriesIndex) => {
                const value = point.values[item.key] ?? 0;
                if (!value) return null;
                const h = Math.max(1, (value / max) * height - gap);
                base -= h + gap;
                return (
                  <rect
                    key={item.key}
                    x={x}
                    y={base + gap}
                    width={columnWidth}
                    height={h}
                    rx="2"
                    style={{ fill: `var(--viz-${(seriesIndex % 8) + 1})` }}
                    opacity={active === null || active === index ? 1 : 0.55}
                  />
                );
              })}
            </g>
          );
        })}
        {points.length ? (
          <>
            <text x="2" y={height + 14} className="fill-ink-subtle text-[10px]">
              {points[0].label}
            </text>
            <text x={width - 2} y={height + 14} textAnchor="end" className="fill-ink-subtle text-[10px]">
              {points.at(-1).label}
            </text>
          </>
        ) : null}
      </svg>

      {active !== null ? (
        <div className="pointer-events-none absolute left-2 top-2 rounded-lg border border-line bg-surface-raised px-3 py-2 text-xs shadow-lg" role="status">
          <p className="font-medium text-ink">{points[active].label}</p>
          {series.map((item, seriesIndex) =>
            points[active].values[item.key] ? (
              <p key={item.key} className="flex items-center gap-2 text-ink-muted">
                <span className="size-2 rounded-sm" style={{ background: `var(--viz-${(seriesIndex % 8) + 1})` }} aria-hidden="true" />
                {item.label}: <span className="tabular-nums text-ink">{formatValue(points[active].values[item.key])}</span>
              </p>
            ) : null,
          )}
          <p className="mt-1 border-t border-line pt-1 text-ink">Total {formatValue(totals[active])}</p>
        </div>
      ) : null}

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Legend">
        {series.map((item, seriesIndex) => (
          <li key={item.key} className="flex items-center gap-1.5 text-ink-muted">
            <span className="size-2.5 rounded-sm" style={{ background: `var(--viz-${(seriesIndex % 8) + 1})` }} aria-hidden="true" />
            {item.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Parts of a whole compared with each other: one bar per part, largest first,
 * one hue, the name and the value written beside every bar.
 *
 * @param {object} props
 * @param {Array<{ key: string, label: string, value: number, note?: string }>} props.rows
 * @param {(value: number) => string} props.formatValue
 * @param {string} props.ariaLabel
 */
export function RankedBars({ rows, formatValue, ariaLabel, limitRows = 8 }) {
  const sorted = [...rows].sort((a, b) => b.value - a.value);
  const shown = sorted.slice(0, limitRows);
  const rest = sorted.slice(limitRows).reduce((sum, row) => sum + row.value, 0);
  if (rest > 0) shown.push({ key: 'other', label: `${sorted.length - limitRows} more`, value: rest });
  const max = Math.max(1, ...shown.map((row) => row.value));
  const total = sorted.reduce((sum, row) => sum + row.value, 0);

  return (
    <ul className="space-y-2.5" aria-label={ariaLabel}>
      {shown.map((row) => (
        <li key={row.key} className="text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-ink" title={row.label}>
              {row.label}
              {row.note ? <span className="ml-1.5 text-xs text-ink-subtle">{row.note}</span> : null}
            </span>
            <span className="shrink-0 tabular-nums text-ink-muted">
              {formatValue(row.value)}
              {total ? <span className="ml-1.5 text-xs text-ink-subtle">{Math.round((row.value / total) * 100)}%</span> : null}
            </span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-surface-sunken">
            <div className="h-full rounded-full" style={{ width: `${(row.value / max) * 100}%`, background: 'var(--viz-1)' }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
