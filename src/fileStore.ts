import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import type { ChatMessage, RunResult, Session } from "./types.js";

// A chat session that lives in one JSON file. Same shape as memorySession.
// A missing file starts empty; a broken file gives a clear error, not a crash.
// fileSession(path) refuses ".." in the path and creates the parent folder.
// fileSession(dir, name) also locks the file inside dir.
export function fileSession(path: string, name?: string): Session {
  if (name === undefined && !path.trim()) {
    throw new Error("Session path is empty.");
  }
  const file = name === undefined ? plainPath(path) : insideDir(path, name);
  const messages = readMessages(file);
  return {
    messages,
    add(message) {
      messages.push(message);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify(messages, null, 2));
    }
  };
}

function plainPath(path: string): string {
  if (path.split(/[\\/]/).includes("..")) {
    throw new Error("Refused path outside the folder: " + path);
  }
  return path;
}

function readMessages(path: string): ChatMessage[] {
  if (!existsSync(path)) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new Error("Session file is broken: " + path);
  }
  if (!Array.isArray(parsed) || !parsed.every(isChatMessage)) {
    throw new Error("Session file is broken: " + path);
  }
  return parsed as ChatMessage[];
}

function isChatMessage(item: unknown): boolean {
  if (!item || typeof item !== "object" || Array.isArray(item)) return false;
  const m = item as { role?: unknown; content?: unknown };
  if (typeof m.content !== "string") return false;
  return m.role === "system" || m.role === "user" || m.role === "assistant" || m.role === "tool";
}

// Saves a run result as <runId>.json inside dir and reads it back equal.
// Names that would escape dir (like ../x) are refused.
export function saveTrace(dir: string, result: RunResult): string {
  if (!result.runId) throw new Error("Refused path outside the folder: (empty runId)");
  const file = insideDir(dir, result.runId + ".json");
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, JSON.stringify(result, null, 2));
  return file;
}

export function loadTrace(dir: string, runId: string): RunResult {
  if (!runId) throw new Error("Refused path outside the folder: (empty runId)");
  const file = insideDir(dir, runId + ".json");
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    throw new Error("Trace file is missing or broken: " + file);
  }
  if (!isRunResult(parsed)) {
    throw new Error("Trace file is missing or broken: " + file);
  }
  return parsed;
}

function isRunResult(value: unknown): value is RunResult {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const r = value as Partial<RunResult>;
  return (
    typeof r.ok === "boolean" &&
    typeof r.text === "string" &&
    typeof r.workerId === "string" &&
    typeof r.runId === "string" &&
    typeof r.totalMs === "number" &&
    Array.isArray(r.steps) &&
    r.steps.every(isTraceStep) &&
    (r.stoppedBy === "answer" || r.stoppedBy === "gate" || r.stoppedBy === "maxSteps" || r.stoppedBy === "error")
  );
}

function isTraceStep(item: unknown): boolean {
  if (!item || typeof item !== "object" || Array.isArray(item)) return false;
  const s = item as { kind?: unknown; workerId?: unknown; detail?: unknown; at?: unknown; ms?: unknown };
  return (
    (s.kind === "model" || s.kind === "tool" || s.kind === "route" || s.kind === "gate" || s.kind === "stop") &&
    typeof s.workerId === "string" &&
    typeof s.detail === "string" &&
    typeof s.at === "number" &&
    typeof s.ms === "number"
  );
}

function insideDir(dir: string, name: string): string {
  // Only a plain file name: no sub-folders, no dot-segments ("..", "..json"), no absolute paths.
  if (!name || name.startsWith(".") || /[\\/]/.test(name)) {
    throw new Error("Refused path outside the folder: " + name);
  }
  const base = resolve(dir);
  const file = resolve(base, name);
  if (!file.startsWith(base + sep)) {
    throw new Error("Refused path outside the folder: " + name);
  }
  return file;
}
