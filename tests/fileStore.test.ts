import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileSession, loadTrace, memorySession, runLoop, saveTrace } from "../src/index.js";
import type { Desk, RunResult } from "../src/types.js";

const dirs: string[] = [];
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "ghost-kit-"));
  dirs.push(dir);
  return dir;
}
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

const desk: Desk = { startId: "w", workers: [{ id: "w", name: "W", instructions: "work" }] };
const answer = { complete: () => ({ text: "hello", toolCalls: [] }) };

describe("file store", () => {
  it("a session survives a reload from disk", async () => {
    const path = join(tempDir(), "chat.json");
    const session = fileSession(path);
    const r = await runLoop({ desk, userText: "hi there", model: answer, session });
    expect(r.ok).toBe(true);
    const reloaded = fileSession(path);
    expect(reloaded.messages).toEqual([
      { role: "user", content: "hi there" },
      { role: "assistant", content: "hello" }
    ]);
    expect(reloaded.messages).toEqual(session.messages);
  });

  it("a saved trace reads back deep-equal", async () => {
    const dir = tempDir();
    const result = await runLoop({ desk, userText: "hi", model: answer });
    saveTrace(dir, result);
    const back = loadTrace(dir, result.runId);
    expect(back).toEqual(result);
  });

  it("a broken file gives a clear error, not a crash", () => {
    const dir = tempDir();
    const chatPath = join(dir, "chat.json");
    writeFileSync(chatPath, "{not json!!");
    expect(() => fileSession(chatPath)).toThrow("Session file is broken: " + chatPath);
    const result: RunResult = {
      ok: true, text: "x", workerId: "w", steps: [], stoppedBy: "answer", runId: "abc123", totalMs: 0
    };
    const file = saveTrace(dir, result);
    writeFileSync(file, "garbage");
    expect(() => loadTrace(dir, "abc123")).toThrow("Trace file is missing or broken: " + file);
    expect(() => loadTrace(dir, "never-saved")).toThrow("Trace file is missing or broken");
  });

  it("a trace file with valid JSON but the wrong shape is refused as broken", () => {
    const dir = tempDir();
    const result: RunResult = {
      ok: true, text: "x", workerId: "w", steps: [], stoppedBy: "answer", runId: "shape-test", totalMs: 0
    };
    const file = saveTrace(dir, result);
    for (const junk of ["null", "[]", "42", "{\"ok\":true}", "\"just a string\""]) {
      writeFileSync(file, junk);
      expect(() => loadTrace(dir, "shape-test")).toThrow("Trace file is missing or broken: " + file);
    }
    writeFileSync(file, JSON.stringify(result));
    expect(loadTrace(dir, "shape-test")).toEqual(result);
  });

  it("files stay in the given folder: a path with .. is refused", () => {
    const dir = tempDir();
    const result: RunResult = {
      ok: true, text: "x", workerId: "w", steps: [], stoppedBy: "answer", runId: "../evil", totalMs: 0
    };
    expect(() => saveTrace(dir, result)).toThrow("Refused path outside the folder");
    expect(() => loadTrace(dir, "../evil")).toThrow("Refused path outside the folder");
    expect(() => loadTrace(dir, "a/../../evil")).toThrow("Refused path outside the folder");
    expect(() => saveTrace(dir, { ...result, runId: "" })).toThrow("Refused path outside the folder");
    expect(() => loadTrace(dir, "")).toThrow("Refused path outside the folder");
    expect(() => loadTrace(dir, "/etc/passwd")).toThrow("Refused path outside the folder");
    // a normal save still works after the refusals
    const good = { ...result, runId: "good-id" };
    saveTrace(dir, good);
    expect(loadTrace(dir, "good-id")).toEqual(good);
  });

  it("a session file with non-message entries is refused as broken", () => {
    const dir = tempDir();
    for (const junk of ["[1,2,3]", "[{}]", "[{\"role\":\"alien\",\"content\":\"x\"}]"]) {
      const p = join(dir, "junk.json");
      writeFileSync(p, junk);
      expect(() => fileSession(p)).toThrow("Session file is broken: " + p);
    }
  });

  it("an empty session path gives a clear error, not a raw file error", () => {
    expect(() => fileSession("")).toThrow("Session path is empty");
  });

  it("fileSession creates a missing parent folder before the first add", () => {
    const path = join(tempDir(), "data", "chat.json");
    const session = fileSession(path);
    session.add({ role: "user", content: "first" });
    expect(fileSession(path).messages).toEqual([{ role: "user", content: "first" }]);
  });

  it("fileSession refuses a file name that escapes its folder", () => {
    const path = join(tempDir(), "chat.json");
    expect(() => fileSession(path, "../../evil.json")).toThrow("Refused path outside the folder");
    const session = fileSession(path, "chat.json");
    session.add({ role: "user", content: "ok" });
    expect(fileSession(path, "chat.json").messages).toEqual([{ role: "user", content: "ok" }]);
  });

  it("a runId with a sub-folder gets a clear refusal, not a raw file error", () => {
    const dir = tempDir();
    const result: RunResult = {
      ok: true, text: "x", workerId: "w", steps: [], stoppedBy: "answer", runId: "team/run1", totalMs: 0
    };
    expect(() => saveTrace(dir, result)).toThrow("Refused path outside the folder");
    expect(() => loadTrace(dir, "team/run1")).toThrow("Refused path outside the folder");
  });

  it("fileSession and memorySession share the same shape", () => {
    const path = join(tempDir(), "s.json");
    const file = fileSession(path);
    const mem = memorySession();
    const msg = { role: "user" as const, content: "same" };
    file.add(msg);
    mem.add(msg);
    expect(file.messages).toEqual(mem.messages);
    expect(typeof file.add).toBe("function");
  });
});
