# Agent instructions

Index only: rules live in `.agents/rules/`. Read the rule files a task touches before coding, never this index alone; update a rule file in the task that changes what it describes.

## Rule files

| File | Read before / update when |
| --- | --- |
| [domain.md](.agents/rules/domain.md) | Naming anything user-facing; domain terms and their avoided synonyms |
| [monorepo.md](.agents/rules/monorepo.md) | Adding, moving or renaming an app or package; commands, local URLs, services, browser workflow |
| [architecture.md](.agents/rules/architecture.md) | Library choice, modules, core layout, startup graph, collections and sync, workspaces, permissions, auth, queries, tabs and routes, analytics, desktop processes |
| [api.md](.agents/rules/api.md) | API procedures, contracts, RPC errors, background work |
| [effect.md](.agents/rules/effect.md) | Any Effect code (API, packages, CLI, app): services, layers, database, failures, RPC handlers, tests |
| [security.md](.agents/rules/security.md) | Connection strings, TLS, SSH, Machine, desktop main and Electron, MCP server, device key, sign-in, proxy API, secrets and env vars, shares, workspace roles |
| [chat.md](.agents/rules/chat.md) | AI chat: models, streams, tools and approvals, attachments, usage, credits, own keys |
| [dialects.md](.agents/rules/dialects.md) | Anything per database engine: `createQuery`, capability gates, per-dialect options, catalog columns |
| [code-style.md](.agents/rules/code-style.md) | Non-trivial code; comments; lint/format failures |
| [documentation.md](.agents/rules/documentation.md) | Finishing user-visible changes, public APIs, terminology; doc locations, nav |
| [tamery-ui skill](.agents/skills/tamery-ui/SKILL.md) | Any UI: load it before the first className and read the topic files the task touches; its hard rules are review blockers |

A new rule file gets an H1 and a row here; this table is the only when-to-read.

## Design decisions go in the skill

A UI pattern, motion recipe, kit gotcha or design decision goes in its `tamery-ui` topic file only when the code cannot show it and the next UI change would get it wrong. Its `SKILL.md` stays hard rules + index.

## Always applies

- **Issues live in GitHub Issues via `gh`**: an improvement idea becomes an issue, never only chat or a PR; a rejected one closes as `wontfix` with the reason. Labels: `enhancement`, `needs-triage` (unsure), `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. `gh api` takes database ids (`--jq .id`), never `#number` or `node_id`; `#42` may be a PR.
- **Effect code is native Effect**, whoever writes it: an Effect primitive before hand-rolled machinery (`effect.md`).
- **A comment is a warning or it does not exist** (`code-style.md` → Comments).
- **Write as little code as possible**: reuse, extend a file before creating one, delete more than you add; nothing speculative, no branches for impossible states; solve the given task only.
- **Simplest mechanism that works**: library options and built-ins over hand-rolled machinery; when a fix grows guards to defend itself, take the plainer mechanism and accept a documented edge.
- **Rules are source of truth**: fix a stale claim in the same task; never duplicate a rule (cross-reference the owning file and heading) or inline one here. A rule file holds only rules a reviewer enforces and traps the code does not reveal, each with its reason; never history or descriptions of what the code does.
- **Adding to a doc is the last resort**: let a name, type, lint or test carry it first; an entry is one short bullet, never repeated lint, an incident or what one file shows. `scripts/check-agent-docs.ts` budgets have no headroom: an addition cuts as much elsewhere; a budget rises only when the person asks.
- **Any UI change re-checks its stand-ins**: the boot shell (`apps/app/src/shell.tsx`, one per layout) and every `*-skeleton.tsx` copy the chrome; mirror the change in the same task, shared classes from the exported consts, and confirm the shell still matches (`tamery-ui` patterns → Window chrome, Boot shell).
- **Docs stay true to the app**: a change a user can see or do updates `docs/` in the same task, and a new feature gets its home there (`documentation.md`).
- **Every new user action is tracked**: a new or changed mutation, command, toggle or AI request ships its PostHog event in the same task (`architecture.md` → Analytics).
- **Every review ask runs the `thermo-nuclear-code-quality-review` skill** first and holds the work to its approval bar.
