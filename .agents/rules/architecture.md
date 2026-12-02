# Architecture constraints

| Topic | Rule |
| --- | --- |
| API layer | Effect RPC, not REST or tRPC (`api.md`). |
| Effect | All non-UI logic, app included (`effect.md`); `runPromise` only at a boundary: React, event handlers, library callbacks. |
| Client state | TanStack DB collections, not Zustand or React Context for data. `useLiveQuery({ query })`; `queryKey` only for `.fn.where`/opaque queries or a measured hot path. |
| Cloud DB | Drizzle (`packages/db`), not raw SQL or Prisma. In Effect: `packages/drizzle-effect` on the one `pg` pool Better Auth shares, never `@effect/sql-pg` or `drizzle-orm/postgres/effect` (a second pool). It is published: no `@tamery/*` import, `drizzle-orm`/`effect`/`pg` only as peers. |
| Runtime | Bun, Node 22+ as fallback; Playwright for E2E. |
| Schemas | zod, except Effect code (Effect Schema). Objects strip unknown keys, never loose: input never smuggles a column into `.set()`. |
| Ids | uuid v7. A library's own id format is mapped in the persistence layer, never by widening a column. |
| Geo-IP | DB-IP Lite in-process; user IPs never go to a lookup service. Not GeoLite2 (EULA demands deleting old copies). CC BY 4.0: UI showing a result links to DB-IP. |
| Table page state | Selection and drafts live in `tableSessionStore`, never `tablePageStore` (every cell subscribes). |

## Collections and sync

