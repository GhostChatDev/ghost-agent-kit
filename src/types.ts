export type JsonMap = Record<string, unknown>;

// Given to a tool when it runs. The signal fires when the tool times out:
// a slow tool should listen to it and stop its work.
export type ToolContext = {
  signal: AbortSignal;
};

export type ToolSpec = {
  name: string;
  description: string;
  parameters: JsonMap;
  timeoutMs?: number;
  run: (args: JsonMap, ctx: ToolContext) => string | Promise<string>;
};

export type GateHit = {
  allowed: boolean;
  reason?: string;
};

export type SafetyGate = {
  name: string;
  check: (text: string) => GateHit;
};

export type Worker = {
  id: string;
  name: string;
  instructions: string;
  tools?: ToolSpec[];
  canRouteTo?: string[];
  inputGates?: SafetyGate[];
  outputGates?: SafetyGate[];
};

export type Desk = {
  startId: string;
  workers: Worker[];
};

export type ToolCall = {
  id: string;
  name: string;
  args: JsonMap;
};

export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string; toolCalls?: ToolCall[] }
  | { role: "tool"; content: string; toolCallId: string; name: string };

export type ModelTool = {
  name: string;
  description: string;
  parameters: JsonMap;
};

export type ModelInput = {
  workerId: string;
  messages: ChatMessage[];
  tools: ModelTool[];
};

export type ModelTurn = {
  text: string;
  toolCalls: ToolCall[];
};

export type ModelClient = {
  complete: (input: ModelInput) => ModelTurn | Promise<ModelTurn>;
};

export type TraceStep = {
  kind: "model" | "tool" | "route" | "gate" | "stop";
  workerId: string;
  detail: string;
  at: number;
  ms: number;
};

export type StopReason = "answer" | "gate" | "maxSteps" | "error";

export type RunResult = {
  ok: boolean;
  text: string;
  workerId: string;
  steps: TraceStep[];
  stoppedBy: StopReason;
  runId: string;
  totalMs: number;
};

export type Session = {
  messages: ChatMessage[];
  add: (message: ChatMessage) => void;
  // Optional: keep only the last `keep` messages (older ones are dropped for good).
  trim?: (keep: number) => void;
};

export type RunInput = {
  desk: Desk;
  userText: string;
  model: ModelClient;
  maxSteps?: number;
  // Past turns (one user + one answer) kept from the session. Default 20.
  maxTurns?: number;
  session?: Session;
  now?: () => number;
};
