import { describe, expect, it } from "vitest";
import { memorySession, runLoop } from "../src/index.js";
import type { Desk } from "../src/types.js";

const desk: Desk = { startId: "w", workers: [{ id: "w", name: "W", instructions: "work" }] };

describe("an empty final answer is a failure", () => {
  for (const blank of ["", "   ", "\n\t "]) {
    it("text " + JSON.stringify(blank) + " gives ok:false with a clear reason", async () => {
      const session = memorySession();
      const r = await runLoop({
        desk, userText: "hi", session,
        model: { complete: () => ({ text: blank, toolCalls: [] }) }
      });
      expect(r.ok).toBe(false);
      expect(r.stoppedBy).toBe("error");
      expect(r.text).toBe("The model gave an empty answer.");
      expect(r.steps[r.steps.length - 1]).toMatchObject({ kind: "stop", detail: "empty answer" });
      // a failed run is not remembered
      expect(session.messages).toEqual([]);
    });
  }

  it("a normal answer is still ok:true", async () => {
    const r = await runLoop({ desk, userText: "hi", model: { complete: () => ({ text: "hello", toolCalls: [] }) } });
    expect(r.ok).toBe(true);
  });
});
