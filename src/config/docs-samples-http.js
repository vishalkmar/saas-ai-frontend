/**
 * The hand-written guides in the languages without an official SDK (Phase 33,
 * module 33.03): Java, Go, C#, Ruby, and curl where a guide lacked it.
 *
 * These call the HTTP API directly with each language's standard library, so
 * there is nothing to install beyond what the comment says. They teach the
 * same three things the SDK samples do: read `data`, treat `answered: false`
 * as a normal answer, and branch on `error.code`.
 *
 * Stream events are `conversation`, `meta`, `delta` (repeated, the answer's
 * text), `done` and `saved` — `delta` is the one that carries text.
 */

const URL = 'https://api.yourdomain.com/v1';

export const QUICKSTART_HTTP = {
  java: {
    label: 'Java',
    install: null,
    code: `// Java 15+. No SDK needed: the API is JSON over HTTPS.
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

var client = HttpClient.newHttpClient();
var request = HttpRequest.newBuilder(URI.create("${URL}/chat"))
    .header("Authorization", "Bearer " + System.getenv("AGENT_API_KEY"))
    .header("Content-Type", "application/json")
    .POST(HttpRequest.BodyPublishers.ofString("""
        {"question": "What is your returns policy?"}
        """))
    .build();

var response = client.send(request, HttpResponse.BodyHandlers.ofString());

// {"data": {"answered": true, "answer": "...", "citations": [...]}}
// A refusal is a 200 with "answered": false, not an error.
System.out.println(response.body());`,
  },

  go: {
    label: 'Go',
    install: null,
    code: `body := strings.NewReader(\`{"question": "What is your returns policy?"}\`)
req, _ := http.NewRequest("POST", "${URL}/chat", body)
req.Header.Set("Authorization", "Bearer "+os.Getenv("AGENT_API_KEY"))
req.Header.Set("Content-Type", "application/json")

res, err := http.DefaultClient.Do(req)
if err != nil {
	log.Fatal(err)
}
defer res.Body.Close()

var out struct {
	Data struct {
		Answered bool   \`json:"answered"\`
		Answer   string \`json:"answer"\`
		Reason   string \`json:"reason"\`
	} \`json:"data"\`
}
if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
	log.Fatal(err)
}

// A refusal is a 200, not an error.
if !out.Data.Answered {
	fmt.Println("No answer:", out.Data.Reason)
	return
}
fmt.Println(out.Data.Answer)`,
  },

  csharp: {
    label: 'C#',
    install: null,
    code: `using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

using var http = new HttpClient { BaseAddress = new Uri("${URL}/") };
http.DefaultRequestHeaders.Authorization =
    new AuthenticationHeaderValue("Bearer", Environment.GetEnvironmentVariable("AGENT_API_KEY"));

var response = await http.PostAsJsonAsync("chat", new { question = "What is your returns policy?" });
var data = (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("data");

// A refusal is a 200, not an error.
Console.WriteLine(data.GetProperty("answered").GetBoolean()
    ? data.GetProperty("answer").GetString()
    : $"No answer: {data.GetProperty("reason")}");`,
  },

  ruby: {
    label: 'Ruby',
    install: null,
    code: `require "net/http"
require "json"

response = Net::HTTP.post(
  URI("${URL}/chat"),
  { question: "What is your returns policy?" }.to_json,
  "Authorization" => "Bearer #{ENV.fetch("AGENT_API_KEY")}",
  "Content-Type" => "application/json",
)
data = JSON.parse(response.body)["data"]

# A refusal is a 200, not an error.
puts data["answered"] ? data["answer"] : "No answer: #{data["reason"]}"`,
  },
};

