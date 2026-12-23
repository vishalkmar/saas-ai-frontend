/** Customer-facing guides. Sources are repository-relative audit evidence, not public links. */
export const DOC_GUIDES = [
  {
    slug: 'overview',
    title: 'Platform overview',
    group: 'Start here',
    intro:
      'Understand how a workspace, its agents, knowledge and channels fit together before choosing your integration.',
    sources: ['backend/src/services/public-api.service.js', 'frontend/src/config/navigation.js'],
    sections: [
      {
        id: 'model',
        title: 'The building blocks',
        table: {
          head: ['Concept', 'Purpose', 'Where to configure it'],
          rows: [
            [
              'Workspace',
              'Your organization’s members, subscription, integrations and data boundary.',
              'Settings and Team',
            ],
            [
              'Agent',
              'An assistant with its own knowledge and published instructions.',
              'Train → My AI Agents',
            ],
            [
              'Knowledge',
              'Documents, web pages and trained answers used to ground replies.',
              'Training Studio and Data Sources',
            ],
            [
              'Channel',
              'Where questions arrive: your API integration, website or connected messaging service.',
              'Deploy → Integrations',
            ],
            [
              'Conversation',
              'A thread of messages associated with an agent and channel.',
              'Inbox or the conversation API',
            ],
            ['Bot', 'A published flow with deterministic steps, questions and routing.', 'Bots'],
          ],
        },
      },
      {
        id: 'choose',
        title: 'Choose an integration path',
        table: {
          head: ['Your goal', 'Start with', 'Credential'],
          rows: [
            [
              'Add a chat bubble to a website',
              'Website widget setup and its generated script snippet.',
              'Public pk_web_ key',
            ],
            [
              'Ask an agent from your backend',
              'POST /v1/chat, then streaming if your UI needs it.',
              'Secret sk_test_ or sk_live_ key',
            ],
            [
              'Answer channel messages',
              'Connect WhatsApp, Telegram or email in Integrations.',
              'Provider credentials stored through the dashboard',
            ],
            [
              'Keep knowledge in sync',
              'Text and website ingestion through the Training API.',
              'A separate key with train scope',
            ],
            ['React to platform events', 'An HTTPS webhook receiver.', 'Webhook signing secret'],
          ],
        },
      },
      {
        id: 'boundaries',
        title: 'Public API and dashboard workflows',
        paragraphs: [
          'The API reference describes the versioned, API-key-authenticated integration surface. Agent creation, team access, billing, bot editing, report generation and channel setup are dashboard workflows. Their session-authenticated routes are not part of the public v1 compatibility promise.',
          'A role controls what a signed-in teammate may do. A scope controls what an API key may do. A plan controls which features and allowances the workspace has. Passing one check does not bypass the other checks.',
        ],
      },
      {
        id: 'first-success',
        title: 'What a successful setup looks like',
        steps: [
          'Activate your workspace through your onboarding contact and sign in.',
          'Choose an agent, issue a chat-scoped test key and verify GET /v1/me.',
          'Make a test chat request. Expect testMode: true and no saved conversation.',
          'Add knowledge, wait for INDEXED, and ask a known question in Playground.',
          'Use a live key on your server or connect a channel. Check the real answer, citations and transcript.',
        ],
        links: [
          ['/docs', 'Follow the first-request guide'],
          ['/docs/production', 'Prepare for production'],
        ],
      },
    ],
  },
  {
    slug: 'api-conventions',
    title: 'API conventions',
    group: 'Start here',
    intro: 'Base URLs, request bodies, response envelopes and collection behaviour shared by the public API.',
    sources: [
      'backend/src/app.js',
      'backend/src/schemas/public-api.schemas.js',
      'backend/src/services/public-api.service.js',
    ],
    sections: [
      {
        id: 'base-url',
        title: 'Find your base URL',
        paragraphs: [
          'Use the API origin supplied for your deployment, with /v1 appended once. The live API reference displays the server URL returned by /v1/openapi.json. If it is relative (/v1), resolve it against the origin serving that document. example.com addresses in examples are placeholders, not a hosted service.',
          'Send Authorization: Bearer <key> on each request. For a JSON body send Content-Type: application/json. Server SDK configuration takes a base URL that already includes /v1; do not append it a second time.',
        ],
        code: {
          language: 'shell',
          value:
            'export AGENT_BASE_URL="https://YOUR_API_HOST/v1"\nexport AGENT_API_KEY="YOUR_TEST_KEY"\ncurl --fail-with-body "$AGENT_BASE_URL/me" \\\n  -H "Authorization: Bearer $AGENT_API_KEY"',
        },
      },
      {
        id: 'bodies',
        title: 'Request validation and size',
        paragraphs: [
          'Field names use camelCase, for example agentId and externalId. Request objects are strict: unknown fields are rejected with 422. A misspelled agent_id is not an alias. IDs are UUID strings. Dates in responses are ISO 8601 strings; a missing optional value may be returned as null.',
          'The current JSON parser limits the entire request body to 1 MiB. The text-content validator permits a larger string, but that does not override the transport limit. Keep JSON text uploads below 1 MiB including JSON encoding overhead, or use the dashboard file uploader for larger sources. Malformed JSON and oversized requests fail before endpoint validation.',
        ],
      },
      {
        id: 'envelopes',
        title: 'Read the correct envelope',
        table: {
          head: ['Response', 'How to read it'],
          rows: [
            [
              'Successful JSON',
              'Read response.data. A collection is a data array; a single resource is a data object.',
            ],
            ['HTTP error', 'Read error.code, error.message, error.details and error.requestId.'],
            ['HTTP 202', 'The resource was accepted for processing. It is not necessarily ready.'],
            ['HTTP 200 with answered: false', 'A normal answer refusal. Use reason to decide on a fallback.'],
            ['POST /chat/stream', 'SSE frames, not a JSON data envelope. See the streaming event reference.'],
          ],
        },
        links: [
          ['/docs/streaming', 'Read SSE correctly'],
          ['/docs/limits', 'Handle errors'],
        ],
      },
      {
        id: 'collections',
        title: 'Collection limits are not pagination',
        paragraphs: [
          'GET /conversations and GET /documents accept limit from 1 to 100, default 50. They return the newest matching records first. The public API does not currently expose a cursor, offset, total count or next-page token for these collections.',
          'Do not implement a pagination loop that repeatedly requests the same limit. Keep IDs returned by your own writes, filter by agentId where supported, and use the dashboard for investigation. A document absent from the latest 100 records is not proof it was deleted.',
          'Response fields and status values can be added within v1. Ignore unknown response fields, tolerate unknown status values, and distinguish null from zero. This flexibility applies to responses; it does not allow extra request fields.',
        ],
      },
    ],
  },
  {
    slug: 'chat',
    title: 'Chat & answer handling',
    group: 'Build with the API',
    intro:
      'Send a question, select the right agent and turn an answer or a refusal into a useful product experience.',
    sources: [
      'backend/src/schemas/public-api.schemas.js',
      'backend/src/services/public-api.service.js',
      'backend/src/routes/public-api.routes.js',
    ],
    sections: [
      {
        id: 'request',
        title: 'Build a chat request',
        paragraphs: [
          'POST /v1/chat requires chat scope. Only question is required. Keep your API key on your server and have your frontend call your own authenticated backend. Validate which end user may access a thread before forwarding their request.',
        ],
        table: {
          head: ['Field', 'Contract'],
          rows: [
            ['question', 'Required non-empty string after trimming; at most 4,000 characters.'],
            [
              'agentId',
              'Optional UUID. A bound key uses its agent; an unbound key uses the requested agent or the workspace default/oldest agent.',
            ],
            [
              'conversationId',
              'Optional UUID for an existing thread belonging to the workspace and selected agent.',
            ],
            [
              'externalId',
              'Optional caller-owned thread ID, 1–200 characters. Use a value unique to the end user, agent and thread.',
            ],
            [
              'endUser',
              'Optional object: identifier (required, 1–200), name (up to 200), meta (object). Transcript metadata, not authentication.',
            ],
          ],
        },
        links: [['/docs/endpoints#post-chat', 'Request samples and full response schema']],
      },
      {
        id: 'answer',
        title: 'Handle the result',
        table: {
          head: ['Field', 'What your application should do'],
          rows: [
            ['answer', 'Display as untrusted text, or sanitize it before rendering Markdown/HTML.'],
            [
              'answered',
              'If false, offer a fallback or human support instead of retrying the same question automatically.',
            ],
            ['reason', 'Diagnostic reason; may be null. Do not assume an exhaustive list.'],
            [
              'conversationId / messageId',
              'Keep returned IDs for live transcript lookup. They are null in test mode.',
            ],
            [
              'citations',
              'Optional source markers, labels, sourceId and URL. Do not assume every citation has a URL; only make safe HTTP(S) URLs clickable.',
            ],
            ['usage', 'inputTokens, outputTokens and model may be null. These are not an invoice amount.'],
            ['testMode', 'true for a simulated test-key response; false for live JSON chat responses.'],
          ],
        },
      },
      {
        id: 'test-live',
        title: 'Test credentials, then test knowledge',
        paragraphs: [
          'A sk_test_ key produces a fixed reply without a model call, message usage or transcript. It verifies authentication, scopes, request shape and agent selection. It does not prove retrieval quality, citation quality or conversation persistence.',
          'Use Playground and a controlled live-key request to test your actual knowledge. Ask one question your indexed source answers and one question it does not. Expect the former to be grounded and handle the latter as a possible refusal.',
        ],
      },
      {
        id: 'failures',
        title: 'Diagnose an unexpected reply',
        table: {
          head: ['Symptom', 'Check'],
          rows: [
            ['Always the same “I am working” reply', 'You are using a test key. Read GET /me → key.type.'],
            [
              'Correct key but wrong content',
              'Compare the key binding and agentId with the agent trained in the dashboard.',
            ],
            [
              'answered: false',
              'Check INDEXED sources, published answers, prompt restrictions and the question’s wording.',
            ],
            [
              'Timeout or connection loss',
              'Treat the outcome as unknown; do not automatically replay a billable question.',
            ],
          ],
        },
        links: [
          ['/docs/conversations', 'Continue a conversation'],
          ['/docs/streaming', 'Show streaming answers'],
        ],
      },
    ],
  },
  {
    slug: 'streaming',
    title: 'Streaming responses',
    group: 'Build with the API',
    intro:
      'Consume POST /v1/chat/stream as server-sent events, including test-mode differences and failures after HTTP 200.',
    sources: [
      'backend/src/routes/public-api.routes.js',
      'backend/src/services/conversation.service.js',
      'backend/src/lib/sse.js',
    ],
    sections: [
      {
        id: 'transport',
        title: 'Open a POST stream',
        paragraphs: [
          'Use the same JSON fields and chat scope as POST /chat. The successful content type is text/event-stream. Native browser EventSource cannot send this JSON POST with your bearer header; consume a streamed fetch on your server, use an official SDK stream method, or relay the stream through your own backend.',
          'Parse complete SSE frames separated by a blank line. A network chunk is not an event: buffer incomplete lines, decode UTF-8 incrementally and ignore comment/heartbeat lines. Check the HTTP status before parsing the stream; authentication and validation errors can still be JSON.',
        ],
        links: [
          ['/docs/sdks#streaming', 'Streaming examples in eight languages'],
          ['/docs/endpoints#post-chat-stream', 'Stream request reference'],
        ],
      },
      {
        id: 'events',
        title: 'Live event lifecycle',
        table: {
          head: ['Event', 'Payload and handling'],
          rows: [
            [
              'conversation',
              'conversationId identifies the persistent thread. Keep it separately from the answer result.',
            ],
            ['meta', 'Metadata about the answer process. Treat additional fields as optional.'],
            ['delta', 'Append text to the visible answer. The event is delta, not token.'],
            [
              'done',
              'result contains the answer pipeline result. This is not the projected REST data envelope; do not assume the REST usage.model or citation sourceId mapping.',
            ],
            [
              'saved',
              'messageId confirms the assistant message was persisted. It follows done for a persisted live turn.',
            ],
            [
              'error',
              'An in-stream failure. Inspect its error fields; do not mark a partial answer as complete.',
            ],
          ],
        },
      },
      {
        id: 'test-events',
        title: 'Test streams are shorter',
        paragraphs: [
          'A test key emits meta with testMode: true, one delta and done, then closes. There is no conversation event and no saved event because nothing is persisted. The done.result includes testMode: true and null conversationId/messageId.',
          'Do not wait forever for saved in test mode. Treat unexpected EOF before done as incomplete. For a live turn, done means generation finished; saved is the persistence acknowledgement. If a later error occurs, show that saving or completion failed instead of silently accepting the stream.',
        ],
        code: {
          language: 'text',
          value:
            'event: meta\ndata: {"type":"meta","testMode":true}\n\nevent: delta\ndata: {"type":"delta","text":"I am working! ..."}\n\n# done follows with the full test result; no conversation or saved event.',
        },
      },
      {
        id: 'operations',
        title: 'Cancellation and proxy configuration',
        paragraphs: [
          'Forward cancellation when your user leaves the page. The server propagates the disconnect to generation, but cancellation is not a guarantee that an already completed turn was not saved or metered.',
          'Disable response buffering for this route in your proxy and allow enough idle time for generation. If all text appears at once, inspect buffering before changing the SDK. Keep read deadlines finite and surface an incomplete-stream state to the user.',
          'A quota or generation error can occur after the stream opens and therefore arrive in an error event with HTTP 200. Never use HTTP status alone to decide whether a streaming request succeeded.',
        ],
      },
    ],
  },
  {
    slug: 'conversations',
    title: 'Conversations & transcripts',
    group: 'Build with the API',
    intro:
      'Manage continuity, retrieve messages and close threads without confusing a thread identifier with a deduplication key.',
    sources: [
      'backend/src/services/conversation.service.js',
      'backend/src/services/public-api.service.js',
      'backend/src/schemas/public-api.schemas.js',
    ],
    sections: [
      {
        id: 'continuity',
        title: 'Choose a thread identifier',
        paragraphs: [
          'Without conversationId or externalId, a live chat request opens a new thread. For later turns, send the conversationId returned by the first request. Alternatively, send a stable externalId from your application. If both are provided, conversationId takes precedence.',
          'externalId is looked up within the workspace and channel, not per API key or per end user. Include your agent and user identifiers in it, such as support:agent-42:user-17:ticket-123. Do not reuse one value across agents or customers. The server does not treat endUser as authorization.',
          'Thread lookup is not message deduplication. Repeating a request with the same externalId can add another turn and consume another message. There is no public idempotency-key contract for chat. Serialize turns for one thread in your application.',
        ],
      },
      {
        id: 'read',
        title: 'List and inspect transcripts',
        steps: [
          'Use a key with read scope; a chat-only key cannot read transcripts.',
          'GET /v1/conversations?limit=50 returns recent conversations. Optionally filter by agentId; a bound key remains restricted to its bound agent.',
          'GET /v1/conversations/{id} returns that conversation with messages. Each message has id, role, content, citations and createdAt.',
          'Handle 404 for an unknown or inaccessible thread without exposing information about other users.',
        ],
        links: [
          ['/docs/endpoints#get-conversations', 'List endpoint'],
          ['/docs/endpoints#get-conversations-id', 'Transcript endpoint'],
        ],
      },
      {
        id: 'close',
        title: 'Close a conversation',
        paragraphs: [
          'POST /v1/conversations/{id}/close requires chat scope and an empty JSON object. The response is the updated conversation with its closed status and end time. Closing does not delete its messages.',
          'Closing is not an access revocation mechanism. The API can still address an existing thread; do not assume a closed ID will reject all future questions. Start a new externalId or omit continuity fields when you want a new conversation.',
        ],
        links: [['/docs/endpoints#post-conversations-id-close', 'Close endpoint']],
      },
      {
        id: 'retention',
        title: 'Verification and retention boundaries',
        paragraphs: [
          'Make two controlled live calls with the same conversationId, then retrieve the transcript and verify both turns. Test-key calls intentionally create no transcript, so null IDs are expected.',
          'The public API has no transcript-delete endpoint, export cursor or published universal retention duration. Arrange retention and deletion requirements with your workspace administrator. Do not promise your own users a retention period based on the recent-conversations list.',
        ],
        links: [['/docs/inbox', 'Operate conversations in Inbox']],
      },
    ],
  },
  {
    slug: 'agents',
    title: 'Agents & Playground',
    group: 'Train your agents',
    intro:
      'Create the assistant your integration will call, choose its knowledge and verify it before connecting customers.',
    sources: [
      'backend/src/schemas/agent.schemas.js',
      'backend/src/services/public-api.service.js',
      'frontend/src/pages/tenant/AgentsPage.jsx',
      'frontend/src/pages/tenant/Playground.jsx',
    ],
    sections: [
      {
        id: 'create',
        title: 'Create and select an agent',
        steps: [
          'Open Train → My AI Agents. Creating requires agents:create; viewing requires agents:read.',
          'Give it a name of 2–60 characters and, optionally, a description up to 240 characters.',
          'Select that agent in Training Studio before adding answers, documents or instructions. Repeat this selection when checking Playground.',
          'Record its UUID from the API agent list if your server needs explicit agent selection. Creating and editing agents are dashboard workflows, not public API operations.',
        ],
      },
      {
        id: 'selection',
        title: 'How API agent selection works',
        table: {
          head: ['Request/key', 'Selected agent'],
          rows: [
            ['Agent-bound key, agentId omitted', 'The bound agent.'],
            ['Agent-bound key, different agentId', '403; the key cannot switch to another agent.'],
            [
              'Unbound key, explicit agentId',
              'That agent, if it belongs to this workspace and is not deleted.',
            ],
            ['Unbound key, agentId omitted', 'The default agent, otherwise the oldest available agent.'],
            ['Workspace has no available agent', '422; create one before calling chat.'],
          ],
        },
        paragraphs: [
          'For production, bind each integration key to its intended agent or send agentId explicitly. Relying on an implicit default makes a future workspace change affect your integration.',
        ],
      },
      {
        id: 'playground',
        title: 'Run a useful acceptance check',
        steps: [
          'Open Deploy → Playground with playground:use access and select the agent you just trained.',
          'Ask a question whose exact answer appears in an indexed document. Inspect the answer and sources.',
          'Ask a paraphrase, then an out-of-scope question. Check that the published instructions and fallback behave as intended.',
          'Continue with a follow-up question, then start a fresh conversation to check that unrelated users do not share history in your integration.',
        ],
        paragraphs: [
          'Playground can run real model calls. It is different from the simulated public API test-key path; do not use it as evidence that test mode stores transcripts or that every preview is free.',
        ],
      },
      {
        id: 'lifecycle',
        title: 'Change or retire an agent',
        paragraphs: [
          'Renaming does not change the UUID. Deletion is a management action requiring agents:delete. Before deleting, move channel connections and production callers to a replacement agent, train it and verify its behaviour.',
          'A key bound to an old agent will not automatically become a key for the replacement. Update the integration deliberately and verify GET /me and GET /agents. Use a separate agent for experiments that should not change production answers.',
        ],
        links: [
          ['/docs/knowledge', 'Add knowledge'],
          ['/docs/prompts', 'Publish instructions'],
        ],
      },
    ],
  },
  {
    slug: 'knowledge',
    title: 'Documents & data sources',
    group: 'Train your agents',
    intro:
      'Upload useful source material, inspect what was extracted and resolve ingestion failures before testing answers.',
    sources: [
      'backend/src/config/upload-types.js',
      'backend/src/services/upload.service.js',
      'frontend/src/pages/tenant/TrainingStudio.jsx',
      'frontend/src/pages/tenant/KnowledgePage.jsx',
    ],
    sections: [
      {
        id: 'upload',
        title: 'Upload through Training Studio',
        steps: [
          'Open Train → Training Studio → Documents and choose the destination agent.',
          'Check the file types, per-file ceiling and remaining storage shown by this deployment. Uploading requires knowledge:add.',
          'Choose a file or add text/website content using the source controls. Keep the original file until you have checked the extracted content.',
          'Open Data Sources and follow the status. Accepted or uploaded does not mean searchable; wait for INDEXED.',
          'Inspect the extracted passages, then ask a question in Playground that depends on those passages.',
        ],
      },
      {
        id: 'formats',
        title: 'Formats and category ceilings',
        table: {
          head: ['Category', 'File extensions', 'Category ceiling'],
          rows: [
            ['PDF', '.pdf', '50 MB'],
            ['Word', '.docx, .doc', '25 MB'],
            ['Spreadsheet', '.xlsx, .xls', '25 MB'],
            ['Presentation', '.pptx, .ppt', '50 MB'],
            ['Tabular text', '.csv, .tsv', '25 MB'],
            ['Plain text / Markdown', '.txt, .md, .markdown', '10 MB'],
            ['Images', '.png, .jpg, .jpeg, .webp, .gif', '15 MB'],
            ['Audio', '.mp3, .wav, .m4a, .ogg', '50 MB'],
            ['Video', '.mp4, .mov, .webm', '50 MB'],
          ],
        },
        paragraphs: [
          'These are category maxima. The deployment upload ceiling, available storage and parsing capabilities can lower what is usable. The upload catalogue accepting an extension does not guarantee successful extraction from every file; export legacy Office files to DOCX/XLSX/PPTX when conversion is needed.',
          'Audio transcription needs a configured speech provider; video also needs the media-processing dependency on the server. Scanned documents and images depend on OCR quality. Password-protected or corrupt files need correction at the source.',
        ],
      },
      {
        id: 'quality',
        title: 'Prepare material the agent can use',
        paragraphs: [
          'Use descriptive headings, complete policies and explicit units/dates. Keep one authoritative version of a policy instead of uploading multiple contradictory copies. Spreadsheet headers should describe each column; a row of unlabeled numbers is hard to retrieve accurately.',
          'Check extracted text for scans, tables and slide notes. A file can be indexed successfully while containing little useful text. If a correction is needed, fix the source or the supported transcript editor and reprocess it; changing the filename does not correct its content.',
        ],
      },
      {
        id: 'status',
        title: 'Read processing states',
        table: {
          head: ['State', 'Next action'],
          rows: [
            ['UPLOADED / SCANNING', 'Wait for processing and file checks.'],
            ['PARSING / CHUNKING / EMBEDDING', 'Extraction and indexing are in progress.'],
            ['INDEXED', 'Inspect content and test a grounded question.'],
            ['FAILED', 'Read statusMessage; correct the file or provider configuration before retrying.'],
            ['ARCHIVED', 'Do not wait for indexing; this is a removed/archived source.'],
          ],
        },
      },
      {
        id: 'delete',
        title: 'Removal and programmatic ingestion',
        paragraphs: [
          'Deleting a source removes it from future retrieval and frees its stored-source allocation. Treat deletion as irreversible; it is not a way to hide a source temporarily. Previously saved conversation text is a separate resource and is not rewritten by deleting the source.',
          'The public Training API accepts JSON text and website URLs. It is not the dashboard binary upload API. Its effective JSON body limit is 1 MiB, even though dashboard file uploads have larger category ceilings.',
        ],
        links: [
          ['/docs/training', 'Train from code'],
          ['/docs/websites', 'Crawl websites'],
        ],
      },
    ],
  },
  {
    slug: 'websites',
    title: 'Website crawling',
    group: 'Train your agents',
    intro: 'Add public website content as a knowledge source and keep it current with explicit crawl limits.',
    sources: ['backend/src/schemas/public-api.schemas.js', 'backend/src/services/crawl.service.js'],
    sections: [
      {
        id: 'setup',
        title: 'Create a website source',
        steps: [
          'Choose the target agent and a public HTTP(S) starting URL you are authorized to index.',
          'Use the website source control in the dashboard, or POST /v1/documents/website with train scope.',
          'Choose depth, a page limit and an optional refresh interval. Record the returned document ID.',
          'Expect HTTP 202. Inspect status and statusMessage until the source is INDEXED or FAILED.',
        ],
        links: [['/docs/endpoints#post-documents-website', 'Website endpoint and samples']],
      },
      {
        id: 'fields',
        title: 'Crawl controls',
        table: {
          head: ['Field', 'Meaning'],
          rows: [
            [
              'url',
              'Starting URL. Internal addresses, credential-bearing URLs and unsafe destinations are refused.',
            ],
            ['agentId', 'Optional UUID with the same binding/default rules as chat.'],
            ['depth', '0–3; default 1. Zero fetches the starting page; 1 also follows links one level away.'],
            ['maxPages', 'Optional 1–200 cap. Plan and crawler limits can further restrict work.'],
            [
              'refreshInterval',
              'The public schema accepts DAILY, WEEKLY, MONTHLY or null, but the current scheduler does not translate these uppercase API values. Configure supported daily/weekly refresh in the dashboard and verify the next refresh time.',
            ],
          ],
        },
      },
      {
        id: 'boundaries',
        title: 'What the crawler can read',
        paragraphs: [
          'The crawler checks robots.txt and public destinations. It does not sign in to a private portal on your behalf. A page available only after JavaScript execution or authentication may yield little or no content; inspect the result rather than assuming a visible browser page was captured.',
          'A depth or page cap can exclude a page even when it is linked from your site. Start with a small crawl, inspect the indexed pages/passages and then adjust the source. Avoid including unrelated sections with conflicting policies.',
        ],
      },
      {
        id: 'refresh',
        title: 'Refresh and verify',
        paragraphs: [
          'A recrawl replaces the source’s indexed content rather than keeping every old page forever. After updating a policy on your site, run or wait for the source refresh, check completion and test the changed fact.',
          'If a source fails, inspect its status message for robots restrictions, network failures, unsafe URLs or missing readable content. Adding the same normalized URL to the same agent again is rejected with 409; diagnose and recrawl the existing source instead.',
          'The public list endpoint returns at most the latest 100 matching sources and has no cursor. If the source has fallen outside that window, use Data Sources in the dashboard instead of treating absence as success or deletion.',
        ],
      },
    ],
  },
  {
    slug: 'answers',
    title: 'Trained questions & answers',
    group: 'Train your agents',
    intro: 'Teach approved wording for recurring questions and publish it only after checking the matches.',
    sources: [
      'backend/src/schemas/training.schemas.js',
      'backend/src/lib/qa-match.js',
      'frontend/src/pages/tenant/TrainingStudio.jsx',
    ],
    sections: [
      {
        id: 'setup',
        title: 'Create an approved answer',
        steps: [
          'Open Training Studio → AI Questions Training and select the agent.',
          'Enter a representative question, the exact answer you want sent and common wording variations.',
          'Save as a draft while reviewing it. Publish the selected answers when they are ready for customers.',
          'Test the original question, two paraphrases and a nearby question that should not match.',
        ],
        paragraphs: [
          'View and test access are separate from edit/delete access: answers:read, answers:test, answers:edit and answers:delete. A saved draft is not a published live answer.',
        ],
      },
      {
        id: 'fields',
        title: 'Fields and limits',
        table: {
          head: ['Field or limit', 'Current value'],
          rows: [
            ['Question', '1–500 characters'],
            ['Answer', '1–4,000 characters'],
            ['Variations', 'Up to 20 strings, each up to 500 characters'],
            ['Status', 'DRAFT or PUBLISHED'],
            ['Per agent', 'Up to 2,000 trained answers'],
            ['Per import', 'Up to 1,000 entries'],
          ],
        },
      },
      {
        id: 'matching',
        title: 'How matching affects the answer',
        paragraphs: [
          'A sufficiently close lexical match returns the published answer word for word. Matching normalizes common wording and tolerates some typos; it is not an unrestricted semantic search. Related but materially different questions should proceed to the rest of the answer pipeline.',
          'Add meaningful variations instead of unrelated questions under one answer. Numbers and qualifications matter: a refund rule for one plan or year should not become the answer for every plan or year. The test action helps you inspect matches before publishing.',
        ],
      },
      {
        id: 'maintenance',
        title: 'Import, review and maintain',
        paragraphs: [
          'Use the dashboard’s bulk paste or supported import control for existing Q&A collections. Review the parsed rows and validation results before publishing. Export existing answers before a large content revision so you can compare wording.',
          'When a policy changes, update or unpublish the old answer as well as its document source. A published exact answer can otherwise keep returning approved-but-outdated wording. Test again after the change.',
          'There is no public API-key Q&A CRUD contract in the endpoint reference. Use this dashboard workflow for management and the public chat API to verify the customer-facing result.',
        ],
        links: [
          ['/docs/prompts', 'Configure behaviour and fallback'],
          ['/docs/chat', 'Handle answers in your product'],
        ],
      },
    ],
  },
  {
    slug: 'prompts',
    title: 'System prompt & persona',
    group: 'Train your agents',
    intro:
      'Control an agent’s voice, restrictions and retrieval settings with drafts, previews and published versions.',
    sources: ['backend/src/schemas/prompt.schemas.js', 'backend/src/services/prompt-config.service.js'],
    sections: [
      {
        id: 'workflow',
        title: 'Draft → preview → publish',
        steps: [
          'Open Training Studio → System Prompt for the intended agent.',
          'Edit the draft instructions and persona. Saving a draft is separate from publishing it.',
          'Preview a known-answer question, an unknown question and a restricted-topic question.',
          'Publish only the tested draft. Use the version history to review or roll back a published configuration when necessary.',
        ],
        paragraphs: [
          'Permissions are separate: prompt:read to inspect, prompt:test to preview, prompt:edit to save/discard and prompt:publish to publish/roll back. A preview can invoke the model; rendering instructions without generation is a different action.',
        ],
      },
      {
        id: 'fields',
        title: 'Persona fields',
        table: {
          head: ['Field', 'Purpose and bounds'],
          rows: [
            ['personaName', 'Display persona, 1–60 characters.'],
            ['tone', 'Short style guidance, up to 60 characters; may be null.'],
            [
              'systemPrompt',
              'Instructions, 1–8,000 characters. Explain role, supported tasks and escalation behaviour.',
            ],
            ['fallbackMessage', 'What to say when unable to answer, 1–1,000 characters.'],
            [
              'restrictedTopics',
              'Up to 20 entries, 1–80 characters each. Avoid broad terms that block normal business questions.',
            ],
            [
              'languages',
              '1–20 language identifiers, each 2–12 characters. Test the languages your users will use.',
            ],
          ],
        },
      },
      {
        id: 'advanced',
        title: 'Advanced controls',
        table: {
          head: ['Control', 'Range', 'Effect'],
          rows: [
            ['temperature', '0–1', 'Generation variability. Raising it does not add missing knowledge.'],
            ['maxTokens', '64–4,096', 'Generated answer length ceiling.'],
            ['topK', '1–20', 'How many retrieved passages may be considered.'],
            [
              'scoreThreshold',
              '0–1',
              'Retrieval acceptance threshold. Too strict can increase refusals; too loose can admit irrelevant content.',
            ],
          ],
        },
        paragraphs: [
          'Change one setting at a time and rerun the same question set. A successful preview is evidence for those questions, not a guarantee that every future answer will be correct.',
        ],
      },
      {
        id: 'debug',
        title: 'When live behaviour differs from the preview',
        paragraphs: [
          'Confirm the selected agent, the published version and the production key’s binding. Unsaved preview configuration and a saved draft can differ from the version used by live requests.',
          'Inspect published trained answers as well as the prompt; an exact trained answer can supply fixed wording. Check indexed source content before lowering retrieval thresholds to make a refusal disappear.',
        ],
        links: [
          ['/docs/answers', 'Review exact answers'],
          ['/docs/agents', 'Acceptance checks in Playground'],
        ],
      },
    ],
  },
  {
    slug: 'live-apis',
    title: 'Live API lookups',
    group: 'Train your agents',
    intro:
      'Let an agent read current data from explicitly configured HTTPS GET endpoints, such as order status or availability.',
    sources: [
      'backend/src/lib/live-api.js',
      'backend/src/services/live-api.service.js',
      'backend/src/schemas/training.schemas.js',
    ],
    sections: [
      {
        id: 'setup',
        title: 'Configure a lookup',
        steps: [
          'Open Training Studio → Live API Integration for your agent. Management requires live_apis:manage.',
          'Name the lookup and describe exactly when it should be used. Add an HTTPS URL with declared placeholders such as {{orderId}}.',
          'Declare each parameter, whether it is required and an example. Put credentials in headers, not in the URL.',
          'Set responsePath if only one part of the returned JSON is relevant. Test with known values and inspect the result before enabling.',
          'A successful HTTP test does not enable the source. Click Enable for this agent or switch it On, then follow Ask this agent in Playground. Use that same agent in your SDK or channel integration.',
        ],
      },
      {
        id: 'fields',
        title: 'Field reference',
        table: {
          head: ['Field', 'Meaning'],
          rows: [
            [
              'name / description',
              'Name up to 60 characters; description 10–500. These tell the planner which configured API to choose.',
            ],
            ['url', 'HTTPS URL template, up to 2,000 characters. Parameter values are URL-encoded.'],
            [
              'params',
              'Up to 10 unique names with descriptions, required flags and examples. Supplied values not used in a placeholder become query parameters.',
            ],
            [
              'headers',
              'Up to 10 headers. Stored values are encrypted and returned masked; leave a stored masked value unchanged to retain it.',
            ],
            ['responsePath', 'Optional dot path into the returned JSON, for example data.order.'],
            [
              'enabled',
              'Whether the agent can select this lookup. Up to 20 configured and 10 enabled lookups per agent.',
            ],
          ],
        },
      },
      {
        id: 'execution',
        title: 'Execution and authorization',
        paragraphs: [
          'The model selects a configured API name and parameter values. It does not define arbitrary URLs or HTTP methods. This feature uses GET; bot API Call steps are a separate feature that can perform writes.',
          'Your lookup service must authorize the data it returns. A visitor supplying an order number is not proof they own that order. Use a narrowly scoped service credential and expose only information appropriate for the channel; do not grant a broad customer database token and rely on the prompt for authorization.',
          'Requests are checked against unsafe destinations. Calls have a shared 10-second HTTP budget and a 256 KiB response limit. Only same-origin GET redirects are followed; configure the final HTTPS URL when your endpoint redirects to another origin.',
          'Successful live evidence is fetched before document embeddings, so API-only agents do not depend on document search. Matching trained answers and restricted-topic rules still take precedence. Each answer selects at most one configured API; it does not crawl unrelated endpoints or automatically paginate.',
          'Collection responses are ranked against the question and recent conversation before up to 30 complete records are selected within a 6,000-character context budget. The preview and Playground trace show received and included counts. Partial evidence is not a complete database search: absence from an excerpt is not proof a record does not exist. Use filtered endpoints for large datasets.',
          'Credential-shaped response fields and literal configured header secrets are redacted before model context. This is not a general personal-data filter: restrict the upstream response and responsePath to information appropriate for your audience.',
        ],
      },
      {
        id: 'collection-example',
        title: 'Example: questions about a user directory',
        steps: [
          'For public demonstration data, use https://jsonplaceholder.typicode.com/users with name User directory and no parameters, headers or responsePath.',
          'Describe it as: Lists users with their names, emails and company details. Use for general user questions, a specific name, or follow-up questions. No parameters required.',
          'Run a connection test. Enter Clementina DuBuque in Preview for a question to inspect relevant evidence without adding upstream query parameters.',
          'Enable the source and ask the same agent: Tell me something about users. Then ask: Tell me about Clementina DuBuque, followed by: What is her email?',
          'Check the Live API citation and What it did trace. Test an unknown name as well; the agent should describe the limits of the returned evidence instead of inventing a profile.',
        ],
      },
      {
        id: 'debug',
        title: 'Diagnose a lookup',
        table: {
          head: ['Problem', 'Action'],
          rows: [
            [
              'Missing parameter',
              'Mark it required and give a clear description so the agent can ask the user.',
            ],
            ['Response field missing', 'Compare responsePath with the actual JSON returned by the test.'],
            [
              'Authentication failed',
              'Replace the stored header value and retest using a narrowly scoped credential.',
            ],
            [
              'HTTP 200 but no Playground answer',
              'Check that the source is On and Playground uses the same agent. A connection test does not enable an API or exercise AI routing. Inspect live_api and live_api_context in What it did.',
            ],
            [
              'API not selected',
              'Use a concrete resource description covering broad questions, named records and follow-ups. No-parameter list endpoints do not need an invented id parameter.',
            ],
            [
              'Upstream error or timeout',
              'The answer reports that live information could not be verified. Retest the connection; a 503 or invalid response path must not be treated as an empty successful lookup.',
            ],
            [
              'Partial collection',
              'Only the received response is searched. Use a filtered endpoint for exhaustive lookups; do not interpret included counts as the total number of records in your service.',
            ],
            [
              'URL refused',
              'Use a public HTTPS endpoint; localhost and private destinations are not supported here.',
            ],
          ],
        },
      },
    ],
  },
  {
    slug: 'widget',
    title: 'Website widget',
    group: 'Connect channels',
    intro: 'Install the hosted chat bubble, configure allowed websites and verify the published snippet.',
    sources: [
      'backend/src/schemas/widget.schemas.js',
      'backend/src/services/widget.service.js',
      'backend/src/routes/widget.public.routes.js',
    ],
    sections: [
      {
        id: 'install',
        title: 'Install on your website',
        steps: [
          'Open Deploy → Integrations → Website widget. Select the trained agent and enter the domains where the widget will run.',
          'Save with integrations:manage access, then copy the snippet shown by your deployment.',
          'Paste it before </body> in the shared template of the pages that should show chat. Publish the website change.',
          'Load a real page from an allowed hostname and send a question. Check the installation status in the dashboard and verify the answer.',
        ],
        code: {
          language: 'html',
          value:
            '<!-- Use the exact API host and public key from your dashboard. -->\n<script src="https://YOUR_API_HOST/v1/widget/widget.js"\n        data-key="pk_web_REPLACE_WITH_WIDGET_KEY"\n        async></script>',
        },
      },
      {
        id: 'domains',
        title: 'Understand the domain list',
        paragraphs: [
          'The pk_web_ key is intentionally visible in page source. The widget checks the request Origin against the configured hostnames. example.com covers that hostname and its subdomains; www.example.com does not cover the bare example.com. Add localhost explicitly if you need local browser testing.',
          'Changing the agent or allowed domains issues a new key. Replace the website snippet after that save. Appearance-only changes retain the key. Turning the widget off revokes its key, and the installed script no longer configures a visible widget.',
          'Origin checks restrict browser use; they are not end-user authentication. A non-browser client can supply an Origin header. Do not put private customer information behind the public widget on the assumption that its key or domain list identifies a person.',
        ],
      },
      {
        id: 'appearance',
        title: 'Appearance controls',
        table: {
          head: ['Control', 'Purpose'],
          rows: [
            ['title / subtitle', 'Header wording in the open window.'],
            ['greeting', 'Initial message before the visitor asks a question.'],
            ['placeholder / launcherLabel', 'Input hint and closed-bubble text.'],
            ['primaryColor', 'Full six-digit hex color, such as #2563eb.'],
            ['position', 'left or right.'],
            ['showBranding', 'Whether to display the branding line.'],
          ],
        },
        paragraphs: [
          'The widget renders in a shadow root to isolate its styles. It keeps its own session identifier in localStorage for page-to-page continuity; when storage is unavailable, continuity may be lost.',
        ],
      },
      {
        id: 'troubleshoot',
        title: 'When the bubble does not appear',
        table: {
          head: ['Check', 'Resolution'],
          rows: [
            [
              'Script missing or blocked',
              'Inspect the rendered page and network requests. Allow the configured API host in your site’s script/connect policy.',
            ],
            [
              'Configuration request refused',
              'Compare the current key and actual hostname with the dashboard settings.',
            ],
            ['Stopped after editing domains', 'Copy the newly issued snippet and republish the site.'],
            [
              'Visible but no answer',
              'Check the agent’s indexed content, plan allowance and network response.',
            ],
          ],
        },
        paragraphs: [
          'Widget messages consume live workspace usage. There is also a per-IP message limiter. A widget installation test is not the free sk_test_ chat simulation. Visual bot flows are not currently executed by the widget runtime.',
        ],
      },
    ],
  },
  {
    slug: 'whatsapp',
    title: 'WhatsApp Business',
    group: 'Connect channels',
    intro:
      'Connect a WhatsApp number to an agent, validate inbound delivery and understand the connector’s reply-window behaviour.',
    sources: [
      'backend/src/services/whatsapp-channel.service.js',
      'backend/src/services/whatsapp.service.js',
      'backend/src/schemas/integration.schemas.js',
    ],
    sections: [
      {
        id: 'credentials',
        title: 'Prepare the connection',
        table: {
          head: ['Input', 'What to supply'],
          rows: [
            ['Agent', 'The agent trained for this number’s customer questions.'],
            ['Phone number ID', 'The provider’s number identifier, not the human-readable phone number.'],
            ['Access token', 'A valid provider credential authorized for the connected number.'],
            ['App secret', 'Used to verify inbound webhook signatures.'],
            ['Verify token', 'The same chosen value in the dashboard and provider callback configuration.'],
          ],
        },
        paragraphs: [
          'Provider account eligibility and token issuance are managed in your provider account. The steps here describe this platform’s connector; use the callback URL and fields shown by your deployment.',
        ],
      },
      {
        id: 'connect',
        title: 'Connect and prove both directions',
        steps: [
          'Open Integrations → WhatsApp Business, select the agent and save the credentials with integrations:manage access.',
          'Configure the provider callback URL shown by the dashboard and its matching verify token; enable message delivery to it.',
          'Run the connection check. This verifies credentials, but does not prove that inbound callbacks are configured.',
          'Send a message from a test contact to the connected number. Verify an inbound message, an agent or bot reply and its delivery status.',
        ],
      },
      {
        id: 'routing',
        title: 'Routing and reply windows',
        paragraphs: [
          'The connector identifies the workspace from the phone-number ID, verifies the signature and claims the provider message ID to avoid answering a redelivery twice. A human takeover or spam flag stops automated replies.',
          'A matching published bot runs before the agent. When no bot handles the message, the trained agent answers. The connector enforces a 24-hour service window after the contact’s last message for free-form sends. Outside that window, use the supported approved-template workflow.',
          'Text and supported interaction replies can drive the flow. Do not assume the AI understands an incoming image, sticker or voice note; supported captions and the bot’s media-input steps are different from general image/audio understanding.',
        ],
      },
      {
        id: 'diagnose',
        title: 'Connection checklist',
        table: {
          head: ['Symptom', 'Check'],
          rows: [
            [
              'Connected but no inbound messages',
              'Provider callback URL, event subscription and phone-number ID.',
            ],
            ['Signature failure', 'App secret belongs to the same connected app/number.'],
            [
              'Cannot send a manual reply',
              'Service window, spam state, inbox:reply access and provider connection.',
            ],
            [
              'Agent stays silent',
              'Human takeover, active bot session, connection health and source readiness.',
            ],
            ['Token no longer works', 'Update it through Integrations and run the check again.'],
          ],
        },
        links: [
          ['/docs/bots', 'Build a channel flow'],
          ['/docs/inbox', 'Take over in Inbox'],
        ],
      },
    ],
  },
  {
    slug: 'telegram',
    title: 'Telegram',
    group: 'Connect channels',
    intro:
      'Connect a Telegram bot and verify private-chat delivery through the deployment’s webhook or polling mode.',
    sources: [
      'backend/src/services/telegram-channel.service.js',
      'backend/src/routes/telegram.webhook.routes.js',
      'backend/docs/integrations/telegram.md',
    ],
    sections: [
      {
        id: 'setup',
        title: 'Connect a bot',
        steps: [
          'Create or select your bot through Telegram’s BotFather and obtain its bot token.',
          'Open Integrations → Telegram, choose the trained agent and enter the token.',
          'Connect and check the reported bot identity and t.me link. Do not paste the token into your website or public source code.',
          'Open the bot in a private chat, start the conversation and ask a known question. Check the returned answer.',
        ],
      },
      {
        id: 'delivery',
        title: 'Webhook and polling modes',
        paragraphs: [
          'With a public HTTPS API_PUBLIC_URL, the connector registers a webhook and verifies X-Telegram-Bot-Api-Secret-Token on incoming requests. Otherwise the deployment uses polling. These are deployment choices, not a setting your end users need to select.',
          'Updates are claimed by their provider update ID. Polling stores its offset so restarts can continue from the recorded position. A successful connection check confirms the token; an actual private message verifies the delivery path.',
        ],
      },
      {
        id: 'capabilities',
        title: 'Supported interaction',
        paragraphs: [
          'The connector accepts private-chat text, button callbacks and location inputs. Group chats are ignored. Incoming media is not automatically transcribed or read by the AI; the connector may ask the sender to type.',
          'Published TELEGRAM bot flows can handle the message before the agent. Buttons and lists map to Telegram interactions; provider-specific WhatsApp templates do not become Telegram templates. The current Inbox channel list does not include Telegram, so do not rely on Inbox as the Telegram reply console.',
        ],
      },
      {
        id: 'recovery',
        title: 'Recover or disconnect',
        paragraphs: [
          'If the bot is silent, check private-chat use, connection status, token validity, webhook reachability and whether a published flow is waiting for an answer. Avoid connecting the same bot token to competing deployments.',
          'Disconnecting clears the stored token. The current connector does not unregister the remote webhook during disconnect; callbacks for an unconnected bot are acknowledged and dropped. Reconfigure or remove the bot in its provider account if you also want to stop those callbacks.',
        ],
      },
    ],
  },
  {
    slug: 'email',
    title: 'Email channel',
    group: 'Connect channels',
    intro:
      'Connect a support mailbox, review drafted answers and enable automatic sending only after verifying the workflow.',
    sources: [
      'backend/src/services/email-channel.service.js',
      'backend/src/lib/email-loop-guard.js',
      'backend/src/schemas/integration.schemas.js',
    ],
    sections: [
      {
        id: 'setup',
        title: 'Connect both mailbox services',
        steps: [
          'Obtain IMAP and SMTP host, port, encryption and credential settings supported by your mailbox provider. Use the provider’s supported authentication method.',
          'Open Integrations → Email, choose an agent and enter both the incoming and outgoing settings.',
          'Connect and verify both checks. An IMAP success alone does not prove that SMTP can send.',
          'Send a new ordinary message from a different mailbox, leave it unread and wait for the polling cycle.',
          'Review the generated draft, edit it if needed and send it. Verify that it arrives in the original email thread.',
        ],
      },
      {
        id: 'drafts',
        title: 'Drafts and automatic sending',
        paragraphs: [
          'Automatic sending is off by default. Enable it separately after reviewing representative drafts. An answer the agent cannot give remains a draft even when automatic sending is on.',
          'The connector strips quoted history before asking the agent and preserves threading headers for replies. Reading a message in another mail client before the poll can prevent it being picked up, because the connector discovers unread messages.',
        ],
      },
      {
        id: 'controls',
        title: 'Delivery controls',
        table: {
          head: ['Control', 'Behaviour'],
          rows: [
            ['Polling', 'The normal scheduled poll is every two minutes; this is not an instant push inbox.'],
            ['Per-sender guard', 'Default 5 replies/hour; configurable from 1–50.'],
            ['Mailbox guard', 'Default 100 replies/hour; configurable from 1–1,000.'],
            [
              'Loop prevention',
              'Auto-replies, mailing lists, bounces, self-sent messages and known no-reply senders may be ignored.',
            ],
            [
              'Message identity',
              'Message-ID is claimed to avoid duplicate replies from overlapping deliveries.',
            ],
          ],
        },
      },
      {
        id: 'debug',
        title: 'When an email receives no reply',
        paragraphs: [
          'Check whether the message was still unread, whether a draft was created, whether a loop-protection rule matched and whether the hourly guard was reached. Do not disable loop protection merely to make an automated test email receive another automated reply.',
          'Use the email draft workflow to send replies. The unified Inbox does not currently send email replies through its WhatsApp composer. For authentication failures, correct the provider credentials/encryption settings and check both IMAP and SMTP again.',
        ],
      },
    ],
  },
  {
    slug: 'database',
    title: 'Connected databases',
    group: 'Connect channels',
    intro: 'Allow questions over selected PostgreSQL or MySQL tables using the database connection workflow.',
    sources: [
      'backend/src/services/database-connector.service.js',
      'backend/src/lib/db-connector.js',
      'backend/src/lib/sql-guard.js',
      'frontend/src/components/DatabaseCard.jsx',
    ],
    sections: [
      {
        id: 'setup',
        title: 'Connect and share deliberately',
        steps: [
          'Confirm that your workspace plan includes the database feature and that your role can manage the integration.',
          'Create a dedicated read-only database account with access only to the tables or views you intend to expose.',
          'Use the database setup card and make sure the server can reach the database. Review the connection check, including any writable-account warning.',
          'Select allowed tables/views explicitly. A successful connection alone does not share all tables.',
          'Try a question, inspect the generated SQL and result, then review the query log before allowing customer traffic.',
        ],
      },
      {
        id: 'boundaries',
        title: 'What may execute',
        table: {
          head: ['Boundary', 'Effect'],
          rows: [
            [
              'SQL validation',
              'A single permitted SELECT over shared tables; unsafe statements and constructs are refused.',
            ],
            ['Database transaction', 'Read-only execution with a statement timeout and row limit.'],
            ['Database credentials', 'Use actual read-only grants even when the other guards are enabled.'],
            [
              'Scope',
              'One connection per workspace. MongoDB and cross-database joins are not supported by this SQL connector.',
            ],
          ],
        },
        paragraphs: [
          'The connector uses a ten-second statement timeout and bounded rows. Share a view containing only appropriate columns instead of an entire sensitive table. Database read access is not automatic row-level authorization for each person asking a question.',
        ],
      },
      {
        id: 'answers',
        title: 'Understand database answers',
        paragraphs: [
          'The agent can use database lookup when its answer flow needs data not available from documents. A model may decline to produce a query. A refused query is a normal outcome to investigate, not a reason to bypass the SQL guard.',
          'Inspect which tables and query produced a number. Every query attempt, including refusals and failures, is logged for the workspace. Avoid placing sensitive literals into test questions that you do not want retained in that diagnostic record.',
        ],
      },
      {
        id: 'debug',
        title: 'Troubleshooting',
        table: {
          head: ['Problem', 'Resolution'],
          rows: [
            ['No visible tables', 'Verify database/schema grants and the connection identity.'],
            [
              'Table refused',
              'Share the intended table explicitly; prefer schema-qualified names for ambiguous names.',
            ],
            [
              'Timeout',
              'Use a narrower question or an indexed/materialized view maintained by your database team.',
            ],
            [
              'Account can write',
              'Replace it with a dedicated read-only account; do not treat the warning as harmless.',
            ],
          ],
        },
        links: [['/docs/reports', 'Generate reports from shared data']],
      },
    ],
  },
  {
    slug: 'voice',
    title: 'Voice conversations',
    group: 'Connect channels',
    intro:
      'Understand browser voice capability, recording controls and the current deployment-level telephony limits.',
    sources: [
      'backend/src/services/voice.service.js',
      'backend/src/services/telephony.service.js',
      'backend/docs/voice.md',
    ],
    sections: [
      {
        id: 'capability',
        title: 'Check voice capability first',
        paragraphs: [
          'Browser voice uses speech-to-text, the trained agent and optional text-to-speech. The dashboard checks the deployment’s capability before offering a call. Without speech-to-text, calls are refused. Without text-to-speech, responses can still be shown as text.',
          'Open Playground for the intended agent, read the call information, allow microphone access and speak one complete turn. Verify the transcript and answer before testing a longer conversation. Voice management is not part of the public API-key endpoint contract.',
        ],
      },
      {
        id: 'recording',
        title: 'Recording and consent',
        paragraphs: [
          'Recording is off by default. Retention of audio requires deployment recording to be enabled and the caller’s consent. Declining recording does not need to end the conversation. A transcript and a retained audio recording are separate records.',
          'The deployment operator controls speech services and recording capability. Do not advertise a particular recording retention duration unless it has been agreed for your deployment.',
        ],
      },
      {
        id: 'handoff',
        title: 'Handoff and usage',
        paragraphs: [
          'A caller asking for a person, repeated unanswered turns or a long unsuccessful conversation can trigger escalation. The platform marks the conversation escalated and emits voice.transfer_requested. Arrange a team response to that event; an escalation notification alone does not guarantee a completed telephone transfer.',
          'Call minutes are rounded up and recorded as CALL_MINUTES. Live call state resides in the running process, so a deployment/restart can end an active call while already saved transcript content remains available.',
        ],
      },
      {
        id: 'limitations',
        title: 'Current telephony boundaries',
        paragraphs: [
          'Telephony requires provider credentials, callbacks and a configured TELEPHONY_AGENT_ID. The current deployment maps its number to one explicitly named agent; it is not a per-workspace number provisioning service.',
          'Barge-in, streaming word-by-word transcription, voice cloning and per-workspace voices are not offered by this implementation. Validate real provider delivery and audio quality in your deployment before announcing a telephone channel to customers.',
        ],
      },
    ],
  },
  {
    slug: 'bots',
    title: 'Bot flow builder',
    group: 'Automate & operate',
    intro:
      'Build, test and publish deterministic channel flows without changing the live flow while you edit.',
    sources: [
      'backend/src/lib/bot-flow.js',
      'backend/src/services/bot-runtime.service.js',
      'backend/src/services/bot.service.js',
    ],
    sections: [
      {
        id: 'lifecycle',
        title: 'Create, test and publish',
        steps: [
          'Open Bots and create a bot with its supported channel and trigger settings. bots:edit permits editing/testing; bots:publish permits publication.',
          'Connect Start to the first step. Configure each step and connect its success, invalid-input, timeout or fallback branches as appropriate.',
          'Use test chat to exercise the draft. Test sessions do not send a WhatsApp message, but API Call steps really execute their configured requests.',
          'Publish after validation succeeds. The runtime reads the published copy; autosaving edits does not replace it.',
          'Test on the real supported channel, inspect session logs and unpublish if the flow needs to stop.',
        ],
      },
      {
        id: 'steps',
        title: 'Step catalogue',
        table: {
          head: ['Group', 'Available steps and behaviour'],
          rows: [
            [
              'Send',
              'Text, media, approved template, URL call-to-action, location and conversational form. Template support is channel-specific.',
            ],
            [
              'Ask',
              'Text, media, buttons, list, location, choice, date and rating. These wait for input and can store values.',
            ],
            ['Logic', 'Condition routes to true/false. Delay can complete or be interrupted.'],
            [
              'Integration',
              'API Call routes to success/failure. Unlike Live API lookups, it supports GET, POST, PUT, PATCH and DELETE.',
            ],
            [
              'Actions',
              'Assign/unassign conversation, update contact fields, resolve and add an internal note.',
            ],
          ],
        },
        paragraphs: [
          'Button and list branches use stable option IDs, not only visible labels. Connect fallback/invalid/timeout outlets where a user can give an unexpected answer. Variables use {{name}} or a supported nested path, for example {{form_data.email}}.',
        ],
      },
      {
        id: 'inputs',
        title: 'Forms, validation and handoff',
        paragraphs: [
          'Forms collect fields conversationally in chat. Required/optional fields, choice options and validation must be configured before publishing. This is not a native WhatsApp Flow screen. Question steps support invalid-answer handling and timeouts; a disabled timeout means no automatic expiry for that question setting.',
          'Assignment can select an active teammate, an agent or a configured team group. Human handoff can end the flow and pause automation. Internal notes and contact updates are stored on the conversation; they are not a separate CRM contact database.',
        ],
      },
      {
        id: 'limits',
        title: 'Runtime limits and channel support',
        table: {
          head: ['Limit', 'Value'],
          rows: [
            ['Flow size', '200 nodes, 400 edges'],
            ['Steps before yielding', '60 per run'],
            ['Buttons / list options', '3 buttons / 10 list items'],
            ['Delay', 'Up to 24 hours'],
            ['API call', '10-second timeout; response capped at 256 KiB'],
            [
              'Runtime',
              'WhatsApp and Telegram flows are supported. The website widget does not currently execute bot flows.',
            ],
          ],
        },
        paragraphs: [
          'Publish validation rejects incomplete steps, overlapping live triggers and conflicting defaults. A published keyword bot takes precedence over a default bot. Human takeover and spam handling can silence both bot and agent automation. Bot messages currently do not count as model-backed message usage; real external API calls may still have effects and provider costs.',
        ],
        links: [['/docs/inbox', 'Operate handoffs in Inbox']],
      },
    ],
  },
  {
    slug: 'inbox',
    title: 'Inbox & human handoff',
    group: 'Automate & operate',
    intro: 'Read channel conversations, route work to teammates and control when automation resumes.',
    sources: ['backend/src/services/inbox.service.js', 'frontend/src/pages/tenant/InboxPage.jsx'],
    sections: [
      {
        id: 'views',
        title: 'Folders, filters and supported channels',
        table: {
          head: ['Control', 'Purpose'],
          rows: [
            [
              'All Chats / New / Open / Resolved / Spam',
              'Find conversations by workflow state. New refers to unread/unvisited work, not only newly created agents.',
            ],
            ['Assigned to me / Unassigned', 'Choose work belonging to you or waiting for an owner.'],
            ['Search / channel / assignee filters', 'Narrow the list before opening a thread.'],
            ['Pin / tags', 'Keep important threads visible and label them for your team.'],
          ],
        },
        paragraphs: [
          'The current Inbox includes WHATSAPP, WEB_WIDGET, EMAIL and VOICE conversations. API and Telegram threads are not included in that channel list. It polls for changes; it is not a live-push event stream.',
        ],
      },
      {
        id: 'takeover',
        title: 'Take over and reply',
        steps: [
          'Open a conversation and read recent messages and any bot/agent actions.',
          'Choose Intervene before handling it manually. This stops the running bot and pauses automated replies.',
          'For WhatsApp, send a reply if the service window is open and your role includes inbox:reply. Other channels are not supported by this composer.',
          'Add internal notes or assign the thread to a teammate as needed. Use Hand back to automation when automated replies should resume.',
        ],
      },
      {
        id: 'state',
        title: 'Understand state changes',
        paragraphs: [
          'Marking a conversation as spam also silences automation. Incoming messages can still be recorded. Resolving is a workflow state, not deletion, and a later inbound message can reopen a channel conversation.',
          'Assignment and takeover are separate concepts. An assignee identifies responsibility; takeover controls automation. Verify that you have explicitly handed the thread back instead of assuming a change of assignee restarts the agent.',
        ],
      },
      {
        id: 'contact',
        title: 'Contact fields, notes and missing replies',
        paragraphs: [
          'The contact panel includes fields such as name, email, company, lead status and marketing opt-in; notes are internal. These values are stored with the conversation, not in a separate Contacts product.',
          'If reply is unavailable, check channel support, spam state, WhatsApp service window and inbox:reply permission. Use the email draft workflow for email. Telegram conversation viewing and replies are not supplied by the current Inbox.',
        ],
        links: [
          ['/docs/permissions', 'Understand team permissions'],
          ['/docs/email', 'Email drafts'],
        ],
      },
    ],
  },
  {
    slug: 'permissions',
    title: 'Team roles & permissions',
    group: 'Automate & operate',
    intro: 'Give teammates the access they need and keep dashboard permissions separate from API-key scopes.',
    sources: [
      'backend/src/config/tenant-access.js',
      'frontend/src/pages/tenant/TeamRolesPages.jsx',
      'backend/src/middleware/authorize.middleware.js',
    ],
    sections: [
      {
        id: 'layers',
        title: 'Three independent access checks',
        table: {
          head: ['Layer', 'Controls'],
          rows: [
            [
              'Workspace role / member permissions',
              'Which dashboard actions the signed-in person may perform.',
            ],
            [
              'API key scope and agent binding',
              'Which public API actions an integration may perform and for which agent.',
            ],
            [
              'Plan entitlement and allowance',
              'Whether the workspace has the feature and available capacity.',
            ],
          ],
        },
        paragraphs: [
          'A hidden navigation entry can mean missing read access. A disabled action can mean missing write/manage access or a plan restriction. Ask a workspace Owner to inspect effective access rather than assuming a named role always grants a feature.',
        ],
      },
      {
        id: 'configure',
        title: 'Add a teammate and review access',
        steps: [
          'Open Team with team:read access. Managing members and roles requires team:manage.',
          'Use the add-person form and assign the intended role(s). Provide account details and the supported activation/temporary-password flow.',
          'Create or edit a custom role using the permission matrix when a built-in role does not fit.',
          'Review the member’s effective permissions, including per-person additions/removals, before giving them production responsibilities.',
          'Have the teammate sign in and verify the expected screens and actions. Temporary passwords require the first-login change flow.',
        ],
      },
      {
        id: 'matrix',
        title: 'Common permission groups',
        table: {
          head: ['Task', 'Permissions to review'],
          rows: [
            ['Manage integration keys', 'api_keys:read / api_keys:manage'],
            ['Train knowledge', 'knowledge:read / add / delete / reindex'],
            ['Approve instructions', 'prompt:read / test / edit / publish'],
            ['Manage channel credentials', 'integrations:read / manage'],
            ['Manage webhooks', 'webhooks:read / manage'],
            ['Run bots', 'bots:read / edit / publish / delete'],
            ['Respond to customers', 'inbox:read / reply / update'],
            ['Generate reports', 'reports:read / generate / delete'],
            ['Change billing', 'billing:read / manage'],
          ],
        },
      },
      {
        id: 'troubleshoot',
        title: 'Handle access changes',
        paragraphs: [
          'A dashboard 403 can include details about missing permission keys. Recheck the member’s current roles and overrides; do not solve a narrow missing permission by granting every management action.',
          'API keys are independent credentials. Removing a teammate’s dashboard access is not a substitute for reviewing and revoking any integration keys or provider credentials they could have copied. Role names in older documentation may not describe current custom-role access.',
        ],
        links: [['/docs/authentication', 'API scopes and rotation']],
      },
    ],
  },
  {
    slug: 'usage',
    title: 'Usage, quotas & billing',
    group: 'Automate & operate',
    intro:
      'Read usage accurately, distinguish a request-rate limit from a plan quota and inspect billing in the dashboard.',
    sources: [
      'backend/src/services/public-api.service.js',
      'frontend/src/pages/tenant/UsagePage.jsx',
      'frontend/src/pages/tenant/InvoicesPage.jsx',
    ],
    sections: [
      {
        id: 'api',
        title: 'Read usage with a reporting key',
        paragraphs: [
          'GET /v1/usage requires reports scope. It returns periodStart, periodEnd, plan and metrics. The window is your usage month: monthly from the day your subscription started (the UTC calendar month without one), the same window your monthly allowances use.',
          'Each metric contains used, limit and remaining. A null limit/remaining means unmetered in that returned metric, not zero allowance. Non-message metrics are returned as counts with null limits; do not infer that every corresponding product feature is unlimited.',
          'plan can be null if no active plan resolves. Usage is workspace-level even when the credential is agent-bound. The public usage endpoint does not return platform costs or a downloadable invoice.',
        ],
        links: [['/docs/endpoints#get-usage', 'Usage endpoint reference']],
      },
      {
        id: 'limits',
        title: 'Different limits require different actions',
        table: {
          head: ['Limit', 'Action'],
          rows: [
            [
              '429 request rate',
              'Wait for Retry-After and reduce concurrency. Each key has its own per-minute budget, never above its plan’s API requests per minute; the RateLimit and RateLimit-Policy headers (IETF draft 7) give the limit, what is left and when it resets.',
            ],
            [
              '402 QUOTA_EXCEEDED',
              'A plan limit was reached — for API keys, usually the month’s API calls. details.key names the limit and details.resetsAt when it starts again; retrying will not help before then. Calls refused with 402 or 429 do not count against the allowance.',
            ],
            [
              'Message allowance',
              'Inspect the plan’s block/overage policy. A plan with overage can continue billing usage rather than hard-stop.',
            ],
            [
              'Storage / data-source allowance',
              'Review sources and available storage before ingesting more data.',
            ],
            [
              'Feature unavailable',
              'Check the workspace plan and permissions; repeating the same request will not enable it.',
            ],
          ],
        },
      },
      {
        id: 'billing',
        title: 'Use the billing screens',
        steps: [
          'Open Usage & Billing to inspect included amounts, current use and the stated behaviour at the limit.',
          'Open Invoices with billing:read access to inspect the actual invoice, payment state and downloadable record.',
          'Use billing:manage actions only when authorized to pay or change the subscription. Check the resulting status after a payment or plan change.',
          'For a discrepancy, collect the UTC period, relevant invoice ID and request IDs without sending keys or payment credentials.',
        ],
      },
      {
        id: 'metering',
        title: 'What test mode does and does not prove',
        paragraphs: [
          'Public test-key chat does not call a model, save a transcript or meter a message. Test keys still use the real workspace for other endpoints. A document added with a test key consumes real storage and can be deleted by a train-scoped test key.',
          'Live refusals and completed live answers are not equivalent to a free test. Record usage and inspect your plan’s policy. Do not treat externalId as a billing deduplication key or assume all HTTP 5xx failures happened before side effects.',
        ],
      },
    ],
  },
  {
    slug: 'reports',
    title: 'Reports & exports',
    group: 'Automate & operate',
    intro:
      'Generate a report from workspace activity or shared database tables, then inspect and download the result.',
    sources: [
      'backend/src/services/report.service.js',
      'backend/src/routes/reports.routes.js',
      'backend/docs/reports.md',
    ],
    sections: [
      {
        id: 'create',
        title: 'Generate a report',
        steps: [
          'Open Operate → Reports Generator. Viewing/downloading needs reports:read; generation and reruns need reports:generate.',
          'Choose Workspace activity or Connected database, then write a specific question such as “Conversations per channel last month”.',
          'Select PDF, Excel or PowerPoint from the formats your plan enables.',
          'Submit and wait for completion in History. Open the result and inspect the source, period, table and any truncation notice before sharing.',
        ],
      },
      {
        id: 'sources',
        title: 'Choose the data source',
        table: {
          head: ['Source', 'Suitable questions'],
          rows: [
            [
              'Workspace conversations',
              'Conversation counts, message counts and ratings grouped by supported dimensions.',
            ],
            ['Workspace messages', 'Message and token counts, latency and feedback summaries.'],
            [
              'Workspace usage / knowledge',
              'Recorded usage, source counts, indexed chunks and storage information.',
            ],
            [
              'Connected database',
              'Read-only questions over the explicitly shared tables; requires the database feature and a working connection.',
            ],
          ],
        },
        paragraphs: [
          'Reports do not expose cross-workspace data or the platform’s internal margin. Dates and buckets use UTC. Ask for a supported metric and explicit period instead of relying on an ambiguous business term.',
        ],
      },
      {
        id: 'limits',
        title: 'Limits and lifecycle',
        table: {
          head: ['Constraint', 'Current behaviour'],
          rows: [
            ['Question', '5–500 characters'],
            ['Rows', 'Up to 1,000 for workspace data; 500 for connected database results'],
            [
              'Generating concurrently',
              'A workspace concurrency guard applies; wait for existing jobs rather than repeatedly submitting.',
            ],
            [
              'Quota',
              'Successful reports count toward monthly usage. Deleting a report does not return that allowance.',
            ],
            ['Files', 'Normal file retention is 90 days; history can remain after the file expires.'],
          ],
        },
      },
      {
        id: 'review',
        title: 'Reruns, failures and format limitations',
        paragraphs: [
          'Run again evaluates the question against current data; it is not a download of the original snapshot. Download the original file when you need the earlier result. Deleting removes the report rather than regenerating its allowance.',
          'On failure, read the reason and rephrase an unsupported question or repair the database connection. Check any truncated result before using it as a complete export. PDF’s current built-in fonts have limited Unicode coverage; Excel or PowerPoint can be more suitable for non-Latin text.',
          'Report generation is a dashboard workflow. The public reports scope grants GET /usage; it does not grant a public report-generation API.',
        ],
      },
    ],
  },
  {
    slug: 'workspace',
    title: 'Workspace & notifications',
    group: 'Automate & operate',
    intro: 'Keep company settings, branding and operational notifications understandable for your team.',
    sources: [
      'frontend/src/pages/tenant/WorkspaceSettings.jsx',
      'frontend/src/pages/NotificationsPage.jsx',
      'backend/src/routes/notifications.routes.js',
    ],
    sections: [
      {
        id: 'settings',
        title: 'Company settings and branding',
        paragraphs: [
          'Open Account → Settings to review company/profile details and workspace branding. Editing requires workspace:update. Verify contact details before saving; these settings are distinct from an agent’s instructions or the widget’s appearance.',
          'A company name or logo change does not train an agent on that information. Update the relevant knowledge or prompt when the agent’s answers must also change. Configure the website bubble from Integrations → Website widget.',
        ],
      },
      {
        id: 'notifications',
        title: 'Read and manage notifications',
        steps: [
          'Open the notification bell or Account → Notifications to inspect recent events.',
          'Open the relevant item, follow its destination and resolve the underlying issue rather than only marking the notification read.',
          'Review the available preference controls for your account. Notification delivery also depends on the event and deployment configuration.',
        ],
      },
      {
        id: 'webhooks',
        title: 'Notifications are not webhook receivers',
        paragraphs: [
          'The bell is for people using the dashboard. Outbound webhooks deliver signed events to your server. Configure subscriptions and delivery diagnostics under Integrations → Webhooks when your application needs to react automatically.',
          'Not every notification event is available as a tenant webhook. Use the current webhook event catalogue and subscribe only to event types your receiver handles.',
        ],
        links: [['/docs/webhooks', 'Configure event delivery']],
      },
      {
        id: 'support',
        title: 'Raise a useful support ticket',
        paragraphs: [
          'Open Support with support:read access; creating and replying require support:create. Include what you expected, what happened, the UTC time, affected agent/source IDs and error.requestId when available.',
          'Do not include bearer keys, webhook signing secrets, mailbox passwords or database passwords. Share a redacted request body and the response code instead. Response targets depend on your plan and support arrangement; this guide does not promise a universal SLA.',
        ],
        links: [['/docs/troubleshooting', 'Collect diagnostics first']],
      },
    ],
  },
  {
    slug: 'production',
    title: 'Production checklist',
    group: 'Ship & troubleshoot',
    intro:
      'Validate a real integration’s credentials, knowledge, failure handling and operational ownership before launch.',
    sources: [
      'backend/src/routes/public-api.routes.js',
      'backend/src/services/public-api.service.js',
      'backend/sdks/node/src/index.js',
    ],
    sections: [
      {
        id: 'credentials',
        title: 'Credentials and routing',
        steps: [
          'Set the actual deployment base URL explicitly, including /v1. Example domains are placeholders.',
          'Store a narrowly scoped live key in a server-side secret store. Keep chat, training and reporting credentials separate.',
          'Bind the key to its intended agent or send an explicit agentId. Verify GET /me and the reachable agent list.',
          'Confirm your application authenticates end users and authorizes thread access before forwarding API calls.',
        ],
      },
      {
        id: 'acceptance',
        title: 'Acceptance tests to perform',
        table: {
          head: ['Scenario', 'Expected result'],
          rows: [
            ['Test-key request', 'testMode: true, null transcript IDs, fixed answer.'],
            ['Known live question', 'Useful grounded answer from the intended agent; inspect citations.'],
            ['Unknown/restricted question', 'A handled refusal or appropriate fallback.'],
            ['Two-turn conversation', 'Correct continuity without crossing users or agents.'],
            [
              'Invalid/expired key and missing scope',
              '401/403 displayed and logged without exposing the key.',
            ],
            [
              'Timeout and interrupted SSE',
              'An explicit uncertain/incomplete state; no unbounded automatic replay.',
            ],
            ['Webhook duplicate', 'One business action after signature verification and deduplication.'],
          ],
        },
      },
      {
        id: 'retries',
        title: 'Timeouts and retry policy',
        paragraphs: [
          'Set finite deadlines and bounded retries. Honour Retry-After for rate limits. Read-only GET requests are normally safe to retry; chat and ingestion writes can have side effects before a response fails.',
          'The current SDKs retry HTTP 429 and 5xx by default. For side-effecting workflows where duplicates are unacceptable, set maxRetries/max_retries to 0 and reconcile an uncertain result before resubmitting. Network failures are not automatically retried by the SDKs. externalId is a thread identifier, not an idempotency key.',
        ],
      },
      {
        id: 'operations',
        title: 'Operational handover',
        steps: [
          'Assign an owner for key rotation, source freshness, usage alerts and channel credentials.',
          'Capture status, error code, request ID and timing in redacted logs. Do not log authorization headers.',
          'Check quotas and the plan’s overage/block behaviour with the person responsible for billing.',
          'For streaming, verify proxy buffering and disconnect behaviour. For webhooks, verify a real signed test event.',
          'Keep a rollback path for prompt changes, channel deployment and credential replacement.',
        ],
        links: [
          ['/docs/limits', 'Error and retry reference'],
          ['/docs/versioning', 'Compatibility rules'],
        ],
      },
    ],
  },
  {
    slug: 'troubleshooting',
    title: 'Troubleshooting',
    group: 'Ship & troubleshoot',
    intro: 'Start with the failing request and narrow the problem without changing unrelated settings.',
    sources: [
      'backend/src/middleware/error-handler.middleware.js',
      'backend/src/services/public-api.service.js',
      'backend/src/middleware/authorize.middleware.js',
    ],
    sections: [
      {
        id: 'triage',
        title: 'Five checks before changing code',
        steps: [
          'Record the exact method, API origin and path. Check for a duplicated /v1 or a request sent to the frontend host without API routing.',
          'Call GET /v1/me with the same key from your server. Check type, scopes, agent binding and expiry.',
          'Compare the request with the endpoint schema: spelling, required fields, UUIDs and JSON body size.',
          'Capture HTTP status and error.code/details/requestId. For SSE, also inspect error events after HTTP 200.',
          'Repeat only a safe read while diagnosing. Do not repeatedly submit chat, document creation or external API actions after an unknown outcome.',
        ],
      },
      {
        id: 'errors',
        title: 'Common API failures',
        table: {
          head: ['Symptom', 'Likely cause / next check'],
          rows: [
            ['401', 'Missing, expired or revoked key; JWT used on the key API; inactive account state.'],
            ['403', 'Missing scope, incompatible key agent binding or a dashboard permission check.'],
            ['404', 'Wrong path, missing resource or a resource outside the key’s workspace/agent access.'],
            [
              '422',
              'Malformed/invalid request, unknown field, invalid UUID or a rejected quota/input condition. Inspect details.',
            ],
            ['429', 'Request-rate ceiling. Wait for Retry-After and reduce concurrency.'],
            [
              '5xx / no response',
              'Capture request ID if present; outcome of a write may be uncertain. Check body size, network and deployment health.',
            ],
          ],
        },
      },
      {
        id: 'answers',
        title: 'Unexpected content or missing transcripts',
        table: {
          head: ['Symptom', 'Check'],
          rows: [
            ['Fixed test reply', 'Use a controlled live request to test knowledge, not sk_test_.'],
            [
              'No transcript ID',
              'Expected for test chat. Live SSE gives conversationId and messageId in separate events.',
            ],
            [
              'New source ignored',
              'INDEXED state, selected agent, extracted text and published exact-answer overrides.',
            ],
            ['Old behaviour after editing prompt', 'Publish the draft and verify the production agent/key.'],
            [
              'Document never found in polling',
              'The public list is bounded to 100 newest matches; inspect Data Sources.',
            ],
          ],
        },
      },
      {
        id: 'escalate',
        title: 'What to send support',
        paragraphs: [
          'Include your workspace, UTC time range, request ID, method/path, status, error code and a minimal redacted reproduction. State whether this affects test chat, live API, widget or a connected channel.',
          'For ingestion include source ID, type, state and statusMessage. For webhooks include endpoint/delivery IDs and observed response status. For a channel include connection identity and whether a provider check or a real inbound message failed. Never include secrets.',
        ],
        links: [['/docs/workspace#support', 'Open a support ticket']],
      },
    ],
  },
  {
    slug: 'versioning',
    title: 'Versioning & compatibility',
    group: 'Ship & troubleshoot',
    intro: 'Know which contracts are versioned and build clients that tolerate additive changes.',
    sources: ['backend/docs/api-versioning.md', 'backend/src/lib/openapi.js'],
    sections: [
      {
        id: 'contract',
        title: 'What v1 covers',
        paragraphs: [
          'The public API-key endpoints in the API reference are the integration contract. Within v1, existing fields are not removed, renamed or retyped. Breaking changes require a new major API version.',
          'The OpenAPI document describes the deployment you request it from. Its API version is separate from your frontend build and SDK package version. Keep the correct base URL configured when moving environments.',
        ],
      },
      {
        id: 'additions',
        title: 'Changes clients should tolerate',
        table: {
          head: ['Change', 'Client behaviour'],
          rows: [
            ['New response field', 'Ignore it until you intentionally use it.'],
            ['New enum/status value', 'Use a fallback display/state; do not crash an exhaustive switch.'],
            ['New endpoint', 'No change needed to existing integrations.'],
            ['Reworded error.message', 'Branch on error.code, not the message text.'],
          ],
        },
        paragraphs: [
          'Request objects remain strict. Do not send speculative fields and assume the server ignores them. Unknown document statuses can be shown as unrecognized while you investigate; FAILED and ARCHIVED must not be treated as successful indexing.',
        ],
      },
      {
        id: 'dashboard',
        title: 'Dashboard routes are a separate surface',
        paragraphs: [
          'Session-authenticated configuration routes, including tenant/admin operations, bot management, reports and webhook management, can evolve with the dashboard. Their presence in browser network tools does not make them public API-key endpoints.',
          'Use the dashboard guides to configure those features. For an integration capability absent from the public reference, discuss the requirement with support rather than building a production job around an expiring browser token.',
        ],
      },
      {
        id: 'upgrades',
        title: 'Review an upgrade',
        steps: [
          'Read the changelog and compare the deployment’s OpenAPI document with the version your integration uses.',
          'Keep SDK versions pinned and verify package availability before depending on registry installation.',
          'Run your known-answer, refusal, thread, stream and error-handling checks against staging.',
          'Use a controlled live verification before production rollout; a simulated test reply does not test every product behaviour.',
        ],
        links: [
          ['/docs/changelog', 'Release history'],
          ['/docs/production', 'Launch verification'],
        ],
      },
    ],
  },
];
