import type { JsonMap, ToolCall, ToolSpec } from "./types.js";

export const DEFAULT_TOOL_TIMEOUT_MS = 10_000;

function typeOk(type: unknown, value: unknown): boolean {
  switch (type) {
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    case "boolean":
      return typeof value === "boolean";
    case "array":
      return Array.isArray(value);
    case "object":
      return !!value && typeof value === "object" && !Array.isArray(value);
    default:
      return true;
  }
}

// Checks required fields and basic types against the tool's parameters schema.
// Returns an error message for the model, or null when the input is fine.
export function checkToolInput(tool: ToolSpec, args: JsonMap): string | null {
  const required = Array.isArray(tool.parameters.required) ? tool.parameters.required : [];
  for (const key of required) {
    if (typeof key === "string" && (args[key] === undefined || args[key] === null)) {
      return "Invalid input for " + tool.name + ": missing required field " + key + ".";
    }
  }
  const props = tool.parameters.properties;
  if (props && typeof props === "object") {
    for (const [key, schema] of Object.entries(props as JsonMap)) {
      if (args[key] === undefined || !schema || typeof schema !== "object") continue;
      // null for an OPTIONAL field means "not sent"; for a required field it was
      // already refused as missing above.
      if (args[key] === null && !required.includes(key)) continue;
      const type = (schema as JsonMap).type;
      if (!typeOk(type, args[key])) {
        return "Invalid input for " + tool.name + ": field " + key + " must be " + describeType(type) + ".";
      }
    }
  }
  return null;
}

function describeType(type: unknown): string {
  const name = String(type);
  return (/^[aeiou]/.test(name) ? "an " : "a ") + name;
}

// Runs the tool and gives up after its timeout (default 10,000 ms).
// A tool that throws, or a bad input, comes back as plain text for the model.
export async function runToolSafely(tool: ToolSpec | undefined, call: ToolCall): Promise<string> {
  if (!tool) return "Unknown tool " + call.name + ".";
  const bad = checkToolInput(tool, call.args);
  if (bad) return bad;
  const limit = tool.timeoutMs ?? DEFAULT_TOOL_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<string>((resolve) => {
    timer = setTimeout(() => resolve("Tool " + tool.name + " timed out after " + limit + " ms."), limit);
  });
  try {
    const work = Promise.resolve().then(() => tool.run(call.args)).then((out) => String(out));
    return await Promise.race([work, timeout]);
  } catch (error) {
    return error instanceof Error ? error.message : "Tool failed.";
  } finally {
    clearTimeout(timer);
  }
}