export const STREAMING_HTTP = {
  java: {
    label: 'Java',
    install: null,
    code: `// Jackson for the JSON: com.fasterxml.jackson.core:jackson-databind
var request = HttpRequest.newBuilder(URI.create("${URL}/chat/stream"))
    .header("Authorization", "Bearer " + System.getenv("AGENT_API_KEY"))
    .header("Content-Type", "application/json")
    .POST(HttpRequest.BodyPublishers.ofString("""
        {"question": "What is your returns policy?"}
        """))
    .build();

var lines = client.send(request, HttpResponse.BodyHandlers.ofLines()).body();
var mapper = new ObjectMapper();
String event = "";

// Server-sent events: an "event: delta" line, then "data: {"text": "..."}".
for (String line : (Iterable<String>) lines::iterator) {
    if (line.startsWith("event: ")) event = line.substring(7);
    else if (line.startsWith("data: ") && event.equals("delta")) {
        System.out.print(mapper.readTree(line.substring(6)).get("text").asText());
    }
}`,
  },

  go: {
    label: 'Go',
    install: null,
    code: `// Same request as a plain chat, to /chat/stream; then read it line by line.
scanner := bufio.NewScanner(res.Body)
event := ""
for scanner.Scan() {
	line := scanner.Text()
	switch {
	case strings.HasPrefix(line, "event: "):
		event = strings.TrimPrefix(line, "event: ")
	case strings.HasPrefix(line, "data: ") && event == "delta":
		var chunk struct {
			Text string \`json:"text"\`
		}
		if err := json.Unmarshal([]byte(strings.TrimPrefix(line, "data: ")), &chunk); err == nil {
			fmt.Print(chunk.Text)
		}
	}
}`,
  },

  csharp: {
    label: 'C#',
    install: null,
    code: `using var request = new HttpRequestMessage(HttpMethod.Post, "chat/stream")
{
    Content = JsonContent.Create(new { question = "What is your returns policy?" }),
};
// ResponseHeadersRead, or HttpClient waits for the whole answer before returning.
using var response = await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead);
using var reader = new StreamReader(await response.Content.ReadAsStreamAsync());

var eventType = "";
while (await reader.ReadLineAsync() is { } line)
{
    if (line.StartsWith("event: ")) eventType = line[7..];
    else if (line.StartsWith("data: ") && eventType == "delta")
        Console.Write(JsonDocument.Parse(line[6..]).RootElement.GetProperty("text").GetString());
}`,
  },

  ruby: {
    label: 'Ruby',
    install: null,
    code: `uri = URI("${URL}/chat/stream")
request = Net::HTTP::Post.new(uri, "Authorization" => "Bearer #{ENV.fetch("AGENT_API_KEY")}",
                                   "Content-Type" => "application/json")
request.body = { question: "What is your returns policy?" }.to_json

Net::HTTP.start(uri.hostname, uri.port, use_ssl: true) do |http|
  http.request(request) do |response|
    buffer = +""
    response.read_body do |chunk|
      buffer << chunk
      # One event per blank-line-terminated block.
      while (block = buffer.slice!(/\\A.*?\\n\\n/m))
        type = block[/^event: (.+)$/, 1]
        data = block[/^data: (.+)$/, 1]
        print JSON.parse(data)["text"] if type == "delta" && data
      end
    end
  end
end`,
  },
};

export const CONTINUING_HTTP = {
  java: {
    label: 'Java',
    install: null,
    code: `// Your own thread id in the body, and you never have to store ours.
.POST(HttpRequest.BodyPublishers.ofString("""
    {"question": "And to the Channel Islands?", "externalId": "ticket-%s"}
    """.formatted(ticket.getId())))`,
  },
  go: {
    label: 'Go',
    install: null,
    code: `// Your own thread id in the body, and you never have to store ours.
payload, _ := json.Marshal(map[string]string{
	"question":   "And to the Channel Islands?",
	"externalId": fmt.Sprintf("ticket-%d", ticket.ID),
})
req, _ := http.NewRequest("POST", "${URL}/chat", bytes.NewReader(payload))`,
  },
  csharp: {
    label: 'C#',
    install: null,
    code: `// Your own thread id in the body, and you never have to store ours.
await http.PostAsJsonAsync("chat", new
{
    question = "And to the Channel Islands?",
    externalId = $"ticket-{ticket.Id}",
});`,
  },
  ruby: {
    label: 'Ruby',
    install: null,
    code: `# Your own thread id in the body, and you never have to store ours.
body = { question: "And to the Channel Islands?", externalId: "ticket-#{ticket.id}" }.to_json`,
  },
  curl: {
    label: 'curl',
    install: null,
    code: `curl ${URL}/chat \\
  -H "Authorization: Bearer $AGENT_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"question":"And to the Channel Islands?","externalId":"ticket-1042"}'`,
  },
};

