import { describe, expect, it } from "vitest";
import { runLoop } from "../src/index.js";
import type { Desk, ModelClient, ToolSpec } from "../src/types.js";

// Hostile case 4: async rejection AFTER the timeout fired: no unhandled rejection, run finishes.
describe("hostile 4: async throw after timeout", () => {
  it("model gets the timeout text, run finishes, late rejection is handled", async () => {
    const tool: ToolSpec = {
      name: "late", description: "d", parameters: { type: "object", properties: {} }, timeoutMs: 30,
      run: async () => {
        await new Promise((res) => setTimeout(res, 60));
        throw new Error("async boom after timeout");
      }
    };
    const desk: Desk = { startId: "w", workers: [{ id: "w", name: "W", instructions: "w", tools: [tool] }] };
    let turn = 0;
    const seen: string[] = [];
    const model: ModelClient = {
      complete: (inp) => {
        for (const m of inp.messages) if (m.role === "tool") seen.push(m.content);
        return turn++ === 0
          ? { text: "", toolCalls: [{ id: "t", name: "late", args: {} }] }
          : { text: "still alive", toolCalls: [] };
      }
    };
    const r = await runLoop({ desk, userText: "hi", model });
    expect(r.ok).toBe(true);
    expect(r.text).toBe("still alive");
    expect(seen).toContain("Tool late timed out after 30 ms.");
    expect(r.steps[r.steps.length - 1]).toMatchObject({ kind: "stop", detail: "answer" });
    await new Promise((res) => setTimeout(res, 100)); // an unhandled rejection would fail the test run here
  });
});
