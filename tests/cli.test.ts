import { describe, it, expect } from "vitest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import os from "node:os";
import { mkdtemp, cp, readFile, rm } from "node:fs/promises";

const run = promisify(execFile);
const root = path.resolve(__dirname, "..");

async function cli(args: string[]) {
  return run("npx", ["tsx", "src/cli/index.ts", ...args], { cwd: root });
}

describe("cli", () => {
  it("scan outputs markdown", async () => {
    const { stdout } = await cli(["scan", "--vault", "tests/fixtures/vault", "--format", "md"]);
    expect(stdout).toContain("VaultDigest");
  }, 30000);

  it("scan outputs json", async () => {
    const { stdout } = await cli(["scan", "--vault", "tests/fixtures/vault", "--format", "json"]);
    const parsed = JSON.parse(stdout);
    expect(Array.isArray(parsed.items)).toBe(true);
  }, 30000);

  it("fix applies mark-reviewed", async () => {
    const tmp = await mkdtemp(path.join(os.tmpdir(), "vd-cli-"));
    try {
      await cp("tests/fixtures/vault", tmp, { recursive: true });
      const { stdout } = await cli(["fix", "beta.md", "--vault", tmp, "--fix", "mark-reviewed"]);
      expect(stdout).toContain("mark-reviewed");
      const content = await readFile(path.join(tmp, "beta.md"), "utf8");
      expect(content).toContain("last_reviewed:");
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  }, 30000);
});
