import { openAiChat, runLoop } from "../src/index.js";
import { sampleDesk } from "./desk.js";

const userText = process.argv.slice(2).join(" ") || "add a hello tool";
const baseUrl = process.env.OPENAI_BASE_URL;
const apiKey = process.env.OPENAI_API_KEY;
const model = process.env.OPENAI_MODEL;

if (!baseUrl || !apiKey || !model) {
  console.error("Set OPENAI_BASE_URL, OPENAI_API_KEY, and OPENAI_MODEL.");
  process.exit(1);
}

const result = await runLoop({
  desk: sampleDesk,
  userText,
  model: openAiChat({ baseUrl, apiKey, model })
});

console.log(result.workerId, result.stoppedBy);
console.log(result.text);
for (const step of result.steps) {
  console.log(step.kind, step.workerId, step.detail);
}
