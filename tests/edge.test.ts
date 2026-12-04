import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, writeFile, mkdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { scanVault } from "../src/core/scanner.js";
import { scoreVault } from "../src/core/scorer.js";
import { buildProof, formatProofLine } from "../src/core/proof.js";
import { applyFix } from "../src/core/fixes.js";
import type { ActionItem } from "../src/core/scorer.js";

let dir: string;
beforeEach(async () => { dir = await mkdtemp(path.join(tmpdir(), "vaultdigest-edge-")); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

describe("scanner edge cases", () => {
  it("returns empty notes for an empty vault", async () => {
    const scan = await scanVault(dir);
    expect(scan.notes).toEqual([]);
  });

  it("skips hidden files and non-md files", async () => {
    await writeFile(path.join(dir, ".hidden.md"), "# hidden\n");
    await writeFile(path.join(dir, "visible.md"), "# visible\n");
    await writeFile(path.join(dir, "note.txt"), "not md\n");
    const scan = await scanVault(dir);
    expect(scan.notes.map(n => n.path)).toEqual(["visible.md"]);
  });

  it("parses wikilinks with aliases and headings", async () => {
    await writeFile(path.join(dir, "a.md"), "Links: [[b|alias]] and [[c#section]] and [[d|x|y]]\n");
    const scan = await scanVault(dir);
    const a = scan.notes[0];
    expect(a.links.map(l => l.target)).toEqual(["b", "c", "d"]);
  });
});

describe("scorer edge cases", () => {
  it("returns empty list for empty scan", () => {
    expect(scoreVault({ root: dir, notes: [] })).toEqual([]);
  });

  it("respects limit", async () => {
    for (let i = 0; i < 8; i++) {
      await writeFile(path.join(dir, `n${i}.md`), "# n\n");
    }
    const scan = await scanVault(dir);
    const items = scoreVault(scan, { now: new Date(), staleDays: 0, limit: 3 });
    expect(items.length).toBe(3);
  });

  it("excludes fresh, linked, reviewed notes", async () => {
    await writeFile(path.join(dir, "fresh.md"), "---\nreviewed: 2026-12-05\n---\n# fresh\nLinks to [[fresh]]\n");
    const scan = await scanVault(dir);
    const items = scoreVault(scan, { now: new Date(), staleDays: 30 });
    // self-link counts as linked; reviewed; fresh -> excluded
    expect(items.find(i => i.path === "fresh.md")).toBeUndefined();
  });
});

describe("proof edge cases", () => {
  it("reason mentions never reviewed when no lastReview", () => {
    const item: ActionItem = { id: "x.md", path: "x.md", score: 1, stalenessDays: 5, linkCount: 0, inbound: 0, outbound: 0, lastReview: null, reviewed: false, stale: false, unlinked: true, unreviewed: true, reasons: [] };
    const p = buildProof(item);
    expect(p.reason).toContain("never reviewed");
    expect(formatProofLine(p)).toContain("never");
  });
});

describe("fix edge cases", () => {
  const item = (p: string): ActionItem => ({ id: p, path: p, score: 1, stalenessDays: 1, linkCount: 0, inbound: 0, outbound: 0, lastReview: null, reviewed: false, stale: true, unlinked: true, unreviewed: true, reasons: [] });

  it("mark-reviewed is idempotent when date unchanged", async () => {
    await writeFile(path.join(dir, "n.md"), "---\nlast_reviewed: 2026-12-05\n---\n# n\n");
    const r = await applyFix(dir, item("n.md"), "mark-reviewed", { now: new Date("2026-12-05") });
    expect(r.changed).toBe(false);
  });

  it("add-review-tag is idempotent", async () => {
    await writeFile(path.join(dir, "n.md"), "---\ntags: [reviewed]\n---\n# n\n");
    const r = await applyFix(dir, item("n.md"), "add-review-tag");
    expect(r.changed).toBe(false);
  });

  it("create-backlink-stub for nested path uses basename", async () => {
    await mkdir(path.join(dir, "sub"), { recursive: true });
    await writeFile(path.join(dir, "sub", "deep.md"), "# deep\n");
    const r = await applyFix(dir, item("sub/deep.md"), "create-backlink-stub");
    expect(r.changed).toBe(true);
    const stub = await readFile(path.join(dir, "_backlinks", "deep-backlink.md"), "utf8");
    expect(stub).toContain("[[sub/deep]]");
  });
});
