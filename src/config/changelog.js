/**
 * API release notes (module 27.06).
 *
 * ## This is the source, not a copy of one
 *
 * There is no release pipeline to feed this from yet, so a page that claimed to
 * be "generated from releases" would be generated from nothing. Instead this
 * file *is* the release notes: an entry is added in the same commit as the
 * change it describes, which is the only version of this that stays true.
 *
 * When a release pipeline exists, this file becomes its output and nothing on
 * the page has to change.
 *
 * ## What belongs here
 *
 * Only things a caller of the **public API** can observe. A refactor, a new
 * dashboard screen or an internal fix is not a changelog entry — a changelog
 * that logs everything is one nobody reads, and the reader is here to answer
 * "does this affect my integration".
 *
 * `kind` is one of:
 *   added      a new endpoint, field or capability. Safe to ignore.
 *   changed    behaviour a caller could notice. Read it.
 *   fixed      something that was wrong now is not.
 *   deprecated on its way out, with a date. Act before then.
 *
 * There is deliberately no `removed`: inside v1 nothing is removed. If that
 * ever changes it happens at v2, and the deprecation notice comes first.
 */

export const CHANGELOG = [
  {
    id: 'test-mode-2026-12-07',
    version: '1.0.0 · Test mode',
    date: '2026-12-07',
    summary: 'Test-key chat now verifies connectivity without generating a live answer.',
    entries: [
      {
        kind: 'changed',
        title: 'Simulated test-key chat',
        detail:
          'POST /chat and /chat/stream with a test key return a fixed answer without model use, message metering or transcript persistence. Other endpoints still operate on real workspace data.',
      },
      {
        kind: 'added',
        title: 'testMode in JSON answers',
        detail:
          'JSON chat responses include testMode. A test reply has null conversationId and messageId. Test streams emit meta, delta and done without conversation or saved events.',
      },
    ],
  },
  {
    version: '1.0.0',
    date: '2026-09-03',
    summary: 'The v1 API contract and official SDK source are available. Registry publication is pending.',
    entries: [
      {
        kind: 'added',
        title: 'The v1 public API',
        detail:
          'Twelve endpoints under /v1: chat, streaming chat, agents, conversations, documents and usage. Authenticated by an API key and scoped by what that key is allowed to do.',
      },
      {
        kind: 'added',
        title: 'Node, Python and PHP SDKs',
        detail:
          'Official clients with no dependencies of their own. Each retries a 429 or a 5xx with backoff and deliberately never retries a network failure.',
      },
      {
        kind: 'added',
        title: 'A generated endpoint reference',
        detail:
          'GET /v1/openapi.json is built from the same schemas the server validates requests with, so the reference cannot describe an API that does not exist.',
      },
      {
        kind: 'changed',
        title: 'The v1 contract is now frozen',
        detail:
          'No field will be removed, renamed or retyped inside v1. New optional fields and new enum values may still appear, so ignore what you do not recognise and never switch exhaustively on an enum.',
      },
    ],
  },

  {
    version: '0.9.0',
    date: '2026-08-20',
    summary: 'The website widget.',
    entries: [
      {
        kind: 'added',
        title: 'Embeddable chat widget',
        detail:
          'A script tag puts your agent on your own site. The public key in it is domain-locked: it only answers on the websites you registered.',
      },
      {
        kind: 'changed',
        title: 'A registered domain no longer has www stripped',
        detail:
          'Registering www.example.com used to be stored as example.com, which quietly widened the lock to the bare domain and every subdomain. It is now stored as typed. A registered example.com still covers its subdomains, as before.',
      },
    ],
  },

  {
    version: '0.8.0',
    date: '2026-08-06',
    summary: 'Your own database, read-only.',
    entries: [
      {
        kind: 'added',
        title: 'Database connector',
        detail:
          'Your agent can answer from a database you connect, through three independent layers: a parsed and allow-listed statement, a read-only transaction with a timeout, and a verified read-only account.',
      },
    ],
  },

  {
    version: '0.7.0',
    date: '2026-07-23',
    summary: 'WhatsApp and email channels.',
    entries: [
      {
        kind: 'added',
        title: 'WhatsApp Business and email',
        detail:
          'Your agent answers on both. Conversations from every channel appear in the same transcripts and count towards the same usage.',
      },
    ],
  },
];
