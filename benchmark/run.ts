import { openAiChat } from "../src/index.js";
import { DEFAULT_AGENT, agentFromArgs, loadFixtures, runTrack, writeReport } from "./track.js";

// npm run bench: runs every frozen fixture and writes benchmark/report.json (the baseline).
// npm run bench -- --live --agent "My Agent": your own model answers every fixture for real
// (set OPENAI_BASE_URL, OPENAI_API_KEY, OPENAI_MODEL; you pay your provider), written to
// benchmark/report-<name>.json so the baseline on the site stays untouched.
const args = process.argv.slice(2);
const agent = agentFromArgs(args);
const liveMode = args.includes("--live");
if (agent !== DEFAULT_AGENT && !liveMode) {
  console.error("--agent needs --live: without it the frozen answers give the baseline's score.");
  process.exit(1);
}
let live;
if (liveMode) {
  const baseUrl = process.env.OPENAI_BASE_URL;
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;
  if (!baseUrl || !apiKey || !model) {
    console.error("--live needs OPENAI_BASE_URL, OPENAI_API_KEY and OPENAI_MODEL.");
    process.exit(1);
  }
  live = openAiChat({ baseUrl, apiKey, model });
}
const report = await runTrack(loadFixtures("tests/fixtures"), liveMode && agent === DEFAULT_AGENT ? "my-agent" : agent, live);
if (!liveMode) {
  writeReport("benchmark/report.json", report);
  // Same report for the GitHub Pages site (docs/ can't read files outside itself).
  writeReport("docs/report.json", report);
} else {
  const slug = report.agent.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "agent";
  const file = "benchmark/report-" + slug + ".json";
  writeReport(file, report);
  console.log("wrote " + file + " (open it in the site's Compare panel)");
}
for (const run of report.runs) {
  console.log((run.pass ? "PASS " : "FAIL ") + run.id + "  steps=" + run.steps + "  ms=" + run.wallMs + "  score=" + run.score);
}
console.log(report.agent + ": passed " + report.passed + "/" + report.runs.length + ", total score " + report.totalScore);
if (report.passed !== report.runs.length) process.exit(1);
