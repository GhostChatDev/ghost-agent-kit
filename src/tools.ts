import type { JsonMap, ToolCall } from "./types.js";

export function parseArgs(raw: unknown): JsonMap {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as JsonMap;
  }
  if (typeof raw !== "string" || raw.trim() === "") return {};
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Tool arguments must be a JSON object.");
  }
  return parsed as JsonMap;
}

export function asToolCall(raw: {
  id?: string;
  name?: string;
  arguments?: unknown;
}): ToolCall {
  if (!raw.name) throw new Error("Tool call is missing a name.");
  return {
    id: raw.id || raw.name,
    name: raw.name,
    args: parseArgs(raw.arguments)
  };
}
