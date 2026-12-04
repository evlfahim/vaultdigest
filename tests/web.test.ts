import { describe, it, expect, beforeAll, afterAll } from "vitest";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "../src/web/server.js";
import type { Server } from "node:http";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixture = path.join(__dirname, "fixtures", "vault");

describe("web server", () => {
  let server: Server;
  let base: string;

  beforeAll(async () => {
    server = createServer(fixture);
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;
    base = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await new Promise((r) => server.close(r));
  });

  it("serves index.html", async () => {
    const res = await fetch(`${base}/`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("VaultDigest");
  });

  it("GET /api/actions returns items", async () => {
    const res = await fetch(`${base}/api/actions?limit=5`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data.items)).toBe(true);
    expect(data.items.length).toBeGreaterThan(0);
    expect(data.items[0]).toHaveProperty("path");
    expect(data.items[0]).toHaveProperty("reason");
  });

  it("POST /api/fix mark-reviewed works", async () => {
    const res = await fetch(`${base}/api/actions?limit=1`);
    const { items } = await res.json();
    const target = items[0].path;
    const fixRes = await fetch(`${base}/api/fix`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: target, fix: "open" })
    });
    expect(fixRes.status).toBe(200);
    const data = await fixRes.json();
    expect(data.result.fix).toBe("open");
  });

  it("rejects unknown fix", async () => {
    const res = await fetch(`${base}/api/fix`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: "x.md", fix: "bogus" })
    });
    expect(res.status).toBe(400);
  });
});
