# Domain glossary

Use these terms in UI copy, docs and names, never the avoided synonyms.

- **Connection**: named, typed pointer to a database, never holding the raw string. _Avoid_: database, data source.
- **Connection String**: full URL with credentials (`security.md` → Connection strings). _Avoid_: credentials, DSN, URL.
- **SyncType**: `Cloud`, `CloudWithoutSecrets`, `CloudWithoutConnectionString`, shown as **Full**, **No password**, **Metadata only**. _Avoid_: sync mode, cloud mode.
- **Machine**: `tamery machine` or the desktop app running saved connections on its computer (`security.md` → Machine). _Avoid_: bridge, local proxy, agent, daemon, environment, runner.
- **Provider**: a service over a `ConnectionType` with its own fields and mark (Turso, D1); never decides how a query runs; never an **AI provider** (Settings → Providers). _Avoid_: vendor, service, host (in UI copy).
- **Workspace**: named group of connections (`security.md` → Workspaces and roles). _Avoid_: organization (in UI copy), team, project.
- **Team**: the plan paying for Pro per Seat, never a workspace (`architecture.md` → Permissions). _Avoid_: organization, group, workspace plan.
- **Seat**: a Team's grant of Pro to one email. _Avoid_: license, member, invite.
- **Share**: public read-only link to one table's view (`security.md` → Shares). _Avoid_: publish, embed, public table.
- **Tab**: every view inside a connection resource. _Avoid_: page, view, screen.
- **Approval mode**: per device, **Ask** (default) or **Auto**. _Avoid_: YOLO mode, autopilot.
- **SQL run**: a chat composer statement with a leading `!`. _Avoid_: bash mode, shell.
- **Local skill**: a skill or command from the user's home folder on the connection's computer; never synced. _Avoid_: plugin, prompt.
- **Subagent**: a child chat the chat agent starts for one task (`chat.md` → Tools and approvals). _Avoid_: worker, child agent.
- **Schema note**: a user fact about a database its schema does not say (`chat.md` → Untrusted data). _Avoid_: annotation, memory, semantic layer (in UI copy).
- UI nouns come from `getCapabilities(dialect).names` (MongoDB: collection, field, document), never a literal; code keeps table, column, row.
- UI tab names: **Query** (`runner`), **Schema** (`definitions`).
