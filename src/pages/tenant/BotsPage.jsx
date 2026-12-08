import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { EllipsisVertical, MessageCircle, MessagesSquare, Plus, Search, Workflow } from 'lucide-react';

import { BotSettingsPanel } from '@/components/bots/BotSettingsPanel.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import {
  CHANNEL_LABELS,
  useBots,
  useCreateBot,
  useDeleteBot,
  useDuplicateBot,
  usePublishBot,
  useUnpublishBot,
} from '@/lib/api/bots.js';
import { useCan } from '@/lib/permissions.js';

/**
 * Bots (Phase 38) — every flow the workspace has built, which channel it runs
 * on, what starts it, and how often it ran this week.
 */

const PAGE_SIZES = [10, 20, 50];

export function BotsPage() {
  const can = useCan();
  const navigate = useNavigate();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [channel, setChannel] = useState('');
  const [creating, setCreating] = useState(false);
  const [pageSize, setPageSize] = useState(20);
  const [page, setPage] = useState(0);

  const query = useDebounced(search.trim(), 250);
  const bots = useBots({ ...(query ? { search: query } : {}), ...(channel ? { channel } : {}) });
  const create = useCreateBot();

  const rows = bots.data ?? [];
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pages - 1);
  const visible = rows.slice(current * pageSize, current * pageSize + pageSize);

  useEffect(() => setPage(0), [query, channel, pageSize]);

  const columns = useMemo(
    () => [
      {
        key: 'name',
        header: 'Name',
        render: (bot) => (
          <Link
            to={`/app/bots/${bot.id}`}
            className="inline-flex items-center gap-2 font-medium text-ink hover:text-link"
          >
            <Workflow className="size-4 text-link" aria-hidden="true" />
            {bot.name}
          </Link>
        ),
      },
      {
        key: 'channelType',
        header: 'Channel Type',
        render: (bot) => <ChannelChip channelType={bot.channelType} />,
      },
      {
        key: 'triggers',
        header: 'Triggers',
        render: (bot) =>
          bot.triggerType === 'DEFAULT' ? (
            <span className="text-xs text-ink-muted">Any message (default bot)</span>
          ) : (
            <span className="flex items-center gap-1">
              {bot.triggers[0] ? (
                <span
                  className="inline-block max-w-56 truncate rounded-md bg-brand-50 px-2 py-0.5 text-xs text-link"
                  title={bot.triggers.join('\n')}
                >
                  {bot.triggers[0]}
                </span>
              ) : (
                <span className="text-xs text-ink-muted">No trigger yet</span>
              )}
              {bot.triggers.length > 1 ? (
                <span className="text-xs text-ink-muted">+{bot.triggers.length - 1}</span>
              ) : null}
            </span>
          ),
      },
      {
        key: 'sessions7d',
        header: 'Last 7 Days Sessions',
        render: (bot) => <span className="tabular-nums">{bot.sessions7d}</span>,
      },
      {
        key: 'status',
        header: 'Status',
        render: (bot) => (
          <Badge tone={bot.status === 'PUBLISHED' ? 'success' : 'info'}>
            {bot.status === 'PUBLISHED' ? 'Published' : 'Draft'}
          </Badge>
        ),
      },
      {
        key: 'channels',
        header: 'Channel',
        render: (bot) =>
          bot.allChannels
            ? 'All Channels'
            : `${bot.integrationIds.length} channel${bot.integrationIds.length === 1 ? '' : 's'}`,
      },
      {
        key: 'updatedAt',
        header: 'Last updated',
        render: (bot) => <span className="whitespace-nowrap">{stamp(bot.updatedAt)}</span>,
      },
      {
        key: 'actions',
        header: <span className="sr-only">Actions</span>,
        align: 'right',
        render: (bot) => <RowMenu bot={bot} />,
      },
    ],
    [],
  );

  return (
    <div className="space-y-5 px-4 py-6 sm:px-6">
      <PageHeader
        title="Bots"
        description="Flows that answer on a channel before the AI agent does — started by a trigger phrase, or by any message."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative">
              <span className="sr-only">Search by name</span>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by name"
                className="h-10 w-56 rounded-lg border border-line-strong bg-surface-raised pl-9 pr-3 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              />
            </label>
            <Select
              label="Channel"
              hideLabel
              className="w-40"
              value={channel}
              onChange={(event) => setChannel(event.target.value)}
              options={[
                { value: '', label: 'All channels' },
                ...Object.entries(CHANNEL_LABELS).map(([value, label]) => ({ value, label })),
              ]}
            />
            {can('bots:edit') ? (
              <Button onClick={() => setCreating(true)}>
                <Plus className="size-4" aria-hidden="true" />
                Create New Bot
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="overflow-hidden rounded-card border border-line bg-surface-raised">
        <DataTable
          caption="Bots"
          columns={columns}
          rows={bots.data ? visible : undefined}
          rowKey={(bot) => bot.id}
          loading={bots.isLoading}
          error={bots.error}
          onRetry={bots.refetch}
          empty={
            query || channel
              ? { title: 'No bots match', description: 'Try another name or channel.' }
              : {
                  title: 'No bots yet',
                  description:
                    'A bot answers a known question the same way every time — a trip enquiry, a price, a brochure.',
                  action: can('bots:edit') ? (
                    <Button onClick={() => setCreating(true)}>
                      <Plus className="size-4" aria-hidden="true" />
                      Create New Bot
                    </Button>
                  ) : null,
                }
          }
        />

        {rows.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm text-ink-muted">
            <div className="flex items-center gap-2">
              <span>Show rows per page</span>
              <Select
                label="Rows per page"
                hideLabel
                className="w-20"
                value={String(pageSize)}
                onChange={(event) => setPageSize(Number(event.target.value))}
                options={PAGE_SIZES.map((size) => ({ value: String(size), label: String(size) }))}
              />
            </div>
            <div className="flex items-center gap-2">
              <span>
                Showing {current * pageSize + 1} – {current * pageSize + visible.length} of{' '}
                <span className="font-medium text-ink">{rows.length}</span>
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={current === 0}
                onClick={() => setPage(current - 1)}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={current >= pages - 1}
                onClick={() => setPage(current + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {creating ? (
        <BotSettingsPanel
          saving={create.isPending}
          error={create.error}
          onClose={() => {
            create.reset();
            setCreating(false);
          }}
          onSubmit={(values) =>
            create.mutate(values, {
              onSuccess: (payload) => {
                toast.success('Bot created');
                navigate(`/app/bots/${payload.data.id}`);
              },
            })
          }
        />
      ) : null}
    </div>
  );
}

function ChannelChip({ channelType }) {
  const Icon = channelType === 'WHATSAPP' ? MessageCircle : MessagesSquare;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon
        className={`size-4 ${channelType === 'WHATSAPP' ? 'text-success' : 'text-link'}`}
        aria-hidden="true"
      />
      {CHANNEL_LABELS[channelType] ?? channelType}
    </span>
  );
}

/** "1 Oct, 2026 | 12:40 PM" */
function stamp(value) {
  if (!value) return '—';
  const date = new Date(value);
  const day = date
    .toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    .replace(/ (\d{4})$/, ', $1');
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${day} | ${time}`;
}

function useDebounced(value, delay) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/** The ⋮ menu on each row. */
function RowMenu({ bot }) {
  const can = useCan();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const duplicate = useDuplicateBot();
  const publish = usePublishBot();
  const unpublish = useUnpublishBot();
  const remove = useDeleteBot();

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (!ref.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const run = (action) => {
    setOpen(false);
    action();
  };

  const fail = (error) =>
    toast.error(error.message, {
      description: error.requestId ? `Reference: ${error.requestId}` : undefined,
    });

  const items = [
    {
      label: can('bots:edit') ? 'Edit flow' : 'View flow',
      action: () => navigate(`/app/bots/${bot.id}`),
    },
    {
      label: 'Duplicate',
      permission: 'bots:edit',
      action: () =>
        duplicate.mutate(bot.id, {
          onSuccess: () => toast.success('Copy created as a draft'),
          onError: fail,
        }),
    },
    bot.status === 'PUBLISHED'
      ? {
          label: 'Unpublish',
          permission: 'bots:publish',
          action: async () => {
            const ok = await confirm({
              title: `Unpublish “${bot.name}”?`,
              description:
                'It stops answering, and anyone part-way through it is handed back to the AI agent.',
              confirmLabel: 'Unpublish',
            });
            if (ok)
              unpublish.mutate(bot.id, { onSuccess: () => toast.success('Unpublished'), onError: fail });
          },
        }
      : {
          label: 'Publish',
          permission: 'bots:publish',
          action: () =>
            publish.mutate(bot.id, { onSuccess: () => toast.success('Published'), onError: fail }),
        },
    {
      label: 'Delete',
      permission: 'bots:delete',
      danger: true,
      action: async () => {
        const ok = await confirm({
          title: `Delete “${bot.name}”?`,
          description: 'The flow and its logs are removed. Conversations it took part in stay in the inbox.',
          confirmLabel: 'Delete bot',
          destructive: true,
        });
        if (ok) remove.mutate(bot.id, { onSuccess: () => toast.success('Bot deleted'), onError: fail });
      },
    },
  ].filter((item) => !item.permission || can(item.permission));

  return (
    <div className="relative inline-block text-left" ref={ref}>
      <button
        type="button"
        aria-label={`Actions for ${bot.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="rounded-lg border border-line p-1.5 text-ink-muted hover:bg-surface-sunken hover:text-ink"
      >
        <EllipsisVertical className="size-4" aria-hidden="true" />
      </button>
      {open ? (
        <ul
          role="menu"
          className="absolute right-0 z-20 mt-1 w-44 rounded-lg border border-line bg-surface-raised py-1 shadow-lg"
        >
          {items.map((item) => (
            <li key={item.label} role="none">
              <button
                type="button"
                role="menuitem"
                onClick={() => run(item.action)}
                className={`block w-full px-3 py-2 text-left text-sm hover:bg-surface-sunken ${item.danger ? 'text-danger' : 'text-ink'}`}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
