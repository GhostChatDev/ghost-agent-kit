import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { runLoop } from "../src/index.js";
import type { ModelClient, ModelTurn, RunResult } from "../src/types.js";
import { sampleDesk } from "../examples/desk.js";

// The fixed benchmark track (v0.1). Every model answer is frozen in a JSON file
// under tests/fixtures/ that is checked in. Nothing is generated at test time.
// The track measures the harness, not a model: same answers in, same result out.

export const TRACK_VERSION = "v0.1";

export type Fixture = {
  id: string;
  userText: string;
  turns: ModelTurn[];
  expect: { ok: boolean; stoppedBy: string; workerId: string; textIncludes: string };
};

export type RunScore = {
  id: string;
  pass: boolean;
  steps: number;
  wallMs: number;
  score: number;
  note: string;
};

export type Report = {
  version: string;
  agent: string;
  mode: "frozen" | "live";
  runs: RunScore[];
  passed: number;
  totalScore: number;
};

export function loadFixtures(dir: string): Fixture[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => {
      const fixture = JSON.parse(readFileSync(dir + "/" + name, "utf8")) as Fixture;
      if (fixture.id !== name.replace(/\.json$/, "")) {
        throw new Error("Fixture id does not match its file name: " + name);
      }
      return fixture;
    });
}

// A pass is worth 1000 / steps: 3 steps beat 6 steps. A fail is worth 0.
export function scoreRun(pass: boolean, steps: number): number {
  if (!pass || steps < 1) return 0;
  return Math.round((1000 / steps) * 100) / 100;
}

// Steps = model calls, the same unit as maxSteps.
function modelCalls(result: RunResult): number {
  return result.steps.filter((step) => step.kind === "model").length;
}

// A live model replaces the frozen answers: the agent really answers each fixture's
// userText and is judged on the same expectations.
async function runOne(fixture: Fixture, live?: ModelClient): Promise<RunScore> {
  const left = live ? [] : fixture.turns.slice();
  const started = Date.now();
  let result: RunResult;
  try {
    result = await runLoop({
      desk: sampleDesk,
      userText: fixture.userText,
      model: live ?? {
        complete() {
          const next = left.shift();
          if (!next) throw new Error("Fixture ran out of frozen answers.");
          return next;
        }
      }
    });
  } catch (error) {
    if (!live) throw error;
    return { id: fixture.id, pass: false, steps: 0, wallMs: Date.now() - started, score: 0,
      note: "model error: " + (error instanceof Error ? error.message : String(error)) };
  }
  const wallMs = Date.now() - started;
  const want = fixture.expect;
  const problems: string[] = [];
  if (result.ok !== want.ok) problems.push("ok was " + result.ok);
  if (result.stoppedBy !== want.stoppedBy) problems.push("stoppedBy was " + result.stoppedBy);
  if (result.workerId !== want.workerId) problems.push("workerId was " + result.workerId);
  if (!result.text.includes(want.textIncludes)) problems.push("text was: " + result.text);
  if (left.length > 0) problems.push(left.length + " frozen answer(s) not used");
  const pass = problems.length === 0;
  const steps = modelCalls(result);
  return {
    id: fixture.id,
    pass,
    steps,
    wallMs,
    score: scoreRun(pass, steps),
    note: pass ? "ok" : problems.join("; ")
  };
}

// The agent name shown on the site. "baseline" is the kit's own run.
export const DEFAULT_AGENT = "baseline";

// Reads `--agent <name>` or `--agent=<name>` from the command line.
export function agentFromArgs(args: string[]): string {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    let value: string | undefined;
    if (arg === "--agent") value = args[i + 1];
    else if (arg.startsWith("--agent=")) value = arg.slice("--agent=".length);
    else continue;
    const name = (value ?? "").trim();
    if (!name || name.startsWith("--")) throw new Error("--agent needs a name, e.g. --agent \"My Agent\"");
    if (name.length > 60) throw new Error("--agent name is longer than 60 characters");
    return name;
  }
  return DEFAULT_AGENT;
}

export async function runTrack(
  fixtures: Fixture[],
  agent: string = DEFAULT_AGENT,
  live?: ModelClient
): Promise<Report> {
  const runs: RunScore[] = [];
  for (const fixture of fixtures) runs.push(await runOne(fixture, live));
  return {
    version: TRACK_VERSION,
    agent,
    mode: live ? "live" : "frozen",
    runs,
    passed: runs.filter((run) => run.pass).length,
    totalScore: runs.reduce((sum, run) => sum + run.score, 0)
  };
}

export function writeReport(file: string, report: Report): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(report, null, 2) + "\n");
}
