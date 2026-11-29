# Documentation rules

Docs are MDX in `docs/` (`apps/docs`), nav `docs/docs.json`, style `docs/AGENTS.md`.

- **Update in the same task** for user-visible features, flows, CLI, MCP, connections, drivers, security, APIs, auth, billing, plans, settings, and anything a page quotes (label, shortcut, limit, default, URL): grep `docs/` for the old value. A renamed or removed concept changes everywhere. Register new pages in `docs.json`.
- **Skip** refactors, tests, tooling, CI, dev scripts; no docs for code-only work unless asked.
- Describe the product as it is now, no version notes.

## Release notes

- Publish ToDesktop drafts manually, in version order: a draft is tagged only on publish, so out of order the notes repeat.
- A what's-new card shows only for the release tagged `v<version>` with an image asset: a 16:9 1600×900 feature close-up attached before publishing (not in the body), and the body's first prose paragraph as its line; no image, no card.
