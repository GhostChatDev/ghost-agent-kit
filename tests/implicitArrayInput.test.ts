import { expect, it } from "vitest";
import { runLoop } from "../src/index.js";
import { checkToolInput } from "../src/tools.js";
import type { ToolSpec } from "../src/types.js";

it("validates items without an explicit array type and never runs an invalid call", async () => {
  let ran = 0;
  const tool: ToolSpec = {
    name: "collect",
    description: "Collect labels.",
    parameters: {
      type: "object",
      properties: { labels: { items: { type: "string" } } }
    },
    run: () => { ran++; return "collected"; }
  };
  let calls = 0;
  let errorFromTool = "";
  const result = await runLoop({
    desk: { startId: "w", workers: [{ id: "w", name: "W", instructions: "work", tools: [tool] }] },
    userText: "collect labels",
    model: {
      complete(input) {
        if (++calls === 1) {
          return { text: "", toolCalls: [{ id: "1", name: "collect", args: { labels: ["valid", 7] } }] };
        }
        errorFromTool = input.messages.find((message) => message.role === "tool")?.content ?? "";
        return { text: "done", toolCalls: [] };
      }
    }
  });
  expect(ran).toBe(0);
  expect(errorFromTool).toBe("Invalid input for collect: field labels[1] must be a string.");
  expect(result.ok).toBe(true);
  expect(checkToolInput(tool, { labels: ["valid", "also valid"] })).toBeNull();
  // JSON Schema's items keyword does not require a non-array value to be an array.
  expect(checkToolInput(tool, { labels: "not an array" })).toBeNull();

  const nested: ToolSpec = {
    ...tool,
    parameters: { properties: { rows: { items: { items: { type: "integer" } } } } }
  };
  expect(checkToolInput(nested, { rows: [[1, 2], [3, "bad"]] })).toBe(
    "Invalid input for collect: field rows[1][1] must be an integer."
  );
});
