import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { useParams } from 'react-router-dom';

import { Button } from '@/components/ui/Button.jsx';
import { Card } from '@/components/ui/Card.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { useCheckout } from '@/lib/api/checkout.js';
import { money } from '@/lib/format.js';

/**
 * Where Cashfree sends the customer back (Phase 48.8).
 *
 * It only reads: the plan changes when the gateway confirms the payment, which
 * can be a few seconds after this page opens, so it checks every two seconds
 * while the checkout is still open.
 */
export function CheckoutReturnPage() {
  const { id } = useParams();
  const checkout = useCheckout(id);

  if (checkout.isPending) return <SkeletonRows rows={3} />;
  if (checkout.isError) return <ErrorState error={checkout.error} onRetry={() => checkout.refetch()} />;

  const { status, plan, kind, amountMinor, currency, invoice } = checkout.data;
  const view =
    status === 'PAID'
      ? {
          icon: <CheckCircle2 className="size-10 text-success" aria-hidden="true" />,
          title: kind === 'addon' ? `${plan?.name} added` : `You are on ${plan?.name}`,
          body: `Payment of ${money(amountMinor, currency)} received${invoice ? ` (invoice ${invoice.number})` : ''}. Your new limits apply now.`,
        }
      : status === 'OPEN'
        ? {
            icon: <Clock className="size-10 text-ink-muted" aria-hidden="true" />,
            title: 'Confirming your payment…',
            body: 'This usually takes a few seconds. You can leave this page; your plan changes as soon as the payment is confirmed.',
          }
        : {
            icon: <XCircle className="size-10 text-danger" aria-hidden="true" />,
            title: 'The payment was not completed',
            body: 'Nothing was changed and nothing was charged. You can try again from Plans.',
          };

  return (
    <div>
      <PageHeader title="Checkout" back={{ to: '/app/usage/plans', label: 'Plans' }} />
      <Card className="mx-auto max-w-lg p-8 text-center">
        <div className="flex justify-center">{view.icon}</div>
        <h2 className="mt-4 text-lg font-semibold text-ink" role="status">
          {view.title}
        </h2>
        <p className="mt-2 text-sm text-ink-muted">{view.body}</p>
        <div className="mt-6 flex justify-center gap-2">
          {status === 'PAID' ? <Button to="/app/usage">See your plan and limits</Button> : null}
          {status !== 'PAID' && status !== 'OPEN' ? <Button to="/app/usage/plans">Back to plans</Button> : null}
        </div>
      </Card>
    </div>
  );
}
