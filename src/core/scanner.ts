import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

export interface NoteLink {
  target: string; // link target as written (without alias)
  raw: string;
}

export interface Note {
  path: string; // vault-relative posix path
  absolutePath: string;
  mtimeMs: number;
  frontmatter: Record<string, string>;
  links: NoteLink[];
  tags: string[];
  lastReview: string | null; // ISO date or null
  reviewed: boolean;
}

export interface VaultScan {
  root: string;
  notes: Note[];
}

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;
const LINK_RE = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/g;
const TAG_RE = /(?<![\w/])#([A-Za-z0-9_/-]+)/g;

function parseFrontmatter(raw: string): { data: Record<string, string>; body: string } {
  const m = raw.match(FRONTMATTER_RE);
  if (!m) return { data: {}, body: raw };
  const data: Record<string, string> = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (kv) data[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, "");
  }
  return { data, body: raw.slice(m[0].length) };
}

function extractLinks(body: string): NoteLink[] {
  const links: NoteLink[] = [];
  for (const m of body.matchAll(LINK_RE)) {
    links.push({ target: m[1].trim(), raw: m[0] });
  }
  return links;
}

function extractTags(body: string, frontmatter: Record<string, string>): string[] {
  const tags = new Set<string>();
  const fmTags = frontmatter.tags;
  if (fmTags) {
    for (const t of fmTags.replace(/^\[|\]$/g, "").split(/[,\s]+/)) {
      const clean = t.trim().replace(/^#/, "");
      if (clean) tags.add(clean);
    }
  }
  for (const m of body.matchAll(TAG_RE)) tags.add(m[1]);
  return [...tags].sort();
}

function findReview(frontmatter: Record<string, string>): string | null {
  const candidates = [frontmatter.reviewed, frontmatter.last_reviewed, frontmatter.lastReviewed, frontmatter.review_date];
  for (const c of candidates) {
    if (c && /^\d{4}-\d{2}-\d{2}/.test(c)) return c.slice(0, 10);
  }
  return null;
}

async function walk(dir: string, root: string, out: string[]): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    if (e.name.startsWith(".")) continue; // skip hidden dirs/files
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      await walk(full, root, out);
    } else if (e.isFile() && e.name.toLowerCase().endsWith(".md")) {
      out.push(full);
    }
  }
}

export async function scanVault(root: string): Promise<VaultScan> {
  const absRoot = path.resolve(root);
  const files: string[] = [];
  await walk(absRoot, absRoot, files);
  const notes: Note[] = [];
  for (const file of files.sort()) {
    const raw = await readFile(file, "utf8");
    const st = await stat(file);
    const { data, body } = parseFrontmatter(raw);
    const links = extractLinks(body);
    const tags = extractTags(body, data);
    const lastReview = findReview(data);
    notes.push({
      path: path.relative(absRoot, file).split(path.sep).join("/"),
      absolutePath: file,
      mtimeMs: st.mtimeMs,
      frontmatter: data,
      links,
      tags,
      lastReview,
      reviewed: lastReview !== null || tags.includes("reviewed")
    });
  }
  return { root: absRoot, notes };
}
