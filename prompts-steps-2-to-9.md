# ghost-agent-kit: prompts for steps 2 to 9

How to use: one prompt per fresh Ghost Code session. Pick the repo
GhostChatDev/ghost-agent-kit in the + menu first. Merge each PR before
starting the next step. Run them in order. Steps 6, 7 and 8 depend on
each other; 3, 4 and 5 can run in any order after 2.

Cost guide (rough): steps 3, 4, 5, 6, 9 are small (about 50 to 300
credits each). Steps 2, 7, 8 a bit more. Well inside your budget.

One thing to do yourself before step 2: add three secrets in GitHub,
repo Settings → Secrets and variables → Actions → New repository
secret: OPENAI_BASE_URL, OPENAI_API_KEY, OPENAI_MODEL. Step 2 costs
one real model call per [live] run on your own provider key. Without
secrets it prints SKIPPED and exits 0, so nothing breaks.

---

## STEP 2 of 9: Live smoke

STEP 2 of 9: Live smoke.

GOAL: npm run live calls a real model once and shows a real trace.

CONTEXT: Repo GhostChatDev/ghost-agent-kit. plan.md has the full plan.
Read it, then build ONLY step 2. Steps 1 is merged. This is the careful
lane: it uses an API key and costs money on my provider.

DO: add a "live" npm script that runs examples/triage.ts with tsx.
Add a GitHub job that runs it ONLY when the commit message contains
[live]; every other commit must skip it. The job reads OPENAI_BASE_URL,
OPENAI_API_KEY and OPENAI_MODEL from repository secrets. With no
secrets it must print "SKIPPED: no secrets" and exit 0. Never print a
key or put one in a file. Then push one commit whose message contains
[live] to prove it.

DONE WHEN: one [live] run log shows worker coder, stoppedBy answer,
and a trace with at least 1 route step and 1 tool step. If I have not
added the secrets yet, the log must show SKIPPED: no secrets, exit 0,
and you say plainly the live proof is still open.

LIMITS: no new runtime packages. Touch only the live script, the
workflow job, and lines needed to fix a real failure. Not steps 3 to 9.

REPORT: what changed, what passed with real numbers, what was not
checked, and the exact cost of the model call if the log shows one.

---

## STEP 3 of 9: Chat client tests

STEP 3 of 9: Chat client tests against a local fake HTTP server.

GOAL: src/model.ts is proven against a fake server, no key needed.

CONTEXT: Repo GhostChatDev/ghost-agent-kit. plan.md has the full plan.
Read it, then build ONLY step 3. Steps 1 and 2 are merged.

DO: write tests in a NEW test file. Start a local HTTP server inside
the tests (node:http, no new packages). Cover 5 cases: the request
shape sent to /chat/completions (model, messages, tools, auth header),
tool calls parsed from the response, an API error body becomes a clear
error message, bad tool-call JSON gives a clear error, and a slow
server hits the timeout. Tests must need no key and no network beyond
localhost.

DONE WHEN: 5 new tests pass and all older tests still pass; the GitHub
check is green.

LIMITS: tests in NEW files only. Do not change what an existing test
expects. Fix src/model.ts only for a real failure the tests expose.
No new features. Not steps 4 to 9.

REPORT: what changed, what passed with real numbers, what was not checked.

---

## STEP 4 of 9: Route safety and desk check

STEP 4 of 9: Route safety and desk check.

GOAL: only allowed routes work, and a broken desk fails clearly.

CONTEXT: Repo GhostChatDev/ghost-agent-kit. plan.md has the full plan.
Read it, then build ONLY step 4. Earlier steps are merged.

DO: write tests in a NEW test file with a fake model, no key. Cover
4 cases: a route to a worker outside canRouteTo is refused and shows
in the trace; an unknown startId fails clearly; a duplicate worker id
is caught; canRouteTo naming a missing worker is caught. Where the
loop lets a bad case through, make the smallest fix in src/runLoop.ts.
Write the failing test first, then fix.

DONE WHEN: 4 new tests pass and all older tests still pass; the
GitHub check is green.

LIMITS: tests in NEW files only. Do not change what an existing test
expects; if one looks wrong, say why before touching it. No new
features. Not steps 5 to 9.

REPORT: what changed, what passed with real numbers, what was not checked.

---

## STEP 5 of 9: Tool input check and timeout

STEP 5 of 9: Tool input check and timeout.

GOAL: bad tool input never runs the tool, and a slow tool is stopped.

CONTEXT: Repo GhostChatDev/ghost-agent-kit. plan.md has the full plan.
Read it, then build ONLY step 5. Earlier steps are merged.

DO: add input checking against the tool's parameters schema
(required fields and types) and a per-tool timeout, default 10,000 ms.
src/tools.ts must be used by the loop or deleted; no dead code.
Write tests in a NEW test file, fake model, no key. Cover 4 cases:
a missing required field means the tool is NOT run and the error goes
back to the model; a wrong type is caught the same way; a slow tool is
stopped (the test uses a 50 ms timeout so it stays fast); a throwing
tool returns its error message as the tool output.

