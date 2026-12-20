import { describe, expect, it } from "vitest";

type Proof = {
  mergedFromPulls: (p: unknown) => Array<{ number: number; url: string; text: string }>;
  latestTest: (r: unknown) => { conclusion: string; date: string } | null;
};

// docs/proof.js is a plain browser script: it sets window.GhostProof (globalThis here).
// @ts-expect-error the browser script has no type declarations
await import("../docs/proof.js");
const proof = (globalThis as unknown as { GhostProof: Proof }).GhostProof;

describe("docs proof list", () => {
  it("keeps only merged pull requests, oldest first", () => {
    const list = proof.mergedFromPulls([
      { number: 7, title: "Seven", html_url: "u7", merged_at: "2026-12-21T10:00:00Z" },
      { number: 6, title: "Closed, never merged", html_url: "u6", merged_at: null },
      { number: 3, title: "Three", html_url: "u3", merged_at: "2026-12-19T09:00:00Z" }
    ]);
    expect(list.map((p) => p.number)).toEqual([3, 7]);
    expect(list[0].text).toBe("#3: Three (merged 2026-12-19)");
    expect(list[1].url).toBe("u7");
  });

  it("gives an empty list for an error answer", () => {
    expect(proof.mergedFromPulls({ message: "rate limit exceeded" })).toEqual([]);
    expect(proof.mergedFromPulls(null)).toEqual([]);
  });

  it("finds the newest finished run named test", () => {
    const run = proof.latestTest([
      { name: "test", status: "in_progress", conclusion: null, created_at: "2026-12-21T12:00:00Z" },
      { name: "pages build and deployment", status: "completed", conclusion: "success", created_at: "2026-12-21T11:00:00Z" },
      { name: "test", status: "completed", conclusion: "failure", created_at: "2026-12-21T10:00:00Z" }
    ]);
    expect(run).toEqual({ conclusion: "failure", date: "2026-12-21" });
    expect(proof.latestTest([])).toBeNull();
    expect(proof.latestTest(undefined)).toBeNull();
  });
});
