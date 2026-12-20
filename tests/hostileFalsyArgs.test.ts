import { describe, expect, it } from "vitest";
import { runLoop } from "../src/index.js";
import type { Desk, ModelClient, ToolSpec } from "../src/types.js";

// Hostile case 3: falsy-but-present required values (0, false, "") run; extra unknown fields run too.
function setup(args: Record<string, unknown>, onRun: () => void): { desk: Desk; model: ModelClient } {
  const tool: ToolSpec = {
    name: "pick", description: "d",
    parameters: {
      type: "object",
      properties: { n: { type: "number" }, b: { type: "boolean" }, s: { type: "string" } },
      required: ["n", "b", "s"]
    },
    run: (a) => { onRun(); return [a.n, a.b, a.s].join("|"); }
  };
  let turn = 0;
  return {
    desk: { startId: "w", workers: [{ id: "w", name: "W", instructions: "w", tools: [tool] }] },
    model: { complete: () => (turn++ === 0
      ? { text: "", toolCalls: [{ id: "t", name: "pick", args }] }
      : { text: "done", toolCalls: [] }) }
  };
}

describe("hostile 3: falsy required values and extra fields", () => {
  it("0, false and empty string are present values: the tool runs", async () => {
    let ran = 0;
    const { desk, model } = setup({ n: 0, b: false, s: "" }, () => ran++);
    const r = await runLoop({ desk, userText: "hi", model });
    expect(ran).toBe(1);
    expect(r.steps.some((s) => s.kind === "tool" && s.detail === "pick -> 0|false|")).toBe(true);
    expect(r.ok).toBe(true);
  });

  it("an extra unknown field does not block the tool", async () => {
    let ran = 0;
    const { desk, model } = setup({ n: 1, b: true, s: "x", surprise: { deep: [1, 2] } }, () => ran++);
    const r = await runLoop({ desk, userText: "hi", model });
    expect(ran).toBe(1);
    expect(r.steps.some((s) => s.kind === "tool" && s.detail === "pick -> 1|true|x")).toBe(true);
    expect(r.ok).toBe(true);
  });
});
