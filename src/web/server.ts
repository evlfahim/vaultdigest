import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scanVault } from "../core/scanner.js";
import { scoreVault, type ActionItem } from "../core/scorer.js";
import { buildProofs } from "../core/proof.js";
import { applyFix, type FixType } from "../core/fixes.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "public");

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

function sendJson(res: http.ServerResponse, status: number, body: unknown) {
  const data = JSON.stringify(body, null, 2);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(data);
}

function sendText(res: http.ServerResponse, status: number, body: string, type = "text/plain; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(body);
}

async function readBody(req: http.IncomingMessage): Promise<string> {
  let data = "";
  for await (const chunk of req) data += chunk;
  return data;
}

async function getActions(vault: string, limit: number, staleDays: number) {
  const scan = await scanVault(vault);
  const items = scoreVault(scan, { limit, staleDays });
  const proofs = buildProofs(items);
  return { vault, generatedAt: new Date().toISOString(), items: proofs, scores: items.map(i => i.score) };
}

export function createServer(defaultVault: string) {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      const vault = path.resolve(url.searchParams.get("vault") ?? defaultVault);

      if (url.pathname === "/api/actions" && req.method === "GET") {
        const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") ?? 5) || 5));
        const staleDays = Number(url.searchParams.get("staleDays") ?? 30) || 30;
        const data = await getActions(vault, limit, staleDays);
        return sendJson(res, 200, data);
      }

      if (url.pathname === "/api/fix" && req.method === "POST") {
        const body = JSON.parse(await readBody(req) || "{}");
        const v = path.resolve(body.vault ?? defaultVault);
        const fix = body.fix as FixType;
        const valid: FixType[] = ["open", "add-review-tag", "create-backlink-stub", "mark-reviewed"];
        if (!valid.includes(fix)) return sendJson(res, 400, { error: `unknown fix "${fix}"` });
        if (!body.path) return sendJson(res, 400, { error: "path required" });
        const scan = await scanVault(v);
        const items = scoreVault(scan, { limit: 1000 });
        const item: ActionItem | undefined =
          items.find((i) => i.id === body.path || i.path === body.path) ??
          (() => {
            const note = scan.notes.find((n) => n.path === body.path);
            if (!note) return undefined;
            return {
              id: note.path, path: note.path, score: 0, stalenessDays: 0, linkCount: 0,
              inbound: 0, outbound: note.links.length, lastReview: note.lastReview,
              reviewed: note.reviewed, stale: false, unlinked: false, unreviewed: !note.reviewed,
              reasons: []
            } as ActionItem;
          })();
        if (!item) return sendJson(res, 404, { error: `note not found: ${body.path}` });
        const result = await applyFix(v, item, fix);
        return sendJson(res, 200, { result });
      }

      if (url.pathname === "/api/health" && req.method === "GET") {
        return sendJson(res, 200, { ok: true });
      }

      // static files
      let rel = url.pathname === "/" ? "/index.html" : url.pathname;
      const filePath = path.join(PUBLIC_DIR, rel);
      if (!filePath.startsWith(PUBLIC_DIR)) return sendText(res, 403, "forbidden");
      try {
        const data = await readFile(filePath);
        const ext = path.extname(filePath);
        return sendText(res, 200, data.toString("utf8"), MIME[ext] ?? "application/octet-stream");
      } catch {
        return sendText(res, 404, "not found");
      }
    } catch (err) {
      return sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
    }
  });
}

export async function startServer(opts: { vault: string; port: number; host?: string }) {
  const server = createServer(opts.vault);
  await new Promise<void>((resolve) => server.listen(opts.port, opts.host ?? "127.0.0.1", resolve));
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : opts.port;
  return { server, port, url: `http://127.0.0.1:${port}/` };
}
