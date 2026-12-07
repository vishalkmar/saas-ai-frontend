import { createContext } from 'react';

/**
 * What a step on the canvas can ask the editor to do (Phase 38). A context
 * rather than props on each node, because React Flow owns the node props.
 */
export const EditorContext = createContext({
  open: () => {},
  remove: () => {},
  removeEdge: () => {},
  duplicate: () => {},
  problems: new Map(),
  readOnly: false,
});
