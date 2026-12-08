import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  ArrowLeft,
  CheckCircle2,
  FlaskConical,
  PanelRightClose,
  PanelRightOpen,
  Search,
  Settings2,
} from 'lucide-react';

import { BotLogs } from '@/components/bots/BotLogs.jsx';
import { BotSettingsPanel } from '@/components/bots/BotSettingsPanel.jsx';
import { EditorContext } from '@/components/bots/editor-context.js';
import { FlowNode } from '@/components/bots/FlowNode.jsx';
import { FlowEdge } from '@/components/bots/FlowEdge.jsx';
import { GROUPS, NODE_CATALOG } from '@/components/bots/node-catalog.js';
import { NodeConfig } from '@/components/bots/NodeConfig.jsx';
import { TestChat } from '@/components/bots/TestChat.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { useToast } from '@/components/ui/feedback.jsx';
import { ErrorState, LoadingState } from '@/components/ui/states.jsx';
import { formatDateTime } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';
import { useBot, useBotOptions, usePublishBot, useSaveFlow, useUpdateBot } from '@/lib/api/bots.js';

/**
 * The bot editor (Phase 38).
 *
 * ## Saving
 *
 * Every change is saved as the draft a moment after it is made — a flow is
 * drawn over many minutes and losing it to a closed tab is the worst thing
 * this screen could do. Publishing is the separate, deliberate act: it saves
 * whatever is pending, then makes the draft live.
 */

const EDGE_STYLE = { stroke: 'var(--color-brand-500)', strokeWidth: 1.5, strokeDasharray: '5 4' };
const AUTOSAVE_MS = 800;

/** React Flow's `nodeTypes`: every step renders through the one component. Module-level so it is stable. */
const nodeTypes = Object.fromEntries(Object.keys(NODE_CATALOG).map((type) => [type, FlowNode]));
const edgeTypes = { disconnectable: FlowEdge };

export function BotEditor() {
  const { id } = useParams();
  const bot = useBot(id);
  const [tab, setTab] = useState('editor');

  if (bot.isError) return <ErrorState error={bot.error} onRetry={bot.refetch} />;
  if (!bot.data) return <LoadingState label="Loading the bot…" className="min-h-[60dvh]" />;

  return (
    <ReactFlowProvider>
      <EditorShell bot={bot.data} tab={tab} setTab={setTab} />
    </ReactFlowProvider>
  );
}

