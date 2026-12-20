import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { runLoop } from "../src/index.js";
import type { ModelTurn, RunResult } from "../src/types.js";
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

async function runOne(fixture: Fixture): Promise<RunScore> {
  const left = fixture.turns.slice();
  const started = Date.now();
  const result = await runLoop({
    desk: sampleDesk,
    userText: fixture.userText,
    model: {
      complete() {
        const next = left.shift();
        if (!next) throw new Error("Fixture ran out of frozen answers.");
        return next;
      }
    }
  });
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

export async function runTrack(fixtures: Fixture[]): Promise<Report> {
  const runs: RunScore[] = [];
  for (const fixture of fixtures) runs.push(await runOne(fixture));
  return {
    version: TRACK_VERSION,
    runs,
    passed: runs.filter((run) => run.pass).length,
    totalScore: runs.reduce((sum, run) => sum + run.score, 0)
  };
}

export function writeReport(file: string, report: Report): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(report, null, 2) + "\n");
}
