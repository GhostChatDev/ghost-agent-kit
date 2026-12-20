import { describe, expect, it } from "vitest";

type Step = { kind: string; workerId: string; detail: string; at: number; ms: number };
type Run = {
  ok: boolean; text: string; workerId: string; stoppedBy: string;
  runId: string; totalMs: number; steps: Step[];
};
type Try = { buildRun: (job: unknown) => Run | null };

// docs/try.js is a plain browser script: it sets window.GhostTry (globalThis here).
// @ts-expect-error the browser script has no type declarations
await import("../docs/try.js");
const tryRun = (globalThis as unknown as { GhostTry: Try }).GhostTry;

const KINDS = ["model", "tool", "route", "gate", "stop"];

describe("try a run", () => {
  it("builds a trace the trace viewer can read", () => {
    const run = tryRun.buildRun("refund");
    expect(run).not.toBeNull();
    if (!run) return;
    expect(run.runId).toBe("run-try-refund");
    expect(run.ok).toBe(true);
    expect(run.stoppedBy).toBe("answer");
    expect(run.text).toContain("$19.00");
    expect(run.steps.map((s) => s.kind)).toEqual(["model", "route", "model", "tool", "model", "gate", "tool", "stop"]);
    for (const s of run.steps) {
      expect(KINDS).toContain(s.kind);
      expect(typeof s.workerId).toBe("string");
      expect(typeof s.detail).toBe("string");
      expect(Number.isFinite(s.at)).toBe(true);
      expect(Number.isFinite(s.ms)).toBe(true);
    }
  });

  it("times add up from 0 to totalMs", () => {
    const run = tryRun.buildRun("refund");
    if (!run) throw new Error("no run");
    let at = 0;
    for (const s of run.steps) {
      expect(s.at).toBe(at);
      at += s.ms;
    }
    expect(run.totalMs).toBe(at);
  });

  it("the two blocked jobs stop at a gate with no final answer step", () => {
    for (const job of ["bigrefund", "secret"]) {
      const run = tryRun.buildRun(job);
      if (!run) throw new Error("no run for " + job);
      expect(run.ok).toBe(false);
      expect(run.stoppedBy).toBe("gate");
      expect(run.steps[run.steps.length - 1].kind).toBe("stop");
      // The answer that leaves the desk must not hold the thing the gate blocked.
      expect(run.text).not.toMatch(/\d{16}/);
      expect(run.text).not.toContain("$480.00 back");
    }
    expect(tryRun.buildRun("bigrefund")?.text).toContain("$480.00 is over the $100 limit");
    expect(tryRun.buildRun("secret")?.steps.some((s) => s.detail.includes("4242"))).toBe(true);
  });

  it("gives null for an unknown job", () => {
    expect(tryRun.buildRun("nope")).toBeNull();
    expect(tryRun.buildRun(undefined)).toBeNull();
  });
});
