import { DEFAULT_AGENT, agentFromArgs, loadFixtures, runTrack, writeReport } from "./track.js";

// npm run bench: runs every frozen fixture and writes benchmark/report.json.
// npm run bench -- --agent "My Agent": same run, named for your agent, written to
// benchmark/report-<name>.json so the baseline on the site stays untouched.
const agent = agentFromArgs(process.argv.slice(2));
const report = await runTrack(loadFixtures("tests/fixtures"), agent);
if (agent === DEFAULT_AGENT) {
  writeReport("benchmark/report.json", report);
  // Same report for the GitHub Pages site (docs/ can't read files outside itself).
  writeReport("docs/report.json", report);
} else {
  const slug = agent.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "agent";
  const file = "benchmark/report-" + slug + ".json";
  writeReport(file, report);
  console.log("wrote " + file + " (open it in the site's Compare panel)");
}
for (const run of report.runs) {
  console.log((run.pass ? "PASS " : "FAIL ") + run.id + "  steps=" + run.steps + "  ms=" + run.wallMs + "  score=" + run.score);
}
console.log(report.agent + ": passed " + report.passed + "/" + report.runs.length + ", total score " + report.totalScore);
if (report.passed !== report.runs.length) process.exit(1);
