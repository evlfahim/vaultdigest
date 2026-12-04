# VaultDigest

> A local-first vault digest that scans your Obsidian notes for stale, unlinked and unreviewed content and turns them into a 5-item action list with one-click fixes and proof, instead of a passive graph view.

Task: VaultDigest: local-first vault digest that turns stale, unlinked and unreviewed notes into a 5-item action list with proof; better than graph views by ending in one-click fixes, later an Obsidian plugin #obsidian #web _(idea from Jarvis)_

## Why it is better than what exists
- Enzyme: chat-first, no action list or one-click fixes
- obsidian-digest: LLM summary of new files, not vault hygiene
- obsidian-daily-digest: captures activity, not note health
- Graph views: show connections but never act on them

## Features
- Scan vault for stale notes (no edit > N days), unlinked notes (zero inbound/outbound links), and unreviewed notes (no review marker)
- Rank the worst 5 items by a local heuristic score (staleness x link-count x review gap)
- Each action shows proof: note path, age, link count, last review, and a one-line reason
- One-click fixes: open note, add review tag, create a backlink stub, or mark reviewed — all via vault file edits
- Local-first: pure Node/TypeScript, no API keys, no network, works offline
- Web UI (local static page) showing the action list with fix buttons and a before/after proof panel
- CLI (`vaultdigest`) for cron/CI use, output as markdown or JSON
- Plugin-ready core: pure functions over a vault path, UI/CLI are thin shells

## Stack
TypeScript + Node (commander), zero runtime deps for core; local web UI as a static page served by a tiny Node server (no framework)

## Becoming a plugin
Core logic lives in a separate `core/` package (scan, score, fix, proof) with no Obsidian imports; the Obsidian plugin is a thin wrapper that calls the same functions via a bundled CLI or IPC, mirroring how Enzyme separates its CLI from the plugin

## Steps
- [x] 1. Scaffold npm project: package.json, tsconfig, vitest, src/core and src/cli directories
- [x] 2. Implement vault scanner: walk .md files, parse frontmatter, extract links and tags, record mtime and review markers
- [x] 3. Implement heuristic scorer: rank stale/unlinked/unreviewed notes, return top 5 with reasons
- [ ] 4. Implement proof builder: per action, emit note path, age, link count, last review date, and one-line justification
- [ ] 5. Implement one-click fixes: open note, add review tag, create backlink stub, mark reviewed — each as a pure file operation returning a diff
- [ ] 6. Add CLI: `vaultdigest scan` (markdown/JSON output) and `vaultdigest fix <id>`
- [ ] 7. Add local web UI: tiny Node server serving a static page that lists the 5 actions with fix buttons and proof panel
- [ ] 8. Wire web UI to core via a local JSON API (no framework)
- [ ] 9. Write tests: scanner on fixture vault, scorer ranking, fix operations, proof output
- [ ] 10. Add CI workflow: typecheck, lint, tests on push
- [ ] 11. Write README: install, run CLI, run web UI, and how to wrap as an Obsidian plugin
