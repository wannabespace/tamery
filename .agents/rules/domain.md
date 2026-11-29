# Product and domain terminology

## What Tamery is

AI desktop and web app for managing database connections. Metadata and encrypted strings live locally (SQLite via OPFS); metadata optionally syncs to the cloud.

## Terminology

Use these terms; avoid the listed synonyms.

- **Connection** — named, typed pointer to a database; metadata only, never the raw string. _Avoid_: database, data source.
- **Connection String** — full URL with credentials; always encrypted, never sent to the cloud in plaintext. _Avoid_: credentials, DSN, URL.
  - Read every string through `readConnectionString`: it decodes percent-encoded user, password and database (bare SafeURL does not) and lowercases option keys, so a pasted `sslPassword` cannot slip past the strip.
  - Synced rows never carry it; a device gets it only via `connections.resolve` and encrypts it with its device key (`architecture.md` → Device key).
  - The cloud proxy takes ids, and refuses non-public hosts, certificate-file params and MongoDB machine-credential logins (`apps/proxy/public-host.ts`); `guardedForwarding` re-checks every driver socket (DNS rebinding). Oracle and libsql open their own sockets: only the up-front check covers them.
  - **TLS is never guessed down.** Postgres/MySQL without an SSL setting try TLS and fall back to plaintext only when the server reports no TLS: never after another error, never through the cloud proxy. ClickHouse is `https://` unless `http://` or port 8123; Oracle plain unless `ssl=true`; MongoDB plain unless `tls=true` or `mongodb+srv://`.
  - SQLite (file, Cloudflare D1, libSQL) and DuckDB (file, MotherDuck) kinds are told apart by the string, never a `ConnectionType`: an empty host is a file; a server's scheme names its provider, and an unknown scheme is refused. A file string is the scheme plus an absolute path; `~/` expands only where it opens. Only desktop and the **Machine** open files, never a server; DuckDB files open confined (`confineDuckdbFiles`).
  - A MongoDB string holds one host (a pasted seed list keeps its first); `resourceConnectionString` pins `authSource` before changing the path's database.
  - **SSH settings are `ssh_*` params in the string.** Tunnels open only in the desktop database process (`architecture.md` → Desktop processes) and the machine, elsewhere `SSH_ELSEWHERE`; Oracle has none. An unknown host key is trusted only through a prompt defaulting to No; a host listed under another key or key type is refused; `ProxyJump`/`ProxyCommand` hosts are refused. A tunnel opens no local port except MongoDB's, a SOCKS5 proxy on loopback only with random credentials per tunnel, so no other local process can use it. Only a host the SSH host cannot resolve is looked up as a Docker container. UI shows host, port and path, never the query string (it can hold a private key). Copying a string (`connectionSecrets.copyable`) drops the SSH secrets and keeps the database password and SSL key passphrase.
  - **No password** (`connectionSecrets.strip`, client and server) empties, never drops, each secret param; file-path params sync. An empty param means "this device must ask". `restore` refills only emptied params, the password only while `isPasswordExists` (database password only), and nothing when the synced string differs from the local copy beyond database and secrets: an editor could redirect it to collect them.
