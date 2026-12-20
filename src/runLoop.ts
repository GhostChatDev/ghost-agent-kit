import { routeName, textOnly, workerIdFromRoute } from "./handoff.js";
import type {
  ChatMessage,
  ModelTool,
  RunInput,
  RunResult,
  ToolCall,
  ToolSpec,
  TraceStep,
  Worker
} from "./types.js";

export async function runLoop(input: RunInput): Promise<RunResult> {
  const byId = new Map(input.desk.workers.map((worker) => [worker.id, worker]));
  const steps: TraceStep[] = [];
  if (byId.size !== input.desk.workers.length) {
    const seen = new Set<string>();
    const dup = input.desk.workers.find((worker) => seen.has(worker.id) || !seen.add(worker.id));
    return fail("Duplicate worker id " + (dup?.id ?? "?"), input.desk.startId, steps);
  }
  for (const worker of input.desk.workers) {
    for (const id of worker.canRouteTo || []) {
      if (!byId.has(id)) {
        return fail("Worker " + worker.id + " routes to missing worker " + id, worker.id, steps);
      }
    }
  }
  const start = byId.get(input.desk.startId);
  if (!start) {
    return fail("Missing worker " + input.desk.startId, input.desk.startId, steps);
  }

  let active = start;
  const history: ChatMessage[] = [
    ...(input.session?.messages ?? []),
    { role: "user", content: input.userText }
  ];
  const blocked = runInputGates(active, input.userText, steps);
  if (blocked) return blocked;

  const maxSteps = input.maxSteps ?? 6;
  let used = 0;

  while (used < maxSteps) {
    used += 1;
    let turn;
    try {
      turn = await input.model.complete({
        workerId: active.id,
        messages: [{ role: "system", content: active.instructions }, ...history],
        tools: toolsFor(active)
      });
    } catch (error) {
      const text = error instanceof Error ? error.message : "Model call failed.";
      steps.push({ kind: "stop", workerId: active.id, detail: "error" });
      return { ok: false, text, workerId: active.id, steps, stoppedBy: "error" };
    }

    steps.push({ kind: "model", workerId: active.id, detail: turn.text || "(tools)" });
    const routes = turn.toolCalls.filter((call) => workerIdFromRoute(call.name));
    const calls = turn.toolCalls.filter((call) => !workerIdFromRoute(call.name));
    if (calls.length === 0 && routes.length === 0) {
      return finish(active, turn.text || "", input, steps);
    }

    history.push({ role: "assistant", content: turn.text, toolCalls: turn.toolCalls });
    const toolNotes: string[] = [];
    for (const call of calls) {
      const tool = (active.tools || []).find((item) => item.name === call.name);
      const output = await runTool(tool, call);
      history.push({
        role: "tool",
        content: output,
        toolCallId: call.id,
        name: call.name
      });
      toolNotes.push(call.name + ": " + output);
      steps.push({ kind: "tool", workerId: active.id, detail: call.name + " -> " + output });
    }

    const route = routes[0];
    if (!route) continue;
    const targetId = workerIdFromRoute(route.name);
    if (targetId && !(active.canRouteTo || []).includes(targetId)) {
      steps.push({ kind: "stop", workerId: active.id, detail: "refused route to " + targetId });
      return {
        ok: false,
        text: "Route to " + targetId + " is not allowed from " + active.id + ".",
        workerId: active.id,
        steps,
        stoppedBy: "error"
      };
    }
    const next = targetId ? byId.get(targetId) : undefined;
    if (!next || !targetId) {
      steps.push({ kind: "stop", workerId: active.id, detail: "bad route" });
      return {
        ok: false,
        text: "Unknown worker route.",
        workerId: active.id,
        steps,
        stoppedBy: "error"
      };
    }

    steps.push({ kind: "route", workerId: active.id, detail: targetId });
    history.push({
      role: "tool",
      content: "Switched to " + next.name + ".",
      toolCallId: route.id,
      name: route.name
    });
    const trimmed = textOnly(history);
    if (toolNotes.length) {
      trimmed.push({
        role: "user",
        content: "Notes from the last worker:\n" + toolNotes.join("\n")
      });
    }
    history.length = 0;
    history.push(...trimmed);
    active = next;
    const nextBlock = runInputGates(active, input.userText, steps);
    if (nextBlock) return nextBlock;
  }

  steps.push({ kind: "stop", workerId: active.id, detail: "maxSteps" });
  return {
    ok: false,
    text: "Stopped: too many steps.",
    workerId: active.id,
    steps,
    stoppedBy: "maxSteps"
  };
}

function toolsFor(worker: Worker): ModelTool[] {
  const specs: ModelTool[] = (worker.tools || []).map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters
  }));
  for (const id of worker.canRouteTo || []) {
    specs.push({
      name: routeName(id),
      description: "Hand this task to " + id + ".",
      parameters: { type: "object", properties: {} }
    });
  }
  return specs;
}

async function runTool(tool: ToolSpec | undefined, call: ToolCall): Promise<string> {
  if (!tool) return "Unknown tool " + call.name + ".";
  try {
    return String(await tool.run(call.args));
  } catch (error) {
    return error instanceof Error ? error.message : "Tool failed.";
  }
}

function runInputGates(worker: Worker, userText: string, steps: TraceStep[]): RunResult | null {
  for (const gate of worker.inputGates || []) {
    const hit = gate.check(userText);
    steps.push({
      kind: "gate",
      workerId: worker.id,
      detail: gate.name + ":" + (hit.allowed ? "pass" : "block")
    });
    if (!hit.allowed) {
      steps.push({ kind: "stop", workerId: worker.id, detail: "gate" });
      return {
        ok: false,
        text: hit.reason || "Blocked.",
        workerId: worker.id,
        steps,
        stoppedBy: "gate"
      };
    }
  }
  return null;
}

function finish(worker: Worker, text: string, input: RunInput, steps: TraceStep[]): RunResult {
  for (const gate of worker.outputGates || []) {
    const hit = gate.check(text);
    steps.push({
      kind: "gate",
      workerId: worker.id,
      detail: gate.name + ":" + (hit.allowed ? "pass" : "block")
    });
    if (!hit.allowed) {
      steps.push({ kind: "stop", workerId: worker.id, detail: "gate" });
      return {
        ok: false,
        text: hit.reason || "Blocked.",
        workerId: worker.id,
        steps,
        stoppedBy: "gate"
      };
    }
  }
  input.session?.add({ role: "user", content: input.userText });
  input.session?.add({ role: "assistant", content: text });
  steps.push({ kind: "stop", workerId: worker.id, detail: "answer" });
  return { ok: true, text, workerId: worker.id, steps, stoppedBy: "answer" };
}

function fail(text: string, workerId: string, steps: TraceStep[]): RunResult {
  steps.push({ kind: "stop", workerId, detail: "error" });
  return { ok: false, text, workerId, steps, stoppedBy: "error" };
}
