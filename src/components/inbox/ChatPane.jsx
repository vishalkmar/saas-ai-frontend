import { Fragment, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCheck,
  ChevronDown,
  Download,
  EllipsisVertical,
  ExternalLink,
  FileText,
  MapPin,
  MessageCircle,
  Send,
  Sparkles,
  Tag,
  Workflow,
  X,
} from 'lucide-react';

import { Button } from '@/components/ui/Button.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { ErrorState, LoadingState } from '@/components/ui/states.jsx';
import {
  useAssignees,
  useIntervene,
  useMedia,
  useRelease,
  useSendReply,
  useUpdateConversation,
} from '@/lib/api/inbox.js';
import { useCan } from '@/lib/permissions.js';

import { avatarTone, clock, dayLabel, formatPhone, initials } from './inbox-format.js';
import { safeHref } from '@/lib/safe-url.js';

/**
 * The open conversation (Phase 39): who it is, who has it, the thread, and —
 * once a teammate intervenes — a box to reply in.
 */
export function ChatPane({ thread, onBack }) {
  const can = useCan();
  const conversation = thread.data;
  const end = useRef(null);
  const count = conversation?.messages?.length ?? 0;

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'end' });
  }, [conversation?.id, count]);

  if (thread.isError) return <ErrorState error={thread.error} onRetry={thread.refetch} />;
  if (!conversation) return <LoadingState label="Loading the conversation…" className="flex-1" />;

  return (
    <section aria-label={`Conversation with ${conversation.name}`} className="flex min-w-0 flex-1 flex-col">
      <ChatHeader conversation={conversation} onBack={onBack} />

      <ol className="chat-wallpaper flex-1 space-y-2 overflow-y-auto px-4 py-4 sm:px-8" aria-live="polite">
        {conversation.messages.map((message, index) => {
          const previous = conversation.messages[index - 1];
          const newDay = !previous || new Date(previous.createdAt).toDateString() !== new Date(message.createdAt).toDateString();
          return (
            <Fragment key={message.id}>
              {newDay ? (
                <li className="flex justify-center py-1">
                  <span className="rounded-md bg-surface-raised px-2.5 py-1 text-[11px] font-medium text-ink-muted shadow-sm">
                    {dayLabel(message.createdAt)}
                  </span>
                </li>
              ) : null}
              <Bubble message={message} />
            </Fragment>
          );
        })}
        <li ref={end} aria-hidden="true" />
      </ol>

      {can('inbox:reply') ? <Composer conversation={conversation} /> : null}
    </section>
  );
}

// =============================================================================

