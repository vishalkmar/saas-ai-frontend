import { useQuery } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import { useEffect } from 'react';

import { Markdown } from '@/components/Markdown.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { LoadingState } from '@/components/ui/states.jsx';
import { api } from '@/lib/api-client.js';
import { siteKeys, useSite } from '@/lib/site.js';

const TITLES = { privacy: 'Privacy Policy', terms: 'Terms and Conditions', refund: 'Refund Policy' };

/**
 * Privacy, Terms and Refund (Phase 41): written on the admin Site
 * Configuration screen, rendered here from Markdown. Until a page is written
 * it says so, rather than showing an empty page or a 404.
 */
export function LegalPage({ slug }) {
  const site = useSite();
  const page = useQuery({
    queryKey: siteKeys.legal(slug),
    queryFn: ({ signal }) =>
      api.get(`/public/site/legal/${slug}`, { signal }).then((payload) => payload.data),
    retry: false,
  });
  const title = TITLES[slug];

  useEffect(() => {
    document.title = `${title} — ${site.company.productName}`;
  }, [title, site.company.productName]);

  return (
    <div className="border-b border-line bg-surface">
      <div className="bg-surface-sunken">
        <div className="mx-auto max-w-3xl px-6 pb-10 pt-16">
          <p className="text-sm font-semibold uppercase tracking-wider text-link">Legal</p>
          <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-ink">{title}</h1>
          {page.data?.updatedAt ? (
            <p className="mt-3 text-sm text-ink-muted">
              Last updated{' '}
              {new Date(page.data.updatedAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </p>
          ) : null}
        </div>
      </div>

      <article className="mx-auto max-w-3xl px-6 py-12">
        {page.isLoading ? <LoadingState label="Loading…" /> : null}
        {page.data ? <Markdown source={page.data.body} /> : null}
        {page.isError ? (
          <div className="rounded-2xl border border-dashed border-line-strong p-10 text-center">
            <FileText className="mx-auto size-8 text-ink-subtle" aria-hidden="true" />
            <p className="mt-3 font-medium text-ink">This page is being prepared.</p>
            <p className="mt-1 text-sm text-ink-muted">
              For any question about our {title.toLowerCase()}, write to{' '}
              <a className="text-link hover:underline" href={`mailto:${site.contact.email}`}>
                {site.contact.email}
              </a>
              .
            </p>
            <Button to="/" variant="secondary" className="mt-5">
              Back to the home page
            </Button>
          </div>
        ) : null}
      </article>
    </div>
  );
}
