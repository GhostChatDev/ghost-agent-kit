import { describe, expect, it } from "vitest";
import { runLoop } from "../src/index.js";
import { checkToolInput } from "../src/tools.js";
import type { ToolSpec } from "../src/types.js";

const save: ToolSpec = {
  name: "save",
  description: "Save an order.",
  parameters: {
    type: "object",
    properties: {
      name: { type: "string" },
      address: {
        type: "object",
        properties: { city: { type: "string" }, zip: { type: "string" } },
        required: ["city"]
      },
      tags: { type: "array", items: { type: "string" } },
      lines: {
        type: "array",
        items: {
          type: "object",
          properties: { sku: { type: "string" }, qty: { type: "integer" } },
          required: ["sku"]
        }
      }
    },
    required: ["name"]
  },
  run: () => "saved"
};

const bad = (args: Record<string, unknown>) => checkToolInput(save, args);

describe("checkToolInput looks inside objects and arrays", () => {
  it("a good nested input passes", () => {
    expect(bad({
      name: "n",
      address: { city: "Lyon", zip: "69001" },
      tags: ["a", "b"],
      lines: [{ sku: "x", qty: 2 }, { sku: "y" }]
    })).toBeNull();
  });

  it("a missing required field inside a nested object", () => {
    expect(bad({ name: "n", address: { zip: "1" } })).toBe(
      "Invalid input for save: missing required field address.city."
    );
  });

  it("a wrong type inside a nested object", () => {
    expect(bad({ name: "n", address: { city: "Lyon", zip: 69001 } })).toBe(
      "Invalid input for save: field address.zip must be a string."
    );
  });

  it("a wrong array item type", () => {
    expect(bad({ name: "n", tags: ["a", 7] })).toBe("Invalid input for save: field tags[1] must be a string.");
  });

  it("a wrong type inside an object that is an array item", () => {
    expect(bad({ name: "n", lines: [{ sku: "x", qty: 1.5 }] })).toBe(
      "Invalid input for save: field lines[0].qty must be an integer."
    );
  });

  it("a missing required field inside an array item", () => {
    expect(bad({ name: "n", lines: [{ sku: "x" }, { qty: 1 }] })).toBe(
      "Invalid input for save: missing required field lines[1].sku."
    );
  });

  it("null inside an array item is refused, a null optional nested field is skipped", () => {
    expect(bad({ name: "n", tags: ["a", null] })).toBe("Invalid input for save: field tags[1] must be a string.");
    expect(bad({ name: "n", address: { city: "Lyon", zip: null } })).toBeNull();
  });

  it("a nested object where an array is needed (and the reverse) is refused", () => {
    expect(bad({ name: "n", tags: { 0: "a" } })).toBe("Invalid input for save: field tags must be an array.");
    expect(bad({ name: "n", address: ["Lyon"] })).toBe("Invalid input for save: field address must be an object.");
  });

  it("the loop does not run the tool and tells the model", async () => {
    let ran = 0;
    const tool: ToolSpec = { ...save, run: () => { ran++; return "saved"; } };
    const inputs: string[] = [];
    let n = 0;
    const r = await runLoop({
      desk: { startId: "w", workers: [{ id: "w", name: "W", instructions: "x", tools: [tool] }] },
      userText: "go",
      model: {
        complete: (input) => {
          n++;
          const t = input.messages.find((m) => m.role === "tool");
          if (t) inputs.push(t.content);
          return n === 1
            ? { text: "", toolCalls: [{ id: "1", name: "save", args: { name: "n", tags: ["a", 1] } }] }
            : { text: "done", toolCalls: [] };
        }
      }
    });
    expect(r.ok).toBe(true);
    expect(ran).toBe(0);
    expect(inputs[0]).toBe("Invalid input for save: field tags[1] must be a string.");
  });
});