DONE WHEN: 4 new tests pass and all older tests still pass; the
GitHub check is green.

LIMITS: no new runtime packages. Tests in NEW files only. Do not
change what an existing test expects. No new features. Not steps 6 to 9.

REPORT: what changed, what passed with real numbers, what was not checked.

---

## STEP 6 of 9: Trace with time

STEP 6 of 9: Trace with time.

GOAL: every step has a timestamp and duration; the result has an id
and total time. Also fix one known trace bug.

CONTEXT: Repo GhostChatDev/ghost-agent-kit. plan.md has the full plan.
Read it, then build ONLY step 6. Earlier steps are merged.
KNOWN BUG from step 1: when an input gate blocks a run, the trace ends
without a stop line, but README says the trace has a line for every
stop. The output-gate path already adds one. Fix it the same way and
prove it with a failing test first. This changes the trace of blocked
runs by one line; that is intended.

DO: add at (timestamp) and ms (duration) to each TraceStep, and runId
and totalMs to RunResult. Allow a clock to be injected so tests are
deterministic. Write tests in a NEW test file with a fake clock.
Cover 3 timing cases plus the gate stop-line bug.

DONE WHEN: the new tests pass, all older tests still pass, and the
GitHub check is green.

LIMITS: no new runtime packages. Tests in NEW files only. If an
existing test asserts the exact step list of a blocked run, it does
not exist today; do not weaken any test. No new features. Not steps 7 to 9.

REPORT: what changed, what passed with real numbers, what was not checked.

---

## STEP 7 of 9: File store

STEP 7 of 9: File store.

GOAL: a chat and a trace can live in files.

CONTEXT: Repo GhostChatDev/ghost-agent-kit. plan.md has the full plan.
Read it, then build ONLY step 7. Earlier steps are merged. Careful
lane: this writes chat text to disk. Files must stay inside the folder
the caller gives; refuse paths that escape it. No secrets in files.

DO: add fileSession(path) with the same Session shape as
memorySession, and saveTrace(dir, result) that writes the run result
as JSON and can be read back equal. Write tests in a NEW test file.
Cover 4 cases: a session survives a reload from disk; a saved trace
reads back deep-equal; a broken file gives a clear error, not a crash;
files stay in the given folder (a path with .. is refused). Use temp
folders in tests and clean them up.

DONE WHEN: 4 new tests pass and all older tests still pass; the
GitHub check is green.

LIMITS: node built-ins only, no new packages. Tests in NEW files only.
No new features. Not steps 8 and 9.

REPORT: what changed, what passed with real numbers, what was not checked.

---

## STEP 8 of 9: Trace page

STEP 8 of 9: Trace page.

GOAL: a person can look at a run in a web page.

CONTEXT: Repo GhostChatDev/ghost-agent-kit. plan.md has the full plan.
Read it, then build ONLY step 8. Earlier steps are merged.

DO: add viewer/index.html, ONE self-contained static HTML file (inline
CSS and JS, no framework, no build step). It opens a trace JSON file
from step 7's shape with a file picker and shows one row per step:
kind, worker, detail, at, ms; plus runId and totalMs at the top.
Add viewer/sample-trace.json with exactly 8 steps. Make the page work
when opened from disk and when served. Phone width 390px must not
scroll sideways.

DONE WHEN: a browser check loads viewer/sample-trace.json into the
page, shows 8 rows, and has 0 console errors; the GitHub check is green.

LIMITS: one HTML file plus the sample JSON. No frameworks, no CDN
scripts, no new packages. No new features. Not step 9.

REPORT: what changed, what passed with real numbers, what was not checked.

---

## STEP 9 of 9: Release 0.1.0

STEP 9 of 9: Release 0.1.0.

GOAL: the package is ready to publish.

CONTEXT: Repo GhostChatDev/ghost-agent-kit. plan.md has the full plan.
Read it, then build ONLY step 9. Steps 1 to 8 are merged.

DO: make README match the real code (exports, scripts, viewer, file
store, live smoke). Add CHANGELOG.md for 0.1.0. Add a "check:clean"
npm script that searches src and dist and fails if it finds any of:
RunContextWrapper, TripwireTriggered, HandoffInputData,
AgentOutputSchema. Run npm pack --dry-run and confirm the file list
has dist only, no src and no tests. Fix whatever these checks expose.

DONE WHEN: npm run check:clean finds 0 of those names; npm pack
--dry-run lists no src or tests; all tests green; the GitHub check
is green.

LIMITS: docs and scripts only, plus lines needed to fix a real
failure. Do not run npm publish; I will do that myself. No new features.

REPORT: what changed, what passed with real numbers, what was not
checked, and the exact npm pack file list.
