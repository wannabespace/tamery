# Domain glossary

Tamery is an AI desktop and web app for database connections. Use these terms in UI copy, docs and names, never the avoided synonyms; each term's rules live in the file it points to.

- **Connection**: named, typed pointer to a database; metadata only, never the raw string. _Avoid_: database, data source.
- **Connection String**: full URL with credentials (`security.md` → Connection strings). _Avoid_: credentials, DSN, URL.
- **SyncType**: `Cloud`, `CloudWithoutSecrets`, `CloudWithoutConnectionString`, shown as **Full**, **No password**, **Metadata only**. _Avoid_: sync mode, cloud mode.
- **Collections**: client data in TanStack DB collections persisted to SQLite (`architecture.md` → Collections and sync).
- **Machine**: `tamery machine` (`apps/cli`), or the desktop app (`startMachine`), running the user's saved connections on its computer for an allowed browser or desktop app (`security.md` → Machine). _Avoid_: bridge, local proxy, agent, daemon, environment, runner.
- **Provider**: a service over a `ConnectionType` with its own fields and mark, same dialect (Turso, Cloudflare D1, MongoDB Atlas, MotherDuck); never decides how a query runs. _Avoid_: vendor, service, host (in UI copy).
- **AI provider**: one row in **Settings → Providers** the chat can answer with (an API key, a custom endpoint, a coding agent, Tamery credits), tried in the user's order (`chat.md` → AI providers). Always "AI provider" or, inside AI settings and the chat, "provider", never a database Provider. _Avoid_: connection, integration, account, backend.
- **Workspace**: named group of connections (`security.md` → Workspaces and roles). _Avoid_: organization (in UI copy), team, project.
- **Team**: the plan paying for Pro per Seat, owned by the payer, never a workspace (`architecture.md` → Permissions). _Avoid_: organization, group, workspace plan.
- **Seat**: a Team's grant of Pro to one email. _Avoid_: license, member, invite.
- **Share**: public read-only link to one table's view (`security.md` → Shares). _Avoid_: publish, embed, public table.
- **Tab**: every view inside a connection resource: `table`, `runner`, `chat`, `definitions`, `visualizer`. _Avoid_: page, view, screen.
- **Navigator**: the connection's only sidebar.
- **Approval mode**: per device; **Ask** (default) waits for **Run** on each change, **Auto** runs what the judge (Jev) is sure matches the request and **skips** the rest. Reads always run. _Avoid_: YOLO mode, autopilot.
- **SQL run**: a statement run from the chat composer with a leading `!`, no approval. _Avoid_: bash mode, shell.
- **Local skill**: a skill or command from the user's home folder on the computer the connection runs on, offered in the chat `/` menu; never synced. _Avoid_: plugin, prompt.
- **Subagent**: a child chat the chat agent starts for one task (`chat.md` → Tools and approvals). _Avoid_: worker, child agent.
- **Schema note**: a user fact about a database its schema does not say (`chat.md` → Untrusted data). _Avoid_: annotation, memory, semantic layer (in UI copy).

## Naming

- On MongoDB the UI says collection, field, document: take nouns from `getCapabilities(dialect).names`, never a literal "table", "column" or "row". Code keeps table, column, row.
- User-facing tab names: **Query** for `runner`, **Schema** for `definitions`.
