import type { ChatMessage, Session } from "./types.js";

export function memorySession(seed: ChatMessage[] = []): Session {
  const messages = seed.slice();
  return {
    messages,
    add(message) {
      messages.push(message);
    }
  };
}
