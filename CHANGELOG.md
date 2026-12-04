# Changelog

## 0.1.0

Initial release.

- Vault scanner: walks `.md` files, parses frontmatter, extracts wikilinks/tags, records mtime and review markers
- Heuristic scorer: ranks stale/unlinked/unreviewed notes (staleness × link count × review gap), returns top 5
- Proof builder: per-action path, age, link count, last review, one-line reason
- One-click fixes: open note, add review tag, create backlink stub, mark reviewed — pure file operations returning a diff
- CLI (`vaultdigest scan` / `vaultdigest fix`) with markdown and JSON output
- Local web UI with fix buttons and a before/after proof panel, served by a tiny Node server with a local JSON API
- Plugin-ready core (`src/core/`) with no Obsidian imports
- Test suite (scanner, scorer, proof, fixes, CLI, web, edge cases) and CI workflow