export const TRAINING_HTTP = {
  java: {
    label: 'Java',
    install: null,
    code: `// 202 Accepted: stored and queued, searchable a little later.
var add = HttpRequest.newBuilder(URI.create("${URL}/documents"))
    .header("Authorization", "Bearer " + System.getenv("AGENT_API_KEY"))
    .header("Content-Type", "application/json")
    .POST(HttpRequest.BodyPublishers.ofString("""
        {"title": "Returns policy", "content": "# Returns\\\\n\\\\nWe accept returns within 30 days."}
        """))
    .build();
System.out.println(client.send(add, HttpResponse.BodyHandlers.ofString()).body());

// Poll GET /documents until the document's "status" is "INDEXED".`,
  },
  go: {
    label: 'Go',
    install: null,
    code: `// 202 Accepted: stored and queued, searchable a little later.
payload, _ := json.Marshal(map[string]string{
	"title":   "Returns policy",
	"content": "# Returns\\n\\nWe accept returns within 30 days.",
})
req, _ := http.NewRequest("POST", "${URL}/documents", bytes.NewReader(payload))
req.Header.Set("Authorization", "Bearer "+os.Getenv("AGENT_API_KEY"))
req.Header.Set("Content-Type", "application/json")
res, err := http.DefaultClient.Do(req)

// Poll GET /documents until the document's "status" is "INDEXED".`,
  },
  csharp: {
    label: 'C#',
    install: null,
    code: `// 202 Accepted: stored and queued, searchable a little later.
var added = await http.PostAsJsonAsync("documents", new
{
    title = "Returns policy",
    content = "# Returns\\n\\nWe accept returns within 30 days.",
});
var id = (await added.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("data").GetProperty("id").GetString();

// Poll until it is ready.
async Task<bool> Ready()
{
    var list = await http.GetFromJsonAsync<JsonElement>("documents");
    return list.GetProperty("data").EnumerateArray()
        .Any(d => d.GetProperty("id").GetString() == id && d.GetProperty("status").GetString() == "INDEXED");
}`,
  },
  ruby: {
    label: 'Ruby',
    install: null,
    code: `# 202 Accepted: stored and queued, searchable a little later.
headers = { "Authorization" => "Bearer #{ENV.fetch("AGENT_API_KEY")}", "Content-Type" => "application/json" }
added = Net::HTTP.post(
  URI("${URL}/documents"),
  { title: "Returns policy", content: "# Returns\\n\\nWe accept returns within 30 days." }.to_json,
  headers,
)
id = JSON.parse(added.body)["data"]["id"]

# Poll until it is ready.
def ready?(id, headers)
  list = Net::HTTP.get(URI("${URL}/documents"), headers)
  JSON.parse(list)["data"].any? { |d| d["id"] == id && d["status"] == "INDEXED" }
end`,
  },
  curl: {
    label: 'curl',
    install: null,
    code: `curl ${URL}/documents \\
  -H "Authorization: Bearer $AGENT_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"title":"Returns policy","content":"# Returns\\n\\nWe accept returns within 30 days."}'

# Then poll until its "status" is "INDEXED":
curl "${URL}/documents?limit=20" -H "Authorization: Bearer $AGENT_API_KEY"`,
  },
};

export const ERRORS_HTTP = {
  java: {
    label: 'Java',
    install: null,
    code: `var response = client.send(request, HttpResponse.BodyHandlers.ofString());

if (response.statusCode() >= 400) {
    // {"error": {"code": "RATE_LIMITED", "message": "...", "details": null, "requestId": "..."}}
    var error = mapper.readTree(response.body()).get("error");
    System.err.println(error.get("code").asText());      // branch on this
    System.err.println(error.get("requestId").asText()); // quote this when reporting a problem
}`,
  },
  go: {
    label: 'Go',
    install: null,
    code: `if res.StatusCode >= 400 {
	var failure struct {
		Error struct {
			Code      string \`json:"code"\`
			Message   string \`json:"message"\`
			RequestID string \`json:"requestId"\`
		} \`json:"error"\`
	}
	json.NewDecoder(res.Body).Decode(&failure)
	log.Println(failure.Error.Code)      // branch on this
	log.Println(failure.Error.RequestID) // quote this when reporting a problem
}`,
  },
  csharp: {
    label: 'C#',
    install: null,
    code: `if (!response.IsSuccessStatusCode)
{
    var error = (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("error");
    Console.Error.WriteLine(error.GetProperty("code").GetString());      // branch on this
    Console.Error.WriteLine(error.GetProperty("requestId").GetString()); // quote this when reporting a problem
}`,
  },
  ruby: {
    label: 'Ruby',
    install: null,
    code: `unless response.is_a?(Net::HTTPSuccess)
  error = JSON.parse(response.body)["error"]
  warn error["code"]      # branch on this
  warn error["requestId"] # quote this when reporting a problem
end`,
  },
  curl: {
    label: 'curl',
    install: null,
    code: `# -i shows the status line and the retry-after header on a 429.
curl -i ${URL}/chat \\
  -H "Authorization: Bearer $AGENT_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{}'

# HTTP/1.1 422 Unprocessable Entity
# {"error":{"code":"VALIDATION_ERROR","message":"...","details":[...],"requestId":"..."}}`,
  },
};

