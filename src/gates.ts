import type { SafetyGate } from "./types.js";

export function blockIfBlank(name = "not-blank"): SafetyGate {
  return {
    name,
    check: (text) => {
      if (text.trim().length > 0) return { allowed: true };
      return { allowed: false, reason: "Input was empty." };
    }
  };
}

export function blockIfIncludes(needle: string, name = "blocked-word"): SafetyGate {
  return {
    name,
    check: (text) => {
      if (!text.includes(needle)) return { allowed: true };
      return { allowed: false, reason: "Output blocked by " + name + "." };
    }
  };
}
