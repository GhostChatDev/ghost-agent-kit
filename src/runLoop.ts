import { routeName, textOnly, workerIdFromRoute } from "./handoff.js";
import { makeTrace, type Trace } from "./trace.js";
import { turnCap } from "./session.js";
import { runToolSafely } from "./tools.js";
import type {
  ChatMessage,
  ModelTool,
  RunInput,
  RunResult,
  Worker
} from "./types.js";

export async function runLoop(input: RunInput): Promise<RunResult> {
  const trace = makeTrace(input.now ?? Date.now);
  const byId = new Map(input.desk.workers.map((worker) => [worker.id, worker]));
  if (byId.size !== input.desk.workers.length) {
    const seen = new Set<string>();
    const dup = input.desk.workers.find((worker) => seen.has(worker.id) || !seen.add(worker.id));
    return fail("Duplicate worker id " + (dup?.id ?? "?"), input.desk.startId, trace);
  }
  for (const worker of input.desk.workers) {
    for (const id of worker.canRouteTo || []) {
      if (!byId.has(id)) {
        return fail("Worker " + worker.id + " routes to missing worker " + id, worker.id, trace);
      }
    }
  }
  const start = byId.get(input.desk.startId);
  if (!start) {
    return fail("Missing worker " + input.desk.startId, input.desk.startId, trace);
  }

  let active = start;
  // Old turns are dropped when the run starts: at most maxTurns (default 20).
  const keep = turnCap(input.maxTurns) * 2;
  input.session?.trim?.(keep);
  // Only the desk's own instructions are "system". A system message that comes
  // from a saved session is never passed on to the model.
  const past = (input.session?.messages ?? []).filter((message) => message.role !== "system");
  const history: ChatMessage[] = [
    ...(keep === 0 ? [] : past.slice(-keep)),
    { role: "user", content: input.userText }
  ];
  const blocked = runInputGates(active, input.userText, trace);
  if (blocked) return blocked;

  const maxSteps = input.maxSteps ?? 6;
  let used = 0;

  while (used < maxSteps) {
    used += 1;
    let turn;
    const modelStart = trace.begin();
    try {
      turn = await input.model.complete({
        workerId: active.id,
        messages: [{ role: "system", content: active.instructions }, ...history],
        tools: toolsFor(active)
      });
    } catch (error) {
      const text = error instanceof Error ? error.message : "Model call failed.";
      trace.mark("stop", active.id, "error");
      return trace.result({ ok: false, text, workerId: active.id, stoppedBy: "error" });
    }

    trace.mark("model", active.id, turn.text || "(tools)", modelStart);
    const routes = turn.toolCalls.filter((call) => workerIdFromRoute(call.name));
    const calls = turn.toolCalls.filter((call) => !workerIdFromRoute(call.name));
    if (calls.length === 0 && routes.length === 0) {
      return finish(active, turn.text || "", input, trace);
    }

    history.push({ role: "assistant", content: turn.text, toolCalls: turn.toolCalls });
    const toolNotes: string[] = [];
    for (const call of calls) {
      const tool = (active.tools || []).find((item) => item.name === call.name);
      const toolStart = trace.begin();
      const output = await runToolSafely(tool, call);
      history.push({
        role: "tool",
        content: output,
        toolCallId: call.id,
        name: call.name
      });
      toolNotes.push(call.name + ": " + output);
      trace.mark("tool", active.id, call.name + " -> " + output, toolStart);
    }

    const route = routes[0];
    if (!route) continue;
    const targetId = workerIdFromRoute(route.name);
    if (targetId && !(active.canRouteTo || []).includes(targetId)) {
      trace.mark("stop", active.id, "refused route to " + targetId);
      return trace.result({
        ok: false,
        text: "Route to " + targetId + " is not allowed from " + active.id + ".",
        workerId: active.id,
        stoppedBy: "error"
      });
    }
    const next = targetId ? byId.get(targetId) : undefined;
    if (!next || !targetId) {
      trace.mark("stop", active.id, "bad route");
      return trace.result({
        ok: false,
        text: "Unknown worker route.",
        workerId: active.id,
        stoppedBy: "error"
      });
    }

    trace.mark("route", active.id, targetId);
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
    const nextBlock = runInputGates(active, input.userText, trace);
    if (nextBlock) return nextBlock;
  }

  trace.mark("stop", active.id, "maxSteps");
  return trace.result({
    ok: false,
    text: "Stopped: too many steps.",
    workerId: active.id,
    stoppedBy: "maxSteps"
  });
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
function runInputGates(worker: Worker, userText: string, trace: Trace): RunResult | null {
  for (const gate of worker.inputGates || []) {
    const gateStart = trace.begin();
    const hit = gate.check(userText);
    trace.mark("gate", worker.id, gate.name + ":" + (hit.allowed ? "pass" : "block"), gateStart);
    if (!hit.allowed) {
      trace.mark("stop", worker.id, "gate");
      return trace.result({
        ok: false,
        text: hit.reason || "Blocked.",
        workerId: worker.id,
        stoppedBy: "gate"
      });
    }
  }
  return null;
}

function finish(worker: Worker, text: string, input: RunInput, trace: Trace): RunResult {
  if (text.trim().length === 0) {
    trace.mark("stop", worker.id, "empty answer");
    return trace.result({
      ok: false,
      text: "The model gave an empty answer.",
      workerId: worker.id,
      stoppedBy: "error"
    });
  }
  for (const gate of worker.outputGates || []) {
    const gateStart = trace.begin();
    const hit = gate.check(text);
    trace.mark("gate", worker.id, gate.name + ":" + (hit.allowed ? "pass" : "block"), gateStart);
    if (!hit.allowed) {
      trace.mark("stop", worker.id, "gate");
      return trace.result({
        ok: false,
        text: hit.reason || "Blocked.",
        workerId: worker.id,
        stoppedBy: "gate"
      });
    }
  }
  input.session?.add({ role: "user", content: input.userText });
  input.session?.add({ role: "assistant", content: text });
  trace.mark("stop", worker.id, "answer");
  return trace.result({ ok: true, text, workerId: worker.id, stoppedBy: "answer" });
}

function fail(text: string, workerId: string, trace: Trace): RunResult {
  trace.mark("stop", workerId, "error");
  return trace.result({ ok: false, text, workerId, stoppedBy: "error" });
}
