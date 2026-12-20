# ghost-agent-kit: build plan to version 0.1.0

NAME: ghost-agent-kit            SIZE: medium (9 steps)
PROMISE: a builder can run a team of AI workers (tools, handoff, gates, step log)
on any OpenAI-compatible chat API, without a 500 KB framework.
RUNS ON: Node 22, TypeScript, Vitest. Later: npm publish.
CAREFUL LANE: step 2 (API key, costs money), step 7 (stored chat text).

VERSION 1 MUST:
1. A person can see the tests pass on GitHub.
2. A person can run the sample desk on a real model with one command.
3. A person can trust a handoff: only allowed routes work.
4. A person can give a tool bad input and get a clear error.
5. A person can keep a chat and a step log in files.
6. A person can look at a run in a web page.

LATER: npm publish, streaming, tools in parallel, gates that call a model.
NEVER: voice, MCP client, terminal agent, copied OpenAI code or names.

TOOLS: no new runtime packages. The trace page is one static HTML file,
because a framework adds setup and no value here.
TOP 3 RISKS:
- The code has never run > step 1 runs it.
- A real provider answers in a shape we did not expect > step 2 calls one.
- Scope grows > anything new goes to LATER.
ASSUMED: "full build" means version 0.1.0 as listed above.
TIME (a guess): likely 1 day, bad case 2 days. Does not include your
secret setup, reading results, or npm publish.

| # | Step | Done when | Needs | Size | Risk | Lane |
|---|------|-----------|-------|------|------|------|
| 1 | Baseline green: add the 3 missing files, run it | The GitHub check on the branch is green, and the log shows 1 test file, 5 tests passed, and npm run build exits 0 | - | S | high | normal |
| 2 | Live smoke: npm run live calls a real model once. A GitHub job runs it only when the commit message has [live]. No secrets: it prints "SKIPPED: no secrets" and exits 0 | One [live] run log shows worker coder, stoppedBy answer, and a trace with at least 1 route step and 1 tool step | 1 | S | high | careful |
| 3 | Chat client tests against a local fake HTTP server | 5 new tests pass with no key: request shape, tool calls parsed, API error text, bad tool JSON, timeout | 1 | S | medium | normal |
| 4 | Route safety and desk check | 4 new tests pass: a route outside canRouteTo is refused and logged, unknown startId, duplicate worker id, canRouteTo names a missing worker | 1 | S | medium | normal |
| 5 | Tool input check and timeout (default 10,000 ms) | 4 new tests pass: missing required field (tool not run), wrong type, slow tool stopped (test uses 50 ms), a throwing tool returns its message. src/tools.ts is used or deleted | 1 | S | medium | normal |
| 6 | Trace with time: each step has at and ms, the result has runId and totalMs | 3 new tests pass with a fake clock | 1 | S | low | normal |
| 7 | File store: fileSession(path) and saveTrace(dir, result) | 4 new tests pass: session survives a reload, trace reads back equal, a broken file gives a clear error, files stay in the given folder | 6 | S | medium | careful |
| 8 | Trace page: viewer/index.html opens a trace JSON file | A browser check loads viewer/sample-trace.json, shows 8 rows, and has 0 console errors | 6 | M | low | normal |
| 9 | Release 0.1.0: README matches the code, CHANGELOG, clean-room check | npm run check:clean finds 0 of these names: RunContextWrapper, TripwireTriggered, HandoffInputData, AgentOutputSchema. npm pack --dry-run lists no src or tests. All tests green | 1-8 | S | low | normal |

NOT IN VERSION 1: see LATER and NEVER.
CUT FIRST IF LATE: step 8, then 6, then 7.
RULES FOR EVERY STEP: tests first. Smallest change that works. Build one step only.
If stuck, stop and say so. End with a report: changed, passed (real numbers), not checked.