import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { Button } from '@/components/ui/Button.jsx';
import { Card } from '@/components/ui/Card.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { Spinner } from '@/components/ui/states.jsx';
import { api } from '@/lib/api-client.js';

/**
 * Book a demo (module 3.04) — the only way an account can begin.
 *
 * There is no self-serve signup, so this form is the front door of the whole
 * business. It posts straight into the Lead pipeline, carrying the campaign
 * parameters from the URL so Sales can see which ad or email produced the
 * enquiry without asking the person who filled it in.
 */
export function ContactPage() {
  const [params] = useSearchParams();
  const [form, setForm] = useState({
    companyName: '',
    contactName: '',
    email: '',
    phone: '',
    companySize: '',
    message: '',
    companyFax: '', // honeypot — see below
  });
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);

  const set = (field) => (event) => setForm((f) => ({ ...f, [field]: event.target.value }));

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setStatus('submitting');

    try {
      await api.post('/leads', {
        ...form,
        // Attribution is read from the URL, not typed by the visitor: whoever
        // clicked the ad should not have to know or care what a UTM tag is.
        utmSource: params.get('utm_source') ?? undefined,
        utmMedium: params.get('utm_medium') ?? undefined,
        utmCampaign: params.get('utm_campaign') ?? undefined,
        interestedPlanKey: params.get('plan') ?? undefined,
      });
      setStatus('sent');
    } catch (err) {
      setError(err.message);
      setStatus('idle');
    }
  }

  if (status === 'sent') {
    return (
      <div className="mx-auto max-w-xl px-6 py-24 text-center">
        <div className="mx-auto mb-5 grid size-12 place-items-center rounded-full bg-success-soft">
          <CheckCircle2 className="size-6 text-success" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-semibold text-ink">Thanks — we’ll be in touch</h1>
        <p className="mt-3 text-ink-muted">
          Someone from the team will reach out within one business day to arrange a short scoping call. If it
          is urgent, reply to the confirmation email and it will reach us faster.
        </p>
        <Button to="/" variant="secondary" className="mt-8">
          Back to home
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-12 px-6 py-16 lg:grid-cols-2">
      <div>
        <h1 className="text-3xl font-semibold text-ink">Book a demo</h1>
        <p className="mt-4 text-ink-muted">
          Tell us what your agent needs to know and where it should live. We will walk you through the
          training studio with your own material, not a canned demo.
        </p>

        <h2 className="mt-10 text-sm font-semibold uppercase tracking-wide text-ink-subtle">
          What happens next
        </h2>
        <ol className="mt-4 space-y-4">
          {[
            ['A short scoping call', 'Twenty minutes on what you want the agent to do.'],
            ['A written contract', 'Plan, setup scope and pricing, sent for signature.'],
            ['We activate your workspace', 'Your account, first agent and API keys are provisioned.'],
          ].map(([title, body], index) => (
            <li key={title} className="flex gap-3.5">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-600 text-xs font-semibold text-white">
                {index + 1}
              </span>
              <div>
                <p className="text-sm font-medium text-ink">{title}</p>
                <p className="text-sm text-ink-muted">{body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <Card className="p-7">
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <FormError>{error}</FormError>

          <Field
            label="Company"
            required
            value={form.companyName}
            onChange={set('companyName')}
            placeholder="Acme Retail"
          />
          <Field
            label="Your name"
            required
            value={form.contactName}
            onChange={set('contactName')}
            placeholder="Meera Nair"
          />
          <Field
            label="Work email"
            type="email"
            required
            value={form.email}
            onChange={set('email')}
            placeholder="you@company.com"
          />
          <Field
            label="Phone"
            type="tel"
            value={form.phone}
            onChange={set('phone')}
            hint="Optional, but it usually gets you a faster reply."
          />

          <div>
            <label htmlFor="size" className="block text-sm font-medium text-ink">
              Company size
            </label>
            <select
              id="size"
              value={form.companySize}
              onChange={set('companySize')}
              className="mt-1.5 block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
            >
              <option value="">Prefer not to say</option>
              <option value="1-10">1–10</option>
              <option value="11-50">11–50</option>
              <option value="51-200">51–200</option>
              <option value="201-1000">201–1000</option>
              <option value="1000+">1000+</option>
            </select>
          </div>

          <div>
            <label htmlFor="message" className="block text-sm font-medium text-ink">
              What would you like the agent to do?
            </label>
            <textarea
              id="message"
              rows={4}
              value={form.message}
              onChange={set('message')}
              placeholder="e.g. Answer order and returns questions on our website and WhatsApp, from our policy documents."
              className="mt-1.5 block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40"
            />
          </div>

          {/*
            Honeypot. Hidden from people, visible to a bot filling in every
            field it finds. `aria-hidden` and `tabIndex={-1}` keep it away from
            screen readers and keyboard tabbing, so it never traps a real user.
          */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
            <label htmlFor="company-fax">Company fax</label>
            <input
              id="company-fax"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={form.companyFax}
              onChange={set('companyFax')}
            />
          </div>

          <Button type="submit" className="w-full" disabled={status === 'submitting'}>
            {status === 'submitting' ? <Spinner className="size-4" /> : 'Request a demo'}
          </Button>

          <p className="text-center text-xs text-ink-subtle">
            We will only use these details to contact you about the platform.
          </p>
        </form>
      </Card>
    </div>
  );
}
