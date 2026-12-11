/**
 * Every code sample in the documentation portal, in one place (module 27.02).
 *
 * ## Why they are collected here
 *
 * The previous version of the docs landing page documented a package called
 * `@agent-platform/sdk` with a `client.chat({ agentId, message })` method.
 * Neither has ever existed. That is what happens to samples scattered across
 * pages: nobody checks them, and they quietly describe a product that was never
 * built.
 *
 * Collecting them makes them checkable, and `tests/docs-samples.test.js` checks
 * them — every method named in a sample must exist on the shipped SDK, and
 * every path must exist in the API's own OpenAPI document.
 *
 * **What that does not do** is run them. Executing samples needs a live staging
 * deployment with a seeded agent and a test key, which does not exist yet; the
 * checks here catch the failure that actually happened, which was drift, not
 * a runtime error.
 */

import {
  CONTINUING_HTTP,
  ERRORS_HTTP,
  QUICKSTART_HTTP,
  STREAMING_HTTP,
  TRAINING_HTTP,
} from './docs-samples-http.js';

/** The methods each SDK exposes. Kept beside the samples that use them. */
export const SDK_METHODS = {
  node: [
    'me',
    'ask',
    'stream',
    'agents',
    'conversations',
    'conversation',
    'closeConversation',
    'documents',
    'addDocument',
    'addWebsite',
    'deleteDocument',
    'usage',
  ],
  python: [
    'me',
    'ask',
    'stream',
    'agents',
    'conversations',
    'conversation',
    'close_conversation',
    'documents',
    'add_document',
    'add_website',
    'delete_document',
    'usage',
  ],
  php: [
    'me',
    'ask',
    'stream',
    'agents',
    'conversations',
    'conversation',
    'closeConversation',
    'documents',
    'addDocument',
    'addWebsite',
    'deleteDocument',
    'usage',
  ],
};

export const PACKAGES = {
  node: 'nexatechinnovationagent',
  python: 'nexatechinnovationagent',
  php: 'nexatechinnovationagent/sdk',
};

const QUICKSTART_SDK = {
  node: {
    label: 'Node.js',
    install: '# After registry publication; today use the source-install guide.\nnpm install nexatechinnovationagent',
    code: `import { AgentClient } from 'nexatechinnovationagent';

const client = new AgentClient({
  apiKey: process.env.AGENT_API_KEY,
  baseUrl: process.env.AGENT_BASE_URL, // Your deployment URL, including /v1.
  maxRetries: 0, // Avoid automatically repeating a chat after an HTTP 5xx.
});

const result = await client.ask('What is your returns policy?');

console.log(result.answer);
console.log(result.citations.map((c) => c.label));

// A refusal is a 200, not an error.
if (!result.answered) console.log('No answer:', result.reason);`,
  },

  python: {
    label: 'Python',
    install: '# After registry publication; today use the source-install guide.\npip install nexatechinnovationagent',
    code: `import os
from nexatechinnovationagent import AgentClient

client = AgentClient(api_key=os.environ["AGENT_API_KEY"],
                     base_url=os.environ["AGENT_BASE_URL"], max_retries=0)

result = client.ask("What is your returns policy?")

print(result["answer"])
print([c["label"] for c in result["citations"]])

# A refusal is a 200, not an error.
if not result["answered"]:
    print("No answer:", result["reason"])`,
  },

  php: {
    label: 'PHP',
    install:
      '# After registry publication; today use the source-install guide.\ncomposer require nexatechinnovationagent/sdk',
    code: `<?php
require __DIR__ . '/vendor/autoload.php';
use NexatechInnovationAgent\\AgentClient;

$client = new AgentClient(getenv('AGENT_API_KEY'), [
    'base_url' => getenv('AGENT_BASE_URL'), 'max_retries' => 0,
]);

$result = $client->ask('What is your returns policy?');

echo $result['answer'];

// A refusal is a 200, not an error.
if (!$result['answered']) {
    echo 'No answer: ' . $result['reason'];
}`,
  },

  curl: {
    label: 'curl',
    install: null,
    code: `curl https://api.yourdomain.com/v1/chat \\
  -H "Authorization: Bearer $AGENT_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"question":"What is your returns policy?"}'`,
  },
};

const STREAMING_SDK = {
  node: {
    label: 'Node.js',
    install: null,
    code: `for await (const event of client.stream('What is your returns policy?')) {
  if (event.type === 'delta') process.stdout.write(event.text);
}`,
  },

  python: {
    label: 'Python',
    install: null,
    code: `for event in client.stream("What is your returns policy?"):
    if event["type"] == "delta":
        print(event["text"], end="", flush=True)`,
  },

  php: {
    label: 'PHP',
    install: null,
    code: `$client->stream('What is your returns policy?', function (array $event) {
    if ($event['type'] === 'delta') {
        echo $event['text'];
        flush();
    }
});`,
  },

  curl: {
    label: 'curl',
    install: null,
    code: `curl -N https://api.yourdomain.com/v1/chat/stream \\
  -H "Authorization: Bearer $AGENT_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"question":"What is your returns policy?"}'`,
  },
};

