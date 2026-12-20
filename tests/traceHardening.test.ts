import { afterEach, describe, expect, it } from "vitest";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadTrace, saveTrace } from "../src/index.js";
import type { RunResult } from "../src/types.js";

// Regressions from the hostile round: dot-prefixed runIds refused; steps entries validated.
const dirs: string[] = [];
afterEach(() => { while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true }); });
const base: RunResult = {
  ok: true, text: "x", workerId: "w", steps: [], stoppedBy: "answer", runId: "ok1", totalMs: 0
};

describe("dot-prefixed runIds are refused, nothing written", () => {
  it.each(["..", "..json", ".hidden"])("runId %s throws", (runId) => {
    const dir = mkdtempSync(join(tmpdir(), "ghost-hard-"));
    dirs.push(dir);
    expect(() => saveTrace(dir, { ...base, runId })).toThrow("Refused path outside the folder");
    expect(() => loadTrace(dir, runId)).toThrow("Refused path outside the folder");
    expect(existsSync(join(dir, "..json"))).toBe(false);
    expect(existsSync(join(dir, ".hidden.json"))).toBe(false);
  });
});

describe("loadTrace validates every step entry", () => {
  it.each([
    ["null entry", [null]],
    ["number entry", [42]],
    ["string entry", ["s"]],
    ["array entry", [[]]],
    ["missing ms", [{ kind: "stop", workerId: "w", detail: "answer", at: 0 }]],
    ["bad kind", [{ kind: "hack", workerId: "w", detail: "x", at: 0, ms: 0 }]]
  ])("%s gives the broken-file error", (_name, steps) => {
    const dir = mkdtempSync(join(tmpdir(), "ghost-hard-"));
    dirs.push(dir);
    const file = saveTrace(dir, base);
    writeFileSync(file, JSON.stringify({ ...base, steps }));
    expect(() => loadTrace(dir, "ok1")).toThrow("Trace file is missing or broken: " + file);
  });

  it("a good trace with real steps still reads back deep-equal", () => {
    const dir = mkdtempSync(join(tmpdir(), "ghost-hard-"));
    dirs.push(dir);
    const full: RunResult = {
      ...base,
      steps: [{ kind: "model", workerId: "w", detail: "hi", at: 0, ms: 5 },
        { kind: "stop", workerId: "w", detail: "answer", at: 5, ms: 0 }]
    };
    saveTrace(dir, full);
    expect(loadTrace(dir, "ok1")).toEqual(full);
  });
});