- Online-only: auth, workspace creation, AI; all other data syncs.
- Synced writes go through `mutateOffline`. A collection's `mutations` lists only operations the app issues: a missing one rolls back, where a retry would block the FIFO outbox. Every error retries except a tagged one whose `static status` is under 500, which rolls back.
- Server `create`/`remove` are idempotent through ids, never `updatedAt` (`remove` succeeds on a missing row, plan-limit counts exclude the incoming id), or a lost response is retried forever or rolled back. A `create` whose unique key holds another row returns that row.
- **The server owns `updatedAt`**. A catch-up sends `{ id, updatedAt }` of the synced layer, never whole or visible rows, and gets every row whose version differs, older included.
- `connections.resolve` answers `unchanged` only for the exact `version`; the app skips it while string and row share a stamp (else an unsent edit is overwritten).
- Only the Web Locks leader window persists the outbox.
- In `connectionStringsCollection` (local-only) an absent row means "not resolved yet", never a negative answer.
- A collection joins the `_protected` readiness await only if something reads it synchronously.
- **Only `fullSignOut` may call `cleanCollections()`**, or route context and `getCollections()` split.
- `persistedCollectionOptions` takes `schemaVersion: PERSISTED_SCHEMA_VERSION`, never a literal (mixed versions reset each other's tables).
- A row field is never optional: a value or `null`. A new field needs no bump and no read default; rows from earlier builds are unsupported.

## Workspaces

Better Auth's `organization` plugin is remapped to `workspace`. Roles: `security.md` → Workspaces and roles.

- Scope connections inside each `useLiveQuery`, never a post-query `.filter()`.
- The active workspace is per-device `localStorage`, never on the session; pass its id to Better Auth explicitly.
- A workspace row's `updatedAt` is the later of the workspace's and the membership's, so a role change reaches an offline device.
- A confirmed connection delete wipes its local string, so `connections.move` sends a member of both workspaces only an upsert.

## Deleted records

Hard deletes only: no `deleted_at`, no read filters; `deleted_records` copies are restored by manual SQL and purged after 90 days.

## Permissions

- Permix in `packages/shared/permissions.ts`: user/plan grants only; engine support stays in `capabilities.ts`.
- **Plans belong to users, never workspaces.** A Team grants nothing beyond Pro, and a seat holder never sees the payer's billing. A Seat matches the verified, normalized email, only while the Team is active.
- **`syncSubscription` is the only writer of subscription rows and seats**: it re-reads Stripe under a per-subscription lock, so a stale event cannot restore old state.
- **Getting in stays easy**: getting a first connection working (form, parsing, test, diagnosis, Explain with AI on a failed test) is free on every plan, no quota.
- Server: `Permissions` middleware then `requirePermission('<entity>.<action>')`, or `permissions.checkOrDie` for its own error (`effect.md` → RPC).
- Client: render reads `usePermissions().check` (plain `permix.check` never sees access arrive: route guards and lazy menus only); a locked control's press goes through `checkOrUpgrade`.

## Auth

Better Auth, never custom JWT or NextAuth (`security.md` → Auth). The site caches the session and drops it on `$sessionSignal`; a session change outside the auth client must drop it too.

## Memoization

- React Compiler skips a `use*` function calling no hooks: mark it `'use memo'` when its results feed props or context.
- A literal default on a hook result (`data: rows = []`) defeats memoization; hot components default to a module constant.

## Analytics

- A user-facing `useMutation` names its event in `meta: { event: 'object_verb' }`; other actions call `posthog.capture`.
- **Properties carry enums and counts only**, never SQL, names, values or error messages (privacy policy). Personal data is only email and name via `identify`.
- An expected failure (refused connection, network drop) is no `$exception`; report `connection_failed`. A cloud proxy failure while online stays an `$exception`. Other exceptions pass `sanitizeLogData`.
- Replays never record network payloads (decrypted strings); huge DOM regions carry `ph-no-capture`; autocapture masks text.
- `signed_up` comes only from the API.
- **Share usage analytics** off: posthog-js never loads, even after sign-out or **Clear cache**; per device and app, so server events and the CLI are outside it.
- Site and share site: cookieless, no autocapture or recording, never identified; `before_send` strips URLs (emails, challenges and share ids live there).
- CLI: nothing while `DO_NOT_TRACK` is `1`/`true`; await the send before `process.exit`.

## Site SEO

- Every public `apps/main` page sets its `head` via `seo()` with its `path`; nothing page-specific in a layout or the root (TanStack concatenates links; Google ignores duplicate canonicals).
- List a new public page in `routes/sitemap[.]xml.ts` and `routes/llms[.]txt.ts`. Nothing to index: `noindex` meta, still crawlable.
- Trailing slashes 308 from `src/start.ts` (the router's own is a 307). The `Location` starts with exactly one `/`: `//` or `/\` leaves the site.

## Modules

`apps/app` and `apps/main`: a core plus `src/modules/<name>/`; a single page's code sits beside its route in `-components/`, `-lib/`, `-utils/`.

- **No registries**: whoever renders or runs a feature imports it from its module file, never a slot array (hides wiring from find-references).
- **Import where the chunk loads**: wire a feature from the layout that shows it.
- A module owns its state under its own storage key; the resource store keeps only `activeTabId`, `tabs`, `showSystem`.
- `apps/main` is SSR: the `loader` awaits `context.queryClient.query({ ...options, staleTime: 'static' })` for every query it renders (no loading state on first paint). Auth guards in `beforeLoad`, never `loader` (runs in parallel). No `.lazy.tsx`.

### API modules

- `apps/api/modules/<name>/` per domain term; feature-less infrastructure in `lib/`, RPC server plumbing in `rpc/`.
- **Modules depend one way**: import another by `~/modules/<name>/...`, never back; own files (mocks too) by relative path.

## Core layout (`apps/app/src/core`)

- One folder per domain, never a technical bucket; domain-less infrastructure in `lib/`, stateless helpers in `utils/`. `components/` only for app-global UI no feature owns.
- Core holds only what more than one route or module uses.
- Shortcuts are bound and hinted by id (`core/keyboard/shortcuts.ts`), never literal keys; a `Tooltip` hint gates `desktopOnly` itself. Arrows, Escape ladder steps and widget-local keys stay literal.

## App startup graph (`apps/app`)

- `src/entry.ts` runs `z.config({ jitless: true })` before `import('./main')` (zod's eval probe breaks the CSP): never make `main.tsx` the entry.
- `beforeLoad` imports stay eager: reach collections via parent route context or `await import()`.
- `core/queries` and `core/runtime` stay acyclic, or `createQuery` throws "before initialization".
- `main.tsx` exports nothing; singletons live in leaves; library code uses the stored history, never the router instance.
- Only `src/lib/warmup.ts` starts heavy chunks early; reach an editor dialog through a ref outside its module.
- One browser runtime (`lib/runtime.ts`), run only at a TanStack boundary (`queryFn`, `mutationFn`, a DB callback) as `runtime.runPromise(effect, { signal })`, so a cancel interrupts it. The Effect API client is `lib/api.ts`.

## Connection routes

- A tab's type lives in its readable id, the only route param; an unmatched id is closed.
- `$tabId`'s `beforeLoad` stays pure (it runs on hover preload).
- When the connection row disappears the resource page leaves for the dashboard (a refetch would throw); a tab whose object is gone is removed before navigating away.
- Runner state is per tab, never on the resource store; an open transaction outlives its run. Visualizer DDL drafts are memory-only per resource.
- The Navigator's list is never persisted: every reload opens on Tables.
- A new `connectionResourceType` key may be required (seitu fills it from defaults); changing a key's `typeof` drops it.

## Connection introspection queries

- `core/queries/<subject>/` per thing the UI edits, `shared/` across subjects; one `<verb><Subject>Query` per file, one statement, a `createQuery` over every dialect (`dialects.md`). Subject folders never import each other; sequencing saves lives in the feature.
- Run a query as `runOn(connectionResource)`, `run(queryParams)` only with params in hand. Diagnosis reads a `DriverError`'s code before its text.
- **A catalog query returning one row per column must ORDER BY key position** (definitions rebuild indexes and constraints from row order); SQL Server's excludes `INCLUDE` columns.
- User-authored SQL expressions via `sql.raw`; form identifiers and values via `sql.id`/`sql.lit`.
- A `memoize`d query factory takes what its SQL reads, never the whole `ConnectionResource` (memoza keys structurally).
- Build API queries from `rpc` (`lib/rpc.ts`), never hand-written keys, to get the `API_QUERY_KEY` defaults.
- Diagnose errors with `failedAttempt(error).online`, never `useIsOnline()`.
- Where `keepPreviousData` would show the previous connection's data, keep it only for the same resource id.

## Desktop processes

Security: `security.md` → Desktop, MCP server.

- **Database drivers never run in main**: synchronous work there (drivers, sync file, keychain, process calls) beachballs every window.
- Main's static imports run before its first window: `import()` on-demand dependencies, and build no zod schema at load.
- **The desktop machine is its own utility process**, never the database process (host-key handling differs; `forwarding.use` is one per process). Its config folder is never the CLI's.
- An IPC method returning an Effect fails as a plain `Error(message)`, since the preload strips only an `Error: ` prefix.
- A forked process is a scoped resource whose finalizer kills it; the machine's also awaits its exit, or a restart finds the port taken.
- A `Stream.callback` over a process's messages subscribes when its consumer runs: fork that consumer with `startImmediately: true`, or a reply sent first is lost.
- Copying a database writes `BEGIN`/`COMMIT` itself, never `--single-transaction` (EOF commits).

## Reach for the library before writing machinery

If a dependency owns the concern (retry, queueing, ordering, ids, streaming state), use it; a well-known format or algorithm goes to a small maintained package, proposed to the user. Unsupported: drop the feature, switch provider or ask; never hand-roll a wrapper.

| Hand-rolled | Owner |
| --- | --- |
| Cached async function | `memoize` (memoza) |
| Redis counter with a window | `RateLimiter` (`effect/persistence`); an rpc's: `rateLimit` first in its handler |
| Shared or persisted UI state | seitu stores |
| `keydown` / `onKeyDown` | `useShortcut(s)`, else `@tanstack/react-hotkeys`; typed characters: `useTypedCharacter` |
| App-wide event | `globalHooks` |
| System notification | `notifications.notify` |
| `try`/`catch` fallback | `Result.try` (`effect`); async: `Effect.tryPromise` + `Effect.result` / `orElseSucceed` inside an Effect, `.catch` in a plain async function, the preload, `apps/main` and `apps/share` (no `effect` there) |
| Empty `catch` | `silently` |
| `pick`, `omit`, typed entries, list equality, search, push-if-absent | `@tamery/shared/utils` |
| `n === 1 ? '' : 's'` | `plural` |
| Key sliced from another `queryOptions` | The subject's `*QueryKey` builder |
| CSV / TSV | `d3-dsv` |
| JSON5, YAML | `effect/encoding` |
| Identifier casing | `change-case` |
| Dates | `date-fns`, `@date-fns/tz` |
| SQL formatting | `formatSql` |
| Scroll pinned to bottom | `use-stick-to-bottom` |
| Animated number | Kit `NumberFlow` |
| Class string switched on props | `cva` in `<component>.utils.ts`, `cn` at the call site |
