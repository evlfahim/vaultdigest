import type { Note, VaultScan } from "./scanner.js";

export interface ActionItem {
  id: string; // vault-relative path
  path: string;
  score: number;
  stalenessDays: number;
  linkCount: number;
  inbound: number;
  outbound: number;
  lastReview: string | null;
  reviewed: boolean;
  stale: boolean;
  unlinked: boolean;
  unreviewed: boolean;
  reasons: string[];
}

export interface ScorerOptions {
  now?: Date;
  staleDays?: number; // threshold for "stale" (default 30)
  limit?: number; // default 5
}

const DAY = 24 * 60 * 60 * 1000;

function noteKey(p: string): string {
  return p.replace(/\.md$/i, "");
}

function basename(p: string): string {
  const parts = p.split("/");
  return parts[parts.length - 1];
}

function linkMatches(target: string, note: Note): boolean {
  const t = target.replace(/\.md$/i, "");
  const key = noteKey(note.path);
  return t === key || t === basename(key) || t === note.path.replace(/\.md$/i, "");
}

function daysSince(ms: number, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - ms) / DAY));
}

export function scoreVault(scan: VaultScan, opts: ScorerOptions = {}): ActionItem[] {
  const now = opts.now ?? new Date();
  const staleThreshold = opts.staleDays ?? 30;
  const limit = opts.limit ?? 5;

  const inbound = new Map<string, number>();
  for (const note of scan.notes) {
    for (const link of note.links) {
      for (const other of scan.notes) {
        if (other.path === note.path) continue;
        if (linkMatches(link.target, other)) {
          inbound.set(other.path, (inbound.get(other.path) ?? 0) + 1);
        }
      }
    }
  }

  const items: ActionItem[] = [];
  for (const note of scan.notes) {
    const stalenessDays = daysSince(note.mtimeMs, now);
    const outbound = note.links.length;
    const inboundCount = inbound.get(note.path) ?? 0;
    const linkCount = outbound + inboundCount;
    const stale = stalenessDays >= staleThreshold;
    const unlinked = linkCount === 0;
    const unreviewed = !note.reviewed;

    if (!stale && !unlinked && !unreviewed) continue;

    const reviewGap = note.lastReview
      ? Math.max(0, Math.floor((now.getTime() - new Date(note.lastReview).getTime()) / DAY))
      : stalenessDays;

    // staleness x link-count x review-gap heuristic
    const score =
      (stalenessDays + 1) *
      (unlinked ? 3 : 1 + linkCount * 0.25) *
      (unreviewed ? 2 : 1 + reviewGap / 365);

    const reasons: string[] = [];
    if (stale) reasons.push(`stale: no edit for ${stalenessDays} days`);
    if (unlinked) reasons.push("unlinked: 0 inbound/outbound links");
    if (unreviewed) reasons.push(note.lastReview ? `unreviewed: last review ${note.lastReview}` : "unreviewed: no review marker");

    items.push({
      id: note.path,
      path: note.path,
      score: Math.round(score * 100) / 100,
      stalenessDays,
      linkCount,
      inbound: inboundCount,
      outbound,
      lastReview: note.lastReview,
      reviewed: note.reviewed,
      stale,
      unlinked,
      unreviewed,
      reasons
    });
  }

  items.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
  return items.slice(0, limit);
}
