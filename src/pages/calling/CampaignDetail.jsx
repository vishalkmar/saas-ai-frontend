import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Pause, Pencil, Play, Trash2, Upload } from 'lucide-react';

import { CampaignForm } from '@/components/calling/CampaignForm.jsx';
import { CallsTable, Checkbox, TextArea } from '@/components/calling/parts.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader, StatTile } from '@/components/ui/Card.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { FormError } from '@/components/ui/Field.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { ErrorState, LoadingState } from '@/components/ui/states.jsx';
import { PURPOSES } from '@/lib/calling.js';
import {
  useAddContacts,
  useCalls,
  useCampaign,
  useCampaignStatus,
  useDeleteCampaign,
  useUpdateCampaign,
} from '@/lib/api/calling.js';
import { parseContacts } from '@/lib/calling-contacts.js';
import { formatDateTime, formatEnum } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

/** One campaign: who is on it, starting and stopping it, and how each call went. */
export function CampaignDetail() {
  const { id } = useParams();
  const campaign = useCampaign(id);
  const calls = useCalls({ campaignId: id, limit: 100 });
  const can = useCan();

  if (campaign.isPending) return <LoadingState label="Loading the campaign…" />;
  if (!campaign.data) return <ErrorState error={campaign.error} onRetry={campaign.refetch} />;
  const row = campaign.data;
  const shown = calls.data?.calls.length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-0"
        back={{ to: '/app/calling/campaigns', label: 'Campaigns' }}
        title={row.name}
        description={`${PURPOSES[row.purpose]}${row.startAt ? ` · from ${formatDateTime(row.startAt)}` : ''}`}
        meta={<Badge tone={row.status === 'RUNNING' ? 'success' : 'neutral'}>{formatEnum(row.status)}</Badge>}
        actions={can('calling:operate') ? <CampaignActions campaign={row} /> : null}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="People" value={row.total} />
        <StatTile label="Called" value={row.done} hint={`${row.total - row.done} still to go`} />
        <StatTile label="Converted" value={row.converted} />
      </div>

      {row.brief ? (
        <Card>
          <CardHeader title="Brief" />
          <CardBody>
            <p className="whitespace-pre-wrap text-sm text-ink">{row.brief}</p>
          </CardBody>
        </Card>
      ) : null}

      {can('calling:operate') ? <AddPeople campaignId={id} /> : null}

      <Card>
        <CardHeader
          title="People"
          description={
            (calls.data?.total ?? 0) > shown
              ? `The latest ${shown} of ${calls.data.total}. The Calls screen shows them all.`
              : undefined
          }
        />
        <CallsTable
          calls={calls.data?.calls}
          caption={`People on ${row.name}`}
          showCampaign={false}
          loading={calls.isPending}
          error={calls.data ? null : calls.error}
          onRetry={calls.refetch}
          empty={{ title: 'Nobody yet', description: 'Add people first, then start calling.' }}
        />
      </Card>
    </div>
  );
}

function CampaignActions({ campaign }) {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const status = useCampaignStatus(campaign.id);
  const update = useUpdateCampaign(campaign.id);
  const remove = useDeleteCampaign(campaign.id);
  const [open, setOpen] = useState(null);
  const [consent, setConsent] = useState(false);
  const waiting = campaign.total - campaign.done;
  const close = () => setOpen(null);

  async function start(event) {
    event.preventDefault();
    try {
      await status.mutateAsync({ status: 'RUNNING', ...(campaign.consentAt ? {} : { consent }) });
      toast.success('Started');
      close();
    } catch {
      /* shown in the dialog */
    }
  }
  async function pause() {
    try {
      await status.mutateAsync({ status: 'PAUSED' });
      toast.success('Paused. Calls already on the line will finish.');
    } catch (error) {
      toast.error(error.message, { error });
    }
  }
  async function drop() {
    const ok = await confirm({
      title: `Remove ${campaign.name}?`,
      description: 'People still waiting will not be called. Finished calls stay on the Calls screen.',
      confirmLabel: 'Remove campaign',
      destructive: true,
    });
    if (!ok) return;
    try {
      await remove.mutateAsync();
      navigate('/app/calling/campaigns');
    } catch (error) {
      toast.error(error.message, { error });
    }
  }

  return (
    <>
      {campaign.status === 'RUNNING' ? (
        <Button variant="secondary" onClick={pause} disabled={status.isPending}>
          <Pause className="size-4" aria-hidden="true" />
          Pause
        </Button>
      ) : (
        <Button onClick={() => setOpen('start')} disabled={waiting === 0}>
          <Play className="size-4" aria-hidden="true" />
          Start calling
        </Button>
      )}
      <Button variant="secondary" onClick={() => setOpen('edit')}>
        <Pencil className="size-4" aria-hidden="true" />
        Edit
      </Button>
      <Button variant="ghost" aria-label="Remove campaign" onClick={drop}>
        <Trash2 className="size-4" aria-hidden="true" />
      </Button>

      <Dialog
        open={open === 'start'}
        onClose={close}
        title={`Start calling ${waiting} ${waiting === 1 ? 'person' : 'people'}?`}
        description="Real phones will ring, in your calling hours. You can pause at any time."
      >
        <form onSubmit={start} className="space-y-4 pb-5">
          {campaign.consentAt ? null : (
            <Checkbox
              label="These people agreed to be called by us"
              hint="We record who confirmed it and when."
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
            />
          )}
          <FormError>{status.error?.message}</FormError>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={close}>
              Not yet
            </Button>
            <Button type="submit" disabled={status.isPending || !(consent || campaign.consentAt)}>
              {status.isPending ? 'Starting…' : 'Start'}
            </Button>
          </div>
        </form>
      </Dialog>
      <Dialog open={open === 'edit'} onClose={close} title="Edit campaign">
        <CampaignForm
          campaign={campaign}
          mutation={update}
          submitLabel="Save"
          onCancel={close}
          onSaved={() => {
            close();
            toast.success('Saved');
          }}
        />
      </Dialog>
    </>
  );
}

