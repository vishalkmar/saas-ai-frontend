import { cleanup, render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MediaMessage } from '@/components/bots/MediaMessage.jsx';
import { NODE_CATALOG } from '@/components/bots/node-catalog.js';
import { api } from '@/lib/api-client.js';

vi.mock('@/lib/api-client.js', () => ({ api: { get: vi.fn() } }));
const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;
beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => 'blob:preview-asset');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
});

describe('bot media attachments', () => {
  it('shows the uploaded PDF and caption on the node even with no public URL', () => {
    const summary = NODE_CATALOG.send_media.summary({
      mediaType: 'document',
      mediaKey: 'bot-media/tenant/asset.pdf',
      filename: 'Guide.pdf',
      caption: 'Please read this guide.',
    });
    expect(summary).toContain('Guide.pdf');
    expect(summary).toContain('Please read this guide.');
    expect(summary).not.toContain('No media yet');
  });
  it('authenticates an uploaded PDF, exposes working open/download links and releases its object URL', async () => {
    api.get.mockResolvedValue(new Blob(['%PDF-1.7'], { type: 'application/pdf' }));
    const { unmount } = render(
      <MediaMessage
        message={{
          mediaType: 'document',
          mediaKey: 'bot-media/tenant/asset.pdf',
          filename: 'Guide.pdf',
          caption: 'Read before booking.',
        }}
      />,
    );
    expect(screen.getByText('Read before booking.')).toBeInTheDocument();
    const open = await screen.findByRole('link', { name: 'Open PDF' });
    expect(open).toHaveAttribute('href', 'blob:preview-asset');
    expect(screen.getByRole('link', { name: 'Download' })).toHaveAttribute('download', 'Guide.pdf');
    expect(api.get).toHaveBeenCalledWith(
      '/bots/media',
      expect.objectContaining({
        raw: true,
        query: { key: 'bot-media/tenant/asset.pdf' },
        signal: expect.any(AbortSignal),
      }),
    );
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview-asset');
  });
  it.each([
    ['image', 'image/png', 'img'],
    ['video', 'video/mp4', 'video'],
    ['audio', 'audio/mpeg', 'audio'],
  ])('renders an uploaded %s with its own preview', async (mediaType, mime, tag) => {
    api.get.mockResolvedValue(new Blob(['bytes'], { type: mime }));
    const { container } = render(
      <MediaMessage message={{ mediaType, mediaKey: 'bot-media/tenant/asset', filename: 'Attachment' }} />,
    );
    await waitFor(() => expect(container.querySelector(tag)).toHaveAttribute('src', 'blob:preview-asset'));
    if (tag !== 'img') expect(container.querySelector(tag)).toHaveAttribute('controls');
  });
  it('keeps the caption visible when loading fails and supports retry', async () => {
    const user = userEvent.setup();
    api.get
      .mockRejectedValueOnce(new Error('Attachment is unavailable.'))
      .mockResolvedValueOnce(new Blob(['pdf'], { type: 'application/pdf' }));
    render(
      <MediaMessage
        message={{ mediaType: 'document', mediaKey: 'bot-media/tenant/asset.pdf', caption: 'My description' }}
      />,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Attachment is unavailable.');
    expect(screen.getByText('My description')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('link', { name: 'Open PDF' })).toHaveAttribute(
      'href',
      'blob:preview-asset',
    );
  });
  it('uses a public image URL directly and offers a fallback if preview fails', async () => {
    render(
      <MediaMessage
        message={{ mediaType: 'image', url: 'https://example.com/photo.png', caption: 'Image caption' }}
      />,
    );
    expect(screen.getByRole('img')).toHaveAttribute('src', 'https://example.com/photo.png');
    fireEvent.error(screen.getByRole('img'));
    expect(await screen.findByRole('status')).toHaveTextContent('Preview unavailable');
    expect(screen.getByRole('link', { name: 'Open attachment' })).toHaveAttribute(
      'href',
      'https://example.com/photo.png',
    );
    expect(api.get).not.toHaveBeenCalled();
  });
  it('never renders unsafe attachment links', () => {
    render(<MediaMessage message={{ mediaType: 'document', url: 'javascript:alert(1)' }} />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('No valid attachment link.')).toBeInTheDocument();
  });
});
