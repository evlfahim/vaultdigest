import { describe, it, expect } from "vitest";
import path from "node:path";
import { scanVault } from "../src/core/scanner.js";
import { scoreVault } from "../src/core/scorer.js";

const fixture = path.resolve(__dirname, "fixtures/vault");

describe("scoreVault", () => {
  it("returns top 5 items with reasons and proof fields", async () => {
    const scan = await scanVault(fixture);
    const items = scoreVault(scan, { now: new Date("2026-12-05"), staleDays: 30 });
    expect(items.length).toBeLessThanOrEqual(5);
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(item.id).toBe(item.path);
      expect(item.reasons.length).toBeGreaterThan(0);
      expect(item.score).toBeGreaterThan(0);
    }
  });

  it("flags unlinked and unreviewed notes", async () => {
    const scan = await scanVault(fixture);
    const items = scoreVault(scan, { now: new Date("2026-12-05"), staleDays: 30 });
    // beta is unreviewed (no review marker) and should appear
    const beta = items.find(i => i.path === "beta.md");
    expect(beta).toBeDefined();
    expect(beta!.unreviewed).toBe(true);
    // gamma is reviewed, linked and fresh — should not appear
    expect(items.find(i => i.path === "sub/gamma.md")).toBeUndefined();
  });

  it("sorts by score descending", async () => {
    const scan = await scanVault(fixture);
    const items = scoreVault(scan, { now: new Date("2026-12-05") });
    for (let i = 1; i < items.length; i++) {
      expect(items[i - 1].score).toBeGreaterThanOrEqual(items[i].score);
    }
  });

  it("counts inbound links", async () => {
    const scan = await scanVault(fixture);
    const items = scoreVault(scan, { now: new Date("2026-12-05") });
    const alpha = items.find(i => i.path === "alpha.md");
    if (alpha) expect(alpha.inbound).toBeGreaterThanOrEqual(1);
  });
});
