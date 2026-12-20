import { describe, expect, it } from "vitest";
import { runLoop } from "../src/index.js";
import type { Desk, ModelClient } from "../src/types.js";

function routeTo(id: string): ModelClient {
  return {
    complete: () => ({ text: "", toolCalls: [{ id: "r1", name: "route_to_" + id, args: {} }] })
  };
}

const answer: ModelClient = { complete: () => ({ text: "done", toolCalls: [] }) };

describe("route safety and desk check", () => {
  it("refuses a route outside canRouteTo and logs it", async () => {
    const desk: Desk = {
      startId: "a",
      workers: [
        { id: "a", name: "A", instructions: "work", canRouteTo: ["b"] },
        { id: "b", name: "B", instructions: "work" },
        { id: "c", name: "C", instructions: "work" }
      ]
    };
    const result = await runLoop({ desk, userText: "hi", model: routeTo("c") });
    expect(result.ok).toBe(false);
    expect(result.stoppedBy).toBe("error");
    expect(result.workerId).toBe("a");
    expect(result.steps.some((s) => s.detail.includes("route") && s.detail.includes("c"))).toBe(true);
    expect(result.steps[result.steps.length - 1]?.kind).toBe("stop");
  });

  it("fails clearly on an unknown startId", async () => {
    let called = false;
    const result = await runLoop({
      desk: { startId: "ghost", workers: [{ id: "a", name: "A", instructions: "work" }] },
      userText: "hi",
      model: { complete: () => { called = true; return { text: "x", toolCalls: [] }; } }
    });
    expect(called).toBe(false);
    expect(result.ok).toBe(false);
    expect(result.stoppedBy).toBe("error");
    expect(result.text).toContain("ghost");
  });

  it("fails clearly on a duplicate worker id", async () => {
    let called = false;
    const result = await runLoop({
      desk: {
        startId: "a",
        workers: [
          { id: "a", name: "A1", instructions: "work" },
          { id: "a", name: "A2", instructions: "work" }
        ]
      },
      userText: "hi",
      model: { complete: () => { called = true; return { text: "x", toolCalls: [] }; } }
    });
    expect(called).toBe(false);
    expect(result.ok).toBe(false);
    expect(result.stoppedBy).toBe("error");
    expect(result.text.toLowerCase()).toContain("duplicate");
  });

  it("fails clearly when canRouteTo names a missing worker", async () => {
    let called = false;
    const result = await runLoop({
      desk: {
        startId: "a",
        workers: [{ id: "a", name: "A", instructions: "work", canRouteTo: ["nobody"] }]
      },
      userText: "hi",
      model: { complete: () => { called = true; return { text: "x", toolCalls: [] }; } }
    });
    expect(called).toBe(false);
    expect(result.ok).toBe(false);
    expect(result.stoppedBy).toBe("error");
    expect(result.text).toContain("nobody");
  });

  it("still allows a route inside canRouteTo", async () => {
    const desk: Desk = {
      startId: "a",
      workers: [
        { id: "a", name: "A", instructions: "work", canRouteTo: ["b"] },
        { id: "b", name: "B", instructions: "work" }
      ]
    };
    let n = 0;
    const result = await runLoop({
      desk, userText: "hi",
      model: { complete: () => (n++ === 0 ? routeTo("b").complete({ workerId: "a", messages: [], tools: [] }) as any : { text: "done", toolCalls: [] }) }
    });
    expect(result.ok).toBe(true);
    expect(result.workerId).toBe("b");
    expect(result.steps.some((s) => s.kind === "route" && s.detail === "b")).toBe(true);
  });
});
