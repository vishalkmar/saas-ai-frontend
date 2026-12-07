import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Inbox as InboxIcon,
  ListFilter,
  MailOpen,
  MessageCircle,
  MessagesSquare,
  Mail,
  Phone,
  Pin,
  Search,
  Sparkle,
  Workflow,
} from 'lucide-react';

import { ChatPane } from '@/components/inbox/ChatPane.jsx';
import { ContactPanel } from '@/components/inbox/ContactPanel.jsx';
import { avatarTone, countLabel, initials, listTime } from '@/components/inbox/inbox-format.js';
import { Select } from '@/components/ui/Select.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import {
  FOLDERS,
  INBOX_CHANNEL_LABELS,
  useAssignees,
  useInboxCounts,
  useInboxList,
  useMarkRead,
  useThread,
} from '@/lib/api/inbox.js';

/**
 * Inbox (Phase 39) — every conversation the workspace's channels bring in,
 * whoever answered it: a bot, the AI agent or a teammate. Folders on the left,
 * conversations, the open thread, and the contact.
 *
 * The folder and the open conversation live in the URL, so a link to a
 * conversation can be shared with a teammate and the back button works.
 */

const FOLDER_ICONS = {
  all: InboxIcon,
  new: Sparkle,
  open: MailOpen,
  resolved: CheckCircle2,
  spam: AlertTriangle,
};
const CHANNEL_ICONS = { WHATSAPP: MessageCircle, WEB_WIDGET: MessagesSquare, EMAIL: Mail, VOICE: Phone };

