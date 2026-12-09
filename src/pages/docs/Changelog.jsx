import { Badge } from '@/components/ui/Badge.jsx';
import { Callout, DocPage } from '@/components/docs/DocPage.jsx';
import { CHANGELOG } from '@/config/changelog.js';

/**
 * The changelog (module 27.06).
 *
 * Only things a caller of the public API can observe. A refactor or a new
 * dashboard screen is not a changelog entry — the reader is here to answer one
 * question, "does this affect my integration", and a log that records
 * everything answers it for nobody.
 */

const KIND_TONES = {
  added: 'success',
  changed: 'info',
  fixed: 'neutral',
  deprecated: 'warning',
};

export function Changelog() {
  return (
    <DocPage
      title="Changelog"
      intro="Changes to the public API. Nothing internal, nothing about the dashboard."
      sections={CHANGELOG.map((release) => ({
        id: release.id ?? `v${release.version}`,
        title: release.version,
      }))}
    >
      <Callout title="What will not appear here">
        Inside v1 nothing is removed, renamed or retyped — so there are no breaking changes to announce. If
        that ever has to change it happens at v2, with a deprecation notice at least twelve months beforehand.
      </Callout>

      <div className="space-y-10">
        {CHANGELOG.map((release) => (
          <section
            key={release.id ?? release.version}
            id={release.id ?? `v${release.version}`}
            className="scroll-mt-20"
          >
            <div className="flex flex-wrap items-baseline gap-3">
              <h2 className="text-lg font-semibold text-ink">{release.version}</h2>
              <time className="text-sm text-ink-subtle" dateTime={release.date}>
                {new Date(release.date).toLocaleDateString(undefined, {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </time>
            </div>

            {release.summary ? <p className="mt-1 text-sm text-ink-muted">{release.summary}</p> : null}

            <ul className="mt-4 space-y-3">
              {release.entries.map((entry) => (
                <li key={entry.title} className="rounded-lg border border-line px-4 py-3">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                    <Badge tone={KIND_TONES[entry.kind] ?? 'neutral'}>{entry.kind}</Badge>
                    {entry.title}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-ink-muted">{entry.detail}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </DocPage>
  );
}
