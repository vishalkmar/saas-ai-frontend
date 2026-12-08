import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { FeedbackProvider } from '@/components/ui/feedback.jsx';

import { a11yViolations } from './a11y.js';

// Phase 40.6: these screens hide what the viewer may not do; this file is
// about the screen itself, so the viewer here may do everything.
const viewer = vi.hoisted(() => ({ denied: [] }));
vi.mock('@/lib/permissions.js', async (original) => ({
  ...(await original()),
  useCan: () => (permission) => !viewer.denied.includes(permission),
}));

/**
 * Phase 38 — the Bots list, the Create Bot panel and the flow editor.
 *
 * What matters: the list says what starts each bot and whether it is live;
 * Create Bot will not submit without what the runtime needs; the editor shows
 * a flow's steps with their outlets, adds a step from the palette, and points
 * at the exact step a failed publish complained about.
 */

// React Flow measures the canvas; jsdom has no layout engine.
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  globalThis.DOMMatrixReadOnly ??= class {
    constructor() {
      this.m22 = 1;
    }
  };
});

const calls = vi.hoisted(() => ({ created: [], saved: [], published: [] }));
const state = vi.hoisted(() => ({ bots: [], bot: null, publishError: null }));

vi.mock('@/lib/api/bots.js', async (importOriginal) => {
  const actual = await importOriginal();
  const mutation = (fn) => ({
    mutate: (arg, options) => {
      try {
        const result = fn(arg);
        options?.onSuccess?.(result);
      } catch (error) {
        options?.onError?.(error);
      }
    },
    mutateAsync: async (arg) => fn(arg),
    reset: () => {},
    isPending: false,
    isError: false,
    error: null,
  });
  return {
    ...actual,
    useBots: () => ({ isLoading: false, error: null, data: state.bots }),
    useBot: () => ({ isLoading: false, isError: false, data: state.bot }),
    useBotOptions: () => ({
      data: {
        channels: [{ id: 'int-1', channelType: 'WHATSAPP', name: '+91 90000 00000', status: 'CONNECTED' }],
        assignees: [{ id: 'u-1', name: 'Moksha' }],
      },
    }),
    useBotSessions: () => ({ isLoading: false, error: null, data: [] }),
    useCreateBot: () =>
      mutation((body) => {
        calls.created.push(body);
        return { data: { id: 'new-bot' } };
      }),
    useSaveFlow: () =>
      mutation((flow) => {
        calls.saved.push(flow);
        return { data: state.bot };
      }),
    useUpdateBot: () => mutation(() => ({ data: state.bot })),
    usePublishBot: () =>
      mutation((id) => {
        calls.published.push(id);
        if (state.publishError) throw state.publishError;
        return { data: state.bot };
      }),
    useUnpublishBot: () => mutation(() => ({})),
    useDuplicateBot: () => mutation(() => ({})),
    useDeleteBot: () => mutation(() => ({})),
    useTestApi: () => ({ ...mutation(() => ({ ok: true, status: 200, body: {}, durationMs: 5 })), data: undefined }),
  };
});

const { BotsPage } = await import('@/pages/tenant/BotsPage.jsx');
const { BotEditor } = await import('@/pages/tenant/BotEditor.jsx');

const BOT = {
  id: 'bot-1',
  name: 'Muscat (All women)',
  channelType: 'WHATSAPP',
  channelLabel: 'WhatsApp',
  triggerType: 'KEYWORD',
  triggers: ['Hello! Can I get more info on this only women trip?'],
  matchMode: 'exact',
  allChannels: true,
  integrationIds: [],
  completionWaitMinutes: 1,
  status: 'PUBLISHED',
  version: 3,
  publishedAt: '2026-10-01T07:09:00Z',
  hasUnpublishedChanges: false,
  sessions7d: 29,
  updatedAt: '2026-11-13T05:52:00Z',
};

