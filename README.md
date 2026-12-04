# VaultDigest

Local-first vault digest: scans an Obsidian vault for **stale**, **unlinked** and **unreviewed** notes and turns them into a 5-item action list with proof and one-click fixes — instead of a passive graph view.

No API keys, no network, no telemetry. Pure Node/TypeScript.

## Install

```bash
npm install
npm run build
npm link   # optional: puts `vaultdigest` on your PATH
```

Requires Node >= 18.

## CLI

```bash
# Scan a vault (markdown output, top 5)
vaultdigest scan --vault /path/to/vault

# JSON output, custom limit / stale threshold
vaultdigest scan --vault /path/to/vault --format json --limit 5 --stale-days 30

# Apply a one-click fix (id = vault-relative note path)
vaultdigest fix "notes/foo.md" --vault /path/to/vault --fix mark-reviewed
```

Fix types: `open`, `add-review-tag`, `create-backlink-stub`, `mark-reviewed`.

Useful for cron/CI: `vaultdigest scan --vault ~/vault --format json`.

## Web UI

```bash
vaultdigest web --vault /path/to/vault --port 4173
```

Then open the printed URL (default `http://127.0.0.1:4173/`). The page lists the 5 actions with fix buttons and a proof panel (path, age, link count, last review, one-line reason, before/after diff after a fix).

Local JSON API (no framework):

- `GET /api/actions?vault=<path>&limit=5&staleDays=30` — action list with proofs
- `POST /api/fix` — body `{ "vault": "<path>", "path": "<note>", "fix": "<type>" }`
- `GET /api/health` — liveness check

## How it works

- **Scanner** walks `.md` files, parses frontmatter, extracts wikilinks/tags, records mtime and review markers.
- **Scorer** ranks notes by a local heuristic (staleness × link count × review gap) and returns the top 5.
- **Proof builder** emits per-action proof: path, age, link count, last review, one-line reason.
- **Fixes** are pure file operations (frontmatter edits, backlink stub creation) returning a diff.

Core logic lives in `src/core/` as pure functions over a vault path — no Obsidian imports.

## Wrapping as an Obsidian plugin

The core is plugin-ready: `src/core/` has no Obsidian imports. To ship as an Obsidian plugin:

1. Keep `src/core/` as the single source of truth (scan, score, proof, fixes).
2. In the plugin, call the same functions directly (bundle the compiled `dist/core/`) or shell out to the bundled CLI (`vaultdigest scan --vault <vault> --format json`) and render the result in a sidebar/ribbon view.
3. One-click fixes map 1:1 to `applyFix(vault, item, fix)` — the plugin can call it in-process and show the returned diff as a toast/modal.
4. The web UI (`src/web/`) is a reference implementation of the same API; the plugin can reuse the JSON shape (`/api/actions`, `/api/fix`) for its view model.

## Development

```bash
npm test          # vitest
npm run typecheck # tsc --noEmit
npm run lint      # eslint
npm run build     # tsc + copy web assets
```

## License

MIT
