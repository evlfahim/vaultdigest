import type { ActionItem } from "./scorer.js";

export interface Proof {
  id: string;
  path: string;
  ageDays: number;
  linkCount: number;
  inbound: number;
  outbound: number;
  lastReview: string | null;
  reviewed: boolean;
  flags: string[];
  reason: string; // one-line justification
}

function flagList(item: ActionItem): string[] {
  const flags: string[] = [];
  if (item.stale) flags.push("stale");
  if (item.unlinked) flags.push("unlinked");
  if (item.unreviewed) flags.push("unreviewed");
  return flags;
}

function buildReason(item: ActionItem): string {
  const parts: string[] = [];
  if (item.stale) parts.push(`stale ${item.stalenessDays}d`);
  if (item.unlinked) parts.push("0 links");
  else parts.push(`${item.linkCount} link${item.linkCount === 1 ? "" : "s"}`);
  if (item.unreviewed) {
    parts.push(item.lastReview ? `last review ${item.lastReview}` : "never reviewed");
  } else if (item.lastReview) {
    parts.push(`reviewed ${item.lastReview}`);
  }
  return parts.join(", ");
}

export function buildProof(item: ActionItem): Proof {
  const flags = flagList(item);
  return {
    id: item.id,
    path: item.path,
    ageDays: item.stalenessDays,
    linkCount: item.linkCount,
    inbound: item.inbound,
    outbound: item.outbound,
    lastReview: item.lastReview,
    reviewed: item.reviewed,
    flags,
    reason: buildReason(item)
  };
}

export function buildProofs(items: ActionItem[]): Proof[] {
  return items.map(buildProof);
}

export function formatProofLine(p: Proof): string {
  const review = p.lastReview ?? "never";
  return `${p.path} — ${p.ageDays}d old, ${p.linkCount} links (${p.inbound} in / ${p.outbound} out), last review: ${review} — ${p.reason}`;
}
