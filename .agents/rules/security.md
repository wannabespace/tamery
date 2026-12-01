# Security invariants

Each item is a review blocker. AI and chat invariants: `chat.md`.

## Connection strings

- **Always encrypted, never in the cloud in plaintext**: synced rows never carry it; a device gets it only via `connections.resolve` and encrypts it with its Device key.
- Read every string through `readConnectionString`: it decodes percent-encoded user, password and database (bare SafeURL does not) and lowercases option keys, so a pasted `sslPassword` cannot slip past the strip.
- **Encrypted per workspace** (survives any member leaving). The key is created with the workspace; a missing one throws, never mints (stored strings would be undecryptable). Every decrypt passes the row's own `workspaceId`; nothing caches a key. A write reads the key with `getLocked` after locking the connection row; rotation locks rows, then key, then rereads rows: nothing lands under a replaced key or deadlocks. The purge crypto-shreds deleted strings.
- **No password** (`connectionSecrets.strip`, client and server) empties, never drops, each secret param; file-path params sync. An empty param means "this device must ask". `restore` refills only emptied params, the password only while `isPasswordExists` (database password only), and nothing when the synced string differs from the local copy beyond database and secrets: an editor could redirect it to collect them.
- Under **Metadata only** a missing string on another device is final: the form asks for details, which stay on that device.
- The cloud proxy takes ids, and refuses non-public hosts, certificate-file params and MongoDB machine-credential logins (`apps/proxy/public-host.ts`); `guardedForwarding` re-checks every driver socket (DNS rebinding). Oracle and libsql open their own sockets: only the up-front check covers them.
- **TLS is never guessed down.** Postgres/MySQL without an SSL setting try TLS and fall back to plaintext only when the server reports no TLS: never after another error, never through the cloud proxy. ClickHouse is `https://` unless `http://` or port 8123; Oracle plain unless `ssl=true`; MongoDB plain unless `tls=true` or `mongodb+srv://`.
- **Only desktop and the Machine open database files, never a server**; DuckDB files open confined (`confineDuckdbFiles`). SQLite and DuckDB kinds are told apart by the string, never a `ConnectionType`: empty host is a file, a server's scheme names its provider, an unknown scheme is refused. A file string is scheme plus absolute path; `~/` expands only where it opens.
- A MongoDB string holds one host (a pasted seed list keeps its first); `resourceConnectionString` pins `authSource` before changing the path's database.
- UI shows host, port and path, never the query string: it can hold a private key.

## SSH tunnels

- SSH settings are `ssh_*` params in the string. Tunnels open only in the desktop database process (`architecture.md` → Desktop processes) and the Machine, elsewhere `SSH_ELSEWHERE`; Oracle has none.
- An unknown host key is trusted only through a prompt defaulting to No, asked of the browser, never the machine's terminal; `machine.trustHostKey` trusts only a key a tunnel presented. A host listed under another key or key type is refused, and so are `ProxyJump`/`ProxyCommand` hosts.
- A tunnel opens no local port except MongoDB's loopback SOCKS5 proxy with per-tunnel random credentials, so no other local process can use it.
- Only a host the SSH host cannot resolve is looked up as a Docker container.
- Copying a string (`connectionSecrets.copyable`) drops the SSH secrets and keeps the database password and SSL key passphrase.

## Machine

