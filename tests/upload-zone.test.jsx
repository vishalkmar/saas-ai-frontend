import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { formatBytes, formatDuration } from '@/lib/format.js';

/*
 * The transfer itself is stubbed. What is being tested is the *queue* — that
 * files go up one at a time, that a failure keeps its row, and that one bad
 * file does not stop the ones behind it. The upload mechanics have their own
 * coverage on the server.
 */
const calls = vi.hoisted(() => ({ started: [], resolvers: [] }));

vi.mock('@/lib/api/training.js', () => ({
  trainingKeys: { all: ['training'] },
  uploadFile: vi.fn(({ file }) => {
    calls.started.push(file.name);
    return new Promise((resolve, reject) => {
      calls.resolvers.push({ name: file.name, resolve, reject });
    });
  }),
}));

const { UploadZone } = await import('@/components/UploadZone.jsx');

function renderZone(props = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <UploadZone agentId="agent-1" accept=".pdf,.txt" maxUploadMb={50} {...props} />
    </QueryClientProvider>,
  );
}

const fileNamed = (name, size = 1024) => {
  const file = new File(['x'], name, { type: 'application/pdf' });
  Object.defineProperty(file, 'size', { value: size });
  return file;
};

/** Finish whichever upload is currently in flight. */
async function settle(outcome = 'resolve', error) {
  await waitFor(() => expect(calls.resolvers.length).toBeGreaterThan(0));
  const pending = calls.resolvers.shift();
  if (outcome === 'resolve') pending.resolve({ dataSource: { id: 'ds-1' } });
  else pending.reject(error ?? new Error('The upload was rejected.'));
}

beforeEach(() => {
  calls.started.length = 0;
  calls.resolvers.length = 0;
});

describe('UploadZone: the client-side queue', () => {
  it('uploads one file at a time rather than all at once', async () => {
    const user = userEvent.setup();
    renderZone();

    await user.upload(screen.getByLabelText(/Drop files here/i, { selector: 'input' }), [
      fileNamed('one.pdf'),
      fileNamed('two.pdf'),
      fileNamed('three.pdf'),
    ]);

    // Three rows on screen immediately — somebody who dropped three files
    // should see three files.
    await waitFor(() => expect(screen.getByText('one.pdf')).toBeInTheDocument());
    expect(screen.getByText('three.pdf')).toBeInTheDocument();

    /*
     * But only one on the wire. Starting all three saturates the customer's
     * upstream and turns one flaky connection into three failed uploads.
     */
    await waitFor(() => expect(calls.started).toEqual(['one.pdf']));

    await settle();
    await waitFor(() => expect(calls.started).toEqual(['one.pdf', 'two.pdf']));

    await settle();
    await waitFor(() => expect(calls.started).toHaveLength(3));
  });

  it('keeps a failed file on screen with the reason', async () => {
    const user = userEvent.setup();
    renderZone();

    await user.upload(
      screen.getByLabelText(/Drop files here/i, { selector: 'input' }),
      fileNamed('infected.pdf'),
    );

    await settle('reject', new Error('This file did not pass the malware scan.'));

    // Clearing it automatically would leave somebody who looked away with no
    // idea their file never made it.
    await waitFor(() =>
      expect(screen.getByText('This file did not pass the malware scan.')).toBeInTheDocument(),
    );
    expect(screen.getByText('infected.pdf')).toBeInTheDocument();
  });

  it('carries on with the rest of the queue after one fails', async () => {
    const user = userEvent.setup();
    renderZone();

    await user.upload(screen.getByLabelText(/Drop files here/i, { selector: 'input' }), [
      fileNamed('bad.pdf'),
      fileNamed('good.pdf'),
    ]);

    await settle('reject');
    await waitFor(() => expect(calls.started).toEqual(['bad.pdf', 'good.pdf']));
  });

  it('says why, and accepts nothing, when uploading is not available', async () => {
    const user = userEvent.setup();
    renderZone({ disabled: true, disabledReason: 'Your plan’s storage is full.' });

    expect(screen.getByText('Your plan’s storage is full.')).toBeInTheDocument();

    await user.upload(screen.getByLabelText(/Your plan/i, { selector: 'input' }), fileNamed('rejected.pdf'));

    expect(calls.started).toEqual([]);
  });
});

describe('formatBytes', () => {
  it('uses the units a file manager shows', () => {
    // Binary, because Explorer and Finder are binary. Being technically right
    // with 1000 makes a customer's "12.4 MB" file read as 13 MB here.
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(1_572_864)).toBe('1.5 MB');
    expect(formatBytes(15 * 1024 * 1024)).toBe('15 MB');
  });

  it('does not invent a number it does not have', () => {
    expect(formatBytes(null)).toBe('—');
    expect(formatBytes(undefined)).toBe('—');
    expect(formatBytes(-1)).toBe('—');
  });
});

describe('formatDuration', () => {
  it('reads the way somebody would say it', () => {
    expect(formatDuration(450)).toBe('450ms');
    expect(formatDuration(4_500)).toBe('5s');
    expect(formatDuration(125_000)).toBe('2m 5s');
    expect(formatDuration(null)).toBe('—');
  });
});
