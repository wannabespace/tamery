# Security invariants

Each item, and every `WARN(security)` comment, is a review blocker. AI and chat: `chat.md`.

## Connection strings

- **Never plaintext in the cloud**: synced rows never carry it; a device gets it only via `connections.resolve` and encrypts it with its Device key.
- Read every string through `readConnectionString`: bare SafeURL keeps percent-encoding and option-key case, so a pasted `sslPassword` slips past the strip.
- **Encrypted per workspace** (survives any member leaving). A missing key throws, never mints (stored strings would be undecryptable). Every decrypt passes the row's own `workspaceId`; nothing caches a key. Lock order is connection rows, then key (`getLocked`), so nothing lands under a replaced key or deadlocks.
- **No password** (`connectionSecrets.strip`, client and server) empties, never drops, each secret param: empty means "this device must ask". `restore` refills only emptied params, the password only while `isPasswordExists`, and nothing when the synced string differs from the local copy beyond database and secrets: an editor could redirect it to collect them.
- Under **Metadata only** a missing string on another device is final: details entered stay on that device.
- The cloud proxy takes ids and refuses non-public hosts, certificate-file params and MongoDB machine-credential logins; `guardedForwarding` re-checks every driver socket (DNS rebinding). Oracle and libsql open their own sockets: only the up-front check covers them.
- **TLS is never guessed down.** Postgres/MySQL without an SSL setting fall back to plaintext only when the server reports no TLS: never after another error, never through the cloud proxy.
- **Only desktop and the Machine open database files, never a server**; DuckDB files open confined (`confineDuckdbFiles`). SQLite and DuckDB are told apart by the string, never a `ConnectionType`: empty host is a file, an unknown scheme is refused.
- UI shows host, port and path, never the query string: it can hold a private key.

## SSH tunnels

- Tunnels open only in the desktop database process (`architecture.md` → Desktop processes) and the Machine.
- An unknown host key is trusted only through a prompt defaulting to No, asked of the browser, never the machine's terminal; `machine.trustHostKey` trusts only a key a tunnel presented. A host listed under another key or key type is refused, and so are `ProxyJump`/`ProxyCommand` hosts.
- A tunnel opens no local port except MongoDB's loopback SOCKS5 proxy with per-tunnel random credentials, so no other local process can use it.
- Only a host the SSH host cannot resolve is looked up as a Docker container.
- A copied string (`copyable`) never carries SSH secrets.

## Machine

- A connection runs where its user chose (**Runs on**, per user); a teammate's on `workspaceMachineId`. **Turn off** is checked in main, so no renderer call starts it.
- **A device, not a proxy**: queries carry ids, never a string, resolved with the machine's own sign-in. Owner pairings need approval.
- **Teammates** pair via the link unasked if Tamery vouches them for a connection in the machine's owner-set `sharedConnections` (accepted; it never adds one); get only `TEAMMATE_RPCS`; viewers only read.
- Machine and CLI commands are separate processes: state is one file per entry, re-read on every call.
- A server copy that opens a SQLite file, names a driver-read file, uses machine credentials or tunnels via SSH fails `Unconfirmed` unless the local copy matches it beyond database and secrets (`connectionSecrets.isSameServer`); CLI commands saving or running such a string ask at the terminal and refuse from a pipe. A string runs only under its own dialect's executor; SQLite cannot `ATTACH` a file.
- `apps/cli/src/machine/confinement.ts` binds even a paired browser; it compares real paths, so a symlinked home still matches.
- Link traps: `WARN(security)` in `machine-link.ts`, `vault.ts`, API `link.ts`.
- A local copy is kept only for a connection `connections.resolve` confirms; the offline fallback trusts it, never past an `Unauthorized`.
- A found database's password never reaches the browser: desktop releases it only via `unlock` for a string `find` returned, a machine never, and only for a loopback host without SSH.

## Machine (app side)

