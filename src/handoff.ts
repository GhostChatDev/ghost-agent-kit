import type { ChatMessage } from "./types.js";

const PREFIX = "route_to_";

export function routeName(workerId: string): string {
  return PREFIX + workerId;
}

export function workerIdFromRoute(name: string): string | null {
  if (!name.startsWith(PREFIX)) return null;
  const id = name.slice(PREFIX.length);
  return id || null;
}

export function textOnly(messages: ChatMessage[]): ChatMessage[] {
  return messages.filter((message) => {
    if (message.role === "user") return message.content.trim().length > 0;
    if (message.role === "assistant") {
      return message.content.trim().length > 0 && !message.toolCalls?.length;
    }
    return false;
  });
}
