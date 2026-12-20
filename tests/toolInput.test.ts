import { describe, expect, it } from "vitest";
import { runLoop } from "../src/index.js";
import type { ChatMessage, ModelInput, ToolSpec } from "../src/types.js";

// Fake model: first turn calls the tool with `args`, second turn answers.
// It keeps every input it was given so tests can see what went back to it.
function callOnce(args: Record<string, unknown>) {
  const inputs: ModelInput[] = [];
  return {
    inputs,
    model: {
      complete: (input: ModelInput) => {
        inputs.push(input);
        return inputs.length === 1
          ? { text: "", toolCalls: [{ id: "t1", name: "echo", args }] }
          : { text: "done", toolCalls: [] };
      }
    }
  };
}

function toolMessage(input: ModelInput): string {
  const msg = input.messages.find((m: ChatMessage) => m.role === "tool");
  return msg ? msg.content : "";
}

function deskWith(tool: ToolSpec) {
  return { startId: "w", workers: [{ id: "w", name: "W", instructions: "work", tools: [tool] }] };
}

function echoTool(onRun: () => void, extra: Partial<ToolSpec> = {}): ToolSpec {
  return {
    name: "echo",
    description: "Repeat text.",
    parameters: {
      type: "object",
      properties: { text: { type: "string" } },
      required: ["text"]
    },
    run: (args) => {
      onRun();
      return "echo:" + String(args.text);
    },
    ...extra
  };
}

describe("tool input check and timeout", () => {
  it("a missing required field: the tool is NOT run and the error goes back to the model", async () => {
    let ran = 0;
    const fake = callOnce({});
    const r = await runLoop({ desk: deskWith(echoTool(() => ran++)), userText: "hi", model: fake.model });
    expect(ran).toBe(0);
    expect(r.ok).toBe(true);
    expect(toolMessage(fake.inputs[1]!)).toBe("Invalid input for echo: missing required field text.");
  });

  it("a wrong type is caught the same way", async () => {
    let ran = 0;
    const fake = callOnce({ text: 42 });
    const r = await runLoop({ desk: deskWith(echoTool(() => ran++)), userText: "hi", model: fake.model });
    expect(ran).toBe(0);
    expect(r.ok).toBe(true);
    expect(toolMessage(fake.inputs[1]!)).toBe("Invalid input for echo: field text must be a string.");
  });

  it("a slow tool is stopped at its timeout and the model is told", async () => {
    const slow = echoTool(() => {}, {
      timeoutMs: 50,
      run: () => new Promise<string>((resolve) => setTimeout(() => resolve("late"), 2000))
    });
    const fake = callOnce({ text: "x" });
    const started = Date.now();
    const r = await runLoop({ desk: deskWith(slow), userText: "hi", model: fake.model });
    expect(Date.now() - started).toBeLessThan(1000);
    expect(r.ok).toBe(true);
    expect(toolMessage(fake.inputs[1]!)).toBe("Tool echo timed out after 50 ms.");
  });

  it("a throwing tool returns its error message as the tool output", async () => {
    const boom = echoTool(() => {}, {
      run: () => {
        throw new Error("disk is full");
      }
    });
    const fake = callOnce({ text: "x" });
    const r = await runLoop({ desk: deskWith(boom), userText: "hi", model: fake.model });
    expect(r.ok).toBe(true);
    expect(toolMessage(fake.inputs[1]!)).toBe("disk is full");
  });

  it("null for an OPTIONAL typed field is treated as absent and the tool runs", async () => {
    let ran = 0;
    const tool: ToolSpec = {
      name: "echo",
      description: "Repeat text.",
      parameters: {
        type: "object",
        properties: { text: { type: "string" }, limit: { type: "integer" } },
        required: ["text"]
      },
      run: (args) => { ran++; return "echo:" + String(args.text); }
    };
    const fake = callOnce({ text: "x", limit: null });
    const r = await runLoop({ desk: deskWith(tool), userText: "hi", model: fake.model });
    expect(ran).toBe(1);
    expect(r.ok).toBe(true);
    expect(r.steps.some((s) => s.kind === "tool" && s.detail === "echo -> echo:x")).toBe(true);
  });

  it("null for a REQUIRED typed field is still refused as missing", async () => {
    let ran = 0;
    const fake = callOnce({ text: null });
    const r = await runLoop({ desk: deskWith(echoTool(() => ran++)), userText: "hi", model: fake.model });
    expect(ran).toBe(0);
    expect(toolMessage(fake.inputs[1]!)).toBe("Invalid input for echo: missing required field text.");
  });

  it("a good call still runs and the trace shows its output", async () => {
    let ran = 0;
    const fake = callOnce({ text: "hello" });
    const r = await runLoop({ desk: deskWith(echoTool(() => ran++)), userText: "hi", model: fake.model });
    expect(ran).toBe(1);
    expect(r.steps.some((s) => s.kind === "tool" && s.detail === "echo -> echo:hello")).toBe(true);
  });
});
