import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { openAiChat } from "../src/index.js";
import type { ModelInput } from "../src/types.js";

type Handler = (body: any, respond: (status: number, json: unknown) => void) => void;

let server: Server | null = null;
let received: { url: string; headers: Record<string, unknown>; body: any } | null = null;

async function fakeServer(handler: Handler): Promise<string> {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      received = { url: req.url ?? "", headers: req.headers, body: JSON.parse(raw || "{}") };
      handler(received.body, (status, json) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(json));
      });
    });
  });
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  const port = (server!.address() as AddressInfo).port;
  return `http://127.0.0.1:${port}/v1`;
}

afterEach(async () => {
  received = null;
  if (server) {
    await new Promise<void>((resolve) => server!.close(() => resolve()));
    server = null;
  }
});

const input: ModelInput = {
  workerId: "coder",
  messages: [
    { role: "system", content: "Answer in one line." },
    { role: "user", content: "hi" }
  ],
  tools: [{ name: "echo", description: "Repeat text.", parameters: { type: "object", properties: {} } }]
};

function ok(message: unknown) {
  return { choices: [{ message }] };
}

describe("openAiChat against a local fake server", () => {
  it("sends the right request shape to /chat/completions", async () => {
    const baseUrl = await fakeServer((_body, respond) => respond(200, ok({ content: "hello" })));
    const client = openAiChat({ baseUrl, apiKey: "test-key", model: "test-model" });
    const turn = await client.complete(input);
    expect(turn.text).toBe("hello");
    expect(received!.url).toBe("/v1/chat/completions");
    expect(received!.headers.authorization).toBe("Bearer test-key");
    expect(received!.headers["content-type"]).toBe("application/json");
    expect(received!.body.model).toBe("test-model");
    expect(received!.body.messages).toEqual([
      { role: "system", content: "Answer in one line." },
      { role: "user", content: "hi" }
    ]);
    expect(received!.body.tools).toEqual([
      { type: "function", function: { name: "echo", description: "Repeat text.", parameters: { type: "object", properties: {} } } }
    ]);
  });

  it("parses tool calls from the response", async () => {
    const baseUrl = await fakeServer((_body, respond) =>
      respond(200, ok({
        content: null,
        tool_calls: [
          { id: "call_1", function: { name: "echo", arguments: '{"text":"hi"}' } },
          { function: { name: "route_to_coder", arguments: "" } }
        ]
      }))
    );
    const turn = await openAiChat({ baseUrl, apiKey: "k", model: "m" }).complete(input);
    expect(turn.text).toBe("");
    expect(turn.toolCalls).toEqual([
      { id: "call_1", name: "echo", args: { text: "hi" } },
      { id: "route_to_coder", name: "route_to_coder", args: {} }
    ]);
  });

  it("turns an API error body into a clear error message", async () => {
    const baseUrl = await fakeServer((_body, respond) =>
      respond(401, { error: { message: "Invalid API key provided." } })
    );
    await expect(
      openAiChat({ baseUrl, apiKey: "bad", model: "m" }).complete(input)
    ).rejects.toThrow("Invalid API key provided.");
  });

  it("rejects bad tool-call JSON with a clear error", async () => {
    const baseUrl = await fakeServer((_body, respond) =>
      respond(200, ok({ tool_calls: [{ id: "c1", function: { name: "echo", arguments: "[1,2]" } }] }))
    );
    await expect(
      openAiChat({ baseUrl, apiKey: "k", model: "m" }).complete(input)
    ).rejects.toThrow("Tool arguments must be a JSON object.");
  });

  it("times out when the server is too slow", async () => {
    const baseUrl = await fakeServer((_body, respond) => {
      setTimeout(() => respond(200, ok({ content: "late" })), 500);
    });
    await expect(
      openAiChat({ baseUrl, apiKey: "k", model: "m", timeoutMs: 50 }).complete(input)
    ).rejects.toMatchObject({ name: "TimeoutError" });
  });
});