function EditorShell({ bot, tab, setTab }) {
  const toast = useToast();
  const options = useBotOptions();
  const saveFlow = useSaveFlow(bot.id);
  const publish = usePublishBot();
  const updateBot = useUpdateBot(bot.id);
  const { screenToFlowPosition } = useReactFlow();
  // Phase 40.6: without bots:edit the flow is shown, not editable — the server
  // would refuse every save, and the test chat, which runs the draft.
  const can = useCan();
  const mayEdit = can('bots:edit');
  const mayPublish = can('bots:publish');

  const [nodes, setNodes, onNodesChange] = useNodesState(() => toNodes(bot.flow));
  const [edges, setEdges, onEdgesChange] = useEdgesState(() => toEdges(bot.flow));
  const [editing, setEditing] = useState(null);
  const [problems, setProblems] = useState(() => new Map());
  const [flowProblems, setFlowProblems] = useState([]);
  const [paletteOpen, setPaletteOpen] = useState(true);
  const [testing, setTesting] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [saveState, setSaveState] = useState('saved');
  const canvas = useRef(null);

  // --- autosave ------------------------------------------------------------------

  const serialised = useMemo(() => JSON.stringify(fromCanvas(nodes, edges)), [nodes, edges]);
  const lastSaved = useRef(serialised);
  const pending = useRef(null);

  const remember = useCallback((value) => {
    lastSaved.current = value;
  }, []);

  const flush = useCallback(async () => {
    clearTimeout(pending.current);
    const snapshot = serialised;
    if (!mayEdit || snapshot === lastSaved.current) return true;
    setSaveState('saving');
    try {
      await saveFlow.mutateAsync(JSON.parse(snapshot));
      // What was sent, not what is on screen now: edits made during the save are still pending.
      remember(snapshot);
      setSaveState('saved');
      return true;
    } catch (error) {
      setSaveState('error');
      toast.error(error.message, {
        description: error.requestId ? `Reference: ${error.requestId}` : undefined,
      });
      return false;
    }
  }, [serialised, saveFlow, toast, remember, mayEdit]);

  useEffect(() => {
    if (serialised === lastSaved.current) return undefined;
    setSaveState('unsaved');
    pending.current = setTimeout(() => void flush(), AUTOSAVE_MS);
    return () => clearTimeout(pending.current);
    // `flush` changes with `serialised`; the timer is what is debounced.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serialised]);

  // Leaving with unsaved work: the browser's own warning is the only one that can stop a closed tab.
  useEffect(() => {
    const warn = (event) => {
      if (serialised !== lastSaved.current) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [serialised]);

  // --- editing the graph ------------------------------------------------------------

  const addNode = useCallback(
    (type, position) => {
      const spec = NODE_CATALOG[type];
      const nodeId = `${type}_${Math.random().toString(36).slice(2, 8)}`;
      let at = position;
      if (!at) {
        const box = canvas.current?.getBoundingClientRect();
        at = box
          ? screenToFlowPosition({ x: box.left + box.width / 2 - 120, y: box.top + box.height / 2 - 60 })
          : { x: 200, y: 200 };
      }
      setNodes((current) => [
        ...current.map((node) => ({ ...node, selected: false })),
        { id: nodeId, type, position: at, data: spec.defaults?.() ?? {}, selected: true },
      ]);
      setEditing(nodeId);
    },
    [screenToFlowPosition, setNodes],
  );

  const onConnect = useCallback(
    (connection) => {
      if (connection.source === connection.target) return;
      const edge = edgeOf({
        source: connection.source,
        sourceHandle: connection.sourceHandle ?? 'next',
        target: connection.target,
      });
      // One outlet may lead to several steps (they run top to bottom); the same
      // connection drawn twice is kept once.
      setEdges((current) => (current.some((existing) => existing.id === edge.id) ? current : [...current, edge]));
    },
    [setEdges],
  );

  const isValidConnection = useCallback(
    (connection) =>
      connection.source !== connection.target &&
      nodes.find((node) => node.id === connection.target)?.type !== 'start',
    [nodes],
  );

  const removeNode = useCallback(
    (nodeId) => {
      setNodes((current) => current.filter((node) => node.id !== nodeId || node.type === 'start'));
      setEdges((current) => current.filter((edge) => edge.source !== nodeId && edge.target !== nodeId));
    },
    [setEdges, setNodes],
  );

  const removeEdge = useCallback(
    (edgeId) => {
      setEdges((current) => current.filter((edge) => edge.id !== edgeId));
    },
    [setEdges],
  );

  const duplicateNode = useCallback(
    (nodeId) => {
      setNodes((current) => {
        const original = current.find((node) => node.id === nodeId);
        if (!original || original.type === 'start') return current;
        const copyId = `${original.type}_${Math.random().toString(36).slice(2, 8)}`;
        return [
          ...current.map((node) => ({ ...node, selected: false })),
          {
            ...original,
            id: copyId,
            selected: true,
            position: { x: original.position.x + 40, y: original.position.y + 40 },
            data: structuredClone(original.data),
          },
        ];
      });
    },
    [setNodes],
  );

  const saveNode = (nodeId, data) => {
    const node = nodes.find((candidate) => candidate.id === nodeId);
    const outlets = new Set(NODE_CATALOG[node.type].outlets(data).map((outlet) => outlet.id));
    setNodes((current) =>
      current.map((candidate) => (candidate.id === nodeId ? { ...candidate, data } : candidate)),
    );
    // A removed button takes its connection with it.
    setEdges((current) =>
      current.filter((edge) => edge.source !== nodeId || outlets.has(edge.sourceHandle ?? 'next')),
    );
    setProblems((current) => {
      const next = new Map(current);
      next.delete(nodeId);
      return next;
    });
    setEditing(null);
  };

  const onDrop = (event) => {
    event.preventDefault();
    const type = event.dataTransfer.getData('application/x-bot-step');
    if (!NODE_CATALOG[type]) return;
    addNode(type, screenToFlowPosition({ x: event.clientX - 120, y: event.clientY - 30 }));
  };

  // --- publishing -----------------------------------------------------------------------

  const doPublish = async () => {
    if (!(await flush())) return;
    publish.mutate(bot.id, {
      onSuccess: () => {
        setProblems(new Map());
        setFlowProblems([]);
        toast.success(bot.status === 'PUBLISHED' ? 'Republished' : 'Published — the bot is live');
      },
      onError: (error) => {
        const details = Array.isArray(error.details) ? error.details : [];
        const byNode = new Map();
        const general = [];
        for (const detail of details) {
          if (nodes.some((node) => node.id === detail.field))
            {byNode.set(detail.field, detail.message.replace(/^[^:]+:\s*/, ''));}
          else general.push(detail.message);
        }
        setProblems(byNode);
        setFlowProblems(general);
        toast.error(error.message, {
          description:
            byNode.size > 0
              ? `${byNode.size} step${byNode.size === 1 ? ' needs' : 's need'} attention — marked in red.`
              : general[0],
        });
      },
    });
  };

  const variables = useMemo(() => availableVariables(nodes), [nodes]);
  const editingNode = nodes.find((node) => node.id === editing);
  const live = bot.status === 'PUBLISHED';
  const upToDate = live && !bot.hasUnpublishedChanges && saveState === 'saved';
  let publishLabel = live ? 'Republish' : 'Publish';
  if (publish.isPending) publishLabel = 'Publishing…';

  const context = useMemo(
    () => ({
      open: setEditing,
      remove: removeNode,
      removeEdge,
      duplicate: duplicateNode,
      problems,
      readOnly: !mayEdit,
    }),
    [removeNode, removeEdge, duplicateNode, problems, mayEdit],
  );

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col">
      {/* --- header ------------------------------------------------------------- */}
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-surface-raised px-4 py-2">
        <Link
          to="/app/bots"
          aria-label="Back to Bots"
          className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-sunken hover:text-ink"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </Link>
        <span
          className="grid size-8 shrink-0 place-items-center rounded-full bg-success-soft text-xs font-semibold text-success"
          aria-hidden="true"
        >
          {initials(bot.name)}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold text-ink">{bot.name}</h1>
          <p className="truncate text-xs text-ink-muted">
            {bot.triggerType === 'DEFAULT' ? (
              'Default bot — any message no keyword bot matched'
            ) : (
              <>
                Keywords: <span className="text-link">{bot.triggers.join(' · ') || 'none yet'}</span>
              </>
            )}
          </p>
        </div>

        <nav aria-label="Bot views" className="flex self-stretch">
          {[
            ['editor', 'Editor'],
            ['logs', 'Logs'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-current={tab === key ? 'page' : undefined}
              onClick={() => setTab(key)}
              className={`border-b-2 px-4 text-sm font-medium ${tab === key ? 'border-brand-500 text-link' : 'border-transparent text-ink-muted hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          {mayEdit ? <SaveIndicator state={saveState} /> : <span className="text-xs text-ink-muted">View only</span>}
          {bot.publishedAt ? (
            <span className="hidden text-xs text-ink-muted md:inline">
              Last published : {formatDateTime(bot.publishedAt)}
            </span>
          ) : null}
          {mayEdit ? (
            <>
              <Button variant="secondary" size="sm" onClick={() => setSettingsOpen(true)}>
                <Settings2 className="size-4" aria-hidden="true" />
                Settings
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setTesting((value) => !value)}
                aria-pressed={testing}
              >
                <FlaskConical className="size-4" aria-hidden="true" />
                Test
              </Button>
            </>
          ) : null}
          {mayPublish ? (
            <Button size="sm" onClick={doPublish} disabled={publish.isPending || upToDate}>
              {publishLabel}
            </Button>
          ) : null}
          {upToDate ? (
            <CheckCircle2 className="size-5 text-success" aria-label="Live and up to date" />
          ) : null}
        </div>
      </header>

      {flowProblems.length > 0 ? (
        <div role="alert" className="border-b border-danger/30 bg-danger-soft px-4 py-2 text-sm text-danger">
          {flowProblems.join(' ')}
        </div>
      ) : null}

      {tab === 'logs' ? (
        <div className="flex-1 overflow-y-auto">
          <BotLogs bot={bot} nodes={nodes} />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          {/* --- canvas ------------------------------------------------------------- */}
          <div
            ref={canvas}
            className="bot-canvas relative min-w-0 flex-1"
            onDrop={mayEdit ? onDrop : undefined}
            onDragOver={(event) => event.preventDefault()}
          >
            <EditorContext.Provider value={context}>
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                edgeTypes={edgeTypes}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={mayEdit ? onConnect : undefined}
                isValidConnection={isValidConnection}
                nodesDraggable={mayEdit}
                nodesConnectable={mayEdit}
                defaultEdgeOptions={{ type: 'disconnectable', style: EDGE_STYLE }}
                fitView
                fitViewOptions={{ maxZoom: 1, padding: 0.2 }}
                minZoom={0.2}
                deleteKeyCode={mayEdit ? ['Backspace', 'Delete'] : null}
                proOptions={{ hideAttribution: true }}
                aria-label="Bot flow"
              >
                <Background gap={18} size={1} color="var(--color-line-strong)" />
                <MiniMap
                  pannable
                  zoomable
                  position="bottom-left"
                  nodeColor="var(--color-brand-300)"
                  maskColor="rgb(0 0 0 / 0.06)"
                />
                <Controls position="bottom-right" />
              </ReactFlow>
            </EditorContext.Provider>

            {mayEdit ? (
            <button
              type="button"
              onClick={() => setPaletteOpen((value) => !value)}
              aria-label={paletteOpen ? 'Hide flow elements' : 'Show flow elements'}
              aria-expanded={paletteOpen}
              className="absolute right-3 top-3 z-10 rounded-lg border border-line bg-surface-raised p-1.5 text-ink-muted shadow-sm hover:text-ink"
            >
              {paletteOpen ? (
                <PanelRightClose className="size-4" aria-hidden="true" />
              ) : (
                <PanelRightOpen className="size-4" aria-hidden="true" />
              )}
            </button>
            ) : null}
          </div>

          {/* --- right side: test chat, or the palette ------------------------------- */}
          {mayEdit && testing ? <TestChat bot={bot} flush={flush} onClose={() => setTesting(false)} /> : null}
          {mayEdit && !testing && paletteOpen ? <Palette onAdd={(type) => addNode(type)} /> : null}
        </div>
      )}

      {mayEdit && editingNode && editingNode.type !== 'start' ? (
        <NodeConfig
          key={editingNode.id}
          node={editingNode}
          variables={variables}
          assignees={options.data?.assignees ?? []}
          agents={options.data?.agents ?? []}
          onClose={() => setEditing(null)}
          onSave={(data) => saveNode(editingNode.id, data)}
        />
      ) : null}

      {mayEdit && settingsOpen ? (
        <BotSettingsPanel
          bot={bot}
          saving={updateBot.isPending}
          error={updateBot.error}
          onClose={() => {
            updateBot.reset();
            setSettingsOpen(false);
          }}
          onSubmit={(values) =>
            updateBot.mutate(values, {
              onSuccess: () => {
                toast.success('Settings saved');
                setSettingsOpen(false);
              },
            })
          }
        />
      ) : null}
    </div>
  );
}

// =============================================================================

function Palette({ onAdd }) {
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();

  return (
    <aside
      aria-label="Flow elements"
      className="flex w-80 shrink-0 flex-col border-l border-line bg-surface-raised"
    >
      <div className="space-y-2 border-b border-line p-3">
        <h2 className="text-sm font-semibold text-ink">Flow Elements</h2>
        <label className="relative block">
          <span className="sr-only">Search flow elements</span>
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search"
            className="h-9 w-full rounded-lg border border-line-strong bg-surface-raised pl-8 pr-3 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          />
        </label>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-3">
        {GROUPS.map((group) => {
          const items = Object.entries(NODE_CATALOG).filter(
            ([, spec]) => spec.group === group.key && (!term || spec.label.toLowerCase().includes(term)),
          );
          if (items.length === 0) return null;
          return (
            <section key={group.key} aria-label={group.label}>
              <h3 className="mb-2 text-xs font-semibold text-ink">{group.label}</h3>
              <ul className="grid grid-cols-2 gap-2">
                {items.map(([type, spec]) => {
                  const Icon = spec.icon;
                  return (
                    <li key={type}>
                      <button
                        type="button"
                        draggable
                        onDragStart={(event) => {
                          event.dataTransfer.setData('application/x-bot-step', type);
                          event.dataTransfer.effectAllowed = 'move';
                        }}
                        onClick={() => onAdd(type)}
                        title={spec.description}
                        className="flex h-20 w-full flex-col items-center justify-center gap-2 rounded-lg border border-line bg-surface-raised px-2 text-center text-xs text-ink hover:border-brand-500 hover:shadow-sm"
                      >
                        <span className="grid size-7 place-items-center rounded-md bg-brand-50 text-brand-700">
                          <Icon className="size-4" aria-hidden="true" />
                        </span>
                        {spec.label}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
      <p className="border-t border-line px-3 py-2 text-xs text-ink-muted">
        Click to add, or drag onto the canvas. Connect an outlet to the next step.
      </p>
    </aside>
  );
}

function SaveIndicator({ state }) {
  const text = { saved: 'Draft saved', saving: 'Saving…', unsaved: 'Unsaved changes', error: 'Not saved' }[
    state
  ];
  return (
    <span aria-live="polite" className={`text-xs ${state === 'error' ? 'text-danger' : 'text-ink-muted'}`}>
      {text}
    </span>
  );
}

// =============================================================================

function edgeOf(edge) {
  return {
    id: `${edge.source}:${edge.sourceHandle ?? 'next'}->${edge.target}`,
    type: 'disconnectable',
    source: edge.source,
    sourceHandle: edge.sourceHandle ?? 'next',
    target: edge.target,
    style: EDGE_STYLE,
  };
}

function toNodes(flow) {
  return (flow?.nodes ?? []).map((node) => ({
    id: node.id,
    type: node.type,
    position: node.position ?? { x: 0, y: 0 },
    data: node.data ?? {},
    ...(node.type === 'start' ? { deletable: false } : {}),
  }));
}

function toEdges(flow) {
  return (flow?.edges ?? []).map(edgeOf);
}

function fromCanvas(nodes, edges) {
  return {
    nodes: nodes.map((node) => ({
      id: node.id,
      type: node.type,
      position: { x: Math.round(node.position.x), y: Math.round(node.position.y) },
      data: node.data ?? {},
    })),
    edges: edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      sourceHandle: edge.sourceHandle ?? 'next',
      target: edge.target,
    })),
  };
}

/** Every `{{variable}}` a message could use: built-ins plus what the steps save. */
function availableVariables(nodes) {
  const list = [
    { name: 'contact.name', source: 'Contact' },
    { name: 'contact.phone', source: 'Contact' },
    { name: 'trigger', source: 'The message that started the bot' },
    { name: 'lastMessage', source: 'The contact’s latest message' },
    { name: 'apiStatus', source: 'Last API call’s HTTP status' },
  ];
  for (const node of nodes) {
    const label = node.data?.label || NODE_CATALOG[node.type]?.label;
    if (node.data?.variable) list.push({ name: node.data.variable, source: label });
    if (node.type === 'send_form' && node.data?.variable) {
      for (const field of node.data.fields ?? [])
        {if (field.key) list.push({ name: `${node.data.variable  }.${  field.key}`, source: label });}
    }
    for (const mapping of node.data?.responseMappings ?? []) {
      if (mapping.variable) list.push({ name: mapping.variable, source: label });
    }
    for (const field of node.type === 'update_contact' ? (node.data?.fields ?? []) : []) {
      if (field.field) list.push({ name: `contact_${field.field}`, source: label });
    }
  }
  const seen = new Set();
  return list.filter((variable) => !seen.has(variable.name) && seen.add(variable.name));
}

function initials(name) {
  return (
    String(name)
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase())
      .join('') || 'B'
  );
}