function ChatHeader({ conversation, onBack }) {
  const can = useCan();
  const toast = useToast();
  const confirm = useConfirm();
  const update = useUpdateConversation(conversation.id);
  const release = useRelease(conversation.id);
  const [menu, setMenu] = useState(false);
  const [tagging, setTagging] = useState(false);
  const fail = (error) => toast.error(error.message, { error });

  const actions = [
    {
      label: conversation.pinned ? 'Unpin' : 'Pin to top',
      run: () => update.mutate({ pinned: !conversation.pinned }, { onError: fail }),
    },
    conversation.status === 'RESOLVED'
      ? { label: 'Reopen', run: () => update.mutate({ status: 'OPEN' }, { onError: fail }) }
      : { label: 'Mark resolved', run: () => update.mutate({ status: 'RESOLVED' }, { onSuccess: () => toast.success('Resolved'), onError: fail }) },
    conversation.isSpam
      ? { label: 'Not spam', run: () => update.mutate({ spam: false }, { onError: fail }) }
      : {
          label: 'Mark as spam',
          danger: true,
          run: async () => {
            const ok = await confirm({
              title: `Mark ${conversation.name} as spam?`,
              description: 'The conversation moves to Spam, and bots and the AI agent stop answering this contact.',
              confirmLabel: 'Mark as spam',
              destructive: true,
            });
            if (ok) update.mutate({ spam: true }, { onSuccess: () => toast.success('Moved to Spam'), onError: fail });
          },
        },
    ...(conversation.humanTakeover
      ? [{ label: 'Hand back to automation', permission: 'inbox:reply', run: () => release.mutate(undefined, { onSuccess: () => toast.success('Bots and the AI agent will answer again'), onError: fail }) }]
      : []),
  ].filter((action) => can(action.permission ?? 'inbox:update'));

  return (
    <header className="flex flex-wrap items-center gap-3 border-b border-line bg-surface-raised px-3 py-2">
      <button type="button" onClick={onBack} aria-label="Back to conversations" className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-sunken lg:hidden">
        <ArrowLeft className="size-4" aria-hidden="true" />
      </button>
      <span className={`grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold ${avatarTone(conversation.identifier)}`} aria-hidden="true">
        {initials(conversation.name)}
      </span>
      <div className="min-w-0">
        <h2 className="truncate text-sm font-semibold text-ink">{conversation.name}</h2>
        <p className="truncate text-xs text-ink-muted">{conversation.contact?.phone ? formatPhone(conversation.contact.phone) : conversation.identifier}</p>
      </div>

      <button
        type="button"
        onClick={() => setTagging((value) => !value)}
        aria-expanded={tagging}
        className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-xs text-ink-muted hover:bg-surface-sunken"
      >
        <Tag className="size-3.5" aria-hidden="true" />
        Tags{conversation.tags.length ? ` (${conversation.tags.length})` : ''}
      </button>
      {conversation.tags.length ? (
        <ul className="hidden flex-wrap gap-1 md:flex">
          {conversation.tags.map((tag) => (
            <li key={tag} className="rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] text-link">
              {tag}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="ml-auto flex items-center gap-2">
        {conversation.bot ? (
          <span className="hidden items-center gap-1 text-xs text-ink-muted sm:inline-flex" title="The last bot in this conversation">
            <Workflow className="size-3.5 text-link" aria-hidden="true" />
            {conversation.bot.name}
            {conversation.bot.status === 'ACTIVE' ? ' · running' : ''}
          </span>
        ) : null}
        {can('inbox:update') ? <AssigneePicker conversation={conversation} onChange={(assignedToId) => update.mutate({ assignedToId }, { onError: fail })} /> : null}
        {actions.length === 0 ? null : <div className="relative">
          <button
            type="button"
            aria-label="Conversation actions"
            aria-haspopup="menu"
            aria-expanded={menu}
            onClick={() => setMenu((value) => !value)}
            className="rounded-lg border border-line p-1.5 text-ink-muted hover:bg-surface-sunken"
          >
            <EllipsisVertical className="size-4" aria-hidden="true" />
          </button>
          {menu ? (
            <ul role="menu" className="absolute right-0 z-20 mt-1 w-52 rounded-lg border border-line bg-surface-raised py-1 shadow-lg">
              {actions.map((action) => (
                <li key={action.label} role="none">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenu(false);
                      action.run();
                    }}
                    className={`block w-full px-3 py-2 text-left text-sm hover:bg-surface-sunken ${action.danger ? 'text-danger' : 'text-ink'}`}
                  >
                    {action.label}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>}
      </div>

      {tagging ? <TagEditor tags={conversation.tags} onSave={(tags) => update.mutate({ tags }, { onSuccess: () => setTagging(false), onError: fail })} onClose={() => setTagging(false)} /> : null}
    </header>
  );
}

function TagEditor({ tags, onSave, onClose }) {
  const [value, setValue] = useState('');
  const [list, setList] = useState(tags);
  const add = () => {
    const tag = value.trim();
    if (tag && !list.includes(tag)) setList([...list, tag]);
    setValue('');
  };
  return (
    <div className="flex w-full flex-wrap items-center gap-2 border-t border-line pt-2">
      {list.map((tag) => (
        <span key={tag} className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-2 py-0.5 text-xs text-link">
          {tag}
          <button type="button" aria-label={`Remove tag ${tag}`} onClick={() => setList(list.filter((item) => item !== tag))}>
            <X className="size-3" aria-hidden="true" />
          </button>
        </span>
      ))}
      <label className="flex-1">
        <span className="sr-only">New tag</span>
        <input
          value={value}
          maxLength={40}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              add();
            }
          }}
          placeholder="Add a tag and press Enter"
          className="h-8 w-full min-w-40 rounded-lg border border-line-strong bg-surface-raised px-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
        />
      </label>
      <Button size="sm" variant="secondary" onClick={onClose}>
        Cancel
      </Button>
      <Button size="sm" onClick={() => onSave(value.trim() && !list.includes(value.trim()) ? [...list, value.trim()] : list)}>
        Save tags
      </Button>
    </div>
  );
}

function AssigneePicker({ conversation, onChange }) {
  const people = useAssignees();
  return (
    <div className="relative inline-flex items-center">
      <span className={`pointer-events-none absolute left-2 grid size-5 place-items-center rounded-full text-[10px] font-semibold ${conversation.assignee ? avatarTone(conversation.assignee.id) : 'bg-danger-soft text-danger'}`} aria-hidden="true">
        {conversation.assignee ? initials(conversation.assignee.name) : 'U'}
      </span>
      <select
        aria-label="Assigned to"
        value={conversation.assignee?.id ?? ''}
        onChange={(event) => onChange(event.target.value || null)}
        className="h-8 w-44 appearance-none rounded-lg border border-line-strong bg-surface-raised pl-9 pr-7 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
      >
        <option value="">Unassigned</option>
        {(people.data ?? []).map((person) => (
          <option key={person.id} value={person.id}>
            {person.name}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 size-4 text-ink-muted" aria-hidden="true" />
    </div>
  );
}

// =============================================================================

function Bubble({ message }) {
  if (message.direction === 'event') {
    return (
      <li className="flex justify-center">
        <span className="rounded-md bg-info-soft px-2.5 py-1 text-[11px] text-info">{message.content}</span>
      </li>
    );
  }

  const outbound = message.direction === 'out';
  return (
    <li className={`flex items-start gap-1.5 ${outbound ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[75%] rounded-lg px-3 py-1.5 text-sm text-ink shadow-sm ${
          outbound ? 'rounded-tr-none bg-success-soft' : 'rounded-tl-none bg-surface-raised'
        }`}
      >
        <Content message={message} />
        <p className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-ink-muted">
          {outbound && message.authorName ? <span>{message.authorName} ·</span> : null}
          {clock(message.createdAt)}
          {outbound ? <Ticks status={message.deliveryStatus} error={message.deliveryError} /> : null}
        </p>
      </div>
      {outbound ? <SourceMark message={message} /> : null}
    </li>
  );
}

const SOURCE = {
  bot: { icon: Workflow, label: 'Sent by a bot' },
  agent: { icon: Sparkles, label: 'Sent by the AI agent' },
};

function SourceMark({ message }) {
  if (message.source === 'human') {
    return (
      <span className="mt-1 grid size-5 shrink-0 place-items-center rounded-full bg-brand-500 text-[9px] font-semibold text-ink-inverse" title={`Sent by ${message.authorName ?? 'a teammate'}`}>
        {initials(message.authorName)}
      </span>
    );
  }
  const spec = SOURCE[message.source] ?? SOURCE.agent;
  const Icon = spec.icon;
  return (
    <span className="mt-1 grid size-5 shrink-0 place-items-center rounded-full bg-brand-500 text-ink-inverse" title={spec.label}>
      <Icon className="size-3" aria-label={spec.label} />
    </span>
  );
}

function Ticks({ status, error }) {
  if (status === 'failed') return <AlertCircle className="size-3 text-danger" aria-label={`Not delivered${error ? `: ${error}` : ''}`} />;
  if (status === 'read') return <CheckCheck className="size-3.5 text-info" aria-label="Read" />;
  if (status === 'delivered') return <CheckCheck className="size-3.5" aria-label="Delivered" />;
  if (status === 'sent') return <Check className="size-3.5" aria-label="Sent" />;
  return null;
}

function Content({ message }) {
  if (message.media) return <InboundMedia message={message} />;
  if (message.location) {
    const { latitude, longitude, name, address } = message.location;
    return (
      <a href={`https://maps.google.com/?q=${latitude},${longitude}`} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-link">
        <MapPin className="size-4" aria-hidden="true" />
        {name || address || `${latitude}, ${longitude}`}
      </a>
    );
  }
  const payload = message.payload;
  if (payload?.type === 'buttons' || payload?.type === 'list') {
    const options = payload.type === 'buttons' ? payload.buttons : payload.items;
    return (
      <div>
        {payload.header ? <p className="font-semibold">{payload.header}</p> : null}
        <p className="whitespace-pre-wrap">{payload.body}</p>
        <ul className="mt-1.5 space-y-1 border-t border-line pt-1.5">
          {options.map((option) => (
            <li key={option.id} className="text-center text-xs font-medium text-link">
              {option.title}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  if (payload?.type === 'media') {
    return (
      <div className="space-y-1">
        {payload.mediaType === 'image' ? (
          <img src={payload.url} alt={payload.caption || 'Image sent by the bot'} className="max-h-60 rounded-md" />
        ) : (
          <a href={safeHref(payload.url, { allow: ['https:', 'http:'] })} target="_blank" rel="noreferrer noopener" className="flex items-center gap-2 rounded-md bg-surface-raised/70 px-2 py-1.5 text-link">
            <FileText className="size-4" aria-hidden="true" />
            <span className="truncate">{payload.filename || payload.url.split('/').pop()}</span>
            <Download className="size-4" aria-hidden="true" />
          </a>
        )}
        {payload.caption ? <p className="whitespace-pre-wrap">{payload.caption}</p> : null}
      </div>
    );
  }
  if (payload?.type === 'cta_url') {
    return (
      <div>
        <p className="whitespace-pre-wrap">{payload.body}</p>
        <a href={safeHref(payload.url, { allow: ['https:', 'http:'] })} target="_blank" rel="noreferrer noopener" className="mt-1.5 flex items-center justify-center gap-1 border-t border-line pt-1.5 text-xs font-medium text-link">
          <ExternalLink className="size-3.5" aria-hidden="true" />
          {payload.buttonText}
        </a>
      </div>
    );
  }
  return <p className="whitespace-pre-wrap break-words">{message.content}</p>;
}

function InboundMedia({ message }) {
  const [show, setShow] = useState(message.media.kind === 'image');
  const file = useMedia(message.id, { enabled: show });
  const caption = message.content && !/^\[\w+\]$/.test(message.content) ? message.content : null;

  if (message.media.kind === 'image' && file.data) {
    return (
      <div className="space-y-1">
        <img src={file.data} alt={caption ?? 'Photo from the contact'} className="max-h-72 rounded-md" />
        {caption ? <p className="whitespace-pre-wrap">{caption}</p> : null}
      </div>
    );
  }
  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={() => (file.data ? window.open(file.data, '_blank', 'noopener') : setShow(true))}
        className="flex items-center gap-2 rounded-md bg-surface-sunken px-2 py-1.5 text-left text-link"
      >
        <FileText className="size-4" aria-hidden="true" />
        <span className="truncate">{message.media.filename || `${message.media.kind[0].toUpperCase()}${message.media.kind.slice(1)}`}</span>
        <Download className="size-4" aria-hidden="true" />
      </button>
      {file.isFetching ? <p className="text-xs text-ink-muted">Loading…</p> : null}
      {file.isError ? <p className="text-xs text-danger">{file.error.message}</p> : null}
      {file.data && message.media.kind === 'audio' ? <audio controls src={file.data} className="max-w-full" /> : null}
      {file.data && message.media.kind === 'video' ? <video controls src={file.data} className="max-h-72 max-w-full rounded-md" /> : null}
      {caption ? <p className="whitespace-pre-wrap">{caption}</p> : null}
    </div>
  );
}

// =============================================================================

function Composer({ conversation }) {
  const toast = useToast();
  const intervene = useIntervene(conversation.id);
  const send = useSendReply(conversation.id);
  const [text, setText] = useState('');

  if (!conversation.canReply) {
    return (
      <footer className="border-t border-line bg-surface-raised px-4 py-3 text-center text-sm text-ink-muted">
        Replying from the inbox is available for WhatsApp conversations.
      </footer>
    );
  }

  if (!conversation.humanTakeover) {
    return (
      <footer className="flex flex-col items-center gap-1 border-t border-line bg-surface-raised px-4 py-3">
        <Button size="sm" onClick={() => intervene.mutate(undefined, { onError: (error) => toast.error(error.message, { error }) })} disabled={intervene.isPending}>
          {intervene.isPending ? 'Taking over…' : 'Intervene'}
        </Button>
        <p className="text-xs text-ink-muted">Bots and the AI agent stop answering while you handle it.</p>
      </footer>
    );
  }

  const windowOpen = conversation.serviceWindow?.open;
  const submit = (event) => {
    event.preventDefault();
    const value = text.trim();
    if (!value) return;
    send.mutate(value, { onSuccess: () => setText(''), onError: (error) => toast.error(error.message, { error }) });
  };

  return (
    <footer className="border-t border-line bg-surface-raised px-3 py-2">
      {windowOpen ? null : (
        <p role="status" className="mb-2 flex items-start gap-1.5 rounded-lg bg-warning-soft px-3 py-2 text-xs text-ink">
          <MessageCircle className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          WhatsApp&apos;s 24-hour window is closed: a free-form reply can only be sent after the customer writes again.
        </p>
      )}
      <form onSubmit={submit} className="flex items-end gap-2">
        <label className="flex-1">
          <span className="sr-only">Reply</span>
          <textarea
            rows={2}
            value={text}
            maxLength={4096}
            disabled={!windowOpen}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) submit(event);
            }}
            placeholder="Type a reply — Enter to send, Shift+Enter for a new line"
            className="block w-full resize-none rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40 disabled:opacity-60"
          />
        </label>
        <Button type="submit" disabled={!windowOpen || !text.trim() || send.isPending} aria-label="Send reply">
          <Send className="size-4" aria-hidden="true" />
        </Button>
      </form>
    </footer>
  );
}
