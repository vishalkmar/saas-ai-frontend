import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ExternalLink, MapPin, RotateCcw, Send, X } from 'lucide-react';

import { Button } from '@/components/ui/Button.jsx';
import { FormError } from '@/components/ui/Field.jsx';
import { useReplyTest, useStartTest, useTestSession } from '@/lib/api/bots.js';
import { MediaMessage } from './MediaMessage.jsx';
import { safeHref } from '@/lib/safe-url.js';

/**
 * The editor's test chat (Phase 38).
 *
 * Runs the *draft* — what is on the canvas now, saved first — with no channel
 * and no customer, so a flow can be tried before it is published. Buttons and
 * list options are tappable, as on a phone. Nothing is sent to WhatsApp, and
 * the API Call step really runs, because a test that skipped it would prove
 * nothing about the flows that depend on it.
 */
export function TestChat({ bot, flush, onClose }) {
  const start = useStartTest(bot.id);
  const reply = useReplyTest(bot.id);
  const [session, setSession] = useState(null);
  const [text, setText] = useState(bot.triggers?.[0] ?? 'Hi');
  const end = useRef(null);

  const sleeping = Boolean(session?.status === 'ACTIVE' && session?.resumeAt);
  const polling = Boolean(session?.status === 'ACTIVE' && (session.resumeAt || session.expiresAt));
  const polled = useTestSession(bot.id, session?.id, { sleeping: polling });
  const current = session;

  useEffect(() => {
    if (
      polled.data &&
      (polled.data.status !== session?.status || polled.data.log?.length > (session?.log?.length ?? 0))
    )
      {setSession(polled.data);}
  }, [polled.data, session]);

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'end' });
  }, [current?.log?.length]);

  const busy = start.isPending || reply.isPending;
  const running = current?.status === 'ACTIVE';

  const send = async (message) => {
    if (busy) return;
    if (!running) {
      if (!(await flush())) return;
      start.mutate(message.text ?? '', { onSuccess: setSession });
    } else {
      reply.mutate({ sessionId: current.id, ...message }, { onSuccess: setSession });
    }
    setText('');
  };

  const entries = (current?.log ?? []).filter((entry) => ['in', 'out', 'error', 'end'].includes(entry.kind));
  const waitingOn = running && current?.waitingNodeId ? lastOut(current.log, current.waitingNodeId) : null;

  return (
    <aside
      aria-label="Test chat"
      className="flex w-96 shrink-0 flex-col border-l border-line bg-surface-sunken"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line bg-surface-raised px-3 py-2">
        <div>
          <h2 className="text-sm font-semibold text-ink">Test chat</h2>
          <p className="text-xs text-ink-muted">Runs the draft. Nothing is sent to WhatsApp.</p>
        </div>
        <div className="flex items-center gap-1">
          {current ? (
            <Button variant="ghost" size="sm" onClick={() => setSession(null)} aria-label="Restart test">
              <RotateCcw className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close test chat">
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <ol className="flex-1 space-y-2 overflow-y-auto p-3" aria-live="polite">
        {!current ? (
          <li className="rounded-lg bg-surface-raised p-3 text-center text-xs text-ink-muted">
            Send a message to start — the bot&apos;s trigger is filled in for you.
          </li>
        ) : null}
        {entries.map((entry, index) => (
          <Entry
            key={index}
            entry={entry}
            interactive={!busy && running && entry.kind === 'out' && entry === waitingOn}
            onPick={(choice) => send(choice)}
          />
        ))}
        {sleeping ? <li className="text-center text-xs text-ink-muted">Waiting (Delay step)…</li> : null}
        {current && !running ? (
          <li className="text-center text-xs text-ink-muted">
            Session {String(current.status).toLowerCase()}
            {current.error ? ` — ${current.error}` : ''}.
          </li>
        ) : null}
        <li ref={end} aria-hidden="true" />
      </ol>

      {current?.variables && Object.keys(current.variables).length > 0 ? (
        <details className="border-t border-line bg-surface-raised px-3 py-2 text-xs">
          <summary className="cursor-pointer text-ink-muted">Variables</summary>
          <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-ink">
            {JSON.stringify(
              Object.fromEntries(Object.entries(current.variables).filter(([key]) => !key.startsWith('__'))),
              null,
              2,
            )}
          </pre>
        </details>
      ) : null}

      {start.isError || reply.isError ? (
        <div className="px-3 pb-2">
          <FormError>{(start.error ?? reply.error).message}</FormError>
        </div>
      ) : null}

      {running && waitingOn?.message?.expectsMedia ? (
        <div className="space-y-1 border-t border-line p-2">
          <p className="text-xs text-ink-muted">Share sample media (test only)</p>
          <div className="flex flex-wrap gap-1">
            {['image', 'video', 'audio', 'document'].map((kind) => (
              <Button
                key={kind}
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => send({ text: '', media: { kind, id: `test-${  kind}` } })}
              >
                {kind}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
      {running && waitingOn?.message?.input?.kind === 'date' ? (
        <DatePick input={waitingOn.message.input} disabled={busy} onPick={(date) => send({ text: date })} />
      ) : null}
      <form
        className="flex items-center gap-2 border-t border-line bg-surface-raised p-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim()) void send({ text: text.trim() });
        }}
      >
        <label className="flex-1">
          <span className="sr-only">Message</span>
          <input
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={running ? 'Reply as the contact…' : 'Message to start the bot'}
            className="h-9 w-full rounded-lg border border-line-strong bg-surface-raised px-3 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          />
        </label>
        {running && waitingOn?.message?.type === 'location_request' ? (
          <Button
            variant="secondary"
            size="sm"
            aria-label="Share a sample location"
            onClick={() => send({ text: '', location: { latitude: 23.588, longitude: 58.3829 } })}
          >
            <MapPin className="size-4" aria-hidden="true" />
          </Button>
        ) : null}
        <Button type="submit" size="sm" disabled={busy || !text.trim()} aria-label="Send">
          <Send className="size-4" aria-hidden="true" />
        </Button>
      </form>
    </aside>
  );
}

/** A calendar for a date question — what a web chat would show; WhatsApp gets the typed date. */
function DatePick({ input, disabled, onPick }) {
  const [date, setDate] = useState('');
  return (
    <form
      className="flex items-end gap-2 border-t border-line p-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (date) onPick(date);
      }}
    >
      <label className="flex-1 text-xs text-ink-muted">
        <span className="flex items-center gap-1">
          <CalendarDays className="size-3.5" aria-hidden="true" /> Pick a date
        </span>
        <input
          type="date"
          value={date}
          min={input.min ?? undefined}
          max={input.max ?? undefined}
          onChange={(event) => setDate(event.target.value)}
          className="mt-1 h-9 w-full rounded-lg border border-line-strong bg-surface-raised px-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
        />
      </label>
      <Button type="submit" size="sm" variant="secondary" disabled={disabled || !date}>
        Send date
      </Button>
    </form>
  );
}

function lastOut(log, nodeId) {
  return [...(log ?? [])].reverse().find((entry) => entry.kind === 'out' && entry.nodeId === nodeId) ?? null;
}

function Entry({ entry, interactive, onPick }) {
  if (entry.kind === 'in') {
    return (
      <li className="ml-auto max-w-[85%] rounded-lg rounded-tr-none bg-success-soft px-3 py-2 text-sm text-ink">
        {entry.text || (entry.replyId ? '(tapped)' : '(shared)')}
      </li>
    );
  }
  if (entry.kind === 'error') {
    return (
      <li className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">Error: {entry.message}</li>
    );
  }
  if (entry.kind === 'end') {
    return <li className="text-center text-xs text-ink-muted">— end of flow —</li>;
  }

  const message = entry.message ?? {};
  return (
    <li className="mr-auto max-w-[85%] space-y-1">
      <div className="rounded-lg rounded-tl-none bg-surface-raised px-3 py-2 text-sm text-ink shadow-sm">
        {message.header ? <p className="font-semibold">{message.header}</p> : null}
        {message.headerUrl ? (
          <a
            href={/^https?:\/\//i.test(message.headerUrl) ? message.headerUrl : undefined}
            target="_blank"
            rel="noreferrer"
            className="block text-xs text-link"
          >
            View {message.headerType} header
          </a>
        ) : null}
        <Body message={message} />
        {message.footer ? <p className="mt-1 text-xs text-ink-muted">{message.footer}</p> : null}
      </div>
      {message.type === 'buttons'
        ? message.buttons.map((button) => (
            <button
              key={button.id}
              type="button"
              disabled={!interactive}
              onClick={() => onPick({ text: button.title, replyId: button.id })}
              className="block w-full rounded-lg bg-surface-raised px-3 py-1.5 text-center text-sm font-medium text-link shadow-sm enabled:hover:bg-brand-50 disabled:opacity-60"
            >
              {button.title}
            </button>
          ))
        : null}
      {message.type === 'list'
        ? message.items.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={!interactive}
              onClick={() => onPick({ text: item.title, replyId: item.id })}
              className="block w-full rounded-lg bg-surface-raised px-3 py-1.5 text-left text-sm text-ink shadow-sm enabled:hover:bg-brand-50 disabled:opacity-60"
            >
              <span className="font-medium">{item.title}</span>
              {item.description ? (
                <span className="block text-xs text-ink-muted">{item.description}</span>
              ) : null}
            </button>
          ))
        : null}
    </li>
  );
}

