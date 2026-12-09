import { Link, useParams } from 'react-router-dom';

import { CodeBlock } from '@/components/docs/CodeBlock.jsx';
import { DocPage, DocSection, DocTable } from '@/components/docs/DocPage.jsx';
import { DOC_GUIDES } from '@/config/docs-guides.js';

export function Guide() {
  const { guide } = useParams();
  const page = DOC_GUIDES.find((entry) => entry.slug === guide);
  if (!page) {
    return (
      <DocPage title="Documentation page not found" intro="This guide does not exist.">
        <Link className="text-link underline" to="/docs">
          Return to getting started
        </Link>
      </DocPage>
    );
  }

  return (
    <DocPage title={page.title} intro={page.intro}>
      {page.sections.map((section) => (
        <DocSection key={section.id} id={section.id} title={section.title}>
          {section.paragraphs?.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          {section.steps ? (
            <ol className="list-decimal space-y-3 pl-5">
              {section.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          ) : null}
          {section.table ? <DocTable {...section.table} /> : null}
          {section.code ? <CodeBlock language={section.code.language} code={section.code.value} /> : null}
          {section.links ? (
            <ul className="flex flex-wrap gap-x-5 gap-y-2">
              {section.links.map(([to, title]) => (
                <li key={to}>
                  <Link className="text-link underline underline-offset-4" to={to}>
                    {title} →
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </DocSection>
      ))}
    </DocPage>
  );
}
