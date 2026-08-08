import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, FileSignature } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { ErrorState, LoadingState, Spinner } from '@/components/ui/states.jsx';
import { api } from '@/lib/api-client.js';

/**
 * The page a prospect lands on from the emailed signing link (module 4.03).
 *
 * Unauthenticated by design: the recipient has no account yet, and requiring
 * one before they can sign would invert the onboarding flow. The token in the
 * URL is the credential.
 *
 * Deliberately plain. This is a legal document, and the job of the page is to
 * make the terms easy to read and the commitment unambiguous — not to sell.
 */
export function SignContractPage() {
  const { token } = useParams();
  const [signerName, setSignerName] = useState('');
  const [agreed, setAgreed] = useState(false);

  const contract = useQuery({
    queryKey: ['sign', token],
    queryFn: ({ signal }) => api.get(`/contracts/sign/${token}`, { signal }),
    select: (payload) => payload.data,
    retry: false,
  });

  const sign = useMutation({
    mutationFn: () => api.post(`/contracts/sign/${token}`, { signerName, agreedToTerms: true }),
  });

  if (contract.isPending) return <LoadingState className="min-h-dvh" label="Loading your agreement…" />;

  if (contract.isError) {
    return (
      <Shell>
        <Card className="p-8">
          <ErrorState error={contract.error} />
          <p className="mt-2 text-center text-sm text-ink-muted">
            If you believe this is a mistake, reply to the email you received.
          </p>
        </Card>
      </Shell>
    );
  }

  const data = contract.data;
  const signed = sign.isSuccess || data.status === 'SIGNED';

  if (signed) {
    return (
      <Shell>
        <Card className="p-8 text-center">
          <div className="mx-auto mb-5 grid size-12 place-items-center rounded-full bg-success-soft">
            <CheckCircle2 className="size-6 text-success" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold text-ink">Agreement signed</h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">
            Thank you. We have recorded your signature on{' '}
            <span className="font-mono text-ink">{data.number}</span> and emailed you a copy.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">
            We will now set up your workspace and send your login details. Your account manager will be in
            touch to arrange the training session.
          </p>
        </Card>
      </Shell>
    );
  }

  return (
    <Shell>
      <Card className="overflow-hidden">
        <CardHeader title={data.title} description={`${data.number} · prepared for ${data.customerName}`} />

        <CardBody>
          <div className="max-h-[26rem] overflow-y-auto rounded-lg border border-line bg-surface-sunken p-5">
            <div className="whitespace-pre-wrap text-sm leading-relaxed text-ink">{data.body}</div>
          </div>

          <h2 className="mt-7 text-sm font-semibold text-ink">Commercial terms</h2>
          <dl className="mt-3 divide-y divide-line border-y border-line">
            {data.pricing.map((row) => (
              <div key={row.label} className="flex items-start justify-between gap-4 py-3">
                <div className="min-w-0">
                  <dt className="text-sm text-ink">{row.label}</dt>
                  {row.note ? <p className="mt-0.5 text-xs text-ink-subtle">{row.note}</p> : null}
                </div>
                <dd className="shrink-0 text-sm font-semibold tabular-nums text-ink">{row.value}</dd>
              </div>
            ))}
          </dl>

          {data.expiresAt ? (
            <p className="mt-4 text-xs text-ink-subtle">
              This offer is open for acceptance until{' '}
              {new Date(data.expiresAt).toLocaleDateString(undefined, {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
              .
            </p>
          ) : null}
        </CardBody>
      </Card>

      <Card className="mt-5 p-6">
        <div className="flex items-center gap-2.5">
          <FileSignature className="size-5 text-brand-600" aria-hidden="true" />
          <h2 className="text-base font-semibold text-ink">Sign this agreement</h2>
        </div>

        <form
          className="mt-5 space-y-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (agreed && signerName.trim().length >= 2) sign.mutate();
          }}
        >
          <FormError>{sign.error?.message}</FormError>

          <Field
            label="Type your full name"
            required
            value={signerName}
            onChange={(e) => setSignerName(e.target.value)}
            placeholder={data.signerName ?? 'Your full name'}
            hint="Typing your name here has the same effect as signing by hand."
          />

          <label className="flex items-start gap-2.5 text-sm text-ink">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 size-4 rounded border-line-strong text-brand-600 focus:ring-2 focus:ring-brand-500/40"
            />
            <span>
              I have read the agreement above, I accept its terms on behalf of{' '}
              <strong>{data.customerName}</strong>, and I am authorised to do so.
            </span>
          </label>

          <Button
            type="submit"
            className="w-full"
            disabled={!agreed || signerName.trim().length < 2 || sign.isPending}
          >
            {sign.isPending ? <Spinner className="size-4" /> : 'Sign agreement'}
          </Button>

          <p className="text-center text-xs text-ink-subtle">
            {/* Stated plainly because it is true and because it is what makes a
                typed-name signature hold up. */}
            Your name, the date, your IP address and the exact text above are recorded together as evidence of
            this signature.
          </p>
        </form>
      </Card>
    </Shell>
  );
}

function Shell({ children }) {
  return (
    <div className="min-h-dvh bg-surface-sunken px-6 py-12">
      <div className="mx-auto w-full max-w-2xl">
        <div className="mb-8 flex items-center justify-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-lg bg-brand-600 text-sm font-bold text-white">
            AI
          </span>
          <span className="text-sm font-semibold text-ink">Agent Platform</span>
        </div>
        {children}
      </div>
    </div>
  );
}
