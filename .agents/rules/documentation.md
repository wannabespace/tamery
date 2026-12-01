# Documentation rules

Docs are MDX in `docs/` (built by `apps/docs`), nav `docs/docs.json`, style `docs/AGENTS.md`.

- **Update in the same task** what a user sees or does, and anything a page quotes (label, shortcut, limit, default, URL): grep `docs/` for the old value. Register new pages in `docs.json`. Skip refactors, tests, tooling and CI unless asked.

## Release notes

- Publish ToDesktop drafts in version order: a draft is tagged only on publish, so out of order the notes repeat.
- The what's-new card needs a 16:9 1600×900 image asset on the `v<version>` release (not in the body); the body's first paragraph is its line.
