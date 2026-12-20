// Clean-room check: the kit must not contain names from the repos we only read.
// Searches src and dist (after npm run build). Exits 1 with file:line on any hit.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const BANNED = ["RunContextWrapper", "TripwireTriggered", "HandoffInputData", "AgentOutputSchema"];
const roots = ["src", "dist"];
let hits = 0;
let files = 0;

function walk(dir) {
  let entries;
  try { entries = readdirSync(dir); } catch { return; } // dist missing before build: skip
  for (const name of entries) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { walk(p); continue; }
    files += 1;
    const lines = readFileSync(p, "utf8").split("\n");
    lines.forEach((line, i) => {
      for (const word of BANNED) {
        if (line.includes(word)) {
          hits += 1;
          console.error("FOUND " + word + " at " + p + ":" + (i + 1));
        }
      }
    });
  }
}

for (const root of roots) walk(root);
if (hits > 0) {
  console.error("check:clean FAILED: " + hits + " banned name(s) found.");
  process.exit(1);
}
console.log("check:clean OK: 0 banned names in " + files + " files (src + dist).");