- **Machine** — `tamery machine` (`apps/cli`) runs the user's saved connections on its computer for an allowed browser or desktop app; the desktop app is one too (`runMachine`). App side: `architecture.md` → Machine (app side). _Avoid_: bridge, local proxy, agent, daemon, environment, runner.
  - A connection runs where its user chose (**Runs on**, per user); no member routes through another's machine. The desktop's **Turn off** (`turnedOff`) is checked in main, so no renderer call starts it.
  - A device, not a proxy: queries carry ids, never a string, resolved with the machine's own sign-in. Pairing refuses another account and needs approval at the machine.
  - Machine and CLI commands are separate processes: share state one file per entry, re-read on every call, never a rewritten whole. An answer in `machine-requests/` is created once, so the first answer stands.
  - A server copy opening a SQLite file, naming a driver-read file, using machine credentials or tunnelling via SSH fails `UNCONFIRMED` unless the local copy matches it beyond database and secrets (`connectionSecrets.isSameServer`). A string runs only under its own dialect's executor; SQLite cannot `ATTACH` a file. CLI commands that save or run such a string ask at the terminal and refuse from a pipe.
  - Even a paired browser is refused (`apps/cli/src/machine/confinement.ts`) database files under home dot folders, `Library`, `AppData` or `snap` (real path, home compared by device and inode so a symlink, firmlink or WSL `/mnt/c/Users` home still matches); devices, pipes or folders as file or key paths; machine-credential logins except to `.mongodb.net` over system-CA TLS.
  - Unknown SSH host keys are asked of the browser, never the terminal; `machine.trustHostKey` trusts only a key a tunnel presented. A local copy is kept only for a connection `connections.resolve` confirms; its offline fallback trusts the local copy, but never past an `UNAUTHORIZED` (a session Tamery ended stops the machine). `localSkills` and `localDatabases` are imported only by node apps. A found password never reaches the browser and works only for a loopback host without SSH.
- **Provider** — a service over a `ConnectionType` with its own fields and mark, same dialect (Turso, Cloudflare D1, MongoDB Atlas, MotherDuck); never decides how a query runs. _Avoid_: vendor, service, host (in UI copy).
- **Workspace** — named group of connections. _Avoid_: organization (in UI copy), team, project.
- **Team** — the plan paying for Pro per **Seat**, owned by the payer, never a workspace; no permissions beyond Pro. _Avoid_: organization, group, workspace plan.
- **Seat** — a Team's grant of Pro to one email, matched on the account's normalized email once verified, only while the Team is active. During a trial only one can be given besides the payer's own; the Stripe sync drops the newest seats when the count falls. _Avoid_: license, member, invite.
- **Share** — public read-only link to one table's view (columns, optional filters, sort). _Avoid_: publish, embed, public table.
  - Only **Full**-synced connections can be shared. Online-only; the view is stored encrypted, the password only hashed.
  - The proxy, never the API, builds every share query from the stored view; the client never sends SQL, and filter operators must be in `SQL_OPERATORS` (they reach `sql.raw`). The header's order indicators name only shown columns. The host passes the proxy's checks on every run, and saving first runs the same query through `shares.check`, so no link exists for a database the proxy cannot reach.
  - A public link must not grow proxy memory or hammer the database: bounded cache, `maxRows` cap, rate-limited misses. Only the first page may mark a share failing. `FREE_SHARE_LIMIT` is counted and saved under a lock on the user's row, or concurrent saves pass it.
- **Tab** — every view inside a connection resource: `table`, `runner`, `chat`, `definitions`, `visualizer`. _Avoid_: page, view, screen.
- **Navigator** — the only sidebar: Tables, Schema, Chats.
- **Approval mode** — per-device: **Ask** (default) waits for Run on each change; **Auto** runs what the judge (Jev) is sure matches the request and **skips** the rest. Reads always run. _Avoid_: YOLO mode, autopilot.
- **SQL run** — a statement run from the chat composer with a leading `!`, no approval. _Avoid_: bash mode, shell.
- **Local skill** — a skill or command from the user's home folder, offered in the chat `/` menu from the computer the connection runs on; never synced. _Avoid_: plugin, prompt.
- **Subagent** — a child chat the chat agent starts for one task; one level deep, at most four at once per chat, its changes approved like any other. _Avoid_: worker, child agent.
- **Schema note** — a user fact about a database its schema does not say, its text encrypted at rest. Every AI prompt about the resource gets them: the chat's instructions on the server, every client context through `schemaNotes.inContext`. _Avoid_: annotation, memory, semantic layer (in UI copy).
- **SyncType** — `Cloud`, `CloudWithoutSecrets`, `CloudWithoutConnectionString`, shown as **Full**, **No password**, **Metadata only**. Under Metadata only, a missing string on another device is final: the form asks for details, which stay on that device. _Avoid_: sync mode, cloud mode.
- **Collections** — client data in TanStack DB collections persisted to SQLite.