- A connection runs where its user chose (**Runs on**, per user); no member routes through another's machine. The desktop's **Turn off** (`turnedOff`) is checked in main, so no renderer call starts it.
- **A device, not a proxy**: queries carry ids, never a string, resolved with the machine's own sign-in. Pairing refuses another account and needs approval at the machine.
- Machine and CLI commands are separate processes: state is one file per entry, re-read on every call, never a rewritten whole; a `machine-requests/` answer is created once, so the first stands.
- A server copy that opens a SQLite file, names a driver-read file, uses machine credentials or tunnels via SSH fails `UNCONFIRMED` unless the local copy matches it beyond database and secrets (`connectionSecrets.isSameServer`); CLI commands saving or running such a string ask at the terminal and refuse from a pipe. A string runs only under its own dialect's executor; SQLite cannot `ATTACH` a file.
- Even a paired browser is refused (`apps/cli/src/machine/confinement.ts`) database files under home dot folders, `Library`, `AppData` or `snap` (real path, home compared by device and inode so a symlink, firmlink or WSL `/mnt/c/Users` home still matches); devices, pipes or folders as file or key paths; machine-credential logins except to `.mongodb.net` over system-CA TLS.
- A local copy is kept only for a connection `connections.resolve` confirms; its offline fallback trusts the local copy, but never past an `UNAUTHORIZED` (a session Tamery ended stops the machine).
- `localSkills` and `localDatabases` are imported only by node apps. `find` strips secrets from found databases; desktop releases a password only via `unlock` for a string `find` returned; a machine never releases one. A found password never reaches the browser and works only for a loopback host without SSH. Keychain reads use `@napi-rs/keyring` in-process.

## Machine (app side)

Types come from `MachineRouter`, never a copy.

- One pairing per machine, removed only by `clearMachinePairing`; disconnect, removal and sign-out go through `machine.unpair`, which revokes the secret first.
- **Never contact an unpaired machine** before **Connect** or a **Runs on** pick, never from a synced row or opened connection: no unasked Local Network Access prompt.
- Pair only with a listed machine whose `hello` `id` matches. URLs: `https://` without userinfo or `http://127.0.0.1`, never `localhost` (may hit `::1`).
- The registry is a list, never a pairing; removing a machine keeps its `connection_machines` rows.
- **A pairing is stored only after Tamery vouches** (`OTHER_ACCOUNT` proves nothing): each side attests a nonce with its own sign-in, kept only if `account.machine.verify` confirms the same user for the same machine URL (a relay never matches). Before that only label (control characters stripped), user id and nonces reach the machine.
- **The machine proves itself before any secret leaves**: every paired call needs a fresh `hello` proof, the only status gate. Requests omit credentials, refuse redirects, never carry the account bearer. A machine below `MACHINE_PROTOCOL` is outdated: `ensureConnected` refuses every call to it until it updates, and no feature keeps an older protocol working. Bump `MACHINE_PROTOCOL` with any machine router change an older machine cannot serve. The update command comes from `MACHINE_INSTALL_COMMANDS`, never the machine.
- **Runs on is per user**, read only as `RunsOn`; `writeRunsOn` never drops the other app's choice. Desktop offers Cloud only where `isReachableFromWeb` holds.
- Never fall back: an unreachable target fails the call; a run keeps its starting target.
- **Runs on** writes its row in its own `mutateOffline` after the save (a refusal never undoes it) and offers only listed machines: a pairing is a credential, never a route.
- Query keys name the connection, never the computer; opening never waits for the API.
- Answer `NEEDS_SECRETS` (one retry) only from a complete non-**Full** string. Send a **Full** string only on save or **Allow** (`UNCONFIRMED`): it may be another member's edit.
- A draft runs nowhere when **Runs on** names a machine.
- A transaction keeps its transport (`pinnedTransports`).

## Desktop

- **Main is the only owner of machine state**, pushed to every window; no window polls, writes or copies it. This computer's machine runs its connections here, never over HTTP to itself.
- Main refuses a start, **Turn on** or address save with a signed-out token; only the recorded account changes the address, and with none, nobody can. Approval defaults to Don't Allow.
- Renderer calls to machines go through main's `machine.fetch` (`Origin: null`), only to a machine RPC URL.
- Electron hardening stays: `fuses` off, exit on remote-debugging switches, no navigation off the app, IPC refuses outside frames (`isAppUrl`), sandboxed renderers, an `electron`-only preload, web permissions denied except clipboard and the app page's audio-only microphone (`restrictPermissions`).
- **Your agent (ACP)** runs from main only: its command list stays on the device and changes only through `addAgent`'s native confirmation. Permission asks offer once-only options and wait for the user even on Auto. Its env drops only `ELECTRON_*`, so never add a Tamery secret to it; its MCP header carries a token `lendToken` revokes with its session, never the saved one. `chats.agent` marks its chat: `ensureChat` refuses a Tamery turn there, and its turns save through `chats.saveAgentTurn`, which never pays for AI.