const CONTINUING_SDK = {
  node: {
    label: 'Node.js',
    install: null,
    code: `// Use your own thread id and you never have to store ours.
await client.ask('And to the Channel Islands?', {
  externalId: \`ticket-\${ticket.id}\`,
});`,
  },

  python: {
    label: 'Python',
    install: null,
    code: `# Use your own thread id and you never have to store ours.
client.ask("And to the Channel Islands?", external_id=f"ticket-{ticket.id}")`,
  },

  php: {
    label: 'PHP',
    install: null,
    code: `// Use your own thread id and you never have to store ours.
$client->ask('And to the Channel Islands?', [
    'externalId' => "ticket-{$ticket->id}",
]);`,
  },
};

const TRAINING_SDK = {
  node: {
    label: 'Node.js',
    install: null,
    code: `// Accepted immediately; searchable a little later.
const doc = await client.addDocument({
  title: 'Returns policy',
  content: '# Returns\\n\\nWe accept returns within 30 days.',
});

// At most 30 checks; the list contains only the newest matching sources.
let indexed = false;
for (let attempt = 0; attempt < 30; attempt++) {
  const current = (await client.documents({ limit: 100 })).find((d) => d.id === doc.id);
  if (current?.status === 'INDEXED') { indexed = true; break; }
  if (['FAILED', 'ARCHIVED'].includes(current?.status)) {
    throw new Error(current.statusMessage || current.status);
  }
  await new Promise((resolve) => setTimeout(resolve, 2000));
}
if (!indexed) throw new Error('Polling deadline reached. Inspect the source; do not upload it again.');`,
  },

  python: {
    label: 'Python',
    install: null,
    code: `# Accepted immediately; searchable a little later.
doc = client.add_document(
    title="Returns policy",
    content="# Returns\\n\\nWe accept returns within 30 days.",
)

# At most 30 checks; each SDK request also has its own timeout.
import time
for attempt in range(30):
    current = next((d for d in client.documents(limit=100) if d["id"] == doc["id"]), None)
    if current and current["status"] == "INDEXED":
        break
    if current and current["status"] in ("FAILED", "ARCHIVED"):
        raise RuntimeError(current.get("statusMessage") or current["status"])
    time.sleep(2)
else:
    raise TimeoutError("Polling deadline reached. Inspect the source; do not upload it again.")`,
  },

  php: {
    label: 'PHP',
    install: null,
    code: `// Accepted immediately; searchable a little later.
$doc = $client->addDocument('Returns policy', "# Returns\\n\\nWe accept returns within 30 days.");

// At most 30 checks; the list contains only the newest matching sources.
$indexed = false;
for ($attempt = 0; $attempt < 30; $attempt++) {
    foreach ($client->documents(['limit' => 100]) as $current) {
        if ($current['id'] !== $doc['id']) continue;
        if ($current['status'] === 'INDEXED') { $indexed = true; break 2; }
        if (in_array($current['status'], ['FAILED', 'ARCHIVED'], true)) {
            throw new RuntimeException($current['statusMessage'] ?? $current['status']);
        }
    }
    sleep(2);
}
if (!$indexed) throw new RuntimeException('Polling deadline reached. Inspect the source; do not upload it again.');`,
  },
};

const ERRORS_SDK = {
  node: {
    label: 'Node.js',
    install: null,
    code: `import { AgentError } from 'nexatechinnovationagent';

try {
  await client.ask('What is your returns policy?');
} catch (error) {
  if (error instanceof AgentError) {
    console.error(error.code);      // branch on this
    console.error(error.requestId); // quote this when reporting a problem
  }
}`,
  },

  python: {
    label: 'Python',
    install: null,
    code: `from nexatechinnovationagent import AgentError

try:
    client.ask("What is your returns policy?")
except AgentError as error:
    print(error.code)        # branch on this
    print(error.request_id)  # quote this when reporting a problem`,
  },

  php: {
    label: 'PHP',
    install: null,
    code: `use NexatechInnovationAgent\\AgentError;

try {
    $client->ask('What is your returns policy?');
} catch (AgentError $error) {
    echo $error->code();      // branch on this
    echo $error->requestId(); // quote this when reporting a problem
}`,
  },
};

/**
 * Every API path a sample calls.
 *
 * Listed rather than parsed out of the code, because parsing paths from four
 * languages' worth of string literals is guesswork. The test asserts each of
 * these exists in the live OpenAPI document.
 */
export const SAMPLE_PATHS = ['/chat', '/chat/stream', '/documents'];

/**
 * Every guide in every language (Phase 33, module 33.03): the three SDKs
 * first, then the languages that call HTTP directly, then curl. One order
 * everywhere, so the reader's chosen tab is in the same place on every page.
 */
export const GUIDE_LANGUAGES = ['node', 'python', 'php', 'java', 'go', 'csharp', 'ruby', 'curl'];

const inOrder = (...sources) => {
  const merged = Object.assign({}, ...sources);
  return Object.fromEntries(GUIDE_LANGUAGES.filter((id) => merged[id]).map((id) => [id, merged[id]]));
};

export const QUICKSTART = inOrder(QUICKSTART_SDK, QUICKSTART_HTTP);
export const STREAMING = inOrder(STREAMING_SDK, STREAMING_HTTP);
export const CONTINUING = inOrder(CONTINUING_SDK, CONTINUING_HTTP);
export const TRAINING = inOrder(TRAINING_SDK, TRAINING_HTTP);
export const ERRORS = inOrder(ERRORS_SDK, ERRORS_HTTP);
