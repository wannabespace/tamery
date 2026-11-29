# Architecture constraints

| Topic | Rule |
| --- | --- |
| API layer | oRPC, not REST or tRPC. |
| Client state | TanStack DB collections, not Zustand or React Context for data. `useLiveQuery({ query })`; `queryKey` only for `.fn.where`/opaque queries or a measured hot path. |
| Cloud DB ORM | Drizzle (`packages/db`), not raw SQL or Prisma. |
| Runtime | Bun for servers; Node 22+ as fallback. |
| Testing | Bun test for unit tests, Playwright for E2E. |
| Schemas | ArkType everywhere, form validators included (a schema covering the checked fields is enough; `.configure({ message })` sets wording). Zod only for MCP tool schemas (all `registerTool` accepts), codegen's Zod output and docs collections. |
| UI components | shadcn registry first (`tamery-ui` hard rule 0). |
| Markdown | Kit `Response` (streamdown), never react-markdown or a custom pipeline. |
| Ids | uuid v7. A library's own id format is mapped in the persistence layer, never by widening a column. |
| Styles | Tailwind v4; no inline `style=` for layout or theme values unless a library's inline style beats every class. |
| Geo-IP | DB-IP Lite read in-process; user IPs never go to a lookup service. Not GeoLite2 (EULA demands deleting outdated copies). CC BY 4.0: UI showing a result links to DB-IP. |
| Table page state | Selection and drafts never persist in `tablePageStore` (every cell subscribes); they live in `tableSessionStore`. |
| Secrets | Workspace keys in `workspace_encryption_keys` wrapped by `USER_KEY_SECRET`, other encrypted columns by `ENCRYPTION_SECRET`, never plaintext (`api.md` → Secrets). Local strings: Device key. |
| Feature code | A module (Modules). A single page's code sits beside its route in `-components/`, `-lib/`, `-utils/`; shared code in `core/<domain>/` (Core layout). |

## Persisted collections

