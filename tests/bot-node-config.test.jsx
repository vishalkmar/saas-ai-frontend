import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NodeConfig } from '@/components/bots/NodeConfig.jsx';
import { NODE_CATALOG } from '@/components/bots/node-catalog.js';
import { api } from '@/lib/api-client.js';
import { a11yViolations } from './a11y.js';

vi.mock('@/lib/api-client.js', () => ({ api: { get: vi.fn(), post: vi.fn() } }));
const mount = (type, data = {}) => {
  const onSave = vi.fn();
  const onClose = vi.fn();
  render(
    <NodeConfig
      node={{ id: 'node', type, data: { ...NODE_CATALOG[type].defaults?.(), ...data } }}
      variables={[{ name: 'contact.name', source: 'Contact' }]}
      assignees={[{ id: 'user-1', name: 'Member' }]}
      agents={[{ id: 'agent-1', name: 'Support bot' }]}
      onSave={onSave}
      onClose={onClose}
    />,
  );
  return { onSave, onClose };
};
beforeEach(() => vi.clearAllMocks());

describe('advanced node configuration', () => {
  it('creates a booking form, reorders fields and saves the configured values', async () => {
    const user = userEvent.setup();
    const { onSave } = mount('send_form');
    await user.selectOptions(screen.getByLabelText('Select form'), 'booking');
    await user.type(screen.getByLabelText(/Question text/), 'Book your appointment');
    await user.click(screen.getByRole('button', { name: 'Move field 2 up' }));
    await user.click(screen.getByRole('button', { name: 'Save', exact: true }));
    expect(onSave).toHaveBeenCalledOnce();
    const data = onSave.mock.calls[0][0];
    expect(data.fields[0]).toMatchObject({ key: 'date', type: 'date', required: true });
    expect(data.fields[2]).toMatchObject({ key: 'guests', min: 1, max: 100 });
    expect(data.variable).toBe('form_data');
  });
  it('keeps invalid forms open and cancel leaves the node untouched', async () => {
    const user = userEvent.setup();
    const { onSave, onClose } = mount('send_form');
    await user.click(screen.getByRole('button', { name: 'Save', exact: true }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(/Complete the required fields/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledOnce();
  });
  it('saves retry, invalid action and disabled timeout settings', async () => {
    const user = userEvent.setup();
    const { onSave } = mount('ask_text', { question: 'Your email?' });
    await user.selectOptions(screen.getByLabelText('Expect'), 'email');
    await user.clear(screen.getByLabelText('Attempts'));
    await user.type(screen.getByLabelText('Attempts'), '2');
    await user.click(screen.getByRole('radio', { name: /Proceed to fallback/ }));
    await user.click(screen.getByRole('switch', { name: 'Timeout enabled' }));
    await user.click(screen.getByRole('button', { name: 'Save', exact: true }));
    expect(onSave.mock.calls[0][0]).toMatchObject({
      validation: 'email',
      attempts: 2,
      invalidAction: 'fallback',
      timeoutEnabled: false,
    });
  });
  it('adds list sections with distinct options and variables', async () => {
    const user = userEvent.setup();
    const { onSave } = mount('ask_list', { body: 'Choose a service' });
    await user.click(screen.getByRole('button', { name: 'Add section' }));
    await user.type(screen.getAllByLabelText('Option title')[1], 'Support');
    await user.click(screen.getByRole('button', { name: 'Save', exact: true }));
    expect(onSave.mock.calls[0][0].items).toEqual(
      expect.arrayContaining([expect.objectContaining({ title: 'Support', section: 'Section 2' })]),
    );
  });
  it('uploads the file as binary and stores its asset reference', async () => {
    const user = userEvent.setup();
    api.post.mockResolvedValue({
      data: {
        mediaKey: 'bot-media/tenant/asset.png',
        mediaType: 'image',
        mimeType: 'image/png',
        filename: 'photo.png',
      },
    });
    const { onSave } = mount('send_media');
    await user.click(screen.getByRole('button', { name: 'Upload', exact: true }));
    const file = new File(['image'], 'photo.png', { type: 'image/png' });
    await user.upload(screen.getByLabelText('Upload media file'), file);
    await screen.findByText('Uploaded and ready to send.');
    expect(api.post).toHaveBeenCalledWith('/bots/media', file, expect.objectContaining({ binary: true }));
    await user.click(screen.getByRole('button', { name: 'Save', exact: true }));
    expect(onSave.mock.calls[0][0].mediaKey).toBe('bot-media/tenant/asset.png');
  });
  it('selects a searched location and saves the returned coordinates', async () => {
    const user = userEvent.setup();
    api.get.mockResolvedValue({
      data: [{ name: 'Avadi', address: 'Avadi, Tamil Nadu, India', latitude: 13.1, longitude: 80.1 }],
    });
    const { onSave } = mount('send_location');
    await user.type(screen.getByLabelText('Search for a location'), 'Avadi');
    await user.click(screen.getByRole('button', { name: 'Search locations' }));
    await user.click(await screen.findByRole('button', { name: /Avadi, Tamil Nadu, India/ }));
    await user.click(screen.getByRole('button', { name: 'Save', exact: true }));
    expect(onSave.mock.calls[0][0]).toMatchObject({ latitude: 13.1, longitude: 80.1, name: 'Avadi' });
  });
  it('configures both AI bot and team assignment', async () => {
    const user = userEvent.setup();
    const { onSave } = mount('assign_conversation');
    await user.selectOptions(screen.getByLabelText('Assignee type'), 'bot');
    await user.selectOptions(screen.getByLabelText('Assign to'), 'agent-1');
    await user.click(screen.getByRole('button', { name: 'Save', exact: true }));
    expect(onSave.mock.calls[0][0]).toMatchObject({
      assigneeType: 'bot',
      assigneeId: 'agent-1',
      assigneeName: 'Support bot',
    });
    await user.selectOptions(screen.getByLabelText('Assignee type'), 'team');
    await user.click(screen.getByRole('checkbox', { name: 'Member' }));
    await user.click(screen.getByRole('button', { name: 'Save', exact: true }));
    expect(onSave.mock.calls[1][0].memberIds).toEqual(['user-1']);
  });
  it('keeps the form editor accessible', async () => {
    mount('send_form', { body: 'Fill your details' });
    await waitFor(async () => expect(await a11yViolations(document.body)).toEqual([]));
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });
});
