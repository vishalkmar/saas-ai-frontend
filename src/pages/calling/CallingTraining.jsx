import { Navigate, useSearchParams } from 'react-router-dom';

import { NoAgentYet } from '@/components/calling/parts.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardHeader } from '@/components/ui/Card.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { useCallingAgent } from '@/lib/api/calling.js';
import { useDataSources, useDeleteSource } from '@/lib/api/training.js';
import { formatDateTime, formatEnum } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';
import { TRAINING_TABS, TrainingTabs } from '@/pages/tenant/TrainingStudio.jsx';

/** A phone call answers from these; live APIs and the chat prompt do not apply to it. */
const TABS = TRAINING_TABS.filter((tab) => ['documents', 'answers', 'data-sync', 'databases'].includes(tab.id));

/** What the calling agent knows. Separate from every chat agent's knowledge. */
export function CallingTraining() {
  const { data, isPending, error, refetch } = useCallingAgent();
  const [params] = useSearchParams();
  const agentId = data?.agent?.agentId;

  // The training tabs read the agent from the URL.
  if (agentId && params.get('agent') !== agentId) {
    const next = new URLSearchParams(params);
    next.set('agent', agentId);
    return <Navigate to={`?${next}`} replace />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-0"
        title="Training Centre"
        description="What the calling agent can answer from: documents, web pages, exact answers and your own data. Your chat agents do not share it."
      />
      {isPending ? <SkeletonRows rows={6} /> : null}
      {error && !data ? <ErrorState error={error} onRetry={refetch} /> : null}
      {data && !agentId ? <NoAgentYet /> : null}
      {agentId ? <TrainingTabs tabs={TABS} documentsExtra={<Learned agentId={agentId} />} /> : null}
    </div>
  );
}

function Learned({ agentId }) {
  const can = useCan();
  const confirm = useConfirm();
  const toast = useToast();
  const sources = useDataSources({ agentId });
  const remove = useDeleteSource();

  async function forget(source) {
    const ok = await confirm({
      title: `Remove ${source.name}?`,
      description: 'The calling agent will stop answering from it.',
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (!ok) return;
    try {
      await remove.mutateAsync(source.id);
      toast.success('Removed');
    } catch (error) {
      toast.error(error.message, { error });
    }
  }

  const columns = [
    { key: 'name', header: 'Source', render: (source) => <span className="font-medium">{source.name}</span> },
    { key: 'type', header: 'Kind', render: (source) => formatEnum(source.type) },
    { key: 'status', header: 'State', render: (source) => <Badge>{source.status}</Badge> },
    { key: 'added', header: 'Added', render: (source) => formatDateTime(source.createdAt) },
  ];
  if (can('knowledge:delete')) {
    columns.push({
      key: 'remove',
      header: <span className="sr-only">Remove</span>,
      align: 'right',
      render: (source) => (
        <Button size="sm" variant="ghost" onClick={() => forget(source)}>
          Remove<span className="sr-only"> {source.name}</span>
        </Button>
      ),
    });
  }

  return (
    <Card className="mt-6">
      <CardHeader title="Learned so far" />
      <DataTable
        caption="Documents and pages the calling agent has read"
        columns={columns}
        rows={sources.data?.data}
        rowKey={(source) => source.id}
        loading={sources.isPending}
        error={sources.error}
        onRetry={sources.refetch}
        empty={{ title: 'Nothing yet', description: 'Add a document or a web page above.' }}
      />
    </Card>
  );
}