- `persistedCollectionOptions` takes `schemaVersion: PERSISTED_SCHEMA_VERSION`, never a literal (mixed versions reset each other's tables). Bump it to invalidate all local data.
- A row field is never optional: a value or `null`. A new field needs no bump and no read default; rows from earlier builds are unsupported.
- Derive on read what stored fields imply; never store it.

## Deleted records

- Hard deletes only: no `deleted_at`, no read filters. A new table gets the `keep_deleted_record` trigger (copies into `deleted_records`) or joins the left-out list in `packages/db/schema/deleted-records.test.ts`.
- Restore is manual SQL; rotation covers the copies (`api.md` → Secrets); the purge erases them after 90 days (`monorepo.md` → Deploys).

## Permissions

- Permix, defined once in `packages/shared/permissions.ts`; a turned-on own AI key opens the chat (`api.md` → Chat, Own keys). Only user/plan grants; engine support stays in `capabilities.ts`.
- **Plans belong to users, never workspaces**. Team and Seat: `domain.md`. A seat holder never sees the payer's billing.
- **`syncSubscription` is the only writer of subscription rows and seats**: it re-reads Stripe under a per-subscription lock, so a stale event cannot restore old state. An event for a deleted account stores nothing and cancels billing.
- Server: `permissionsMiddleware` then `permix.checkMiddleware('<entity>.<action>')`, or `context.permissions` inline when the refusal needs its own error.
- Client: render reads `usePermissions().check` (plain `permix.check` never sees access arrive); a locked control's press goes through `checkOrUpgrade`; plain `permix.check` only in route guards and lazy menus.
- A metered model call runs inside `usage.metered`, which takes its unit before the call so parallel calls cannot pass the limit.

## Auth

- Better Auth, never custom JWT or NextAuth.
- Read the app session with `getSessionUser` (works offline), never `authClient.getSession` (always network).
- Client plugins from `better-auth/client/plugins` or a plugin's subpath; `better-auth/plugins` is the server barrel.
- The site caches the session and drops it on `$sessionSignal`; a session change outside the auth client must drop it too.
- Bearer tokens are signed: store the `set-auth-token` header, never a sign-in body's raw `token`.

## Memoization

- React Compiler covers `apps/app`, `apps/main`, `apps/share` and their `packages/*`: no `useMemo`/`useCallback` (exception: `code-style.md` → Repo-specific).
- Never import TanStack Virtual's `useVirtualizer` (compiler bails out of the caller); use `@tamery/ui/hooks/use-virtualizer`.
- A `use*` function calling no hooks is skipped: mark it `'use memo'` when its results feed props or context.
- A literal default on a hook result (`data: rows = []`) defeats memoization; hot components default to a module constant.
- Verify a bailout with `babel-plugin-react-compiler` and a `logger`, not by reading source.

## Analytics

- PostHog only through each app's lazy `~/lib/posthog` facade; nothing else imports posthog-js.
- A user-facing `useMutation` names its event in `meta: { event: 'object_verb' }`; other actions call `posthog.capture`.
- **Properties carry enums and counts only**, never SQL, names, values or error messages (privacy policy). Personal data is only email and name via `identify`.
- An expected failure (refused connection, network drop) is no `$exception`; report `connection_failed`. A cloud proxy failure while the device is online stays an `$exception`. Other exceptions pass `sanitizeLogData`.
- Replays never record network payloads (decrypted strings); huge DOM regions carry `ph-no-capture`; autocapture masks text.
- `signed_up` comes only from the API.
- **Share usage analytics** off: posthog-js never loads, even after sign-out or **Clear cache**. It is per device and app only: server events (`signed_up`) and the CLI are outside it.
- Site and share site: cookieless, no autocapture or recording, never identified; their `before_send` strips URLs (emails, challenges and share ids live there).
- CLI: nothing while `DO_NOT_TRACK` is `1`/`true`; await the send before `process.exit`.

## Site SEO

- Every public `apps/main` page sets its `head` via `seo()` with its `path`. Nothing page-specific in a layout or the root: TanStack concatenates links, and Google ignores duplicate canonicals.
- List a new public page in `routes/sitemap[.]xml.ts` and `routes/llms[.]txt.ts`. Nothing to index: `noindex` meta, still crawlable.
- Trailing slashes 308 from `src/start.ts` (`apps/main`, `apps/docs`); the router's own is a 307.

## Modules

`apps/app` and `apps/main`: a core plus `src/modules/<name>/`.

- **No registries**: whoever renders or runs a feature imports it from its module file. Never an `import.meta.glob` loader or slot array (hides wiring from find-references).
- **Import where the chunk loads**: wire a feature from the layout that shows it; nothing reachable from the entry touches `lib/database`.
- A module owns its state under its own storage key; the resource store keeps only `activeTabId`, `tabs`, `showSystem`.
- `apps/main` module pages live in the module's `routes/`, listed in `virtualRouteConfig`.
- `apps/main` is SSR: no loading state on first paint, so the `loader` awaits `context.queryClient.query({ ...options, staleTime: 'static' })` for every query it renders. Auth guards in `beforeLoad`, never `loader` (runs in parallel). No `.lazy.tsx`.

### API modules

- `apps/api/modules/<name>/`, named by domain term: logic and tests at the root, procedures under `routers/` mirroring the router path.
- Core is everything outside `modules/`; feature-less infrastructure in `lib/`, unowned procedures in `orpc/routers/`.
- **Modules depend one way**: import another by `~/modules/<name>/...`, never back; own files (mocks too) by relative path. Shared code belongs to one module or core.

## Core layout (`apps/app/src/core`)

- One folder per domain; a file goes in the domain it is about, never a technical bucket. Domain-less infrastructure in `lib/`, stateless helpers in `utils/`.
- `components/` only for app-global UI no feature owns; UI modules share for one feature goes in that feature's folder.
- Core holds only what more than one route or module uses.
- Every synced collection is in `core/collections.ts`.
- An agent statement's `kind` comes from its text (`prepareRead`/`prepareWrite`), never the prompt; approvals read it, never re-derive. Every agent result goes through `toToolOutput`.
- Shortcuts are bound and hinted by id (`core/keyboard/shortcuts.ts`), never literal keys; a `Tooltip` hint gates `desktopOnly` itself. Arrows, Escape ladder steps and widget-local keys stay literal.
- Every Settings page is listed in `core/settings/sections.ts`.

## ArkType config ordering

- Every entry imports `@tamery/shared/arktype-config` first (`onUndeclaredKey: 'delete'`: input never smuggles a column into `.set()`). Combine objects with `.merge`, never `.and` (unsatisfiable, throws at load).
- `configure()` must run before the `arktype` module body, and bundlers hoist cross-chunk imports: `apps/app`'s entry `src/entry.ts` configures, then `import('./main')`. Never make `main.tsx` the entry or add a static import to `entry.ts`. Only production builds show a break.
- `apps/app` ArkType is jitless (CSP), so a union builds an error per missed branch: schemas over thousands of rows use `core/queries/shared/catalog-fields.ts`.

## App startup graph (`apps/app`)

- `lib/database.ts` has a top-level await; anything reachable from `main.tsx`/`routeTree.gen.ts` blocks first paint.
- `beforeLoad` imports stay eager: reach collections via parent route context or `await import()`; import the owning leaf (`code-style.md`).
- `core/queries` and `core/runtime` stay acyclic, or `createQuery` throws "before initialization".
- `main.tsx` exports nothing; singletons live in leaves; library code uses the stored history, never the router instance.
- Only `src/lib/warmup.ts` deliberately starts heavy chunks. Never static-import Monaco or `lib/database` from the entry, or Monaco from a layout; reach an editor dialog through a ref outside its module. Faker only from `@faker-js/faker/locale/en`.
- Verify by walking the dev module graph from `/src/main.tsx`, not by reading imports. Boot shell: `tamery-ui` patterns → Window chrome, Boot shell.

## Connection routes

- Connection and tab route context are read only through `core/connection/route.ts`; no other component calls `getRouteApi` for them.
- Runner state is per tab, never on the resource store. Visualizer DDL drafts are memory-only per resource.
- A new `connectionResourceType` key may be required (seitu fills it from defaults); changing a key's `typeof` drops it.

## Connection introspection queries

- `core/queries/<subject>/` per thing the UI edits, `shared/` across subjects. One query per file exporting one `<verb><Subject>Query`; shared builders in `shape.ts`/`shape/`. Subject folders never import each other. Query files hold queries only; sequencing saves lives in the feature.
- One statement per file, a `createQuery` over every dialect (`dialects.md`). Atomic runs: `transaction(queryParams)`'s `tx`.
- **A catalog query returning one row per column must ORDER BY key position** (definitions rebuild indexes and constraints from row order); SQL Server's excludes `INCLUDE` columns.
- User-authored SQL expressions via `sql.raw`; form identifiers and values via `sql.id`/`sql.lit`.
- A `memoize`d query factory takes what its SQL reads, never the whole `ConnectionResource` (memoza keys structurally).
- `queryClient` is `networkMode: 'always'` (databases are often local). Build API queries from `orpc`, never hand-written keys, to get the `API_QUERY_KEY` defaults.
- Diagnose errors with `failedAttempt(error).online`, never `useIsOnline()`.
- Where `keepPreviousData` would show the previous connection's data, keep it only for the same resource id.

## Machine (app side)

Concept and machine-side rules: `domain.md` → Machine. Types come from `MachineRouter`, never a copy.

- One pairing per machine, removed only by `clearMachinePairing`; disconnect, removal and sign-out go through `machine.unpair`, which revokes the secret first.
- **Never contact an unpaired machine** before **Connect** or a **Runs on** pick, never from a synced row or opened connection (no unasked Local Network Access prompt).
- Pair only with a listed machine whose `hello` `id` matches. URLs: `https://` without userinfo or `http://127.0.0.1`, never `localhost` (may hit `::1`).
- The registry is a list, never a pairing; removing a machine keeps its `connection_machines` rows.
- **A pairing is stored only after Tamery vouches** (`OTHER_ACCOUNT` proves nothing): each side attests a nonce with its own sign-in and the other keeps the pairing only if `account.machine.verify` confirms the same user. Both name the machine's URL, so a relay never matches. Before that only label (control characters stripped), user id and nonces reach the machine.
- **The machine proves itself before any secret leaves**: every paired call needs a fresh `hello` proof, the only status gate. Requests omit credentials, refuse redirects, never carry the account bearer. A newer feature checks its own protocol constant, never raises `MIN_MACHINE_PROTOCOL`. The update command comes from `MACHINE_INSTALL_COMMANDS`, never the machine.
- **Runs on is per user**, read only as `RunsOn`; `writeRunsOn` never drops the other app's choice. Desktop offers Cloud only where `isReachableFromWeb` holds.
- Never fall back: an unreachable target fails the call; a run keeps its starting target.
- **Runs on** writes its row in its own `mutateOffline` after the save, so a refusal never undoes it. Offer only listed machines: a pairing is a credential, never a route.
- Query keys name the connection, never the computer; opening never waits for the API.
- Answer `NEEDS_SECRETS` (one retry) only from a complete non-**Full** string. Send a **Full** string only on save or **Allow** (`UNCONFIRMED`): it may be another member's edit.
- A draft runs nowhere when **Runs on** names a machine.
- A transaction keeps its transport (`pinnedTransports`).

## Desktop processes

- **Database drivers never run in main**: synchronous driver work beachballs every window. Keep other blocking work (sync file, keychain, process calls) out of main too.
- Main's static imports run before its first window: `import()` on-demand dependencies, and build no ArkType schema at load.
- **The desktop machine is its own utility process**, never the database process (host-key handling differs; `forwarding.use` is one per process). Its config folder is never the CLI's.
- **Main is the only owner of machine state**, pushed to every window; no window polls, writes or copies it. This computer's machine runs its connections here, never over HTTP to itself.
- Main refuses a start, **Turn on** or address save with a signed-out token; only the recorded account changes the address, and with none, nobody can. Approval defaults to Don't Allow.
- Renderer calls to machines go through main's `machine.fetch` (`Origin: null`), only to a machine RPC URL.
- Copying a database needs both ends on this computer (`canCopyHere`) and writes `BEGIN`/`COMMIT` itself, never `--single-transaction` (EOF commits).

## MCP server (desktop)

- Main holds no connections; it forwards each call to a window, which runs it as an ordinary app query. A window without a source replies idle.
- **Agents never add, change or remove a connection** (a string could open any local key, file or credential).
- **Main is the only access gate** (per connection, per device; absent is `ask`), read on every call.
- **Nothing runs before an `ask` is approved**, in the window. The only earlier query is an `EXPLAIN` of one statement opening with a data verb (no `ANALYZE` or procedure call), cancelled after seconds; planning may still call existing functions (accepted). A rollback is never a safe preview.
- **A chat changes only its own connection**: `chatToolRuns.answer` refuses others before **Run** renders, Auto included.
- **Read-only is two layers**: `readsOnly` (a denylist), then a read-only, rolled-back transaction (ClickHouse: `readonly=2`; SQL Server: none). A hard guarantee needs a read-only login. The tokenizer must read quotes, comments and names exactly as the engine (a misread can hide a `COMMIT`).
- A client's `initialize` name is never access control; the token is.
- Free-plan runs are counted only by the API, failing open offline.
- A failed log write never fails a call (agents would retry committed writes); logs never hold a connection string.
- A port squatter can collect tokens; accepted (issue #922).

## Device key

- Local strings use a device key, never the workspace secret. Desktop: `safeStorage`-wrapped, **never leaves main**. Web, Linux `basic_text` or keychain failure: non-extractable IndexedDB key.
- **A device keeps its starting key** until sign-out. `fullSignOut` resets both, so only after collections are cleared.
- Async `safeStorage` API only (sync blocks main and leaves in Electron 46).
- A refused keychain read throws `KEYCHAIN_LOCKED_ERROR`, never a decrypt failure (that signs out and orphans every string). The locked screen offers **Restart Tamery** (never Try again) and **Sign out**.
- Hardening stays: `fuses` off, exit on remote-debugging switches, no navigation off the app, IPC refuses outside frames (`isAppUrl`), sandboxed renderers, an `electron`-only preload, web permissions denied except clipboard and, for the app's own page, audio-only microphone (`restrictPermissions`).
- `find` strips secrets from found databases; desktop releases a password only via `unlock` for a string `find` returned; a machine never releases one. Keychain reads use `@napi-rs/keyring` in-process.

## Reach for the library before writing machinery

If a dependency owns the concern (retry, fallback, queueing, ordering, ids, streaming state), use it; a well-known format or algorithm (CSV/TSV, diff, glob, semver) goes to a small maintained package, proposed to the user. Unsupported: drop the feature, switch provider or ask; never hand-roll a wrapper. A dependency resolves only where declared.

| Hand-rolled | Owner |
| --- | --- |
| Effect copying data into `useState` | Derive inline; `select`; `useLiveQuery` |
| Loading / error flags | `useQuery` / `useMutation` state |
| Cached async function | `memoize` (memoza) |
| Shared or persisted UI state | seitu stores |
| `keydown` / `onKeyDown` | `useShortcut(s)`, else `@tanstack/react-hotkeys`; typed characters: `useTypedCharacter` |
| App-wide event | `globalHooks` |
| System notification | `notifications.notify` |
| `try`/`catch` fallback | `Result.try` / `Result.tryPromise` |
| Empty `catch` | `silently` |
| `pick`, `omit`, typed entries, list equality, search, push-if-absent | `@tamery/shared/utils` |
| `n === 1 ? '' : 's'` | `plural` |
| Key sliced from another `queryOptions` | The subject's `*QueryKey` builder |
| CSV / TSV | `d3-dsv` |
| Identifier casing | `change-case` |
| Dates | `date-fns`, `@date-fns/tz` |
| SQL formatting | `formatSql` |
| Long list | `@tamery/ui/hooks/use-virtualizer` |
| Scroll pinned to bottom | `use-stick-to-bottom` |
| Animated number | Kit `NumberFlow` |
| Class string switched on props | `cva` in `<component>.utils.ts`, `cn` at the call site |
