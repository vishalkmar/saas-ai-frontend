import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';

import { CampaignForm } from '@/components/calling/CampaignForm.jsx';
import { NoAgentYet } from '@/components/calling/parts.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card } from '@/components/ui/Card.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { PURPOSES } from '@/lib/calling.js';
import { useCallingAgent, useCampaigns, useCreateCampaign } from '@/lib/api/calling.js';
import { formatDate, formatEnum } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

const STATE_TONE = { DRAFT: 'neutral', RUNNING: 'success', PAUSED: 'warning', COMPLETED: 'info' };

const COLUMNS = [
  {
    key: 'name',
    header: 'Campaign',
    sortValue: (row) => row.name.toLowerCase(),
    render: (row) => (
      <Link to={`/app/calling/campaigns/${row.id}`} className="font-medium text-link hover:underline">
        {row.name}
      </Link>
    ),
  },
  { key: 'purpose', header: 'For', render: (row) => PURPOSES[row.purpose] },
  {
    key: 'status',
    header: 'State',
    render: (row) => <Badge tone={STATE_TONE[row.status]}>{formatEnum(row.status)}</Badge>,
  },
  { key: 'done', header: 'Called', align: 'right', render: (row) => `${row.done} of ${row.total}` },
  { key: 'converted', header: 'Converted', align: 'right', sortValue: (row) => row.converted },
  {
    key: 'created',
    header: 'Created',
    sortValue: (row) => row.createdAt,
    render: (row) => formatDate(row.createdAt),
  },
];

/** Lists of people to call, each with its own brief. */
export function CampaignsPage() {
  const can = useCan();
  const navigate = useNavigate();
  const agent = useCallingAgent();
  const campaigns = useCampaigns();
  const create = useCreateCampaign();
  const [creating, setCreating] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-0"
        title="Campaigns"
        description="A list of people to call, and what to tell them. The agent works through it in calling hours."
        actions={
          can('calling:operate') && agent.data?.agent ? (
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" aria-hidden="true" />
              New campaign
            </Button>
          ) : null
        }
      />
      {agent.data && !agent.data.agent ? (
        <NoAgentYet />
      ) : (
        <Card>
          <DataTable
            caption="Campaigns"
            columns={COLUMNS}
            rows={campaigns.data}
            rowKey={(row) => row.id}
            loading={campaigns.isPending}
            error={campaigns.data ? null : campaigns.error}
            onRetry={campaigns.refetch}
            empty={{ title: 'No campaigns yet', description: 'Create one, add people, then start it.' }}
          />
        </Card>
      )}
      <Dialog open={creating} onClose={() => setCreating(false)} title="New campaign">
        <CampaignForm
          mutation={create}
          submitLabel="Create, then add people"
          onCancel={() => setCreating(false)}
          onSaved={(campaign) => navigate(`/app/calling/campaigns/${campaign.id}`)}
        />
      </Dialog>
    </div>
  );
}
