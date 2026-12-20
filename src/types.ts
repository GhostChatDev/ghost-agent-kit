export type JsonMap = Record<string, unknown>;

export type ToolSpec = {
  name: string;
  description: string;
  parameters: JsonMap;
  timeoutMs?: number;
  run: (args: JsonMap) => string | Promise<string>;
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
};

export type RunInput = {
  desk: Desk;
  userText: string;
  model: ModelClient;
  maxSteps?: number;
  session?: Session;
  now?: () => number;
};