## Device key

- Local strings use a device key, never the workspace secret. Desktop: `safeStorage`-wrapped, **never leaves main**. Web, Linux `basic_text` or keychain failure: non-extractable IndexedDB key.
- **A device keeps its starting key** until sign-out. `fullSignOut` resets both, so only after collections are cleared.
- Async `safeStorage` API only (sync blocks main and leaves in Electron 46).
- A refused keychain read fails `KeychainLocked` (message `KEYCHAIN_LOCKED_ERROR`), never `DeviceKeyUnusable` (that signs out and orphans every string). Inside effects a decrypted string stays `Redacted` until a promise boundary or a parser needs it. The locked screen offers **Restart Tamery** (never Try again) and **Sign out**.

## MCP server

- Main holds no connections: a window runs every call as an ordinary app query.
- **Agents never add, change or remove a connection**: a string could open any local key, file or credential.
- **Main is the only access gate** (per connection, per device; absent is `ask`), read on every call. A client's `initialize` name is never access control; the token is.
- **Nothing runs before an `ask` is approved**, in the window. The only earlier query is an `EXPLAIN` of one statement opening with a data verb (no `ANALYZE` or procedure call), cancelled after seconds; planning may still call existing functions (accepted). A rollback is never a safe preview.
- **Read-only is two layers**: `readsOnly` (a denylist), then a read-only, rolled-back transaction (ClickHouse: `readonly=2`; SQL Server: none). A hard guarantee needs a read-only login. The tokenizer must read quotes, comments and names exactly as the engine: a misread can hide a `COMMIT`.
- Free-plan runs are counted only by the API, failing open offline.
- A failed log write never fails a call (agents would retry committed writes); logs never hold a connection string.
- A port squatter can collect tokens; accepted (issue #922).

## Auth

- **Bearer tokens are signed**: store the `set-auth-token` header, never a sign-in body's raw `token`.
- **A sign-in challenge (`account.challenge.*`) gets a session only for a device that registered it** (its own `listen`, before opening the browser); `publish` refuses an unregistered one. Against a mailed link only the confirm page's warning and the new-sign-in email protect. `newUser` is decided server-side (a client flag would silence the new-sign-in email). The web app signs in by cookie and never exchanges.
- **The new-sign-in email goes only to an unseen device** (browser + OS + IP city); a Redis failure counts as new.

## Proxy API

- **`internal.*` is the proxy's API** (`proxySecretMiddleware`).
- **A proxied query checks its session once**: `internal.proxy.resolveConnectionString` runs `authMiddleware` and returns the owner's `userId` when asked (`withUserId`). A raw connection string and a transaction step never reach the API, so they still check the session through `/auth/get-session` (`authenticate`). No session cache in the proxy: it would keep revoked sessions working.

## Secrets and environment

- Workspace keys live in `workspace_encryption_keys` wrapped by `USER_KEY_SECRET`, other encrypted columns by `ENCRYPTION_SECRET`, never plaintext; local strings use the Device key.
- **Logs go through `sanitizeLogData`**: on the API and proxy, `Effect.log*` with `Effect.annotateLogs` fields, which their runtime's `jsonLogger` sanitizes; driver `error` events through `logDriverError`, never a bare `console.error` (pg-pool's client prints its `password`). Better Auth's `logger` and alert emails too: Drizzle and Postgres errors carry bound values.
- **Credentialed origins are listed, never suffix-matched** (`@tamery/shared/origins`): the session cookie covers every `*.tamery.app`. The API refuses the share site's origin; `/rpc/*` and the proxy refuse a cookie-carrying request from an unlisted origin (forms still post). A new browser-calling site joins the list.
- Each app's `env.ts` validates with zod; the API's is `ApiConfig` (`platform/config.ts`, Effect `Config`), secrets `Schema.Redacted` so a log or error prints `<redacted>`. Dev service URLs come from portless (`monorepo.md`); never add them to `.env`.
- **Production wrapping keys live in Secret Manager** under Cloud KMS; no app code touches KMS. Revoking Secret Manager's service-agent KMS binding stops every new instance booting. Operator steps: `apps/api/SECRETS.md`.
- **A wrapping key rotates as a keyring**: comma-separated, current first, each ≥ 32 characters with no comma. Rotate straight to `new,old`; a retired key's offline copy outlives every backup under it. Steps: `apps/api/SECRETS.md` → Rotation.
- **Rotate through `bun run rotate:*`** as the `api-rotate` Cloud Run Job, so no secret passes through a shell; a half-done wrapping-key run is valid, rerun it.

