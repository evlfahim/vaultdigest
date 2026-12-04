import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, readFile, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { applyFix } from "../src/core/fixes.js";
import type { ActionItem } from "../src/core/scorer.js";

function item(p: string): ActionItem {
  return { id: p, path: p, score: 1, stalenessDays: 10, linkCount: 0, inbound: 0, outbound: 0, lastReview: null, reviewed: false, stale: true, unlinked: true, unreviewed: true, reasons: [] };
}

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "vaultdigest-fix-"));
  await writeFile(path.join(dir, "note.md"), "# Note\n\nBody.\n", "utf8");
});
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

describe("applyFix", () => {
  it("open is a no-op", async () => {
    const r = await applyFix(dir, item("note.md"), "open");
    expect(r.changed).toBe(false);
    expect(r.fix).toBe("open");
  });

  it("mark-reviewed adds last_reviewed frontmatter", async () => {
    const r = await applyFix(dir, item("note.md"), "mark-reviewed", { now: new Date("2026-12-05") });
    expect(r.changed).toBe(true);
    const after = await readFile(path.join(dir, "note.md"), "utf8");
    expect(after).toContain("last_reviewed: 2026-12-05");
  });

  it("add-review-tag adds reviewed tag", async () => {
    const r = await applyFix(dir, item("note.md"), "add-review-tag");
    expect(r.changed).toBe(true);
    const after = await readFile(path.join(dir, "note.md"), "utf8");
    expect(after).toContain("reviewed");
  });

  it("create-backlink-stub creates stub file", async () => {
    const r = await applyFix(dir, item("note.md"), "create-backlink-stub");
    expect(r.changed).toBe(true);
    const stub = await readFile(path.join(dir, "_backlinks", "note-backlink.md"), "utf8");
    expect(stub).toContain("[[note]]");
  });

  it("create-backlink-stub is idempotent", async () => {
    await applyFix(dir, item("note.md"), "create-backlink-stub");
    const r = await applyFix(dir, item("note.md"), "create-backlink-stub");
    expect(r.changed).toBe(false);
  });
});
