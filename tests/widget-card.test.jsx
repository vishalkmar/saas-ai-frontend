import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Phase 40.6: these screens hide what the viewer may not do; this file is
// about the screen itself, so the viewer here may do everything.
vi.mock('@/lib/permissions.js', async (original) => ({ ...(await original()), useCan: () => () => true }));

/**
 * The website widget screen (module 25.06).
 *
 * The screen's whole job is to produce a snippet somebody pastes into their own
 * site, so the tests are about the things that decide whether that goes well:
 *
 * - the snippet is there, complete, and carries the key;
 * - the key is shown rather than hidden, because it is public by design;
 * - changing the allowed domains warns *before* saving that the old snippet
 *   will stop working;
 * - "installed" reflects whether the script has actually run;
 * - a domain is normalised as it is added, so the list shows what will be
 *   stored rather than what was typed.
 */

const calls = vi.hoisted(() => ({ configured: [], disabled: 0 }));
const state = vi.hoisted(() => ({ settings: null, configureError: null }));

vi.mock('@/lib/api/integrations.js', () => ({
  integrationKeys: { all: ['integrations'] },
  useWidgetSettings: () => ({ isLoading: false, isError: false, data: state.settings }),
  useConfigureWidget: () => ({
    mutate: (body) => calls.configured.push(body),
    isPending: false,
    isError: Boolean(state.configureError),
    isSuccess: false,
    error: state.configureError,
  }),
  useDisableWidget: () => ({
    mutate: () => {
      calls.disabled += 1;
    },
    isPending: false,
  }),
}));

const { WidgetCard } = await import('@/components/WidgetCard.jsx');

const AGENTS = [
  { id: 'agent-1', name: 'Support' },
  { id: 'agent-2', name: 'Sales' },
];

const APPEARANCE = {
  title: 'Ask us anything',
  subtitle: 'We usually reply straight away',
  greeting: 'Hello — what can I help you with?',
  placeholder: 'Type your question…',
  primaryColor: '#2563eb',
  position: 'right',
  launcherLabel: 'Chat',
  showBranding: true,
};

const CONFIGURED = {
  configured: true,
  publicKey: 'pk_web_2f8c4a1d9e7b3c5a6d8f0e2b4c6a8d0f',
  agent: { id: 'agent-1', name: 'Support' },
  allowedDomains: ['example.com'],
  appearance: APPEARANCE,
  installed: true,
  lastUsedAt: '2026-01-04T10:00:00.000Z',
};

function renderCard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <WidgetCard agents={AGENTS} />
    </QueryClientProvider>,
  );
}

/** The registered-websites list, not the prose that mentions the same names. */
function domainList() {
  return screen.getByRole('list', { name: /allowed websites/i });
}

beforeEach(() => {
  calls.configured.length = 0;
  calls.disabled = 0;
  state.settings = { configured: false, appearance: APPEARANCE, allowedDomains: [] };
  state.configureError = null;
});

describe('turning the widget on', () => {
  it('will not save without a website to run on', async () => {
    /*
     * A key locked to nothing is a key with no protection at all. The server
     * refuses it; the button should not let somebody get that far.
     */
    renderCard();

    expect(screen.getByRole('button', { name: /turn on the widget/i })).toBeDisabled();
  });

  it('sends the agent, the domains and the appearance together', async () => {
    const user = userEvent.setup();
    renderCard();

    await user.type(screen.getByLabelText(/add a website/i), 'example.com');
    await user.click(screen.getByRole('button', { name: /^add$/i }));
    await user.selectOptions(screen.getByLabelText(/answered by/i), 'agent-2');
    await user.click(screen.getByRole('button', { name: /turn on the widget/i }));

    expect(calls.configured).toHaveLength(1);
    expect(calls.configured[0].agentId).toBe('agent-2');
    expect(calls.configured[0].allowedDomains).toEqual(['example.com']);
    expect(calls.configured[0].appearance.primaryColor).toBe('#2563eb');
    // The domains are their own field, not smuggled into the appearance blob.
    expect(calls.configured[0].appearance.allowedDomains).toBeUndefined();
  });

  it('normalises a pasted URL as it is added', async () => {
    // Somebody copies the address bar. The list should show what will be
    // stored, not what was pasted.
    const user = userEvent.setup();
    renderCard();

    await user.type(screen.getByLabelText(/add a website/i), 'https://Shop.Example.com/pricing');
    await user.click(screen.getByRole('button', { name: /^add$/i }));

    expect(within(domainList()).getByText('shop.example.com')).toBeInTheDocument();
  });

  it('does not add the same website twice', async () => {
    const user = userEvent.setup();
    renderCard();

    const input = screen.getByLabelText(/add a website/i);
    await user.type(input, 'example.com');
    await user.click(screen.getByRole('button', { name: /^add$/i }));
    await user.type(input, 'example.com');
    await user.click(screen.getByRole('button', { name: /^add$/i }));

    expect(within(domainList()).getAllByText('example.com')).toHaveLength(1);
  });

  it('reports a field the server rejected against that field', async () => {
    state.configureError = {
      message: 'That is not valid.',
      details: [{ path: 'appearance.primaryColor', message: 'Use a colour like #2563eb.' }],
    };

    renderCard();

    expect(screen.getByText(/use a colour like/i)).toBeInTheDocument();
  });
});

