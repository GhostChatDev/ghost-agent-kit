import { describe, expect, it } from "vitest";
import { runLoop } from "../src/index.js";
import { sampleDesk } from "../examples/desk.js";

describe("trace ends with a stop line", () => {
  it("when an input gate blocks the run", async () => {
    let called = false;
    const result = await runLoop({
      desk: sampleDesk,
      userText: "   ",
      model: {
        complete() {
          called = true;
          return { text: "nope", toolCalls: [] };
        }
      }
    });
    expect(called).toBe(false);
    expect(result.stoppedBy).toBe("gate");
    expect(result.steps.map((step) => step.kind + ":" + step.detail)).toEqual([
      "gate:not-blank:block",
      "stop:gate"
    ]);
  });

  it("when an input gate blocks the worker we routed to", async () => {
    const result = await runLoop({
      desk: {
        startId: "a",
        workers: [
          { id: "a", name: "A", instructions: "route", canRouteTo: ["b"] },
          {
            id: "b",
            name: "B",
            instructions: "answer",
            inputGates: [{ name: "no", check: () => ({ allowed: false, reason: "No." }) }]
          }
        ]
      },
      userText: "hi",
      model: {
        complete: () => ({ text: "", toolCalls: [{ id: "1", name: "route_to_b", args: {} }] })
      }
    });
    expect(result.stoppedBy).toBe("gate");
    expect(result.workerId).toBe("b");
    expect(result.steps[result.steps.length - 1]).toMatchObject({
      kind: "stop",
      workerId: "b",
      detail: "gate"
    });
    expect(typeof result.steps[result.steps.length - 1]!.at).toBe("number");
    expect(result.steps[result.steps.length - 1]!.ms).toBe(0);
  });
});
