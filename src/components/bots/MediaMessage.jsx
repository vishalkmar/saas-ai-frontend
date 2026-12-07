import { useEffect, useState } from 'react';
import { Download, ExternalLink, FileText } from 'lucide-react';
import { api } from '@/lib/api-client.js';

const publicUrl = (value) => {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
};

/** Uploaded assets require authentication; object URLs never expose an access token. */
export function MediaMessage({ message }) {
  const { mediaKey, mediaType = 'document', url, filename } = message;
  const [asset, setAsset] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [playbackError, setPlaybackError] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    let objectUrl;
    setAsset(null);
    setError('');
    setPlaybackError(false);
    if (mediaKey) {
      api
        .get('/bots/media', { query: { key: mediaKey }, raw: true, signal: abort.signal })
        .then((blob) => {
          if (abort.signal.aborted) return;
          objectUrl = URL.createObjectURL(blob);
          setAsset({ key: mediaKey, href: objectUrl, mime: blob.type });
        })
        .catch((reason) => {
          if (!abort.signal.aborted) setError(reason.message || 'Could not load the attachment.');
        });
    }
    return () => {
      abort.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [mediaKey, url, attempt]);

  const href = mediaKey ? (asset?.key === mediaKey ? asset.href : '') : publicUrl(url);
  const loading = Boolean(mediaKey && !href && !error);
  const name = filename || (publicUrl(url) ? decodeName(url) : 'Uploaded attachment');
  const isPdf =
    mediaType === 'document' &&
    (asset?.mime === 'application/pdf' ||
      message.mimeType === 'application/pdf' ||
      /\.pdf(?:$|[?#])/i.test(mediaKey || filename || url || ''));
  const caption = message.caption ?? message.description;

  return (
    <div className="min-w-0 space-y-2">
      <div className="flex items-start gap-2 rounded-lg border border-line bg-surface-sunken/50 p-2.5">
        <FileText className="mt-0.5 size-5 shrink-0 text-link" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
            {isPdf ? 'PDF document' : mediaType}
          </span>
          <span className="block break-words text-sm font-medium text-ink">{name}</span>
          {loading ? (
            <span role="status" className="block text-xs text-ink-muted">
              Loading attachment…
            </span>
          ) : null}
        </div>
      </div>
      {href && !playbackError && mediaType === 'image' ? (
        <img
          src={href}
          alt={filename || 'Attached image'}
          className="max-h-64 w-full rounded-lg object-contain"
          loading="lazy"
          onError={() => setPlaybackError(true)}
        />
      ) : null}
      {href && !playbackError && mediaType === 'video' ? (
        <video
          aria-label={name}
          src={href}
          controls
          preload="metadata"
          className="max-h-64 w-full rounded-lg"
          onError={() => setPlaybackError(true)}
        />
      ) : null}
      {href && !playbackError && mediaType === 'audio' ? (
        <audio
          aria-label={name}
          src={href}
          controls
          preload="metadata"
          className="w-full"
          onError={() => setPlaybackError(true)}
        />
      ) : null}
      {href ? (
        <div className="flex flex-wrap gap-3 text-xs font-medium text-link">
          <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1">
            <ExternalLink className="size-3.5" aria-hidden="true" />
            {isPdf ? 'Open PDF' : 'Open attachment'}
          </a>
          <a
            href={href}
            download={filename || undefined}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1"
          >
            <Download className="size-3.5" aria-hidden="true" />
            Download
          </a>
        </div>
      ) : null}
      {playbackError ? (
        <p role="status" className="text-xs text-ink-muted">
          Preview unavailable. Open or download the attachment to view it.
        </p>
      ) : null}
      {error ? (
        <div role="alert" className="text-xs text-danger">
          {error}
          <button type="button" className="ml-2 underline" onClick={() => setAttempt((value) => value + 1)}>
            Retry
          </button>
        </div>
      ) : null}
      {!mediaKey && !href ? <p className="text-xs text-danger">No valid attachment link.</p> : null}
      {caption ? <p className="whitespace-pre-wrap break-words text-sm text-ink">{caption}</p> : null}
    </div>
  );
}

function decodeName(url) {
  try {
    return decodeURIComponent(new URL(url).pathname.split('/').at(-1)) || 'Attachment';
  } catch {
    return 'Attachment';
  }
}
