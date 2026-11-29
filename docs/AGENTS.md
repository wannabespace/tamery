# Documentation project instructions

## About this project

- MDX pages with YAML frontmatter, rendered by `apps/docs`; nav in `docs.json`.
- `keywords` frontmatter: search-only synonyms not in the title or description (`erd`); omit when none fit.

## Terminology

Domain terms: `.agents/rules/domain.md`.

## Style preferences

- English, for a Tamery user; the shortest path to finishing the task.
- Open with what it does and how to open it; numbered setup steps, tables for choices.
- Only shipped behavior verified in code; no internals or future features.
- One home per topic, linked; warnings beside their action.
- Active voice, "you", one idea per sentence, plain and specific: no reflexive triples, filler advice or clever titles; titles are the feature's name.
- No em dashes; sentence case headings; **bold** UI; code format for files, commands, paths, code.
- Link pages with `<Cards>` + `<Card href="/path" />` (title from its frontmatter).