const FLOW = {
  nodes: [
    { id: 'start', type: 'start', position: { x: 0, y: 0 }, data: {} },
    { id: 'greet', type: 'send_text', position: { x: 200, y: 0 }, data: { text: 'Thank you for showing interest.' } },
    { id: 'api', type: 'api_call', position: { x: 500, y: 0 }, data: { method: 'GET', url: '' } },
  ],
  edges: [{ id: 'start:next', source: 'start', sourceHandle: 'next', target: 'greet' }],
};

const at = (path, element, route) =>
  render(
    <FeedbackProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={route ?? path} element={element} />
          <Route path="/app/bots/:id" element={<p>editor for the new bot</p>} />
        </Routes>
      </MemoryRouter>
    </FeedbackProvider>,
  );

beforeEach(() => {
  calls.created = [];
  calls.saved = [];
  calls.published = [];
  state.bots = [BOT, { ...BOT, id: 'bot-2', name: 'Salalah GCC', status: 'DRAFT', sessions7d: 0, triggers: ['Hello! I want to know more'] }];
  state.bot = { ...BOT, flow: FLOW };
  state.publishError = null;
  viewer.denied = [];
});

describe('the Bots list', () => {
  it('shows each bot’s channel, trigger, sessions and status', async () => {
    const { container } = at('/app/bots', <BotsPage />);

    const table = screen.getByRole('table', { name: 'Bots' });
    const first = within(table).getByRole('link', { name: /Muscat/ }).closest('tr');
    expect(within(first).getByText('WhatsApp')).toBeInTheDocument();
    expect(within(first).getByText(/only women trip/)).toBeInTheDocument();
    expect(within(first).getByText('29')).toBeInTheDocument();
    expect(within(first).getByText('Published')).toBeInTheDocument();
    expect(within(first).getByText('All Channels')).toBeInTheDocument();

    const second = within(table).getByRole('link', { name: /Salalah/ }).closest('tr');
    expect(within(second).getByText('Draft')).toBeInTheDocument();
    expect(screen.getByText(/Showing 1 – 2 of/)).toBeInTheDocument();

    expect(await a11yViolations(container)).toEqual([]);
  });

  it('will not create a bot without what it needs, then creates it and opens the editor', async () => {
    const user = userEvent.setup();
    at('/app/bots', <BotsPage />);

    await user.click(screen.getByRole('button', { name: /Create New Bot/ }));
    const panel = screen.getByRole('dialog', { name: 'Create Bot' });
    await user.click(within(panel).getByRole('button', { name: 'Submit' }));

    expect(calls.created).toEqual([]);
    expect(within(panel).getByText('Enter the bot name.')).toBeInTheDocument();
    expect(within(panel).getByText('Choose where the bot runs.')).toBeInTheDocument();

    await user.type(within(panel).getByLabelText(/Bot Name/), 'Oman women trip');
    await user.selectOptions(within(panel).getByLabelText(/Channel Type/), 'WHATSAPP');
    expect(within(panel).getByRole('switch', { name: /All WhatsApp channels/ })).toHaveAttribute('aria-checked', 'true');
    await user.selectOptions(within(panel).getByLabelText(/Bot Type/), 'KEYWORD');
    // A phrase typed but not yet added still counts.
    await user.type(within(panel).getByLabelText('Add a trigger phrase'), 'Hello! Oman info please');
    await user.click(within(panel).getByRole('button', { name: 'Submit' }));

    expect(calls.created).toEqual([
      {
        name: 'Oman women trip',
        channelType: 'WHATSAPP',
        triggerType: 'KEYWORD',
        triggers: ['Hello! Oman info please'],
        matchMode: 'exact',
        allChannels: true,
        integrationIds: [],
        completionWaitMinutes: 1,
      },
    ]);
    expect(await screen.findByText('editor for the new bot')).toBeInTheDocument();
  });

  it('asks for specific channels when "all" is switched off', async () => {
    const user = userEvent.setup();
    at('/app/bots', <BotsPage />);

    await user.click(screen.getByRole('button', { name: /Create New Bot/ }));
    const panel = screen.getByRole('dialog', { name: 'Create Bot' });
    await user.selectOptions(within(panel).getByLabelText(/Channel Type/), 'WHATSAPP');
    await user.click(within(panel).getByRole('switch'));

    expect(within(panel).getByRole('checkbox', { name: /\+91 90000 00000/ })).toBeInTheDocument();
  });
});