## Safe storage

- Entries are per user: `safe_entries.value` is encrypted with `ENCRYPTION_SECRET` (`rotate:encryption-secret`). A value leaves the server only via `account.safeEntries.values`, called by the window on **Run**; never in a list, message, log or event.
- The model sees names only and writes `{{safe:Name}}` as a whole value; `core/agent/safe-entries.ts` fills it as a dialect literal only on the way to the driver; the stored, shown and logged statement keeps it. `prepareWrite` refuses one inside a string or comment.
- On a Cloud-run connection the filled statement passes the proxy, and driver errors quote it: the proxy logs a query's status and code only.
- A placeholder runs only through `execute` on the user's **Run**: `query` and MCP refuse it, Auto and the judge never pass it.
- **Its result reaches the chat as column names and counts only** (`withhold`): redaction matches the exact value, so a transformed one (base64) passes it. Rows stay in the window for its card.
- Backstop: window results, errors and the query log hide the value and its literal; `persistToolOutputs` hides every value of the user before storing.

## Chat to chat

- A `data-sender` turn carries another chat's possibly injected text: it lacks `message_chat`, `web_search` and chat reads, reads only its own connection (`RELAYED_OWN_ONLY`), and the judge never approves its changes. `ai.stream` answers it `CONFLICT` while the chat is busy.

## Shares

- Only **Full**-synced connections can be shared. Online-only; the view is stored encrypted, the password only hashed.
- The proxy, never the API, builds every share query from the stored view; the client never sends SQL, and filter operators must be in `SQL_OPERATORS` (they reach `sql.raw`). Order indicators name only shown columns. The host passes the proxy's checks on every run; saving first runs the query through `shares.check`, so no link exists for a database the proxy cannot reach.
- `internal.shares.resolve` decrypts without a session, so it refuses an expired share or one no longer synced with Full, and checks the password before decrypting. Password attempts are rate limited per share and viewer network (IPv6 by /64) under a higher share-wide cap, and counted **before** the slow argon2 verify, or parallel guesses all pass. A password change must turn earlier viewers away.
- A public link must not grow proxy memory or hammer the database: bounded cache, `maxRows` cap, rate-limited misses. Only the first page may mark a share failing. `FREE_SHARE_LIMIT` is counted and saved under a lock on the user's row, or concurrent saves pass it.
- A share never outlives its author's editor role. A client disconnect interrupts the handler, so the share revocation after a committed membership change or connection move runs through `BackgroundWork.finish`, which a disconnect cannot stop and shutdown drains.

## Workspaces and roles

- **Roles: Owner, Admin, Editor, Viewer.** Editors manage connections and shares; admins also non-owner members; only owners touch owners; viewers only use connections. Reads are scoped by `inMemberWorkspace`, changes by `inEditableWorkspace`; "can edit" is `EDITOR_ROLES`.
- **Connections belong to the workspace, not the author**; any member adds a resource, only editors change one. `connections.create` takes the client's `workspaceId` (offline creates) and refuses one the user cannot edit.
- Create, rename and membership go only through `workspaces.*` procedures (Better Auth's endpoints are off). Deletion is disabled.
- The default personal workspace (marked by `metadata.default`, never its name) is never shared.
- The last owner cannot leave: the `keep_a_workspace_owner` trigger refuses what two concurrent changes would slip past Better Auth. The last owner of a shared workspace cannot delete their account.
- Invites never reveal who has an account.
