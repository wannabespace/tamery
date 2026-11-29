# Documentation style

Where docs live and when to update them: `.agents/rules/documentation.md`. Terms: `.agents/rules/domain.md`.

- `keywords` frontmatter holds search-only synonyms not in the title or description (`erd`); omit it when none fit.
- English, for a Tamery user; the shortest path to finishing the task.
- Open with what it does and how to open it; numbered setup steps, tables for choices.
- Only shipped behavior verified in code; no internals or future features.
- One home per topic, linked; warnings beside their action.
- Active voice, "you", one idea per sentence, plain and specific: no reflexive triples, filler advice or clever titles; titles are the feature's name.
- No em dashes; sentence case headings; **bold** UI; code format for files, commands, paths, code.
- Link pages with `<Cards>` + `<Card href="/path" />` (title from its frontmatter).
