import { describe, expect, it } from "vitest";
import { DEFAULT_AGENT, agentFromArgs, loadFixtures, runTrack } from "../benchmark/track.js";

describe("benchmark agent name", () => {
  it("defaults to baseline", () => {
    expect(agentFromArgs([])).toBe(DEFAULT_AGENT);
  });

  it("reads --agent name and --agent=name", () => {
    expect(agentFromArgs(["--agent", "My Agent"])).toBe("My Agent");
    expect(agentFromArgs(["--agent=Alex Bot"])).toBe("Alex Bot");
  });

  it("refuses an empty or missing name", () => {
    expect(() => agentFromArgs(["--agent"])).toThrow();
    expect(() => agentFromArgs(["--agent", "--other"])).toThrow();
    expect(() => agentFromArgs(["--agent="])).toThrow();
  });

  it("a live model is really run: its own answers decide the score", async () => {
    const fixtures = loadFixtures("tests/fixtures").filter((f) => f.id === "direct-answer");
    const frozen = await runTrack(fixtures, "baseline");
    let calls = 0;
    const live = await runTrack(fixtures, "Alex Bot", {
      complete() {
        calls++;
        return { text: "", toolCalls: [] };
      }
    });
    expect(calls).toBeGreaterThan(0);
    expect(live.mode).toBe("live");
    expect(frozen.mode).toBe("frozen");
    expect(frozen.runs[0].pass).toBe(true);
    expect(live.runs[0].pass).toBe(false);
    expect(live.totalScore).toBe(0);
  });

  it("a live model that throws scores 0 instead of crashing the run", async () => {
    const fixtures = loadFixtures("tests/fixtures");
    const report = await runTrack(fixtures, "Alex Bot", {
      complete() {
        throw new Error("401 bad key");
      }
    });
    expect(report.runs).toHaveLength(fixtures.length);
    expect(report.passed).toBe(0);
    expect(report.runs[0].note).toContain("401 bad key");
  });

  it("puts the agent name in the report", async () => {
    const report = await runTrack(loadFixtures("tests/fixtures"), "Alex Bot");
    expect(report.agent).toBe("Alex Bot");
    expect(report.runs.length).toBeGreaterThan(0);
  });
});
