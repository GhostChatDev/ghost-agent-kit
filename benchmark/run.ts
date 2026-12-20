import { loadFixtures, runTrack, writeReport } from "./track.js";

// npm run bench: runs every frozen fixture and writes benchmark/report.json.
const report = await runTrack(loadFixtures("tests/fixtures"));
writeReport("benchmark/report.json", report);
// Same report for the GitHub Pages site (docs/ can't read files outside itself).
writeReport("docs/report.json", report);
for (const run of report.runs) {
  console.log((run.pass ? "PASS " : "FAIL ") + run.id + "  steps=" + run.steps + "  ms=" + run.wallMs + "  score=" + run.score);
}
console.log("passed " + report.passed + "/" + report.runs.length + ", total score " + report.totalScore);
if (report.passed !== report.runs.length) process.exit(1);
