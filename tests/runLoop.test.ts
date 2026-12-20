import { describe, expect, it } from "vitest";
import { memorySession, runLoop } from "../src/index.js";
import type { ModelClient, ModelTurn } from "../src/types.js";
import { sampleDesk } from "../examples/desk.js";

function scripted(turns: ModelTurn[]): ModelClient {
  const left = turns.slice();
  return {
    complete() {
      const next = left.shift();
      if (!next) throw new Error("No scripted turn left.");
      return next;
    }
  };
}

describe("runLoop", () => {
  it("routes, runs a tool, then answers", async () => {
    const session = memorySession();
    const result = await runLoop({
      desk: sampleDesk,
      userText: "write code",
      session,
      model: scripted([
        { text: "", toolCalls: [{ id: "1", name: "route_to_coder", args: {} }] },
        { text: "", toolCalls: [{ id: "2", name: "echo", args: { text: "hi" } }] },
        { text: "done echo:hi", toolCalls: [] }
      ])
    });

    expect(result.ok).toBe(true);
    expect(result.workerId).toBe("coder");
    expect(result.stoppedBy).toBe("answer");
    expect(result.steps.map((step) => step.kind)).toEqual([
      "gate",
      "model",
      "route",
      "model",
      "tool",
      "model",
      "gate",
      "stop"
    ]);
    expect(session.messages.map((message) => message.role)).toEqual(["user", "assistant"]);
  });

  it("sends earlier turns to the model", async () => {
    const session = memorySession([
      { role: "user", content: "my name is Ada" },
      { role: "assistant", content: "hi Ada" }
    ]);
    let seen = "";
    await runLoop({
      desk: {
        startId: "coder",
        workers: [{ id: "coder", name: "Coder", instructions: "Answer in one line." }]
      },
      userText: "who am I",
      session,
      model: {
        complete(input) {
          seen = input.messages.map((message) => message.role + ":" + message.content).join("|");
          return { text: "Ada", toolCalls: [] };
        }
      }
    });
    expect(seen).toContain("user:my name is Ada");
    expect(session.messages).toHaveLength(4);
  });

  it("blocks blank input before the model", async () => {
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
    expect(result.stoppedBy).toBe("gate");
    expect(result.steps[0]?.detail).toBe("not-blank:block");
    expect(called).toBe(false);
  });

  it("blocks a bad final answer", async () => {
    const result = await runLoop({
      desk: {
        startId: "coder",
        workers: sampleDesk.workers.filter((worker) => worker.id === "coder")
      },
      userText: "say it",
      model: scripted([{ text: "token SECRET", toolCalls: [] }])
    });
    expect(result.ok).toBe(false);
    expect(result.stoppedBy).toBe("gate");
  });

  it("stops at maxSteps", async () => {
    const result = await runLoop({
      desk: {
        startId: "coder",
        workers: sampleDesk.workers.filter((worker) => worker.id === "coder")
      },
      userText: "loop",
      maxSteps: 2,
      model: {
        complete: () => ({
          text: "",
          toolCalls: [{ id: "z", name: "echo", args: { text: "a" } }]
        })
      }
    });
    expect(result.stoppedBy).toBe("maxSteps");
  });
});
