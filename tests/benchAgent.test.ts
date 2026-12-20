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

  it("puts the agent name in the report", async () => {
    const report = await runTrack(loadFixtures("tests/fixtures"), "Alex Bot");
    expect(report.agent).toBe("Alex Bot");
    expect(report.runs.length).toBeGreaterThan(0);
  });
});
