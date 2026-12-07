import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

/** The test chat shows a calendar for a date question (2026-11-18). */

const { start, reply } = vi.hoisted(() => ({ start: vi.fn(), reply: vi.fn() }));
vi.mock('@/lib/api/bots.js', () => ({
  useStartTest: () => ({ mutate: start, isPending: false }),
  useReplyTest: () => ({ mutate: reply, isPending: false }),
  useTestSession: () => ({ data: undefined }),
}));

import { TestChat } from '@/components/bots/TestChat.jsx';

it('offers a date picker while a date question waits, and sends the picked date', async () => {
  start.mockImplementation((_text, { onSuccess }) =>
    onSuccess({
      id: 's1',
      status: 'ACTIVE',
      waitingNodeId: 'q',
      variables: {},
      log: [
        {
          kind: 'out',
          nodeId: 'q',
          message: {
            type: 'list',
            body: 'Check-in date?',
            buttonText: 'Choose a date',
            footer: 'Or type a date, like 25/12/2026',
            items: [{ id: 'date:2026-11-18', title: 'Today' }],
            input: { kind: 'date', min: '2026-11-18', max: null },
          },
        },
      ],
    }),
  );
  const user = userEvent.setup();
  render(<TestChat bot={{ id: 'b1', triggers: ['hi'] }} flush={async () => true} onClose={() => {}} />);
  expect(screen.queryByLabelText(/Pick a date/)).toBeNull();

  await user.click(screen.getByRole('button', { name: 'Send' }));
  const picker = await screen.findByLabelText(/Pick a date/);
  expect(picker).toHaveAttribute('min', '2026-11-18');
  expect(screen.getByRole('button', { name: 'Today' })).toBeEnabled();

  await user.type(picker, '2026-12-25');
  await user.click(screen.getByRole('button', { name: 'Send date' }));
  expect(reply).toHaveBeenCalledWith({ sessionId: 's1', text: '2026-12-25' }, expect.anything());
});
