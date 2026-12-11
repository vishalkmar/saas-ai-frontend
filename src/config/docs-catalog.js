import { DOC_GUIDES } from './docs-guides.js';
import { CHANGELOG } from './changelog.js';

const existing = [
  {
    slug: '',
    title: 'Getting started',
    group: 'Start here',
    intro: 'First request, test and live keys, refusals and next steps.',
    sections: [
      ['steps', 'Setup checklist'],
      ['first-request', 'First request'],
      ['test-keys', 'Test and live keys'],
      ['refusals', 'Answer refusals'],
      ['next', 'Next steps'],
    ],
  },
  {
    slug: 'authentication',
    title: 'Authentication',
    group: 'Start here',
    intro: 'Bearer credentials, scopes, agent binding and rotation.',
    sections: [
      ['sending', 'Send your key'],
      ['kinds', 'Key types'],
      ['scopes', 'Scopes'],
      ['sessions', 'Dashboard sessions'],
      ['rotation', 'Rotate a key'],
    ],
  },
  {
    slug: 'sdks',
    title: 'SDKs & language examples',
    group: 'Build with the API',
    intro: 'Node.js, Python, PHP, curl, Java, Go, C# and Ruby.',
    sections: [
      ['why-no-deps', 'Requirements'],
      ['local-install', 'Install from source'],
      ['configuration', 'Client configuration'],
      ['methods', 'Method reference'],
      ['other-languages', 'Other languages'],
      ['install', 'First call'],
      ['streaming', 'Streaming'],
      ['threads', 'Conversation continuity'],
      ['errors', 'Error handling'],
    ],
  },
  {
    slug: 'endpoints',
    title: 'API reference',
    group: 'Build with the API',
    intro: 'All public HTTP methods, schemas, constraints, examples and test console.',
    sections: [],
  },
  {
    slug: 'training',
    title: 'Training API',
    group: 'Train your agents',
    intro: 'Add text, crawl websites, check indexing and delete sources.',
    sections: [
      ['add', 'Add text'],
      ['status', 'Indexing states'],
      ['websites', 'Add a website'],
      ['records', 'Keep it in sync with your platform'],
      ['removing', 'Delete a source'],
      ['limits', 'Quotas and limits'],
    ],
  },
  {
    slug: 'webhooks',
    title: 'Webhooks',
    group: 'Automate & operate',
    intro: 'Subscribe to events, verify HMAC signatures, handle retries and rotate secrets.',
    sections: [
      ['setup', 'Setup and permissions'],
      ['events', 'Event catalogue'],
      ['payload', 'Payload and delivery IDs'],
      ['verifying', 'Verify signatures'],
      ['responding', 'Acknowledge events'],
      ['retries', 'Retry schedule'],
      ['testing', 'Test and recover'],
      ['rotation', 'Secret rotation'],
    ],
  },
  {
    slug: 'limits',
    title: 'Rate limits & errors',
    group: 'Ship & troubleshoot',
    intro: 'Error codes, quotas, rate headers, retries and uncertain outcomes.',
    sections: [
      ['envelope', 'Error envelope'],
      ['statuses', 'Status codes'],
      ['limits', 'Rate limits'],
      ['retrying', 'Retry policy'],
      ['idempotency', 'Thread identifiers'],
    ],
  },
  {
    slug: 'changelog',
    title: 'Changelog',
    group: 'Ship & troubleshoot',
    intro: 'Public API release history.',
    sections: [],
  },
].map((page) => ({ ...page, sections: page.sections.map(([id, title]) => ({ id, title })) }));

export const DOC_GROUPS = [
  'Start here',
  'Build with the API',
  'Train your agents',
  'Connect channels',
  'Automate & operate',
  'Ship & troubleshoot',
];

const ORDER = [
  'overview',
  '',
  'authentication',
  'api-conventions',
  'chat',
  'streaming',
  'conversations',
  'sdks',
  'endpoints',
  'agents',
  'knowledge',
  'websites',
  'answers',
  'prompts',
  'live-apis',
  'training',
  'widget',
  'whatsapp',
  'telegram',
  'email',
  'database',
  'voice',
  'bots',
  'inbox',
  'permissions',
  'webhooks',
  'usage',
  'reports',
  'workspace',
  'limits',
  'production',
  'troubleshooting',
  'versioning',
  'changelog',
];

export const DOC_PAGES = DOC_GROUPS.flatMap((group) =>
  [...existing, ...DOC_GUIDES]
    .filter((page) => page.group === group)
    .sort((a, b) => ORDER.indexOf(a.slug) - ORDER.indexOf(b.slug)),
).map((page) => ({
  ...page,
  path: page.slug ? `/docs/${page.slug}` : '/docs',
  sections:
    page.slug === 'changelog'
      ? CHANGELOG.map((release) => ({ id: release.id ?? `v${release.version}`, title: release.version }))
      : page.sections,
}));

export function sectionText(section) {
  return [
    section.title,
    ...(section.paragraphs ?? []),
    ...(section.steps ?? []),
    ...(section.table?.head ?? []),
    ...(section.table?.rows.flat() ?? []),
    ...(section.links?.map(([, title]) => title) ?? []),
  ].join(' ');
}

/** Index the actual guide copy, so new sections automatically become searchable. */
export const DOC_SEARCH = DOC_PAGES.flatMap((page) => [
  { path: page.path, title: page.title, terms: `${page.intro} ${page.sections.map(sectionText).join(' ')}` },
  ...page.sections.map((section) => ({
    path: `${page.path}#${section.id}`,
    title: `${page.title} · ${section.title}`,
    terms: sectionText(section),
  })),
]);
