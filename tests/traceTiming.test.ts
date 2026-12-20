import { describe, expect, it } from "vitest";
import { runLoop } from "../src/index.js";
import type { Desk, ModelClient } from "../src/types.js";

// Fake clock: starts at 1000 and can be moved forward by the fake model or tool,
// so every timing number below is exact and deterministic.
function fakeClock(start = 1000) {
  let t = start;
  return { now: () => t, tick: (ms: number) => { t += ms; } };
}

const soloDesk: Desk = {
  startId: "w",
  workers: [{ id: "w", name: "W", instructions: "work" }]
};

describe("trace timing with an injected clock", () => {
  it("each model step has at and ms; the result has runId and totalMs", async () => {
    const clock = fakeClock();
    const model: ModelClient = {
      complete: () => {
        clock.tick(120);
        return { text: "hello", toolCalls: [] };
      }
    };
    const r = await runLoop({ desk: soloDesk, userText: "hi", model, now: clock.now });
    expect(r.ok).toBe(true);
    expect(r.steps.map((s) => [s.kind, s.at, s.ms])).toEqual([
      ["model", 1000, 120],
      ["stop", 1120, 0]
    ]);
    expect(r.totalMs).toBe(120);
    expect(r.runId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });

  it("a slow tool's duration is measured, and totalMs covers the whole run", async () => {
    const clock = fakeClock();
    const desk: Desk = {
      startId: "w",
      workers: [{
        id: "w",
        name: "W",
        instructions: "work",
        tools: [{
          name: "slow",
          description: "Wait, then answer.",
          parameters: { type: "object", properties: {} },
          run: () => {
            clock.tick(80);
            return "late";
          }
        }]
      }]
    };
    let turn = 0;
    const model: ModelClient = {
      complete: () => {
        clock.tick(10);
        return turn++ === 0
          ? { text: "", toolCalls: [{ id: "t", name: "slow", args: {} }] }
          : { text: "done", toolCalls: [] };
      }
    };
    const r = await runLoop({ desk, userText: "hi", model, now: clock.now });
    expect(r.ok).toBe(true);
    expect(r.steps.map((s) => [s.kind, s.at, s.ms])).toEqual([
      ["model", 1000, 10],
      ["tool", 1010, 80],
      ["model", 1090, 10],
      ["stop", 1100, 0]
    ]);
    expect(r.totalMs).toBe(100);
  });

  it("a gate-blocked run still gets timing, a runId, and a fresh id per run", async () => {
    const clock = fakeClock();
    const desk: Desk = {
      startId: "w",
      workers: [{
        id: "w",
        name: "W",
        instructions: "work",
        inputGates: [{ name: "no", check: () => { clock.tick(5); return { allowed: false, reason: "No." }; } }]
      }]
    };
    const model: ModelClient = { complete: () => ({ text: "x", toolCalls: [] }) };
    const a = await runLoop({ desk, userText: "hi", model, now: clock.now });
    const b = await runLoop({ desk, userText: "hi", model, now: clock.now });
    expect(a.steps.map((s) => [s.kind, s.at, s.ms])).toEqual([
      ["gate", 1000, 5],
      ["stop", 1005, 0]
    ]);
    expect(a.totalMs).toBe(5);
    expect(b.steps[0]!.at).toBe(1005);
    expect(b.totalMs).toBe(5);
    expect(a.runId).not.toBe(b.runId);
  });
});
