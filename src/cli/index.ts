#!/usr/bin/env node
import { Command } from "commander";
import path from "node:path";
import { scanVault } from "../core/scanner.js";
import { scoreVault, type ActionItem } from "../core/scorer.js";
import { buildProofs, formatProofLine } from "../core/proof.js";
import { applyFix, type FixType } from "../core/fixes.js";
import { startServer } from "../web/server.js";

const program = new Command();

program
  .name("vaultdigest")
  .description("Local-first vault digest: stale, unlinked and unreviewed notes into a 5-item action list with proof")
  .version("0.1.0");

program
  .command("scan")
  .description("Scan a vault and print the top action items")
  .option("--vault <path>", "vault root path", ".")
  .option("--format <fmt>", "output format: md | json", "md")
  .option("--limit <n>", "max items", "5")
  .option("--stale-days <n>", "stale threshold in days", "30")
  .action(async (opts) => {
    const vault = path.resolve(opts.vault);
    const scan = await scanVault(vault);
    const items = scoreVault(scan, { staleDays: Number(opts.staleDays), limit: Number(opts.limit) });
    const proofs = buildProofs(items);

    if (opts.format === "json") {
      console.log(JSON.stringify({ vault, generatedAt: new Date().toISOString(), items: proofs }, null, 2));
      return;
    }
    if (items.length === 0) {
      console.log("No stale, unlinked or unreviewed notes. Vault is healthy.");
      return;
    }
    console.log(`# VaultDigest — ${items.length} action${items.length === 1 ? "" : "s"} (${vault})\n`);
    proofs.forEach((p, i) => {
      console.log(`## ${i + 1}. ${p.path}`);
      console.log(`- score: ${items[i].score}`);
      console.log(`- ${formatProofLine(p)}`);
      console.log(`- flags: ${p.flags.join(", ") || "none"}`);
      console.log(`- fix: vaultdigest fix "${p.path}" --vault "${vault}" --fix <open|add-review-tag|create-backlink-stub|mark-reviewed>\n`);
    });
  });

program
  .command("fix")
  .description("Apply a one-click fix to a note (id = vault-relative path)")
  .argument("<id>", "vault-relative note path (e.g. notes/foo.md)")
  .option("--vault <path>", "vault root path", ".")
  .option("--fix <type>", "fix type", "mark-reviewed")
  .action(async (id, opts) => {
    const vault = path.resolve(opts.vault);
    const fix = opts.fix as FixType;
    const valid: FixType[] = ["open", "add-review-tag", "create-backlink-stub", "mark-reviewed"];
    if (!valid.includes(fix)) {
      console.error(`unknown fix "${fix}". Valid: ${valid.join(", ")}`);
      process.exit(1);
    }
    const scan = await scanVault(vault);
    const items = scoreVault(scan, { limit: 1000 });
    const item: ActionItem | undefined =
      items.find((i) => i.id === id || i.path === id) ??
      // fall back: build a minimal item from the note even if it doesn't score
      (() => {
        const note = scan.notes.find((n) => n.path === id);
        if (!note) return undefined;
        return {
          id: note.path, path: note.path, score: 0, stalenessDays: 0, linkCount: 0,
          inbound: 0, outbound: note.links.length, lastReview: note.lastReview,
          reviewed: note.reviewed, stale: false, unlinked: false, unreviewed: !note.reviewed,
          reasons: []
        } as ActionItem;
      })();
    if (!item) {
      console.error(`note not found: ${id}`);
      process.exit(1);
    }
    const result = await applyFix(vault, item, fix);
    console.log(`${result.fix}: ${result.diff}`);
    if (result.note) console.log(`note: ${result.note}`);
    if (result.changed) console.log("changed: yes");
    else console.log("changed: no");
  });

program
  .command("web")
  .description("Start the local web UI")
  .option("--vault <path>", "vault root path", ".")
  .option("--port <n>", "port", "4317")
  .option("--host <host>", "host", "127.0.0.1")
  .action(async (opts) => {
    const vault = path.resolve(opts.vault);
    const { url } = await startServer({ vault, port: Number(opts.port), host: opts.host });
    console.log(`VaultDigest web UI: ${url}`);
    console.log(`Vault: ${vault}`);
    console.log("Press Ctrl+C to stop.");
  });

program.parseAsync().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
