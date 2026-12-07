import { memo, useContext } from 'react';
import { BaseEdge, getBezierPath } from '@xyflow/react';
import { X } from 'lucide-react';

import { EditorContext } from './editor-context.js';

function FlowEdgeImpl(props) {
  const { removeEdge, readOnly } = useContext(EditorContext);
  const [path, x, y] = getBezierPath(props);
  return (
    <>
      <BaseEdge
        id={props.id}
        path={path}
        style={props.style}
        markerStart={props.markerStart}
        markerEnd={props.markerEnd}
        interactionWidth={28}
      />
      {!readOnly ? (
        <foreignObject x={x - 16} y={y - 16} width={32} height={32} className="bot-edge-remove">
          <button
            type="button"
            aria-label={`Disconnect ${props.source} to ${props.target}`}
            title="Disconnect nodes"
            className="nodrag nopan flex size-8 items-center justify-center rounded-full border border-danger/40 bg-surface-raised text-danger shadow-md hover:bg-danger-soft focus:outline-none focus:ring-2 focus:ring-brand-500"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              removeEdge(props.id);
            }}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </foreignObject>
      ) : null}
    </>
  );
}

export const FlowEdge = memo(FlowEdgeImpl);
