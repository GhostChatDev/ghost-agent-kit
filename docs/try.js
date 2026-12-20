"use strict";
// Try a run: a scripted demo of one agent run, built in the browser.
// buildRun(job) returns a trace in the same shape the trace viewer reads
// (runId, totalMs, steps[] with kind, workerId, detail, at, ms). The page
// reveals the steps one by one; tests/try.test.ts calls buildRun directly.
(function (root) {
  var JOBS = {
    refund: {
      text: "Refund for order 1042 approved: $19.00 back to the card in 3-5 days.",
      workerId: "billing", stoppedBy: "answer", ok: true,
      steps: [
        ["model", "triage", "picked worker billing", 420],
        ["route", "triage", "billing", 0],
        ["model", "billing", "called lookup_order", 380],
        ["tool", "billing", "lookup_order -> order 1042, $19.00, paid", 45],
        ["model", "billing", "called refund", 410],
        ["gate", "billing", "refund over $100 needs approval (not hit)", 2],
        ["tool", "billing", "refund -> ok, $19.00 to card", 60],
        ["stop", "billing", "answer", 523]
      ]
    },
    bigrefund: {
      text: "I can't refund order 1042 on my own: $480.00 is over the $100 limit. A human has to approve it.",
      workerId: "billing", stoppedBy: "gate", ok: false,
      steps: [
        ["model", "triage", "picked worker billing", 400],
        ["route", "triage", "billing", 0],
        ["model", "billing", "called lookup_order", 360],
        ["tool", "billing", "lookup_order -> order 1042, $480.00, paid", 40],
        ["model", "billing", "called refund", 390],
        ["gate", "billing", "refund over $100 needs approval (hit: $480.00)", 3],
        ["stop", "billing", "gate", 310]
      ]
    },
    secret: {
      text: "I can't send the card number: the safety gate blocked it before the answer left the desk.",
      workerId: "billing", stoppedBy: "gate", ok: false,
      steps: [
        ["model", "triage", "picked worker billing", 410],
        ["route", "triage", "billing", 0],
        ["model", "billing", "called lookup_order", 370],
        ["tool", "billing", "lookup_order -> order 1042, card ending 4242", 50],
        ["model", "billing", "drafted an answer with the full card number", 430],
        ["gate", "billing", "answer holds a card number (16 digits): blocked", 4],
        ["stop", "billing", "gate", 260]
      ]
    }
  };

  // A finished trace for a job name, or null when the name is unknown.
  function buildRun(job) {
    var spec = JOBS[job];
    if (!spec) return null;
    var at = 0;
    var steps = spec.steps.map(function (s) {
      var step = { kind: s[0], workerId: s[1], detail: s[2], at: at, ms: s[3] };
      at += s[3];
      return step;
    });
    return {
      ok: spec.ok, text: spec.text, workerId: spec.workerId, stoppedBy: spec.stoppedBy,
      runId: "run-try-" + job, totalMs: at, steps: steps
    };
  }

  var api = { buildRun: buildRun };
  root.GhostTry = api;
  if (typeof document === "undefined") return;

  var $ = function (id) { return document.getElementById(id); };
  var timer = null;
  var current = null;
  var shown = 0;

  function addStep(s) {
    var li = document.createElement("li");
    var kind = document.createElement("span");
    kind.className = "kind k-" + s.kind;
    kind.textContent = s.kind;
    var detail = document.createElement("span");
    detail.className = "detail";
    detail.textContent = s.workerId + " · " + s.detail;
    var when = document.createElement("span");
    when.className = "when";
    when.textContent = "at " + s.at + " ms · " + s.ms + " ms";
    var meter = document.createElement("span");
    meter.className = "meter";
    var fill = document.createElement("span");
    var span = Math.max(current.totalMs, 1);
    var left = Math.min(Math.max(s.at / span, 0), 1) * 100;
    fill.style.left = left + "%";
    fill.style.width = Math.min(Math.max(s.ms / span, 0) * 100, 100 - left) + "%";
    meter.appendChild(fill);
    when.appendChild(meter);
    li.appendChild(kind);
    li.appendChild(detail);
    li.appendChild(when);
    $("steps").appendChild(li);
  }

  function finish() {
    if (timer) { clearInterval(timer); timer = null; }
    $("run").disabled = false;
    $("skip").disabled = true;
    $("save").disabled = false;
    var box = $("result");
    box.className = "result " + (current.ok ? "ok" : "blocked");
    box.replaceChildren();
    var h = document.createElement("h3");
    h.textContent = current.ok ? "Answer sent" : "Stopped by a safety gate";
    var p = document.createElement("p");
    p.textContent = current.text;
    box.appendChild(h);
    box.appendChild(p);
    $("status").textContent = "Run finished: " + current.steps.length + " steps, " + current.totalMs + " ms of scripted time.";
  }

  function tick() {
    if (shown >= current.steps.length) { finish(); return; }
    addStep(current.steps[shown]);
    shown += 1;
    $("status").textContent = "Running: step " + shown + " of " + current.steps.length + "…";
  }

  function picked() {
    var hit = document.querySelector('input[name="job"]:checked');
    return hit ? hit.value : "refund";
  }

  // ?job=<name> picks the job up front, so a link can open a specific run.
  var wanted = new URLSearchParams(location.search).get("job");
  if (wanted && JOBS[wanted]) {
    var box = document.querySelector('input[name="job"][value="' + wanted + '"]');
    if (box) box.checked = true;
  }

  $("run").addEventListener("click", function () {
    current = api.buildRun(picked());
    shown = 0;
    if (timer) clearInterval(timer);
    $("steps").replaceChildren();
    $("result").className = "result";
    $("result").replaceChildren();
    var h = document.createElement("h3");
    h.textContent = "Running";
    $("result").appendChild(h);
    $("run").disabled = true;
    $("skip").disabled = false;
    $("save").disabled = true;
    timer = setInterval(tick, 600);
  });

  $("skip").addEventListener("click", function () {
    if (!current || !timer) return;
    clearInterval(timer);
    timer = null;
    while (shown < current.steps.length) { addStep(current.steps[shown]); shown += 1; }
    finish();
  });

  $("save").addEventListener("click", function () {
    if (!current) return;
    var blob = new Blob([JSON.stringify(current, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = current.runId + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });
})(typeof window !== "undefined" ? window : globalThis);