function AddPeople({ campaignId }) {
  const add = useAddContacts(campaignId);
  const [text, setText] = useState('');
  const [result, setResult] = useState(null);
  const [unreadable, setUnreadable] = useState(null);
  const { contacts, details } = useMemo(() => parseContacts(text), [text]);
  const people = contacts.length === 1 ? '1 person' : `${contacts.length} people`;
  const addLabel = contacts.length > 0 ? `Add ${people}` : 'Add people';

  async function readFile(event) {
    const [file] = event.target.files;
    // So that choosing the same file again, once corrected, reads it again.
    event.target.value = '';
    if (!file) return;
    setResult(null);
    const content = await file.text();
    // A spreadsheet file is a ZIP; read as text it is noise.
    const excel = content.startsWith('PK');
    setUnreadable(
      excel ? 'That is an Excel file. Save it as CSV, or copy the cells and paste them here.' : null,
    );
    if (!excel) setText(content);
  }

  async function submit(event) {
    event.preventDefault();
    try {
      setResult(await add.mutateAsync(contacts));
      setText('');
    } catch {
      /* shown below */
    }
  }

  return (
    <Card>
      <CardHeader
        title="Add people"
        description="Paste rows from a spreadsheet, or choose a CSV file. Extra columns become things the agent knows about each person."
      />
      <CardBody>
        <form onSubmit={submit} className="space-y-4">
          <TextArea
            label="List"
            rows={5}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={'phone, name, city, enquiry\n98765 43210, Meera, Pune, Goa package'}
          />
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-line-strong bg-surface-raised px-4 text-sm font-medium text-ink focus-within:ring-2 focus-within:ring-brand-500/40 hover:bg-surface-sunken">
              <Upload className="size-4" aria-hidden="true" />
              Choose a CSV file
              <input type="file" accept=".csv,.tsv,.txt,text/csv" className="sr-only" onChange={readFile} />
            </label>
            <Button type="submit" disabled={contacts.length === 0 || add.isPending}>
              {add.isPending ? 'Adding…' : addLabel}
            </Button>
            {details.length > 0 ? (
              <p className="text-sm text-ink-muted">The agent will also know: {details.join(', ')}</p>
            ) : null}
          </div>
          <FormError>{unreadable ?? add.error?.message}</FormError>
        </form>
        {result ? <Added result={result} /> : null}
      </CardBody>
    </Card>
  );
}

function Added({ result }) {
  const { added, skipped } = result;
  return (
    <div role="status" className="mt-4 text-sm text-ink">
      <p>
        Added {added}.{skipped.length > 0 ? ` Left out ${skipped.length}:` : ''}
      </p>
      {skipped.length > 0 ? (
        <ul className="mt-1 max-h-40 space-y-0.5 overflow-y-auto text-ink-muted">
          {skipped.slice(0, 200).map((row, index) => (
            <li key={`${row.phone}-${index}`}>
              {row.phone}
              {row.name ? ` (${row.name})` : ''}: {row.reason}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
