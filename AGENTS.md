# Agent instructions

Index only: rules live in `.agents/rules/`. Read the rule files a task touches before coding, never this index alone; update a rule file in the task that changes what it describes.

## Rule files

| File | Read before / update when |
| --- | --- |
| [domain.md](.agents/rules/domain.md) | Naming anything user-facing; Connections, Workspaces, Tabs, Navigator, SyncType, collections, sync/GC |
| [monorepo.md](.agents/rules/monorepo.md) | Adding, moving or renaming an app or package; commands, local URLs, services, browser workflow |
| [architecture.md](.agents/rules/architecture.md) | Feature modules, library choice, state, queries, machinery a dependency owns; API layer, ORM, auth, secrets, runtime, styles |
| [api.md](.agents/rules/api.md) | API procedures, oRPC middleware, routers, env vars, encryption-secret paths |
| [dialects.md](.agents/rules/dialects.md) | Anything per database engine: `createQuery`, capability gates, per-dialect options, catalog columns |
| [ui.md](.agents/rules/ui.md) | Any UI, before the first className |
| [code-style.md](.agents/rules/code-style.md) | Non-trivial code; lint/format failures |
| [documentation.md](.agents/rules/documentation.md) | Finishing user-visible changes, public APIs, terminology; doc locations, nav |

A new rule file gets an H1 and a row here; this table is the only when-to-read.

## Design decisions go in the skill

Record every UI pattern, motion recipe, kit gotcha or design decision in its `tamery-ui` topic file, same task, even when no rule changes. Its `SKILL.md` stays hard rules + index.

## Always applies

- **Improvement ideas go in GitHub Issues** (`enhancement`, or `needs-triage` when unsure), never only in chat or a PR; a rejected one closes as `wontfix` with the reason.
- **A comment is a warning or it does not exist** (repo-wide): only for a constraint the code hides that an innocent edit would break (dialect or platform trap, race or ordering, lint/type escape reason, sync-with-that-file pointer, security invariant, non-obvious contract), and never when the code visibly enforces it. Rationale, what code does, history, section headers: names or nowhere. Lint enforces it: `tamery/no-comments` (`oxc.comments.ts`) rejects every comment but lint/TS directives, so a kept warning sits directly under `// oxlint-disable-next-line tamery/no-comments`, and a lint escape's reason goes in its directive (`-- reason`).
- **Write as little code as possible**: reuse, extend a file before creating one, delete more than you add; nothing speculative, no branches for impossible states; solve the given task only.
- **Simplest mechanism that works**: library options and built-ins over hand-rolled machinery; when a fix grows guards to defend itself, take the plainer mechanism and accept a documented edge.
- **Rules are source of truth**: fix a stale claim in the same task; never duplicate a rule (cross-reference) or inline one here. Rules hold project-level knowledge only (decisions, domain terms, constraints invisible in code) with their reason; never history or details the code shows.
- **Any UI change re-checks its stand-ins**: the boot shell (`apps/app/src/shell.tsx`, one per layout) and every `*-skeleton.tsx` copy the chrome; mirror the change in the same task, shared classes from the exported consts (`tamery-ui` patterns → Boot shell).
- **Docs stay true to the app**: a change a user can see or do updates `docs/` in the same task (`documentation.md`).
- **Every new user action is tracked**: a new or changed mutation, command, toggle or AI request ships its PostHog event (`architecture.md` → Analytics).
- **Every review ask runs the `thermo-nuclear-code-quality-review` skill** first and holds the work to its approval bar.

## Agent skills

### Issue tracker

GitHub Issues via `gh`: `docs/agents/issue-tracker.md`.

### Triage labels

`docs/agents/triage-labels.md`.

### Domain docs

Single-context, one root `GLOSSARY.md` + `docs/adr/`: `docs/agents/domain.md`.
