import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileSession, memorySession, runLoop } from "../src/index.js";
import type { ChatMessage, Desk, ModelInput } from "../src/types.js";

const dirs: string[] = [];
afterEach(() => { while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true }); });
function tmpFile(): string {
  const d = mkdtempSync(join(tmpdir(), "ghost-cap-"));
  dirs.push(d);
  return join(d, "chat.json");
}

const desk: Desk = { startId: "w", workers: [{ id: "w", name: "W", instructions: "work" }] };

function turns(n: number): ChatMessage[] {
  const out: ChatMessage[] = [];
  for (let i = 0; i < n; i++) {
    out.push({ role: "user", content: "q" + i }, { role: "assistant", content: "a" + i });
  }
  return out;
}

function recorder() {
  const seen: ModelInput[] = [];
  return { seen, model: { complete: (input: ModelInput) => { seen.push(input); return { text: "ok", toolCalls: [] }; } } };
}

describe("session cap", () => {
  it("default: only the last 20 past turns are sent", async () => {
    const rec = recorder();
    await runLoop({ desk, userText: "now", session: memorySession(turns(30)), model: rec.model });
    const sent = rec.seen[0]!.messages;
    // 1 system + 20 turns (40 messages) + the new user message
    expect(sent).toHaveLength(42);
    expect(sent[1]).toEqual({ role: "user", content: "q10" });
  });

  it("maxTurns is configurable, and the session itself is trimmed", async () => {
    const rec = recorder();
    const session = memorySession(turns(10));
    await runLoop({ desk, userText: "now", session, maxTurns: 3, model: rec.model });
    expect(rec.seen[0]!.messages[1]).toEqual({ role: "user", content: "q7" });
    expect(rec.seen[0]!.messages).toHaveLength(1 + 6 + 1);
    // 3 kept turns + the one this run added
    expect(session.messages).toHaveLength(8);
    expect(session.messages[0]).toEqual({ role: "user", content: "q7" });
  });

  it("maxTurns 0 sends no past turns", async () => {
    const rec = recorder();
    await runLoop({ desk, userText: "now", session: memorySession(turns(4)), maxTurns: 0, model: rec.model });
    expect(rec.seen[0]!.messages).toHaveLength(2);
  });

  it("a bad maxTurns (negative, NaN) falls back to the default of 20", async () => {
    for (const bad of [-1, Number.NaN]) {
      const rec = recorder();
      await runLoop({ desk, userText: "now", session: memorySession(turns(30)), maxTurns: bad, model: rec.model });
      expect(rec.seen[0]!.messages).toHaveLength(42);
    }
  });

  it("fileSession: a run drops old turns from the file too", async () => {
    const path = tmpFile();
    const seed = fileSession(path);
    for (const m of turns(10)) seed.add(m);
    const rec = recorder();
    await runLoop({ desk, userText: "now", session: fileSession(path), maxTurns: 2, model: rec.model });
    const back = fileSession(path).messages;
    expect(back[0]).toEqual({ role: "user", content: "q8" });
    expect(back).toHaveLength(2 * 2 + 2);
    expect(back[back.length - 1]).toEqual({ role: "assistant", content: "ok" });
  });

  it("fileSession appends: the old bytes of the file stay as they were", () => {
    const path = tmpFile();
    const s = fileSession(path);
    s.add({ role: "user", content: "one" });
    s.add({ role: "assistant", content: "two" });
    const before = readFileSync(path, "utf8");
    s.add({ role: "user", content: "three" });
    const after = readFileSync(path, "utf8");
    expect(after.length).toBeGreaterThan(before.length);
    expect(after.startsWith(before)).toBe(true);
    expect(fileSession(path).messages.map((m) => m.content)).toEqual(["one", "two", "three"]);
  });

  it("an old-format file (one JSON array) still loads and keeps growing correctly", () => {
    const path = tmpFile();
    const s = fileSession(path);
    s.add({ role: "user", content: "a" });
    // simulate a legacy file written by the old version
    writeLegacy(path, [{ role: "user", content: "legacy" }]);
    const legacy = fileSession(path);
    expect(legacy.messages).toEqual([{ role: "user", content: "legacy" }]);
    legacy.add({ role: "assistant", content: "next" });
    expect(fileSession(path).messages.map((m) => m.content)).toEqual(["legacy", "next"]);
  });
});

import { writeFileSync } from "node:fs";
function writeLegacy(path: string, messages: ChatMessage[]): void {
  writeFileSync(path, JSON.stringify(messages, null, 2));
}
