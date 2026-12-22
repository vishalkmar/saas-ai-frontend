import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { useMemo, useState } from 'react';

import { EmptyState, ErrorState, SkeletonRows } from './states.jsx';

/**
 * A table with its three states and sorting built in (Phase 34, 34.01).
 *
 * Thirteen screens built tables by hand, each deciding separately how
 * loading, empty and failed look and whether a column sorts. Here: a loading
 * skeleton, an empty state that can say what to do next, the error with its
 * reference and a retry, and click-to-sort with `aria-sort` so a screen
 * reader hears the order. Wide tables scroll inside their card instead of
 * pushing the page sideways on a phone.
 *
 * @template Row
 * @param {object} props
 * @param {{key: string, header: import('react').ReactNode, render?: (row: Row) => import('react').ReactNode,
 *   sortValue?: (row: Row) => string|number|Date|null, align?: 'left'|'right', className?: string}[]} props.columns
 *   A column sorts when it has `sortValue`.
 * @param {Row[]|undefined} props.rows
 * @param {(row: Row) => string} props.rowKey
 * @param {string} props.caption   what the table lists, for screen readers
 * @param {boolean} [props.loading]
 * @param {Error|null} [props.error]
 * @param {() => void} [props.onRetry]
 * @param {{title: string, description?: string, action?: import('react').ReactNode}} [props.empty]
 * @param {{key: string, direction: 'asc'|'desc'}} [props.initialSort]
 */
export function DataTable({
  columns,
  rows,
  rowKey,
  caption,
  loading = false,
  error = null,
  onRetry,
  empty = { title: 'Nothing here yet' },
  initialSort,
  className = '',
}) {
  const [sort, setSort] = useState(initialSort ?? null);

  const sorted = useMemo(() => {
    if (!rows || !sort) return rows ?? [];
    const column = columns.find((c) => c.key === sort.key);
    if (!column?.sortValue) return rows;
    const factor = sort.direction === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const x = column.sortValue(a);
      const y = column.sortValue(b);
      // Blanks last in either direction: a missing date is not "oldest".
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      if (x < y) return -1 * factor;
      if (x > y) return 1 * factor;
      return 0;
    });
  }, [rows, sort, columns]);

  if (error) return <ErrorState error={error} onRetry={onRetry} />;
  if (loading) return <SkeletonRows rows={5} />;
  if (!rows || rows.length === 0) {
    return <EmptyState title={empty.title} description={empty.description} action={empty.action} />;
  }

  const toggle = (key) =>
    setSort((current) =>
      current?.key === key
        ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: 'asc' },
    );

  return (
    <div className={`overflow-x-auto ${className}`} data-flush>
      <table className="w-full min-w-max text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-line bg-surface-sunken/60 text-xs uppercase tracking-wide text-ink-muted">
          <tr>
            {columns.map((column) => {
              const active = sort?.key === column.key;
              const ariaSort = active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined;
              const Icon = active ? (sort.direction === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown;
              const align = column.align === 'right' ? 'text-right' : 'text-left';
              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={ariaSort}
                  className={`px-4 py-2.5 font-medium ${align}`}
                >
                  {column.sortValue ? (
                    <button
                      type="button"
                      onClick={() => toggle(column.key)}
                      className={`inline-flex items-center gap-1 uppercase hover:text-ink ${active ? 'text-ink' : ''}`}
                    >
                      {column.header}
                      <Icon className={`size-3.5 ${active ? '' : 'opacity-40'}`} aria-hidden="true" />
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {sorted.map((row) => (
            <tr key={rowKey(row)} className="hover:bg-surface-sunken/50">
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={`px-4 py-3 text-ink ${column.align === 'right' ? 'text-right tabular-nums' : ''} ${column.className ?? ''}`}
                >
                  {column.render ? column.render(row) : row[column.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
