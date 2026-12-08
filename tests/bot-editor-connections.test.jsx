import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { FeedbackProvider } from '@/components/ui/feedback.jsx';

// Phase 40.6: this file is about editing, so the viewer here may edit.
vi.mock('@/lib/permissions.js', async (original) => ({ ...(await original()), useCan: () => () => true }));

const state = vi.hoisted(() => ({ bot: null, save: vi.fn().mockResolvedValue({}) }));
vi.mock('@/lib/api/bots.js', () => ({
  useBot: () => ({ data: state.bot }),
  useBotOptions: () => ({ data: {} }),
  useSaveFlow: () => ({ mutateAsync: state.save }),
  usePublishBot: () => ({}),
  useUpdateBot: () => ({}),
  useBotSessions: () => ({ data: [] }),
  useTestApi: () => ({}),
  useReplyTest: () => ({}),
  useStartTest: () => ({}),
  useTestSession: () => ({}),
  BOT_TYPES: [],
  CHANNEL_LABELS: {},
}));
// jsdom has no canvas measurement. Render the configured custom edges at fixed
// coordinates while retaining the editor's real React Flow state and autosave.
vi.mock('@xyflow/react', async (load) => {
  const actual = await load();
  return {
    ...actual,
    ReactFlow: ({ nodes, edges, edgeTypes }) => (
      <div>
        {nodes.map((node) => (
          <p key={node.id}>{node.data.label || node.id}</p>
        ))}
        <svg>
          {edges.map((edge) => {
            const Edge = edgeTypes[edge.type];
            return (
              <g key={edge.id}>
                <Edge
                  {...edge}
                  sourceX={0}
                  sourceY={0}
                  targetX={300}
                  targetY={0}
                  sourcePosition={actual.Position.Right}
                  targetPosition={actual.Position.Left}
                />
              </g>
            );
          })}
        </svg>
      </div>
    ),
  };
});
const { BotEditor } = await import('@/pages/tenant/BotEditor.jsx');
const mount = () =>
  render(
    <FeedbackProvider>
      <MemoryRouter initialEntries={['/app/bots/bot-1']}>
        <Routes>
          <Route path="/app/bots/:id" element={<BotEditor />} />
        </Routes>
      </MemoryRouter>
    </FeedbackProvider>,
  );

it('autosaves a disconnected edge and keeps both nodes after reopening the editor', async () => {
  const user = userEvent.setup();
  const nodes = [
    { id: 'start', type: 'start', position: { x: 0, y: 0 }, data: {} },
    {
      id: 'media',
      type: 'send_media',
      position: { x: 200, y: 0 },
      data: { label: 'My PDF', mediaType: 'document', mediaKey: 'asset.pdf' },
    },
    { id: 'end', type: 'send_text', position: { x: 500, y: 0 }, data: { label: 'Thank you', text: 'Done' } },
  ];
  state.bot = {
    id: 'bot-1',
    name: 'Connection test',
    status: 'DRAFT',
    triggers: [],
    flow: {
      nodes,
      edges: [
        { id: 'first', source: 'start', target: 'media', sourceHandle: 'next' },
        { id: 'second', source: 'media', target: 'end', sourceHandle: 'next' },
      ],
    },
  };
  const first = mount();
  await user.click(screen.getByRole('button', { name: 'Disconnect start to media' }));
  expect(screen.getByText('My PDF')).toBeInTheDocument();
  expect(screen.getByText('Thank you')).toBeInTheDocument();
  await waitFor(() => expect(state.save).toHaveBeenCalledOnce(), { timeout: 2500 });
  const saved = state.save.mock.calls[0][0];
  expect(saved.nodes).toEqual(nodes);
  expect(saved.edges).toEqual([{ id: 'media:next->end', source: 'media', target: 'end', sourceHandle: 'next' }]);
  first.unmount();
  state.bot = { ...state.bot, flow: saved };
  mount();
  expect(screen.queryByRole('button', { name: 'Disconnect start to media' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Disconnect media to end' })).toBeInTheDocument();
  expect(screen.getByText('My PDF')).toBeInTheDocument();
});