function Body({ message }) {
  switch (message.type) {
    case 'text':
      return <p className="whitespace-pre-wrap">{message.text}</p>;
    case 'media':
      return <MediaMessage message={message} />;
    case 'template':
      return (
        <p>
          <span className="text-xs text-ink-muted">Template</span> {message.template}
          {message.variables?.length ? ` (${message.variables.join(', ')})` : ''}
        </p>
      );
    case 'location':
      return (
        <p>
          📍 {message.name || 'Location'} {message.address ? `— ${message.address}` : ''}
          <span className="block text-xs text-ink-muted">
            {message.latitude}, {message.longitude}
          </span>
        </p>
      );
    case 'cta_url':
      return (
        <div className="space-y-2">
          <p className="whitespace-pre-wrap">{message.body}</p>
          <a
            href={safeHref(message.url, { allow: ['https:', 'http:'] })}
            target="_blank"
            rel="noreferrer noopener"
            className="flex items-center justify-center gap-1 border-t border-line pt-2 text-sm font-medium text-link"
          >
            <ExternalLink className="size-3.5" aria-hidden="true" />
            {message.buttonText}
          </a>
        </div>
      );
    case 'location_request':
      return (
        <p className="whitespace-pre-wrap">
          {message.body}
          <span className="mt-1 block text-xs text-ink-muted">
            Asks to share a location (use the pin button below).
          </span>
        </p>
      );
    case 'buttons':
    case 'list':
      return (
        <p className="whitespace-pre-wrap">
          {message.body}
          {message.type === 'list' ? (
            <span className="mt-1 block text-xs text-ink-muted">{message.buttonText}</span>
          ) : null}
        </p>
      );
    default:
      return <p>{JSON.stringify(message)}</p>;
  }
}
