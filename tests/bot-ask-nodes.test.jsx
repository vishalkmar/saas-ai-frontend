import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NodeConfig } from '@/components/bots/NodeConfig.jsx';
import { NODE_CATALOG } from '@/components/bots/node-catalog.js';
import { validateStep } from '@/components/bots/step-validation.js';
import { a11yViolations } from './a11y.js';

/** The Choice, Date and Rating questions in the bot editor (2026-11-18). */

vi.mock('@/lib/api-client.js', () => ({ api: { get: vi.fn(), post: vi.fn() } }));

const mount = (type, data = {}) => {
  const onSave = vi.fn();
  render(
    <NodeConfig
      node={{ id: 'node', type, data: { ...NODE_CATALOG[type].defaults?.(), ...data } }}
      variables={[{ name: 'contact.name', source: 'Contact' }]}
      assignees={[]}
      onSave={onSave}
      onClose={vi.fn()}
    />,
  );
  return { onSave, save: () => userEvent.click(screen.getByRole('button', { name: 'Save', exact: true })) };
};
beforeEach(() => vi.clearAllMocks());

describe('the outlets match the backend', () => {
  it('gives a choice one output per option, then Other (if allowed), Skipped and Timeout', () => {
    const data = NODE_CATALOG.ask_choice.defaults();
    const [a, b] = data.options;
    expect(NODE_CATALOG.ask_choice.outlets(data).map((o) => o.id)).toEqual([
      `opt:${a.id}`,
      `opt:${b.id}`,
      'next',
      'timeout',
    ]);
    expect(NODE_CATALOG.ask_choice.outlets({ ...data, allowOther: true }).map((o) => o.id)).toContain(
      'other',
    );
  });

  it('gives a rating a low-score output only when a threshold is set', () => {
    const data = NODE_CATALOG.ask_rating.defaults();
    expect(NODE_CATALOG.ask_rating.outlets(data).map((o) => o.id)).toEqual(['next', 'invalid', 'timeout']);
    const low = NODE_CATALOG.ask_rating.outlets({ ...data, lowThreshold: 2 });
    expect(low.map((o) => o.id)).toEqual(['next', 'low', 'invalid', 'timeout']);
    expect(low[1].label).toBe('2 stars or fewer');
  });

  it('gives a date question Date given / Not a date / Timeout', () => {
    expect(NODE_CATALOG.ask_date.outlets(NODE_CATALOG.ask_date.defaults()).map((o) => o.id)).toEqual([
      'next',
      'invalid',
      'timeout',
    ]);
  });
});

describe('the Choice form', () => {
  it('adds an option with a label and a value, allows other, and saves', async () => {
    const user = userEvent.setup();
    const { onSave, save } = mount('ask_choice', { question: 'What do you need?', variable: 'need' });
    await user.click(screen.getByRole('button', { name: /Add option/ }));
    await user.type(screen.getByLabelText('Label 3'), 'Transfer');
    await user.type(screen.getAllByLabelText('Value')[2], 'transfer');
    await user.click(screen.getByRole('switch', { name: /Allow another answer/ }));
    await save();
    const data = onSave.mock.calls[0][0];
    expect(data.options).toHaveLength(3);
    expect(data.options[2]).toMatchObject({ label: 'Transfer', value: 'transfer' });
    expect(data.allowOther).toBe(true);
  });

  it('says when the options become a list, and asks what opens it', async () => {
    const user = userEvent.setup();
    mount('ask_choice', { question: 'Q' });
    expect(screen.getByText(/Sent as buttons/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Add option/ }));
    await user.click(screen.getByRole('button', { name: /Add option/ }));
    expect(screen.getByText(/Sent as a list/)).toBeInTheDocument();
    expect(screen.getByLabelText('Button that opens the list')).toBeInTheDocument();
  });

  it('refuses duplicate labels', async () => {
    const { onSave, save } = mount('ask_choice', {
      question: 'Q',
      options: [
        { id: 'a', label: 'Yes' },
        { id: 'b', label: 'yes' },
      ],
    });
    await save();
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Option labels must be unique.')).toBeInTheDocument();
  });

  it('is accessible', async () => {
    mount('ask_choice', { question: 'Q' });
    await waitFor(async () => expect(await a11yViolations(document.body)).toEqual([]));
  });
});

describe('the Date form', () => {
  it('saves the allowed range and the number of dates offered', async () => {
    const user = userEvent.setup();
    const { onSave, save } = mount('ask_date', { question: 'Check-in date?', variable: 'checkin' });
    await user.selectOptions(screen.getByLabelText('Allowed dates'), 'future');
    await user.type(screen.getByLabelText('Latest date'), '2027-03-31');
    await user.clear(screen.getByLabelText('Dates to offer as a tap'));
    await user.type(screen.getByLabelText('Dates to offer as a tap'), '5');
    await save();
    expect(onSave.mock.calls[0][0]).toMatchObject({ allow: 'future', maxDate: '2027-03-31', suggestDays: 5 });
  });

  it('refuses a range that ends before it starts', () => {
    expect(
      validateStep('ask_date', { question: 'When?', minDate: '2027-01-02', maxDate: '2027-01-01' }),
    ).toMatch(/earliest date is after the latest/);
    expect(validateStep('ask_date', { question: 'When?', suggestDays: 12 })).toMatch(/between 0 and 9/);
    expect(validateStep('ask_date', { question: 'When?', minDate: '2027-01-01' })).toBe('');
  });

  it('is accessible', async () => {
    mount('ask_date', { question: 'When?' });
    await waitFor(async () => expect(await a11yViolations(document.body)).toEqual([]));
  });
});

describe('the Rating form', () => {
  it('saves a low-score threshold', async () => {
    const user = userEvent.setup();
    const { onSave, save } = mount('ask_rating');
    await user.selectOptions(screen.getByLabelText('Send low scores down their own path'), '2');
    await save();
    expect(onSave.mock.calls[0][0]).toMatchObject({ lowThreshold: 2, variable: 'rating' });
  });
});
