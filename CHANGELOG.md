# Changelog

## Unreleased

- `completebuildplan.md`: the plan for 0.2.0, 12 steps, each with a check.

## 0.1.0

First release.

- Run loop: model, tool, route, repeat. Stops on answer, gate, error, or `maxSteps` (default 6).
- Workers and desks: instructions, tools, routes (`route_to_<id>` added from `canRouteTo`), input and output gates.
- Gate helpers: `blockIfBlank`, `blockIfIncludes`.
- Tool safety: required-field and type checks against the tool schema, per-tool timeout (default 10,000 ms), throws come back as plain text for the model.
- Handoff: the next worker sees text only, plus a short note of tool results.
- Sessions: `memorySession()` and `fileSession(path)` / `fileSession(dir, name)` (one JSON message per line, older JSON files still load, parent folder created, escaping paths refused, broken file gives a clear error).
- Trace: one step per model call, tool, route, gate, stop, with `at` and `ms`; `runId` and `totalMs` on every result. `saveTrace` / `loadTrace` keep runs as JSON files and validate the shape on read.
- Trace viewer: `viewer/index.html`, one self-contained file. Open a trace JSON with the file picker or tap "Load sample" (works from disk and served). Sample with 8 steps included.
- Chat client: `openAiChat` for any OpenAI-compatible `/v1/chat/completions` host.
- Live smoke: `npm run live` (needs `OPENAI_BASE_URL`, `OPENAI_API_KEY`, `OPENAI_MODEL`).
- Clean-room check: `npm run check:clean` searches src and dist for names from the repos we only read.
- Tests: Vitest, fake model, no key needed. Node 20+ (built and checked on Node 22).
- Past turns: `maxTurns` (default 20 pairs), old turns trimmed. Only desk instructions are sent as system messages.
- Slow tools get an abort `signal`, so they can stop their work. Nested objects and list items in tool input are checked too.
- Fixed benchmark: `npm run bench` replays saved answers and writes `benchmark/report.json`. `--live` uses your own model.
- Website in `docs/`: summary, benchmark report, "Compare your agent", the trace viewer, and "Try a run" in the browser.

Not published to npm yet.
