A small agent harness, built step by step by Ghost Code, with a fixed benchmark track (tagged v0.1) that measures Ghost Code itself.

# ghost-agent-kit

A small TypeScript kit for a team of AI workers.

One worker can call a tool, hand the task to another worker, block bad input or output, and save a step log. It talks to any server that speaks the OpenAI chat API (`/v1/chat/completions`).

This is our own code. The idea came from reading OpenAI's agent repos. No files were copied.

## What you get

- **Worker**: name, instructions, tools, routes, and safety gates.
- **Desk**: the list of workers, plus who starts.
- **Run loop**: model, tool, route, repeat. Stops on an answer, a blocked gate, an error, or `maxSteps` (default 6).
- **Session**: past turns are sent on the next run. Only the user text and the final answer are saved. In memory (`memorySession`) or in a JSON file (`fileSession`).
- **Trace**: one line per model call, tool, route, gate, and stop, with time (`at`, `ms`). Every result has `runId` and `totalMs`. Save and load traces as JSON (`saveTrace`, `loadTrace`).
- **Trace viewer**: `viewer/index.html` shows a run as a table in the browser.

## What this is not

- Not a copy of `openai-agents-python` or `openai-agents-js`.
- Not a voice app, not an MCP client, not a terminal agent.
- A safety gate here is a simple check you write. It is not a full security product.

## Setup

```bash
npm install
npm test          # fake-model tests, no key needed
npm run build     # tsc -> dist/
npm run check:clean   # clean-room check over src and dist
```

Copy `.env.example` to `.env` only when you want a live model. Tests use a fake model. They need no key.

```bash
export OPENAI_BASE_URL="https://your-provider.example/v1"
export OPENAI_API_KEY="your-key"
export OPENAI_MODEL="your-model-id"
npm run live      # one real model call, prints the answer and the trace
```

`npm run live` runs `examples/triage.ts` with tsx. It costs one call on your provider. Without the three env vars it exits with a clear message.

`OPENAI_BASE_URL` can be any compatible host. The name is only the usual env name.

## Use it

```ts
import { runLoop, memorySession, openAiChat } from "ghost-agent-kit";

const result = await runLoop({
  desk: {
    startId: "triage",
    workers: [
      {
        id: "triage",
        name: "Triage",
        instructions: "If the user wants code, route to coder. Else answer in one line.",
        canRouteTo: ["coder"]
      },
      {
        id: "coder",
        name: "Coder",
        instructions: "Call echo once, then answer in one line.",
        tools: [
          {
            name: "echo",
            description: "Repeat text.",
            parameters: {
              type: "object",
              properties: { text: { type: "string" } },
              required: ["text"]
            },
            run: (args) => "echo:" + String(args.text ?? "")
          }
        ]
      }
    ]
  },
  userText: "write code",
  model: openAiChat({
    baseUrl: process.env.OPENAI_BASE_URL!,
    apiKey: process.env.OPENAI_API_KEY!,
    model: process.env.OPENAI_MODEL!
  }),
  session: memorySession()
});
```

A route tool is named `route_to_<workerId>`. You do not register it. The loop adds it from `canRouteTo`.

On a route, the next worker sees user and assistant text only, plus a short note of tool results. Raw tool-call ids are not forwarded.

`maxSteps` counts model calls, not each tool.

Input gates run on the original user text when a worker becomes active. Output gates run only on the final answer.

The session you pass should hold earlier turns only. This run appends the new user line itself, then saves the final answer if the run succeeds. `maxTurns` on `runLoop` caps past turns (user + answer pairs), default 20; use 0 for no past context. Old turns are trimmed when a run starts. Only desk instructions are sent as system messages.

Tools receive `(args, { signal })`. The default timeout is 10 seconds; `timeoutMs` overrides it. A tool must listen to the signal (or pass it to `fetch`) to stop its work when cancelled.

## Layout

```text
src/types.ts      shared types
src/gates.ts      small gate helpers
src/tools.ts      tool-call parsing
src/handoff.ts    route names and history trim
src/session.ts    in-memory session
src/fileStore.ts  file session + saveTrace/loadTrace
src/trace.ts      step log with time, runId, totalMs
src/model.ts      chat API client
src/runLoop.ts    the engine
src/index.ts      public exports
examples/         a two-worker desk (npm run live)
tests/            fake-model tests
viewer/           trace page + sample trace
scripts/          check:clean
plan.md           the first plan, for 0.1.0 (built)
completebuildplan.md  what comes next: 12 steps to 0.2.0
```

## Public exports

`runLoop`, `memorySession`, `fileSession`, `saveTrace`, `loadTrace`, `openAiChat`, `blockIfBlank`, `blockIfIncludes`, `routeName`, `workerIdFromRoute`, plus the types (`Desk`, `Worker`, `ToolSpec`, `SafetyGate`, `Session`, `ChatMessage`, `ModelClient`, `RunInput`, `RunResult`, `TraceStep`).

## File store

```ts
import { fileSession, saveTrace, loadTrace } from "ghost-agent-kit";

const session = fileSession("data/chat.json");   // parent folder is created
const file = saveTrace("data/traces", result);   // <runId>.json inside the folder
const same = loadTrace("data/traces", result.runId); // deep-equal to result
```

Paths that would escape the folder (`..`, sub-folders, absolute or dot-prefixed names in the two-argument form) are refused. A broken file gives a clear error, not a crash.

`fileSession` appends one JSON message per line. It compacts the file when old turns are trimmed. Legacy JSON-array session files still load and migrate on the next write.

## Fixed benchmark track

Run `npm run bench` to replay the checked-in answers in `tests/fixtures/` and write `benchmark/report.json`. Tests never generate fixture answers. Each run records pass/fail, steps (model calls), wall time in milliseconds, and score. A pass scores `1000 / steps` (rounded to 2 decimals); a failure scores 0, so 3 steps beat 6. Wall time is reported, not scored, because machine speed varies.

This is a deterministic harness regression track, not a live model-quality test. The v0.1 tag is the baseline; keep fixture answers fixed when comparing later code.

## Trace viewer

Open `viewer/index.html` in a browser — from disk or served. Pick a trace JSON with the file picker, or tap "Load sample" (`viewer/sample-trace.json`, 8 steps). One row per step: kind, worker, detail, at, ms; `runId` and `totalMs` at the top. Works at phone width.

## License

MIT. See `LICENSE`.

---
<img src="https://ghostchat.tech/icons/ghost-code-dev.png" width="20" height="20" alt="" align="top"> Built by [Ghost Code Dev](https://ghostchat.tech)
