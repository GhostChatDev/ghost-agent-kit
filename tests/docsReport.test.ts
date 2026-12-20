import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The Pages site reads docs/report.json. It must be the same report as benchmark/report.json,
// so the site never shows old numbers after `npm run bench`.
describe("docs benchmark report", () => {
  it("docs/report.json matches benchmark/report.json", () => {
    const docs = JSON.parse(readFileSync("docs/report.json", "utf8"));
    const bench = JSON.parse(readFileSync("benchmark/report.json", "utf8"));
    expect(docs).toEqual(bench);
    expect(Array.isArray(docs.runs)).toBe(true);
    expect(docs.runs.length).toBeGreaterThan(0);
  });

  it("the page loads report.json instead of a pasted copy", () => {
    const html = readFileSync("docs/index.html", "utf8");
    expect(html).toContain('fetch("report.json")');
    expect(html).not.toContain("bench-data");
  });
});
