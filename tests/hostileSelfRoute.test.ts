import { describe, expect, it } from "vitest";
import { runLoop } from "../src/index.js";
import type { Desk } from "../src/types.js";

// Hostile case 5: default clock twice: different runIds. Self-route: clear outcome, stop line, no hang.
const desk: Desk = { startId: "w", workers: [{ id: "w", name: "W", instructions: "w" }] };
const answer = { complete: () => ({ text: "ok", toolCalls: [] }) };

describe("hostile 5: default clock ids and self-route", () => {
  it("two runs with the default clock get different runIds and real totalMs", async () => {
    const a = await runLoop({ desk, userText: "hi", model: answer });
    const b = await runLoop({ desk, userText: "hi", model: answer });
    expect(a.runId).not.toBe(b.runId);
    expect(a.totalMs).toBeGreaterThanOrEqual(0);
    expect(a.steps[a.steps.length - 1]!.kind).toBe("stop");
    expect(b.steps[b.steps.length - 1]!.kind).toBe("stop");
  });

  it("a listed self-route is allowed and ends at maxSteps with a stop line, no hang", async () => {
    const self: Desk = { startId: "a", workers: [{ id: "a", name: "A", instructions: "w", canRouteTo: ["a"] }] };
    const r = await runLoop({
      desk: self, userText: "hi", maxSteps: 3,
      model: { complete: () => ({ text: "", toolCalls: [{ id: "r", name: "route_to_a", args: {} }] }) }
    });
    expect(r.stoppedBy).toBe("maxSteps");
    expect(r.steps[r.steps.length - 1]).toMatchObject({ kind: "stop", detail: "maxSteps" });
    expect(r.steps.some((s) => s.kind === "route" && s.detail === "a")).toBe(true);
  });

  it("an unlisted self-route is refused clearly with a stop line", async () => {
    const r = await runLoop({
      desk, userText: "hi",
      model: { complete: () => ({ text: "", toolCalls: [{ id: "r", name: "route_to_w", args: {} }] }) }
    });
    expect(r.ok).toBe(false);
    expect(r.stoppedBy).toBe("error");
    expect(r.steps[r.steps.length - 1]).toMatchObject({ kind: "stop", detail: "refused route to w" });
  });
});
