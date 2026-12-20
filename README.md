# ghost-agent-kit

A small TypeScript kit for a team of AI workers.

One worker can call a tool, hand the task to another worker, block bad input or output, and save a step log. It talks to any server that speaks the OpenAI chat API (`/v1/chat/completions`).

This is our own code. The idea came from reading OpenAI's agent repos. No files were copied.

## What you get

- **Worker**: name, instructions, tools, routes, and safety gates.
- **Desk**: the list of workers, plus who starts.
- **Run loop**: model, tool, route, repeat. Stops on an answer, a blocked gate, an error, or `maxSteps` (default 6).
- **Session**: keeps the user text and the final answer for the next turn.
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
