import { describe, it, expect } from "vitest";
import path from "node:path";
import { scanVault } from "../src/core/scanner.js";
import { scoreVault } from "../src/core/scorer.js";
import { buildProof, buildProofs, formatProofLine } from "../src/core/proof.js";

const fixture = path.resolve(__dirname, "fixtures/vault");

describe("proof builder", () => {
  it("emits path, age, link count, last review and one-line reason", async () => {
    const scan = await scanVault(fixture);
    const items = scoreVault(scan, { now: new Date("2026-12-05"), staleDays: 30 });
    const proofs = buildProofs(items);
    expect(proofs.length).toBe(items.length);
    for (const p of proofs) {
      expect(p.path).toBeTruthy();
      expect(p.ageDays).toBeGreaterThanOrEqual(0);
      expect(p.linkCount).toBe(p.inbound + p.outbound);
      expect(p.reason.length).toBeGreaterThan(0);
      expect(p.flags.length).toBeGreaterThan(0);
    }
  });

  it("buildProof matches item fields", async () => {
    const scan = await scanVault(fixture);
    const items = scoreVault(scan, { now: new Date("2026-12-05") });
    const p = buildProof(items[0]);
    expect(p.id).toBe(items[0].id);
    expect(p.path).toBe(items[0].path);
    expect(p.ageDays).toBe(items[0].stalenessDays);
    expect(p.lastReview).toBe(items[0].lastReview);
  });

  it("formatProofLine includes path and reason", async () => {
    const scan = await scanVault(fixture);
    const items = scoreVault(scan, { now: new Date("2026-12-05") });
    const line = formatProofLine(buildProof(items[0]));
    expect(line).toContain(items[0].path);
    expect(line).toContain("last review");
  });
});
