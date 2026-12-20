"use strict";
// Pure helpers for the "Built step by step" list. The page passes in GitHub's answers;
// tests/proof.test.ts calls the same functions with made-up answers.
(function (root) {
  // Merged pull requests only, oldest first. Closed-but-not-merged ones are dropped.
  function mergedFromPulls(pulls) {
    if (!Array.isArray(pulls)) return [];
    return pulls
      .filter(function (p) { return p && p.merged_at; })
      .sort(function (a, b) { return a.number - b.number; })
      .map(function (p) {
        return { number: p.number, url: p.html_url, text: "#" + p.number + ": " + p.title + " (merged " + String(p.merged_at).slice(0, 10) + ")" };
      });
  }
  // Newest finished run of the workflow called "test", or null.
  function latestTest(runs) {
    if (!Array.isArray(runs)) return null;
    var hit = runs.filter(function (r) { return r && r.name === "test" && r.status === "completed"; })[0];
    return hit ? { conclusion: hit.conclusion, date: String(hit.created_at).slice(0, 10) } : null;
  }
  var api = { mergedFromPulls: mergedFromPulls, latestTest: latestTest };
  root.GhostProof = api;
})(typeof window !== "undefined" ? window : globalThis);
