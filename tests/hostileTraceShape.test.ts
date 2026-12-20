import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadTrace, saveTrace } from "../src/index.js";
import type { RunResult } from "../src/types.js";

// Hostile case 1: valid JSON, wrong shape: clear broken-file error, never a returned non-result.
const dirs: string[] = [];
afterEach(() => { while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true }); });

describe("hostile 1: wrong-shape trace JSON", () => {
  it.each(["null", "[]", "{\"a\":1}"])("content %s gives the broken-file error", (junk) => {
    const dir = mkdtempSync(join(tmpdir(), "ghost-h1-"));
    dirs.push(dir);
    const result: RunResult = {
      ok: true, text: "x", workerId: "w", steps: [], stoppedBy: "answer", runId: "id1", totalMs: 0
    };
    const file = saveTrace(dir, result);
    writeFileSync(file, junk);
    expect(() => loadTrace(dir, "id1")).toThrow("Trace file is missing or broken: " + file);
  });
});
