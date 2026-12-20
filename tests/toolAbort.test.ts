import { describe, expect, it } from "vitest";
import { runLoop } from "../src/index.js";
import type { Desk, ModelInput, ToolSpec } from "../src/types.js";

function deskWith(tool: ToolSpec): Desk {
  return { startId: "w", workers: [{ id: "w", name: "W", instructions: "work", tools: [tool] }] };
}

describe("tool timeout also cancels the tool", () => {
  it("a slow tool gets an AbortSignal and has stopped by the time the model is told", async () => {
    let signal: AbortSignal | undefined;
    let stopped = false;
    let stoppedWhenModelSecondCalled: boolean | undefined;
    const slow: ToolSpec = {
      name: "slow",
      description: "slow",
      parameters: { type: "object", properties: {} },
      timeoutMs: 40,
      run: (_args, ctx) =>
        new Promise<string>((resolve) => {
          signal = ctx.signal;
          const timer = setTimeout(() => resolve("late"), 3000);
          ctx.signal.addEventListener("abort", () => {
            stopped = true;
            clearTimeout(timer);
            resolve("cancelled");
          });
        })
    };
    const inputs: ModelInput[] = [];
    const r = await runLoop({
      desk: deskWith(slow),
      userText: "go",
      model: {
        complete: (input) => {
          inputs.push(input);
          if (inputs.length === 1) return { text: "", toolCalls: [{ id: "1", name: "slow", args: {} }] };
          stoppedWhenModelSecondCalled = stopped;
          return { text: "done", toolCalls: [] };
        }
      }
    });
    expect(r.ok).toBe(true);
    const toolMsg = inputs[1]!.messages.find((m) => m.role === "tool");
    expect(toolMsg?.content).toBe("Tool slow timed out after 40 ms.");
    expect(signal?.aborted).toBe(true);
    expect(stoppedWhenModelSecondCalled).toBe(true);
  });

  it("a fast tool is not aborted while it runs", async () => {
    let abortedDuringRun: boolean | undefined;
    const fast: ToolSpec = {
      name: "fast",
      description: "fast",
      parameters: { type: "object", properties: {} },
      run: (_args, ctx) => {
        abortedDuringRun = ctx.signal.aborted;
        return "fine";
      }
    };
    let n = 0;
    const r = await runLoop({
      desk: deskWith(fast),
      userText: "go",
      model: {
        complete: () =>
          ++n === 1
            ? { text: "", toolCalls: [{ id: "1", name: "fast", args: {} }] }
            : { text: "done", toolCalls: [] }
      }
    });
    expect(r.ok).toBe(true);
    expect(abortedDuringRun).toBe(false);
  });
});
