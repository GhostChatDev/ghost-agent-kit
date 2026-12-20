import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileSession } from "../src/index.js";

// Hostile case 2: tool message with non-string content is broken; assistant toolCalls survive reload.
const dirs: string[] = [];
afterEach(() => { while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true }); });
function tmpFile(): string {
  const d = mkdtempSync(join(tmpdir(), "ghost-h2-"));
  dirs.push(d);
  return join(d, "chat.json");
}

describe("hostile 2: session entry shapes", () => {
  it("tool message with non-string content: Session file is broken", () => {
    const p = tmpFile();
    writeFileSync(p, JSON.stringify([{ role: "tool", content: 42, toolCallId: "t", name: "echo" }]));
    expect(() => fileSession(p)).toThrow("Session file is broken");
  });

  it("assistant message with toolCalls reloads equal, not rejected or stripped", () => {
    const p = tmpFile();
    const msgs = [
      { role: "user", content: "hi" },
      { role: "assistant", content: "", toolCalls: [{ id: "c1", name: "echo", args: { text: "x" } }] },
      { role: "tool", content: "echo:x", toolCallId: "c1", name: "echo" },
      { role: "assistant", content: "done" }
    ];
    writeFileSync(p, JSON.stringify(msgs));
    expect(fileSession(p).messages).toEqual(msgs);
  });

  it("plain user/assistant messages reload equal", () => {
    const p = tmpFile();
    const s = fileSession(p);
    s.add({ role: "user", content: "one" });
    s.add({ role: "assistant", content: "two" });
    expect(fileSession(p).messages).toEqual([
      { role: "user", content: "one" },
      { role: "assistant", content: "two" }
    ]);
  });
});
