import type { RunResult, StopReason, TraceStep } from "./types.js";

// A UUID-shaped id without any package or Node type declarations.
function newRunId(): string {
  const hex = (n: number) =>
    Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return hex(8) + "-" + hex(4) + "-4" + hex(3) + "-a" + hex(3) + "-" + hex(12);
}

export type Clock = () => number;

export type Trace = {
  steps: TraceStep[];
  begin: () => number;
  mark: (kind: TraceStep["kind"], workerId: string, detail: string, startedAt?: number) => void;
  result: (fields: { ok: boolean; text: string; workerId: string; stoppedBy: StopReason }) => RunResult;
};

// Records each step with a start time (at) and a duration (ms).
// A clock can be injected so tests are deterministic; the default is Date.now.
export function makeTrace(now: Clock): Trace {
  const steps: TraceStep[] = [];
  const t0 = now();
  const runId = newRunId();
  return {
    steps,
    begin: () => now(),
    mark(kind, workerId, detail, startedAt) {
      const end = now();
      const at = startedAt ?? end;
      steps.push({ kind, workerId, detail, at, ms: end - at });
    },
    result(fields) {
      return { ...fields, steps, runId, totalMs: now() - t0 };
    }
  };
}
