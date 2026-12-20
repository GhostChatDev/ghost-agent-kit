# ghost-agent-kit

A small TypeScript kit for a team of AI workers.

One worker can call a tool, hand the task to another worker, block bad input or output, and save a step log. It talks to any server that speaks the OpenAI chat API (`/v1/chat/completions`).

This is our own code. The idea came from reading OpenAI's agent repos. No files were copied.

## What you get

- **Worker**: name, instructions, tools, routes, and safety gates.
- **Desk**: the list of workers, plus who starts.
- **Run loop**: model, tool, route, repeat. Stops on an answer, a blocked gate, an error, or `maxSteps` (default 6).
- **Session**: past turns are sent on the next run. Only the user text and the final answer are saved.
- **Trace**: one line per model call, tool, route, gate, and stop.

## What this is not

- Not a copy of `openai-agents-python` or `openai-agents-js`.
- Not a voice app, not an MCP client, not a terminal agent.
- A safety gate here is a simple check you write. It is not a full security product.

## Setup

```bash
npm install
npm test
npm run build
```

Copy `.env.example` to `.env` only when you want a live model. Tests use a fake model. They need no key.

```bash
export OPENAI_BASE_URL="https://your-provider.example/v1"
export OPENAI_API_KEY="your-key"
export OPENAI_MODEL="your-model-id"
npx tsx examples/triage.ts "add a hello tool"
```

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

The session you pass should hold earlier turns only. This run appends the new user line itself, then saves the final answer if the run succeeds.

## Layout

```text
src/types.ts      shared types
src/gates.ts      small gate helpers
src/tools.ts      tool-call parsing
src/handoff.ts    route names and history trim
src/session.ts    in-memory session
src/model.ts      chat API client
src/runLoop.ts    the engine
src/index.ts      public exports
examples/         a two-worker desk
tests/            fake-model tests
```

## Later

A trace page. More gates. A file session. Not in v0.1.

## License

MIT. See `LICENSE`.
