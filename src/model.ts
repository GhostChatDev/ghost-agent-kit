import type { ChatMessage, ModelClient, ModelTurn, ToolCall } from "./types.js";

type ChatConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs?: number;
};

type ApiToolCall = {
  id?: string;
  function?: { name?: string; arguments?: string };
};

export function openAiChat(config: ChatConfig): ModelClient {
  const root = config.baseUrl.replace(/\/$/, "");
  return {
    async complete(input): Promise<ModelTurn> {
      const response = await fetch(root + "/chat/completions", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + config.apiKey
        },
        body: JSON.stringify({
          model: config.model,
          messages: input.messages.map(toApiMessage),
          tools: input.tools.length
            ? input.tools.map((tool) => ({
                type: "function",
                function: {
                  name: tool.name,
                  description: tool.description,
                  parameters: tool.parameters
                }
              }))
            : undefined
        }),
        signal: AbortSignal.timeout(config.timeoutMs ?? 30000)
      });
      const body = (await response.json()) as {
        error?: { message?: string };
        choices?: Array<{ message?: { content?: string | null; tool_calls?: ApiToolCall[] } }>;
      };
      if (!response.ok) {
        throw new Error(body.error?.message || "Chat API returned " + response.status);
      }
      const message = body.choices?.[0]?.message;
      if (!message) throw new Error("Chat API returned no message.");
      return {
        text: message.content || "",
        toolCalls: (message.tool_calls || []).map(toToolCall)
      };
    }
  };
}

function toApiMessage(message: ChatMessage): Record<string, unknown> {
  if (message.role === "tool") {
    return {
      role: "tool",
      content: message.content,
      tool_call_id: message.toolCallId,
      name: message.name
    };
  }
  if (message.role === "assistant" && message.toolCalls?.length) {
    return {
      role: "assistant",
      content: message.content || null,
      tool_calls: message.toolCalls.map((call) => ({
        id: call.id,
        type: "function",
        function: {
          name: call.name,
          arguments: JSON.stringify(call.args)
        }
      }))
    };
  }
  return { role: message.role, content: message.content };
}

function toToolCall(raw: ApiToolCall): ToolCall {
  let args: Record<string, unknown> = {};
  if (raw.function?.arguments) {
    const parsed = JSON.parse(raw.function.arguments) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Tool arguments must be a JSON object.");
    }
    args = parsed as Record<string, unknown>;
  }
  if (!raw.function?.name) throw new Error("Tool call is missing a name.");
  return {
    id: raw.id || raw.function.name,
    name: raw.function.name,
    args
  };
}