- One pairing per machine, removed only by `clearMachinePairing`; disconnect, removal and sign-out go through `machine.unpair`, which revokes the secret first.
- **Never contact an unpaired machine** before **Connect** or a **Runs on** pick, never from a synced row or opened connection: no unasked Local Network Access prompt.
- Pair at a listed machine whose `hello` `id` matches at `https://` without userinfo or `http://127.0.0.1` (not `localhost`), else over the link: code committed first (`OfferPairing`), key pinned, `info.id` checked, and both attestations bound to that transcript (`attestedNonce`), so a swapped key fails a teammate too, who sees no code.
- **A pairing is stored only after Tamery vouches**: each side attests a nonce with its own sign-in, kept only if Tamery confirms the expected user (a teammate: the machine's owner) and origin. Before that only label, user id and nonces reach the machine.
- **The machine proves itself before any secret leaves**: every paired call needs a fresh `hello` proof. Requests omit credentials and refuse redirects. A machine below `MACHINE_PROTOCOL` is refused. The update command comes from `MACHINE_INSTALL_COMMANDS`, never the machine.
- `writeRunsOn` never drops the other app's choice. **Runs on** writes its row in its own `mutateOffline` after the save (a refusal never undoes it) and offers only listed machines or the connection's route: a pairing is a credential, never a route.
- Never fall back: an unreachable target fails the call; a run, and a transaction (`transport.pinned`), keeps its starting target. A draft runs nowhere when **Runs on** names a machine.
- Answer `NeedsSecrets` (one retry) only from a complete non-**Full** string. Send a **Full** string only on save or **Allow** (`Unconfirmed`): it may be another member's edit.

## Desktop

- **Main is the only owner of machine state**, pushed to every window; no window polls, writes or copies it. This computer's machine never calls itself over HTTP.
- Main refuses a start, **Turn on** or address save when signed out; only the recorded account changes the address. Approval defaults to Don't Allow.
- Renderer calls to machines go through main's `machine.fetch` (`Origin: null`), only to a machine RPC URL; link calls go sealed to the API.
- Electron hardening stays: `fuses` off, no remote debugging, no navigation off the app, IPC only from app frames (`isAppUrl`), sandboxed renderers, permissions denied except clipboard and audio-only microphone (`restrictPermissions`).

## Device key

- Local strings use a device key, never the workspace secret. Desktop: `safeStorage`-wrapped, **never leaves main**. iPhone: Keychain (key, token), this device only. Web, Linux `basic_text` or keychain failure: non-extractable IndexedDB key.
- **A device keeps its starting key** until sign-out; `fullSignOut` resets it only after collections are cleared.
- Async `safeStorage` API only (sync blocks main and leaves in Electron 46).
- A refused keychain read fails `KeychainLocked`, never `DeviceKeyUnusable` (that signs out and orphans every string). A decrypted string stays `Redacted` until a promise boundary or parser needs it.

## MCP server

- **Agents never add, change or remove a connection**: a string could open any local key, file or credential.
- **Main is the only access gate** (per connection, per device; absent is `ask`), read on every call; main holds no connections. A client's `initialize` name is never access control; the token is.
- **Nothing runs before an `ask` is approved.** The only earlier query is an `EXPLAIN` of one statement opening with a data verb (no `ANALYZE` or procedure call), cancelled after seconds; planning may still call existing functions (accepted). A rollback is never a safe preview.
- **Read-only is two layers**: `readsOnly` (a denylist), then a read-only, rolled-back transaction (ClickHouse `readonly=2`; SQL Server none). A hard guarantee needs a read-only login. The tokenizer must read quotes, comments and names exactly as the engine: a misread can hide a `COMMIT`.
- Only the API counts Free-plan runs, failing open offline.
- A failed log write never fails a call (agents would retry committed writes); logs never hold a connection string.
- Accepted: a port squatter can collect tokens.

## Auth

- **Bearer tokens are signed**: store the `set-auth-token` header, never a sign-in body's raw `token`.
- **A sign-in challenge (`account.challenge.*`) gets a session only for a device that registered it** (its own `listen`, before opening the browser). `newUser` is decided server-side: a client flag would silence the new-sign-in email.
- **The new-sign-in email goes only to an unseen device** (browser + OS + IP city); a Redis failure counts as new.
- **Server-side session checks ask `/auth/get-session` only with a session cookie** (`getSessionCookie`): main and share SSR share one egress IP's rate bucket, so a cookieless scanner would sign everyone out. Only the proxy is exempt (`x-proxy-token`). Accepted: a junk-cookie flood makes visitors look signed out until it ends.

## Proxy API

- **`internal.*` is the proxy's API** (`proxySecretMiddleware`).
- **A proxied query checks its session once**, in `internal.proxy.resolveConnectionString` (`withUserId`); a raw string or transaction step checks through `/auth/get-session`. No proxy session cache: it would keep revoked sessions working.

## Secrets and environment

- Workspace keys live in `workspace_encryption_keys` wrapped by `USER_KEY_SECRET`, other encrypted columns by `ENCRYPTION_SECRET`, never plaintext.
- **Logs go through `sanitizeLogData`**: on the API and proxy, `Effect.log*` with `Effect.annotateLogs` fields; driver `error` events through `logDriverError`, never `console.error` (pg-pool's client prints its `password`). Better Auth's `logger`, alert emails, spans and PostHog `$exception`s too: Drizzle and Postgres errors carry bound values.
- **Credentialed origins are listed, never suffix-matched** (`@tamery/shared/net/origins`): the session cookie spans `*.tamery.app`. The API refuses the share site's origin; `/rpc/*` and the proxy refuse a cookie-carrying request from an unlisted origin.
- Config secrets are `Schema.Redacted`: logs and errors print `<redacted>`.
- **Production wrapping keys live in Secret Manager** under Cloud KMS; no app code touches KMS. Rotate only through `bun run rotate:*` as the `api-rotate` job, so no secret passes through a shell; a half-done run is valid, rerun it. Keyring and steps: `apps/api/SECRETS.md`.

## Shares

- Only **Full**-synced connections can be shared. The view is stored encrypted, the password only hashed.
- The proxy builds every share query from the stored view; the client never sends SQL, and filter operators must be in `SQL_OPERATORS` (they reach `sql.raw`). Order indicators name only shown columns. The host passes the proxy's checks on every run.
- `internal.shares.resolve` decrypts without a session, so it refuses an expired share or one no longer synced with Full, and checks the password before decrypting. Password attempts are rate limited per share and viewer network (IPv6 by /64) and counted **before** the slow argon2 verify, or parallel guesses all pass. A password change turns earlier viewers away.
- A public link must not grow proxy memory or hammer the database: bounded cache, `maxRows` cap, rate-limited misses. `FREE_SHARE_LIMIT` is counted and saved under a lock on the user's row, or concurrent saves pass it.
- A share never outlives its author's editor role. Revocation after a committed membership change or connection move runs through `BackgroundWork.finish`: a client disconnect interrupts the handler.

## Workspaces and roles

- **Roles**: editors manage connections and shares, admins also non-owner members, only owners touch owners, viewers only use. Reads are scoped by `inMemberWorkspace`, changes by `inEditableWorkspace`.
- **Connections belong to the workspace, not the author**; any member adds a resource, only editors change one. `connections.create` takes the client's `workspaceId` (offline creates) and refuses one the user cannot edit.
- Create, rename and membership go only through `workspaces.*` (Better Auth's endpoints are off). Deletion is disabled.
- The default personal workspace (`metadata.default`, never its name) is never shared.
- The last owner cannot leave (`keep_a_workspace_owner` trigger: concurrent changes slip past Better Auth) and, of a shared workspace, cannot delete their account.
- Invites never reveal who has an account.