On MongoDB the UI says collection, field, document: take nouns from `getCapabilities(dialect).names`, never a literal "table", "column" or "row". Code keeps table, column, row.

User-facing names: **Query** for `runner`, **Schema** for `definitions`.

## Collections

- Synced writes go through `mutateOffline` (`core/collections.ts`): synced collections have no `onInsert`/`onUpdate`/`onDelete`, so a bare `insert` outside it throws. A collection's `mutations` lists only the operations the app issues; a missing one rolls back instead of retrying, since a retried write blocks the FIFO outbox. The executor retries every error except a non-5xx `ORPCError`, which rolls back.
- Server `create` and `remove` must be idempotent and safe through ids, never `updatedAt` (`onConflictDoNothing`, a `remove` that succeeds on a missing row, any plan-limit count excluding the incoming id), or a lost response becomes a 5xx retried forever or a `FORBIDDEN`/`NOT_FOUND` rollback. A `create` whose unique key holds another row returns that row.
- **The server owns `updatedAt`**; a catch-up returns every row whose version differs, older included.
- The catch-up sends `{ id, updatedAt }` of the synced layer, never whole or visible rows; an empty array is normal.
- `connections.resolve` answers `unchanged` only for the exact `version`; the app skips it while string and row share a stamp (else an unsent edit is overwritten).
- Only the Web Locks leader window persists the outbox.
- Online-only: auth, workspace creation, AI.
- In `connectionStringsCollection` (local-only) an absent row means "not resolved yet", never a negative answer.
- A collection joins the `_protected` readiness await only if something reads it synchronously.
- **Only `fullSignOut` may call `cleanCollections()`**, or route context and `getCollections()` split.

## Workspaces

Better Auth's `organization` plugin is remapped to `workspace`.

- Every user has a default personal workspace, marked by `metadata.default`, never its name; it is never shared.
- Create and rename only through `workspaces.*` procedures, which also own membership (Better Auth's endpoints are off). Deletion is disabled.
- Scope connections inside each `useLiveQuery`, never a post-query `.filter()`. Read workspaces from `workspacesCollection` (offline), never `useListOrganizations`.
- `connections.create` takes the client's `workspaceId` (offline creates) and refuses one the user cannot edit.
- The active workspace is per-device `localStorage`, never on the session; pass its id to Better Auth explicitly.
- **Roles: Owner, Admin, Editor, Viewer.** Editors manage connections and shares; admins also non-owner members; only owners touch owners; viewers only use connections. Reads are scoped by `inMemberWorkspace`, changes by `inEditableWorkspace`; "can edit" is `EDITOR_ROLES`. The last owner cannot leave: the `keep_a_workspace_owner` trigger refuses what two concurrent changes would slip past Better Auth. Invites never reveal who has an account.
- **Connections belong to the workspace, not the author**; any member adds a resource, only editors change one.
- The workspace row carries the member's `role`, and its `updatedAt` is the later of the workspace's and the membership's, so a role change reaches an offline device.
- Every change publishes to every member.
- A share never outlives its author's editor role.
- The last owner of a shared workspace cannot delete their account.
- A confirmed connection delete wipes its local string, so `connections.move` sends a member of both workspaces only an upsert.

## Plans

- **Getting in stays easy.** Getting a first connection working (form, parsing, test, diagnosis, Explain with AI on a failed test) is free on every plan, no quota.

## Tabs

Tabs live in `connectionResourceStore.tabs` (`~/core/connection/stores`); the type lives in the id alone.

- A tab id is readable and the only route param; an unmatched id is closed.
- `$tabId`'s `beforeLoad` stays pure (it runs on hover preload).
- The resource page leaves for the dashboard when its connection row disappears (a refetch would throw).
- Leaving a tab whose object is gone: remove the tab before navigating to the index.

## Navigator

Which list is up is deliberately **not persisted**: every reload opens on Tables.