export function InboxPage() {
  const [params, setParams] = useSearchParams();
  const folder = FOLDERS.some((item) => item.key === params.get('folder')) ? params.get('folder') : 'all';
  const selected = params.get('c');
  const [search, setSearch] = useState('');
  const [channel, setChannel] = useState('');
  const [assignee, setAssignee] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const query = useDebounced(search.trim(), 300);

  const counts = useInboxCounts();
  const list = useInboxList({ folder, search: query, channel, assignee });
  const thread = useThread(selected);
  const markRead = useMarkRead();

  const select = (id) => {
    const next = new URLSearchParams(params);
    if (id) next.set('c', id);
    else next.delete('c');
    setParams(next);
  };
  const openFolder = (key) => setParams(key === 'all' ? {} : { folder: key });

  // Opening a conversation is reading it — and again whenever more arrives while it is open.
  const unread = thread.data?.unreadCount ?? 0;
  const markReadRef = useRef(markRead.mutate);
  markReadRef.current = markRead.mutate;
  useEffect(() => {
    if (selected && thread.data && (unread > 0 || thread.data.isNew)) markReadRef.current(selected);
  }, [selected, unread, thread.data]);

  const items = list.data?.items ?? [];
  const pinned = items.filter((item) => item.pinned);
  const rest = items.filter((item) => !item.pinned);
  const filtered = Boolean(channel || assignee);

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] min-h-0">
      <h1 className="sr-only">Inbox</h1>

      {/* --- folders ------------------------------------------------------------------ */}
      <nav
        aria-label="Inbox folders"
        className={`w-48 shrink-0 flex-col border-r border-line bg-surface-raised p-2 ${selected ? 'hidden lg:flex' : 'hidden md:flex'}`}
      >
        <p className="px-2 pb-2 pt-1 text-base font-semibold text-ink">Inbox</p>
        <ul className="space-y-0.5">
          {FOLDERS.map((item) => {
            const Icon = FOLDER_ICONS[item.key];
            const active = folder === item.key;
            const count = counts.data?.[item.key];
            return (
              <li key={item.key}>
                <button
                  type="button"
                  onClick={() => openFolder(item.key)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${active ? 'bg-brand-50 font-medium text-link' : 'text-ink hover:bg-surface-sunken'}`}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  <span className="flex-1 text-left">{item.label}</span>
                  {count ? (
                    <span
                      className={`rounded-full px-1.5 text-xs ${item.key === 'spam' ? 'text-ink-muted' : 'bg-surface-sunken text-ink-muted'}`}
                    >
                      {countLabel(count)}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-subtle">
          Views
        </p>
        <ul className="space-y-0.5 text-sm">
          {[
            ['me', 'Assigned to me', counts.data?.mine],
            ['unassigned', 'Unassigned', counts.data?.unassigned],
          ].map(([key, label, count]) => (
            <li key={key}>
              <button
                type="button"
                aria-pressed={assignee === key}
                onClick={() => setAssignee(assignee === key ? '' : key)}
                className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 ${assignee === key ? 'bg-brand-50 font-medium text-link' : 'text-ink hover:bg-surface-sunken'}`}
              >
                {label}
                {count ? <span className="text-xs text-ink-muted">{countLabel(count)}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {/* --- conversation list ------------------------------------------------------- */}
      <section
        aria-label="Conversations"
        className={`w-full shrink-0 flex-col border-r border-line bg-surface-raised md:w-80 ${selected ? 'hidden lg:flex' : 'flex'}`}
      >
        <div className="space-y-2 border-b border-line p-2">
          <div className="flex gap-2">
            <label className="relative flex-1">
              <span className="sr-only">Search conversations</span>
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by name, number, etc."
                className="h-9 w-full rounded-lg border border-line-strong bg-surface-raised pl-8 pr-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              />
            </label>
            <button
              type="button"
              onClick={() => setFiltersOpen((value) => !value)}
              aria-expanded={filtersOpen}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 text-sm ${filtered ? 'border-brand-500 text-link' : 'border-line-strong text-ink-muted'} hover:bg-surface-sunken`}
            >
              <ListFilter className="size-4" aria-hidden="true" />
              Filter
            </button>
          </div>
          {filtersOpen ? (
            <div className="grid grid-cols-2 gap-2">
              <Select
                label="Channel"
                value={channel}
                onChange={(event) => setChannel(event.target.value)}
                options={[
                  { value: '', label: 'All channels' },
                  ...Object.entries(INBOX_CHANNEL_LABELS).map(([value, label]) => ({ value, label })),
                ]}
              />
              <AssigneeFilter value={assignee} onChange={setAssignee} />
            </div>
          ) : null}
          <p className="px-1 text-xs font-medium text-ink-muted md:hidden">
            {FOLDERS.find((item) => item.key === folder).label}
          </p>
        </div>

        <div className="flex-1 overflow-y-auto">
          {list.isError ? <ErrorState error={list.error} onRetry={list.refetch} /> : null}
          {list.isLoading ? <SkeletonRows rows={6} className="p-3" /> : null}
          {list.data && items.length === 0 ? (
            <EmptyState
              icon={InboxIcon}
              title={query || filtered ? 'No conversations match' : 'Nothing here'}
              description={
                query || filtered
                  ? 'Try another search or filter.'
                  : 'Conversations from WhatsApp and your website chat appear here as they arrive.'
              }
            />
          ) : null}
          {pinned.length > 0 ? <ListHeading>Pinned</ListHeading> : null}
          <ul>
            {pinned.map((item) => (
              <ConversationRow
                key={item.id}
                item={item}
                active={item.id === selected}
                onOpen={() => select(item.id)}
              />
            ))}
          </ul>
          {pinned.length > 0 && rest.length > 0 ? <ListHeading>Conversations</ListHeading> : null}
          <ul>
            {rest.map((item) => (
              <ConversationRow
                key={item.id}
                item={item}
                active={item.id === selected}
                onOpen={() => select(item.id)}
              />
            ))}
          </ul>
        </div>
      </section>

      {/* --- the conversation and the contact -------------------------------------------- */}
      {selected ? (
        <>
          <ChatPane thread={thread} onBack={() => select(null)} />
          {thread.data ? <ContactPanel conversation={thread.data} /> : null}
        </>
      ) : (
        <div className="chat-wallpaper hidden flex-1 items-center justify-center lg:flex">
          <EmptyState
            icon={MessagesSquare}
            title="Pick a conversation"
            description="Its messages, the contact and your team's notes open here."
          />
        </div>
      )}
    </div>
  );
}

function ListHeading({ children }) {
  return (
    <p className="bg-surface-sunken px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-ink-subtle">
      {children}
    </p>
  );
}

function ConversationRow({ item, active, onOpen }) {
  const ChannelIcon = CHANNEL_ICONS[item.channel] ?? MessagesSquare;
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-current={active ? 'true' : undefined}
        className={`flex w-full gap-2.5 border-b border-line px-3 py-2.5 text-left ${active ? 'bg-brand-50' : 'hover:bg-surface-sunken'}`}
      >
        <span
          className={`grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold ${avatarTone(item.identifier)}`}
          aria-hidden="true"
        >
          {initials(item.name)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span
              className={`min-w-0 flex-1 truncate text-sm ${item.unreadCount ? 'font-semibold' : 'font-medium'} text-ink`}
            >
              {item.name}
            </span>
            {item.pinned ? (
              <Pin className="size-3.5 shrink-0 fill-brand-500 text-brand-500" aria-label="Pinned" />
            ) : null}
            <span className="shrink-0 text-[11px] text-ink-muted">{listTime(item.lastMessageAt)}</span>
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-xs text-ink-muted">{item.preview}</span>
            {item.unreadCount ? (
              <span
                className="grid min-w-5 shrink-0 place-items-center rounded-full bg-brand-600 px-1.5 text-[10px] font-semibold text-ink-inverse"
                aria-label={`${item.unreadCount} unread`}
              >
                {countLabel(item.unreadCount)}
              </span>
            ) : null}
          </span>
          <span className="mt-1 flex items-center gap-2 text-[11px] text-ink-muted">
            <span className="min-w-0 flex-1 truncate">
              <Owner item={item} />
            </span>
            {item.isNew ? (
              <span className="rounded bg-info-soft px-1 text-[10px] font-medium text-info">New</span>
            ) : null}
            {item.status === 'RESOLVED' ? (
              <span className="rounded bg-success-soft px-1 text-[10px] font-medium text-success">
                Resolved
              </span>
            ) : null}
            <ChannelIcon
              className={`size-3.5 shrink-0 ${item.channel === 'WHATSAPP' ? 'text-success' : 'text-link'}`}
              aria-label={INBOX_CHANNEL_LABELS[item.channel]}
            />
          </span>
        </span>
      </button>
    </li>
  );
}

/** Under each row: the teammate who has it, else the bot that last ran, else "Unassigned". */
function Owner({ item }) {
  if (item.assignee) {
    return (
      <span className="inline-flex items-center gap-1">
        <span
          className={`grid size-4 place-items-center rounded-full text-[8px] font-semibold ${avatarTone(item.assignee.id)}`}
          aria-hidden="true"
        >
          {initials(item.assignee.name)}
        </span>
        {item.assignee.name}
      </span>
    );
  }
  if (item.bot) {
    return (
      <span className="inline-flex items-center gap-1">
        <Workflow className="size-3 text-link" aria-hidden="true" />
        {item.bot.name}
      </span>
    );
  }
  return 'Unassigned';
}

function AssigneeFilter({ value, onChange }) {
  const people = useAssignees();
  return (
    <Select
      label="Assigned to"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      options={[
        { value: '', label: 'Anyone' },
        { value: 'me', label: 'Me' },
        { value: 'unassigned', label: 'Unassigned' },
        ...(people.data ?? []).map((person) => ({ value: person.id, label: person.name })),
      ]}
    />
  );
}

function useDebounced(value, delay) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
