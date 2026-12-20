import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadFixtures, runTrack, scoreRun, writeReport } from "../benchmark/track.js";

const dirs: string[] = [];
afterEach(() => { while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true }); });

describe("benchmark track", () => {
  it("fixtures are checked-in files with frozen model answers", () => {
    const files = readdirSync("tests/fixtures").filter((f) => f.endsWith(".json"));
    expect(files.sort()).toEqual([
      "bad-tool-input-recovers.json", "direct-answer.json", "empty-answer-fails.json",
      "leak-answer-blocked.json", "route-and-echo.json"
    ]);
    const fixtures = loadFixtures("tests/fixtures");
    expect(fixtures.map((f) => f.id).sort()).toEqual(files.map((f) => f.replace(/\.json$/, "")).sort());
    for (const f of fixtures) {
      expect(f.turns.length).toBeGreaterThan(0);
      expect(typeof f.userText).toBe("string");
    }
  });

  it("every fixture passes against the current code, with steps and wall time recorded", async () => {
    const report = await runTrack(loadFixtures("tests/fixtures"));
    expect(report.version).toBe("v0.1");
    for (const run of report.runs) {
      expect(run.pass, run.id + ": " + run.note).toBe(true);
      expect(run.steps).toBeGreaterThan(0);
      expect(run.wallMs).toBeGreaterThanOrEqual(0);
      expect(run.score).toBeGreaterThan(0);
    }
    expect(report.totalScore).toBe(report.runs.reduce((sum, r) => sum + r.score, 0));
    expect(report.passed).toBe(report.runs.length);
  });

  it("a run that passes in 3 steps scores better than one that passes in 6", () => {
    expect(scoreRun(true, 3)).toBeGreaterThan(scoreRun(true, 6));
    expect(scoreRun(true, 1)).toBeGreaterThan(scoreRun(true, 3));
  });

  it("a failing run scores 0, however few steps it took", () => {
    expect(scoreRun(false, 1)).toBe(0);
    expect(scoreRun(true, 50)).toBeGreaterThanOrEqual(0);
  });

  it("a fixture that does not match what the code does is reported as a failure", async () => {
    const [first] = loadFixtures("tests/fixtures");
    const wrong = { ...first!, id: "wrong", expect: { ...first!.expect, textIncludes: "never-in-the-answer" } };
    const report = await runTrack([wrong]);
    expect(report.runs[0]!.pass).toBe(false);
    expect(report.runs[0]!.score).toBe(0);
    expect(report.passed).toBe(0);
  });

  it("writeReport saves a small JSON file that reads back equal", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ghost-bench-"));
    dirs.push(dir);
    const report = await runTrack(loadFixtures("tests/fixtures"));
    const file = join(dir, "report.json");
    writeReport(file, report);
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual(report);
  });

  it("the run does not write into the fixtures folder", async () => {
    const before = readdirSync("tests/fixtures").sort();
    await runTrack(loadFixtures("tests/fixtures"));
    expect(readdirSync("tests/fixtures").sort()).toEqual(before);
  });
});