/**
 * Verifying a webhook signature (module 33.04).
 *
 * `x-signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">`.
 * Every version: parse the header, refuse a timestamp more than five minutes
 * off, compare in constant time — and treat a malformed header as a failed
 * check, never as an exception that becomes a 500.
 */
export const WEBHOOK_VERIFY = {
  node: {
    label: 'Node.js',
    install: null,
    code: `import crypto from 'node:crypto';

export function verify(rawBody, header, secret) {
  const parts = Object.fromEntries(
    String(header ?? '').split(',').map((p) => p.split('=').map((s) => s.trim())),
  );
  if (!/^\\d{1,12}$/.test(parts.t ?? '') || !/^[a-f0-9]{64}$/.test(parts.v1 ?? '')) return false;

  // Refuse anything older than five minutes.
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) return false;

  const expected = crypto.createHmac('sha256', secret).update(parts.t + '.').update(rawBody).digest('hex');

  // Constant-time. timingSafeEqual throws on unequal lengths, so check first.
  const a = Buffer.from(expected);
  const b = Buffer.from(parts.v1);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}`,
  },

  python: {
    label: 'Python',
    install: null,
    code: `import hashlib
import hmac
import re
import time


def verify(raw_body: bytes, header: str, secret: str) -> bool:
    parts = dict(p.strip().split("=", 1) for p in (header or "").split(",") if "=" in p)
    if not re.fullmatch(r"[0-9]{1,12}", parts.get("t", "")) or not re.fullmatch(r"[a-f0-9]{64}", parts.get("v1", "")):
        return False

    # Refuse anything older than five minutes.
    if abs(time.time() - int(parts["t"])) > 300:
        return False

    signed = parts["t"].encode() + b"." + raw_body
    expected = hmac.new(secret.encode(), signed, hashlib.sha256).hexdigest()

    # Constant-time, so the comparison is not a way to guess the signature.
    return hmac.compare_digest(expected, parts["v1"])`,
  },

  php: {
    label: 'PHP',
    install: null,
    code: `function verify(string $rawBody, ?string $header, string $secret): bool
{
    $parts = [];
    foreach (explode(',', (string) $header) as $part) {
        [$key, $value] = array_pad(explode('=', trim($part), 2), 2, null);
        $parts[$key] = $value;
    }
    if (!preg_match('/^[0-9]{1,12}$/D', $parts['t'] ?? '') || !preg_match('/^[a-f0-9]{64}$/D', $parts['v1'] ?? '')) {
        return false;
    }

    // Refuse anything older than five minutes.
    if (abs(time() - (int) $parts['t']) > 300) {
        return false;
    }

    $expected = hash_hmac('sha256', $parts['t'] . '.' . $rawBody, $secret);

    // Constant-time, so the comparison is not a way to guess the signature.
    return hash_equals($expected, $parts['v1']);
}

// The raw body, before any framework parses it:
$ok = verify(file_get_contents('php://input'), $_SERVER['HTTP_X_SIGNATURE'] ?? null, getenv('WEBHOOK_SECRET'));`,
  },

  java: {
    label: 'Java',
    install: null,
    code: `// Java 17+ (HexFormat).
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.Map;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

public final class WebhookSignature {
    public static boolean verify(byte[] rawBody, String header, String secret) throws Exception {
        Map<String, String> parts = new HashMap<>();
        for (String part : (header == null ? "" : header).split(",")) {
            String[] kv = part.trim().split("=", 2);
            if (kv.length == 2) parts.put(kv[0], kv[1]);
        }
        String t = parts.get("t");
        String v1 = parts.get("v1");
        if (t == null || !t.matches("[0-9]{1,12}") || v1 == null || !v1.matches("[a-f0-9]{64}")) return false;

        // Refuse anything older than five minutes.
        if (Math.abs(System.currentTimeMillis() / 1000 - Long.parseLong(t)) > 300) return false;

        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        mac.update((t + ".").getBytes(StandardCharsets.UTF_8));
        String expected = HexFormat.of().formatHex(mac.doFinal(rawBody));

        // Constant-time, so the comparison is not a way to guess the signature.
        return MessageDigest.isEqual(
            expected.getBytes(StandardCharsets.UTF_8), v1.getBytes(StandardCharsets.UTF_8));
    }
}`,
  },

  go: {
    label: 'Go',
    install: null,
    code: `// Go 1.18+; place in your application's package.
import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"math"
	"strconv"
	"strings"
	"time"
)

func Verify(rawBody []byte, header, secret string) bool {
	parts := map[string]string{}
	for _, part := range strings.Split(header, ",") {
		if key, value, ok := strings.Cut(strings.TrimSpace(part), "="); ok {
			parts[key] = value
		}
	}
	t, err := strconv.ParseInt(parts["t"], 10, 64)
	if err != nil || parts["v1"] == "" {
		return false
	}

	// Refuse anything older than five minutes.
	if math.Abs(float64(time.Now().Unix()-t)) > 300 {
		return false
	}

	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(parts["t"] + "."))
	mac.Write(rawBody)
	expected := hex.EncodeToString(mac.Sum(nil))

	// Constant-time, so the comparison is not a way to guess the signature.
	return hmac.Equal([]byte(expected), []byte(parts["v1"]))
}`,
  },

  csharp: {
    label: 'C#',
    install: null,
    code: `using System.Security.Cryptography;
using System.Text;

public static class WebhookSignature
{
    public static bool Verify(byte[] rawBody, string? header, string secret)
    {
        var parts = new System.Collections.Generic.Dictionary<string, string>();
        foreach (var part in (header ?? "").Split(','))
        {
            var kv = part.Trim().Split('=', 2);
            if (kv.Length == 2) parts[kv[0]] = kv[1];
        }
        if (!parts.TryGetValue("t", out var t) || !parts.TryGetValue("v1", out var v1)) return false;
        if (!System.Text.RegularExpressions.Regex.IsMatch(t, @"\\A[0-9]{1,12}\\z") || !long.TryParse(t, out var seconds)) return false;

        // Refuse anything older than five minutes.
        if (Math.Abs(DateTimeOffset.UtcNow.ToUnixTimeSeconds() - seconds) > 300) return false;

        var signed = Encoding.UTF8.GetBytes(t + ".").Concat(rawBody).ToArray();
        var expected = Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), signed)).ToLowerInvariant();

        // Constant-time, so the comparison is not a way to guess the signature.
        return CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(expected), Encoding.UTF8.GetBytes(v1));
    }
}`,
  },

  ruby: {
    label: 'Ruby',
    install: null,
    code: `require "openssl"

def verify(raw_body, header, secret)
  parts = header.to_s.split(",").map { |p| p.strip.split("=", 2) }.select { |kv| kv.size == 2 }.to_h
  return false unless parts["t"]&.match?(/\\A[0-9]{1,12}\\z/) && parts["v1"]&.match?(/\\A[a-f0-9]{64}\\z/)

  # Refuse anything older than five minutes.
  return false if (Time.now.to_i - parts["t"].to_i).abs > 300

  expected = OpenSSL::HMAC.hexdigest("SHA256", secret, "#{parts["t"]}.#{raw_body}")

  # Constant-time, so the comparison is not a way to guess the signature.
  OpenSSL.fixed_length_secure_compare(expected, parts["v1"]) rescue false
end`,
  },

  curl: {
    label: 'Shell',
    install: null,
    code: `# Diagnostic only: save the EXACT request bytes as delivery.json.
# Copy t from that delivery's x-signature header, not the current time.
t='REPLACE_WITH_HEADER_TIMESTAMP'
{ printf '%s.' "$t"; cat delivery.json; } | openssl dgst -sha256 -hmac "$WEBHOOK_SECRET"
# Compare the hex digest with v1 from the same header.
# A production receiver must also check the 5-minute timestamp tolerance,
# compare in constant time, and deduplicate verified deliveries.`,
  },
};