describe('the snippet', () => {
  beforeEach(() => {
    state.settings = CONFIGURED;
  });

  it('carries the key, and shows it rather than hiding it', () => {
    /*
     * Every other credential in this product is write-only. This one is not,
     * and deliberately: it is in the page source of the customer's own site,
     * so hiding it here would protect nothing and would mean re-issuing a key
     * and re-editing a website every time somebody loses their snippet.
     */
    renderCard();

    const snippet = screen.getByText(/<script src=/i);
    expect(snippet).toHaveTextContent(CONFIGURED.publicKey);
    expect(snippet).toHaveTextContent('/v1/widget/widget.js');
    expect(snippet).toHaveTextContent('data-key');
  });

  it('says the key is safe to publish, because somebody will wonder', () => {
    renderCard();

    expect(screen.getByText(/safe to publish/i)).toBeInTheDocument();
  });

  it('is absent until the widget exists', () => {
    state.settings = { configured: false, appearance: APPEARANCE, allowedDomains: [] };
    renderCard();

    expect(screen.queryByText(/<script src=/i)).not.toBeInTheDocument();
  });
});

describe('changing what is already live', () => {
  beforeEach(() => {
    state.settings = CONFIGURED;
  });

  it('warns before saving that a domain change breaks the current snippet', async () => {
    /*
     * The warning has to come *before* the save. Finding out afterwards means
     * a website that has silently gone quiet.
     */
    const user = userEvent.setup();
    renderCard();

    expect(screen.queryByText(/issues a new key/i)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/add a website/i), 'other.com');
    await user.click(screen.getByRole('button', { name: /^add$/i }));

    expect(screen.getByText(/issues a new key/i)).toBeInTheDocument();
  });

  it('does not warn when only the appearance changes', async () => {
    const user = userEvent.setup();
    renderCard();

    const title = screen.getByLabelText(/^title$/i);
    await user.clear(title);
    await user.type(title, 'Talk to us');

    expect(screen.queryByText(/issues a new key/i)).not.toBeInTheDocument();
  });

  it('removes a website from the list', async () => {
    const user = userEvent.setup();
    renderCard();

    await user.click(screen.getByRole('button', { name: /remove example\.com/i }));

    expect(within(domainList()).queryByText('example.com')).not.toBeInTheDocument();
  });

  it('turns the widget off', async () => {
    const user = userEvent.setup();
    renderCard();

    await user.click(screen.getByRole('button', { name: /turn off/i }));

    expect(calls.disabled).toBe(1);
  });
});

describe('whether it is actually installed', () => {
  it('says so when the script has run on a page', () => {
    state.settings = CONFIGURED;
    renderCard();

    const card = screen.getByRole('region', { name: /website widget/i });
    expect(within(card).getByText(/live on your site/i)).toBeInTheDocument();
  });

  it('distinguishes "not installed" from "nobody has asked anything"', () => {
    /*
     * A customer who pasted the snippet into the wrong template otherwise has
     * no way to tell the two apart, and would go looking in the wrong place.
     */
    state.settings = { ...CONFIGURED, installed: false, lastUsedAt: null };
    renderCard();

    expect(screen.getByText(/not yet installed/i)).toBeInTheDocument();
  });
});
