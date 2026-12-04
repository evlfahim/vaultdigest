import { describe, it, expect } from "vitest";
import path from "node:path";
import { scanVault } from "../src/core/scanner.js";

const fixture = path.resolve(__dirname, "fixtures/vault");

describe("scanVault", () => {
  it("walks .md files recursively and skips hidden files", async () => {
    const scan = await scanVault(fixture);
    const paths = scan.notes.map(n => n.path).sort();
    expect(paths).toEqual(["alpha.md", "beta.md", "delta.md", "sub/gamma.md"]);
  });

  it("parses frontmatter, links, tags and review markers", async () => {
    const scan = await scanVault(fixture);
    const alpha = scan.notes.find(n => n.path === "alpha.md")!;
    expect(alpha.frontmatter.last_reviewed).toBe("2026-11-01");
    expect(alpha.links.map(l => l.target)).toEqual(["beta", "sub/gamma"]);
    expect(alpha.tags).toContain("project");
    expect(alpha.tags).toContain("todo");
    expect(alpha.lastReview).toBe("2026-11-01");
    expect(alpha.reviewed).toBe(true);
    expect(alpha.mtimeMs).toBeGreaterThan(0);
  });

  it("handles notes without frontmatter", async () => {
    const scan = await scanVault(fixture);
    const beta = scan.notes.find(n => n.path === "beta.md")!;
    expect(beta.frontmatter).toEqual({});
    expect(beta.links.map(l => l.target)).toEqual(["alpha"]);
    expect(beta.lastReview).toBeNull();
    expect(beta.reviewed).toBe(false);
  });

  it("detects review marker from frontmatter reviewed field", async () => {
    const scan = await scanVault(fixture);
    const gamma = scan.notes.find(n => n.path === "sub/gamma.md")!;
    expect(gamma.lastReview).toBe("2026-10-15");
    expect(gamma.reviewed).toBe(true);
  });
});
