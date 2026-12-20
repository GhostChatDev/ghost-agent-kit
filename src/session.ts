import type { ChatMessage, Session } from "./types.js";

export const DEFAULT_MAX_TURNS = 20;

// A turn is one user message plus one answer. Anything that is not a whole
// number of 0 or more falls back to the default.
export function turnCap(maxTurns: number | undefined): number {
  if (typeof maxTurns !== "number" || !Number.isFinite(maxTurns) || maxTurns < 0) {
    return DEFAULT_MAX_TURNS;
  }
  return Math.floor(maxTurns);
}

// Drops the oldest entries in place so at most `keep` remain.
export function dropOld(messages: ChatMessage[], keep: number): boolean {
  const extra = messages.length - Math.max(0, keep);
  if (extra <= 0) return false;
  messages.splice(0, extra);
  return true;
}

export function memorySession(seed: ChatMessage[] = []): Session {
  const messages = seed.slice();
  return {
    messages,
    add(message) {
      messages.push(message);
    },
    trim(keep) {
      dropOld(messages, keep);
    }
  };
}