describe('the flow editor', () => {
  it('draws the steps with their outlets, and the palette of elements', () => {
    at('/app/bots/bot-1', <BotEditor />, '/app/bots/:id');

    expect(screen.getByRole('heading', { name: 'Muscat (All women)' })).toBeInTheDocument();
    expect(screen.getByText(/only women trip/)).toBeInTheDocument();
    expect(screen.getByText('Thank you for showing interest.')).toBeInTheDocument();
    // Named outlets: both the Send Text step and the API call have a success
    // and a failure path.
    expect(screen.getAllByText('On Success')).toHaveLength(2);
    expect(screen.getAllByText('On Failure')).toHaveLength(2);

    const palette = screen.getByRole('complementary', { name: 'Flow elements' });
    for (const label of ['Send Text', 'Ask Button Option', 'Condition', 'Delay', 'API Call', 'Assign Conversation', 'Add Note']) {
      expect(within(palette).getByRole('button', { name: label })).toBeInTheDocument();
    }
    // Live and unchanged: nothing to republish.
    expect(screen.getByRole('button', { name: 'Republish' })).toBeDisabled();
  });

  it('shows the flow without a way to change it to somebody who may only look', () => {
    viewer.denied = ['bots:edit', 'bots:publish'];
    at('/app/bots/bot-1', <BotEditor />, '/app/bots/:id');

    expect(screen.getByText('Thank you for showing interest.')).toBeInTheDocument();
    expect(screen.getByText('View only')).toBeInTheDocument();
    expect(screen.queryByRole('complementary', { name: 'Flow elements' })).not.toBeInTheDocument();
    for (const name of ['Republish', 'Settings', 'Test']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('lets somebody who may edit but not publish keep working on the draft', () => {
    viewer.denied = ['bots:publish'];
    at('/app/bots/bot-1', <BotEditor />, '/app/bots/:id');

    expect(screen.getByRole('complementary', { name: 'Flow elements' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Republish' })).not.toBeInTheDocument();
  });

  it('adds a step from the palette and opens its settings', async () => {
    const user = userEvent.setup();
    at('/app/bots/bot-1', <BotEditor />, '/app/bots/:id');

    await user.click(within(screen.getByRole('complementary', { name: 'Flow elements' })).getByRole('button', { name: 'API Call' }));
    const dialog = screen.getByRole('dialog', { name: /API Call/ });
    expect(within(dialog).getByLabelText('HTTP Method')).toHaveValue('GET');
    expect(within(dialog).getByRole('button', { name: 'Add Headers' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Add Query Params' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Test API' })).toBeDisabled();

    await user.type(within(dialog).getByLabelText(/^URL/), 'https://api.example.com/trips');
    expect(within(dialog).getByRole('button', { name: 'Test API' })).toBeEnabled();
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(screen.getByText('GET https://api.example.com/trips')).toBeInTheDocument();
  });

  it('marks the step a failed publish complained about', async () => {
    const user = userEvent.setup();
    state.bot = { ...state.bot, status: 'DRAFT', hasUnpublishedChanges: true };
    state.publishError = Object.assign(new Error('This bot is not ready to publish.'), {
      details: [{ field: 'api', message: 'API Call: add the URL.' }],
    });
    at('/app/bots/bot-1', <BotEditor />, '/app/bots/:id');

    await user.click(screen.getByRole('button', { name: 'Publish' }));

    expect(calls.published).toEqual(['bot-1']);
    expect(await screen.findByText('add the URL.')).toBeInTheDocument();
  });
});
