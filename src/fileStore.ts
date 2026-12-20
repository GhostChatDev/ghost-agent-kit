import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import type { ChatMessage, RunResult, Session } from "./types.js";

// A chat session that lives in one JSON file. Same shape as memorySession.
// A missing file starts empty; a broken file gives a clear error, not a crash.
export function fileSession(path: string): Session {
  const messages = readMessages(path);
  return {
    messages,
    add(message) {
      messages.push(message);
      writeFileSync(path, JSON.stringify(messages, null, 2));
    }
  };
}

function readMessages(path: string): ChatMessage[] {
  if (!existsSync(path)) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new Error("Session file is broken: " + path);
  }
  if (!Array.isArray(parsed)) {
    throw new Error("Session file is broken: " + path);
  }
  return parsed as ChatMessage[];
}

// Saves a run result as <runId>.json inside dir and reads it back equal.
// Names that would escape dir (like ../x) are refused.
export function saveTrace(dir: string, result: RunResult): string {
  const file = insideDir(dir, result.runId + ".json");
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, JSON.stringify(result, null, 2));
  return file;
}

export function loadTrace(dir: string, runId: string): RunResult {
  const file = insideDir(dir, runId + ".json");
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    throw new Error("Trace file is missing or broken: " + file);
  }
  return parsed as RunResult;
}

function insideDir(dir: string, name: string): string {
  const base = resolve(dir);
  const file = resolve(base, name);
  if (file !== base && !file.startsWith(base + sep)) {
    throw new Error("Refused path outside the folder: " + name);
  }
  if (file === base) {
    throw new Error("Refused path outside the folder: " + name);
  }
  return file;
}
