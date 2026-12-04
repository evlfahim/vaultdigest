import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import type { ActionItem } from "./scorer.js";

export type FixType = "open" | "add-review-tag" | "create-backlink-stub" | "mark-reviewed";

export interface FixResult {
  fix: FixType;
  path: string; // vault-relative path affected
  changed: boolean;
  before: string | null; // previous content (null if file created)
  after: string | null; // new content (null if no file change)
  diff: string; // human-readable one-line diff
  note?: string; // extra info (e.g. stub path)
}

function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function ensureFrontmatter(raw: string): { fm: string; body: string } {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (m) return { fm: m[1], body: raw.slice(m[0].length) };
  return { fm: "", body: raw };
}

function setFrontmatterField(fm: string, key: string, value: string): string {
  const lines = fm ? fm.split(/\r?\n/) : [];
  const re = new RegExp(`^${key}\\s*:`);
  const idx = lines.findIndex((l) => re.test(l));
  if (idx >= 0) lines[idx] = `${key}: ${value}`;
  else lines.push(`${key}: ${value}`);
  return lines.join("\n");
}

function addTagToFrontmatter(fm: string, tag: string): string {
  const lines = fm ? fm.split(/\r?\n/) : [];
  const idx = lines.findIndex((l) => /^tags\s*:/.test(l));
  if (idx >= 0) {
    const m = lines[idx].match(/^tags\s*:\s*(.*)$/);
    const raw = (m?.[1] ?? "").trim();
    if (raw.startsWith("[")) {
      const inner = raw.replace(/^\[|\]$/g, "");
      const tags = inner.split(/,/).map((t) => t.trim().replace(/^#/, "")).filter(Boolean);
      if (!tags.includes(tag)) tags.push(tag);
      lines[idx] = `tags: [${tags.join(", ")}]`;
    } else if (raw) {
      const tags = raw.split(/[,\s]+/).map((t) => t.trim().replace(/^#/, "")).filter(Boolean);
      if (!tags.includes(tag)) tags.push(tag);
      lines[idx] = `tags: [${tags.join(", ")}]`;
    } else {
      lines[idx] = `tags: [${tag}]`;
    }
  } else {
    lines.push(`tags: [${tag}]`);
  }
  return lines.join("\n");
}

function render(fm: string, body: string): string {
  if (!fm.trim()) return body;
  return `---\n${fm}\n---\n${body.startsWith("\n") ? body.slice(1) : body}`;
}

export async function applyFix(
  vaultRoot: string,
  item: ActionItem,
  fix: FixType,
  opts: { now?: Date } = {}
): Promise<FixResult> {
  const now = opts.now ?? new Date();
  const abs = path.join(vaultRoot, item.path);

  if (fix === "open") {
    return { fix, path: item.path, changed: false, before: null, after: null, diff: `open ${item.path}` };
  }

  if (fix === "mark-reviewed") {
    const raw = await readFile(abs, "utf8");
    const { fm, body } = ensureFrontmatter(raw);
    const date = todayIso(now);
    const newFm = setFrontmatterField(fm, "last_reviewed", date);
    const after = render(newFm, body);
    if (after === raw) return { fix, path: item.path, changed: false, before: raw, after, diff: "no change" };
    await writeFile(abs, after, "utf8");
    return { fix, path: item.path, changed: true, before: raw, after, diff: `last_reviewed: ${date}` };
  }

  if (fix === "add-review-tag") {
    const raw = await readFile(abs, "utf8");
    const { fm, body } = ensureFrontmatter(raw);
    const newFm = addTagToFrontmatter(fm, "reviewed");
    const after = render(newFm, body);
    if (after === raw) return { fix, path: item.path, changed: false, before: raw, after, diff: "no change" };
    await writeFile(abs, after, "utf8");
    return { fix, path: item.path, changed: true, before: raw, after, diff: "added tag: reviewed" };
  }

  if (fix === "create-backlink-stub") {
    const stubDir = path.join(vaultRoot, "_backlinks");
    await mkdir(stubDir, { recursive: true });
    const base = item.path.replace(/\.md$/i, "").split("/").pop() ?? "note";
    const stubRel = `_backlinks/${base}-backlink.md`;
    const stubAbs = path.join(vaultRoot, stubRel);
    const linkTarget = item.path.replace(/\.md$/i, "");
    const content = `---\ntags: [backlink-stub]\n---\n\nBacklink stub for [[${linkTarget}]].\n`;
    try {
      await readFile(stubAbs, "utf8");
      return { fix, path: stubRel, changed: false, before: null, after: null, diff: "stub already exists", note: stubRel };
    } catch {
      await writeFile(stubAbs, content, "utf8");
      return { fix, path: stubRel, changed: true, before: null, after: content, diff: `created ${stubRel}`, note: stubRel };
    }
  }

  throw new Error(`unknown fix: ${fix}`);
}
