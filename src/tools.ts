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
  const problem = checkObject(tool.parameters, args, "");
  return problem ? "Invalid input for " + tool.name + ": " + problem : null;
}

// Walks objects (properties, required) and arrays (items) as deep as the data goes.
// Paths read like address.city and lines[1].sku.
function checkObject(schema: JsonMap, args: JsonMap, prefix: string): string | null {
  const required = Array.isArray(schema.required) ? schema.required : [];
  for (const key of required) {
    if (typeof key === "string" && (args[key] === undefined || args[key] === null)) {
      return "missing required field " + prefix + key + ".";
    }
  }
  const props = schema.properties;
  if (props && typeof props === "object") {
    for (const [key, sub] of Object.entries(props as JsonMap)) {
      if (args[key] === undefined || !sub || typeof sub !== "object") continue;
      // null for an OPTIONAL field means "not sent"; for a required field it was
      // already refused as missing above.
      if (args[key] === null && !required.includes(key)) continue;
      const problem = checkValue(sub as JsonMap, args[key], prefix + key);
      if (problem) return problem;
    }
  }
  return null;
}

function checkValue(schema: JsonMap, value: unknown, path: string): string | null {
  if (!typeOk(schema.type, value)) {
    return "field " + path + " must be " + describeType(schema.type) + ".";
  }
  if (schema.type === "object" || (schema.type === undefined && isPlainObject(value) && schema.properties)) {
    if (isPlainObject(value)) return checkObject(schema, value, path + ".");
  }
  if (schema.type === "array" && Array.isArray(value)) {
    const items = schema.items;
    if (items && typeof items === "object" && !Array.isArray(items)) {
      for (let i = 0; i < value.length; i++) {
        const problem = checkValue(items as JsonMap, value[i], path + "[" + i + "]");
        if (problem) return problem;
      }
    }
  }
  return null;
}

function isPlainObject(value: unknown): value is JsonMap {
  return !!value && typeof value === "object" && !Array.isArray(value);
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
  const controller = new AbortController();
  const timeout = new Promise<string>((resolve) => {
    timer = setTimeout(() => {
      // Cancel the tool first, then tell the model it timed out.
      controller.abort();
      resolve("Tool " + tool.name + " timed out after " + limit + " ms.");
    }, limit);
  });
  try {
    const work = Promise.resolve()
      .then(() => tool.run(call.args, { signal: controller.signal }))
      .then((out) => String(out));
    // A tool that stops after the timeout must not cause an unhandled rejection.
    work.catch(() => undefined);
    return await Promise.race([work, timeout]);
  } catch (error) {
    return error instanceof Error ? error.message : "Tool failed.";
  } finally {
    clearTimeout(timer);
  }
}
