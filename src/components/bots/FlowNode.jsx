import { memo, useContext } from 'react';
import { Handle, Position } from '@xyflow/react';
import { AlertTriangle, Copy, Pencil, Play, Trash2 } from 'lucide-react';

import { EditorContext } from './editor-context.js';
import { NODE_CATALOG } from './node-catalog.js';

/**
 * One step on the canvas (Phase 38).
 *
 * Every outlet is its own row with its own handle, labelled with what it
 * means — "On Success", the button's label — because a step with three
 * anonymous dots on its edge forces the reader to open it to learn which dot
 * is which.
 */

const TONE_DOT = {
  success: 'bg-success',
  danger: 'bg-danger',
};

function FlowNodeImpl({ id, type, data, selected }) {
  const { open, remove, duplicate, problems, readOnly } = useContext(EditorContext);
  const spec = NODE_CATALOG[type];
  if (!spec) return null;

  if (type === 'start') return <StartNode selected={selected} />;

  const Icon = spec.icon;
  const outlets = spec.outlets(data ?? {});
  const problem = problems.get(id);
  const single = outlets.length === 1 && !outlets[0].label;
  let frame = 'border-line-strong';
  if (problem) frame = 'border-danger';
  if (selected) frame = 'border-brand-500 ring-2 ring-brand-500/30';

  return (
    <div
      className={`group w-60 rounded-xl border bg-surface-raised text-left shadow-sm transition-shadow ${frame}`}
      onDoubleClick={() => open(id)}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!size-3 !border-2 !border-surface-raised !bg-brand-500"
        aria-label={`Into ${data?.label || spec.label}`}
      />

      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <span className="grid size-6 shrink-0 place-items-center rounded-md bg-brand-50 text-brand-700">
          <Icon className="size-3.5" aria-hidden="true" />
        </span>
        <p className="min-w-0 flex-1 truncate text-xs font-semibold text-ink">{data?.label || spec.label}</p>
        {readOnly ? null : (
          <span className="nodrag flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
            <IconButton label="Edit step" onClick={() => open(id)} icon={Pencil} />
            <IconButton label="Duplicate step" onClick={() => duplicate(id)} icon={Copy} />
            <IconButton label="Delete step" onClick={() => remove(id)} icon={Trash2} danger />
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={() => open(id)}
        className="nodrag block w-full px-3 py-2 text-left text-[11px] leading-snug text-ink-muted hover:text-ink"
      >
        <span className="line-clamp-4 whitespace-pre-line" title={spec.summary?.(data ?? {})}>
          {spec.summary?.(data ?? {})}
        </span>
      </button>

      {problem ? (
        <p className="flex items-start gap-1.5 border-t border-line px-3 py-1.5 text-[11px] text-danger">
          <AlertTriangle className="mt-px size-3 shrink-0" aria-hidden="true" />
          <span>{problem}</span>
        </p>
      ) : null}

      {single ? (
        <Handle
          type="source"
          position={Position.Right}
          id={outlets[0].id}
          className="!size-3 !border-2 !border-surface-raised !bg-brand-500"
        />
      ) : (
        <ul className="space-y-1 border-t border-line px-2 py-2">
          {outlets.map((outlet) => (
            <li
              key={outlet.id}
              className="relative flex items-center justify-end gap-1.5 rounded-md bg-brand-50/60 px-2 py-1 text-[11px] font-medium text-ink"
            >
              <span className="truncate">{outlet.label}</span>
              <span
                className={`size-1.5 shrink-0 rounded-full ${TONE_DOT[outlet.tone] ?? 'bg-brand-500'}`}
                aria-hidden="true"
              />
              <Handle
                type="source"
                position={Position.Right}
                id={outlet.id}
                className="!-right-3.5 !size-3 !border-2 !border-surface-raised !bg-brand-500"
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StartNode({ selected }) {
  return (
    <div
      className={`grid size-14 place-items-center rounded-xl border bg-surface-raised shadow-sm ${
        selected ? 'border-brand-500 ring-2 ring-brand-500/30' : 'border-line-strong'
      }`}
      title="Start"
    >
      <Play className="size-6 fill-brand-500 text-brand-500" aria-hidden="true" />
      <span className="sr-only">Start</span>
      <Handle
        type="source"
        position={Position.Right}
        id="next"
        className="!size-3 !border-2 !border-surface-raised !bg-brand-500"
      />
    </div>
  );
}

function IconButton({ label, onClick, icon: Icon, danger = false }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={`rounded p-1 hover:bg-surface-sunken ${danger ? 'text-danger' : 'text-ink-muted hover:text-ink'}`}
    >
      <Icon className="size-3" aria-hidden="true" />
    </button>
  );
}

export const FlowNode = memo(FlowNodeImpl);
