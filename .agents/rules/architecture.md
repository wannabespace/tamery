# Architecture constraints

| Topic | Rule |
| --- | --- |
| API layer | oRPC, not REST or tRPC (`api.md`). |
| Effect | API code, module by module, and the app's query transport, Machine, sync, saved connections, device key, SQL runner, agent database tools (`core/agent`) and agent hand-off (`modules/chat`) on one runtime, `src/lib/runtime.ts` (`effect.md`); everything else stays on promises. |
| Client state | TanStack DB collections, not Zustand or React Context for data. `useLiveQuery({ query })`; `queryKey` only for `.fn.where`/opaque queries or a measured hot path. |
| Cloud DB ORM | Drizzle (`packages/db`), not raw SQL or Prisma. |
| Drizzle in Effect | `packages/drizzle-effect` (`drizzle-effect/pg`, one subpath entry per engine, no root entry): drizzle's Effect builders on the stable `pg` pool (its own TLS and `sslmode`) that Better Auth shares, not `@effect/sql-pg`, a promise `db.use` or drizzle's `drizzle-orm/postgres/effect` (its own RC wire client and a second pool). Publishable: no `@tamery/*` import (the caller hands in pool and relations only, no tuning options: sizing and timeouts are the pool's, unreported client errors go to its `error` event), `drizzle-orm`, `effect` and `pg` only as peers, released with `pnpm publish` (its README). |
| Runtime | Bun for servers; Node 22+ as fallback. |
| Testing | Bun test for unit tests, Playwright for E2E. |
| Schemas | zod everywhere except Effect code, which uses Effect Schema (`effect.md`). Objects strip unknown keys, never loose: input never smuggles a column into `.set()`. |
| UI components | shadcn registry first (`tamery-ui` hard rule 0). |
| Ids | uuid v7. A library's own id format is mapped in the persistence layer, never by widening a column. |
| Styles | Tailwind v4; no inline `style=` for layout or theme values unless a library's inline style beats every class. |
| Geo-IP | DB-IP Lite read in-process; user IPs never go to a lookup service. Not GeoLite2 (EULA demands deleting outdated copies). CC BY 4.0: UI showing a result links to DB-IP. |
| Table page state | Selection and drafts never persist in `tablePageStore` (every cell subscribes); they live in `tableSessionStore`. |
| Secrets | `security.md` → Secrets and environment. |
| Feature code | A module (Modules). A single page's code sits beside its route in `-components/`, `-lib/`, `-utils/`; shared code in `core/<domain>/` (Core layout). |

## Collections and sync

- Every synced collection is in `core/collections.ts`. Online-only: auth, workspace creation, AI.
- Synced writes go through `mutateOffline`: synced collections have no `onInsert`/`onUpdate`/`onDelete`, so a bare `insert` outside it throws. A collection's `mutations` lists only the operations the app issues; a missing one rolls back instead of retrying, since a retried write blocks the FIFO outbox. The executor retries every error except a non-5xx `ORPCError`, which rolls back.
- Server `create`/`remove` are idempotent through ids, never `updatedAt` (`onConflictDoNothing`, `remove` succeeds on a missing row, plan-limit counts exclude the incoming id), or a lost response becomes a 5xx retried forever or a `FORBIDDEN`/`NOT_FOUND` rollback. A `create` whose unique key holds another row returns that row.
- **The server owns `updatedAt`**. A catch-up sends `{ id, updatedAt }` of the synced layer, never whole or visible rows (an empty array is normal), and gets every row whose version differs, older included.
- `connections.resolve` answers `unchanged` only for the exact `version`; the app skips it while string and row share a stamp (else an unsent edit is overwritten).
- Only the Web Locks leader window persists the outbox.
- In `connectionStringsCollection` (local-only) an absent row means "not resolved yet", never a negative answer.
- A collection joins the `_protected` readiness await only if something reads it synchronously.
- **Only `fullSignOut` may call `cleanCollections()`**, or route context and `getCollections()` split.
- `persistedCollectionOptions` takes `schemaVersion: PERSISTED_SCHEMA_VERSION`, never a literal (mixed versions reset each other's tables). Bump it to invalidate all local data.
- A row field is never optional: a value or `null`. A new field needs no bump and no read default; rows from earlier builds are unsupported.
- Derive on read what stored fields imply; never store it.

## Workspaces

Better Auth's `organization` plugin is remapped to `workspace`. Roles and access: `security.md` → Workspaces and roles.

- Every user has a default personal workspace.
- Scope connections inside each `useLiveQuery`, never a post-query `.filter()`. Read workspaces from `workspacesCollection` (offline).
- The active workspace is per-device `localStorage`, never on the session; pass its id to Better Auth explicitly.
- The workspace row carries the member's `role`, and its `updatedAt` is the later of the workspace's and the membership's, so a role change reaches an offline device.
- Every change publishes to every member.
- A confirmed connection delete wipes its local string, so `connections.move` sends a member of both workspaces only an upsert.

## Deleted records

- Hard deletes only: no `deleted_at`, no read filters. A new table gets the `keep_deleted_record` trigger (copies into `deleted_records`) or joins the left-out list in `packages/db/schema/deleted-records.test.ts`.
- Restore is manual SQL; key rotation re-encrypts the copies; the purge erases them after 90 days (`monorepo.md` → Deploys).

## Permissions

- Permix, defined once in `packages/shared/permissions.ts`. Only user/plan grants; engine support stays in `capabilities.ts`. AI providers: `chat.md` → AI providers.
- **Plans belong to users, never workspaces.** A Team grants nothing beyond Pro, and a seat holder never sees the payer's billing.
- A Seat matches the account's normalized email once verified, only while the Team is active. During a trial only one seat can be given besides the payer's own; the Stripe sync drops the newest seats when the count falls.
- **`syncSubscription` is the only writer of subscription rows and seats**: it re-reads Stripe under a per-subscription lock, so a stale event cannot restore old state. An event for a deleted account stores nothing and cancels billing.
- **Getting in stays easy**: getting a first connection working (form, parsing, test, diagnosis, Explain with AI on a failed test) is free on every plan, no quota.
- Server: `permissionsMiddleware` then `requirePermission('<entity>.<action>')` in the handler, or `permissions.checkOrDie` when the refusal needs its own error (`effect.md` → oRPC).
- Client: render reads `usePermissions().check` (plain `permix.check`, only for route guards and lazy menus, never sees access arrive); a locked control's press goes through `checkOrUpgrade`.

## Auth

Better Auth, never custom JWT or NextAuth. Token and challenge invariants: `security.md` → Auth.

- The site caches the session and drops it on `$sessionSignal`; a session change outside the auth client must drop it too.

## Memoization

React Compiler covers `apps/app`, `apps/main`, `apps/share` and their packages.

- A `use*` function calling no hooks is skipped: mark it `'use memo'` when its results feed props or context.
- A literal default on a hook result (`data: rows = []`) defeats memoization; hot components default to a module constant.
- Verify a bailout with `babel-plugin-react-compiler` and a `logger`, not by reading source.

## Analytics

- A user-facing `useMutation` names its event in `meta: { event: 'object_verb' }`; other actions call `posthog.capture`.
- **Properties carry enums and counts only**, never SQL, names, values or error messages (privacy policy). Personal data is only email and name via `identify`.
- An expected failure (refused connection, network drop) is no `$exception`; report `connection_failed`. A cloud proxy failure while the device is online stays an `$exception`. Other exceptions pass `sanitizeLogData`.
- Replays never record network payloads (decrypted strings); huge DOM regions carry `ph-no-capture`; autocapture masks text.
- `signed_up` comes only from the API.
- **Share usage analytics** off: posthog-js never loads, even after sign-out or **Clear cache**; per device and app, so server events and the CLI are outside it.
- Site and share site: cookieless, no autocapture or recording, never identified; their `before_send` strips URLs (emails, challenges and share ids live there).
- CLI: nothing while `DO_NOT_TRACK` is `1`/`true`; await the send before `process.exit`.

## Site SEO

- Every public `apps/main` page sets its `head` via `seo()` with its `path`. Nothing page-specific in a layout or the root: TanStack concatenates links, and Google ignores duplicate canonicals.
- List a new public page in `routes/sitemap[.]xml.ts` and `routes/llms[.]txt.ts`. Nothing to index: `noindex` meta, still crawlable.
- Trailing slashes 308 from `src/start.ts` (`apps/main`, `apps/docs`); the router's own is a 307. The `Location` starts with exactly one `/`: a leading `//` or `/\` is protocol-relative and leaves the site.

## Modules

`apps/app` and `apps/main`: a core plus `src/modules/<name>/`.

- **No registries**: whoever renders or runs a feature imports it from its module file. Never a slot array (hides wiring from find-references).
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
- Shortcuts are bound and hinted by id (`core/keyboard/shortcuts.ts`), never literal keys; a `Tooltip` hint gates `desktopOnly` itself. Arrows, Escape ladder steps and widget-local keys stay literal.
- Every Settings page is listed in `core/settings/sections.ts`.

## App startup graph (`apps/app`)

- The entry `src/entry.ts` runs `z.config({ jitless: true })`, then `import('./main')`: zod reads it as each object schema is built, and its eval probe breaks the CSP. Never make `main.tsx` the entry.
- `beforeLoad` imports stay eager: reach collections via parent route context or `await import()`; import the owning leaf (`code-style.md`).
- `core/queries` and `core/runtime` stay acyclic, or `createQuery` throws "before initialization".
- `main.tsx` exports nothing; singletons live in leaves; library code uses the stored history, never the router instance.
- Only `src/lib/warmup.ts` starts heavy chunks early; reach an editor dialog through a ref outside its module.
- `pnpm run check:app-graph` keeps `lib/database` and Monaco off first paint and layouts, and `entry.ts` to its one import. Boot shell: `tamery-ui` patterns → Window chrome, Boot shell.
- One browser runtime (`lib/runtime.ts`), run only at a TanStack boundary (`queryFn`, `mutationFn`, a DB callback) as `runtime.runPromise(effect, { signal })`; collection utils return effects. The Effect API client is `lib/api.ts`, never `lib/orpc.ts` (on first paint); `lib/auth.ts` reaches the runtime by `import()`.

## Connection routes

- Tabs live in `connectionResourceStore.tabs` (`~/core/connection/stores`); a tab's type lives in its id alone. A tab id is readable and the only route param; an unmatched id is closed.
- `$tabId`'s `beforeLoad` stays pure (it runs on hover preload).
- The resource page leaves for the dashboard when its connection row disappears (a refetch would throw). Leaving a tab whose object is gone: remove the tab before navigating to the index.
- Runner state is per tab, never on the resource store. A run is a fiber in `RunnerRuns`, keyed by tab: Stop and closing the tab interrupt it (the transport cancels the statement); an open transaction outlives its run. Visualizer DDL drafts are memory-only per resource.
- Which Navigator list is up is never persisted: every reload opens on Tables.
- A new `connectionResourceType` key may be required (seitu fills it from defaults); changing a key's `typeof` drops it.

## Connection introspection queries

- `core/queries/<subject>/` per thing the UI edits, `shared/` across subjects. One query per file exporting one `<verb><Subject>Query`; shared builders in `shape.ts`/`shape/`. Subject folders never import each other. Query files hold queries only; sequencing saves lives in the feature.
- One statement per file, a `createQuery` over every dialect (`dialects.md`). Atomic runs: `transaction(queryParams)`'s `tx`.
- A query runs as `runOn(connectionResource)` (`runOnConnection`), `run(queryParams)` only with params in hand: a `queryFn` runs that effect as `runtime.runPromise(effect, { signal })`, so TanStack's cancel interrupts it and sends the driver's `cancel`. A driver failure arrives as the decoded `DriverError` (proxy and Machine: `INTERNAL_SERVER_ERROR` `data`; desktop: `QueryOutcome`); diagnosis reads its code before the text.
- **A catalog query returning one row per column must ORDER BY key position** (definitions rebuild indexes and constraints from row order); SQL Server's excludes `INCLUDE` columns.
- User-authored SQL expressions via `sql.raw`; form identifiers and values via `sql.id`/`sql.lit`.
- A `memoize`d query factory takes what its SQL reads, never the whole `ConnectionResource` (memoza keys structurally).
- `queryClient` is `networkMode: 'always'` (databases are often local). Build API queries from `orpc`, never hand-written keys, to get the `API_QUERY_KEY` defaults.
- Diagnose errors with `failedAttempt(error).online`, never `useIsOnline()`.
- Where `keepPreviousData` would show the previous connection's data, keep it only for the same resource id.

## Desktop processes

Security: `security.md` → Desktop, MCP server.

- **Database drivers never run in main**: synchronous driver work beachballs every window. Keep other blocking work (sync file, keychain, process calls) out of main too.
- Main's static imports run before its first window: `import()` on-demand dependencies, and build no zod schema at load.
- **The desktop machine is its own utility process**, never the database process (host-key handling differs; `forwarding.use` is one per process). Its config folder is never the CLI's.
- Main's services share one runtime (`lib/runtime.ts`) and the IPC table is built from them (`makeElectron`): a method returning an Effect runs at the boundary and fails as a plain `Error(message)`, since the preload strips only an `Error: ` prefix.
- A process main forks is a scoped resource whose finalizer kills it; the machine's also awaits its exit, or a restart finds the port taken. Stop one by closing its scope or interrupting its fiber.
- A `Stream.callback` over a process's messages subscribes when its consumer runs: fork that consumer with `startImmediately: true`, or a reply sent first is lost.
- Copying a database needs both ends on this computer (`canCopyHere`) and writes `BEGIN`/`COMMIT` itself, never `--single-transaction` (EOF commits).

## Reach for the library before writing machinery

If a dependency owns the concern (retry, fallback, queueing, ordering, ids, streaming state), use it; a well-known format or algorithm (CSV/TSV, diff, glob, semver) goes to a small maintained package, proposed to the user. Unsupported: drop the feature, switch provider or ask; never hand-roll a wrapper. A dependency resolves only where declared.

| Hand-rolled | Owner |
| --- | --- |
| Effect copying data into `useState` | Derive inline; `select`; `useLiveQuery` |
| Loading / error flags | `useQuery` / `useMutation` state |
| Cached async function | `memoize` (memoza) |
| Redis counter with a window | `RateLimiter` (`effect/persistence`); a procedure's: `rateLimitMiddleware` |
| Shared or persisted UI state | seitu stores |
| `keydown` / `onKeyDown` | `useShortcut(s)`, else `@tanstack/react-hotkeys`; typed characters: `useTypedCharacter` |
| App-wide event | `globalHooks` |
| System notification | `notifications.notify` |
| `try`/`catch` fallback | `Result.try` (`effect`); async: `Effect.tryPromise` + `Effect.result` / `orElseSucceed` inside an Effect, `.catch` in a plain async function or the preload (sandboxed, no Effect runtime). `apps/main` and `apps/share` bundle no `effect`: `.catch`, `try`/`catch`, there and in every module they import (`check:app-graph`) |
| Empty `catch` | `silently` |
| `pick`, `omit`, typed entries, list equality, search, push-if-absent | `@tamery/shared/utils` |
| `n === 1 ? '' : 's'` | `plural` |
| Key sliced from another `queryOptions` | The subject's `*QueryKey` builder |
| CSV / TSV | `d3-dsv` |
| JSON5, YAML | `effect/encoding` |
| Identifier casing | `change-case` |
| Dates | `date-fns`, `@date-fns/tz` |
| SQL formatting | `formatSql` |
| Long list | `@tamery/ui/hooks/use-virtualizer` |
| Scroll pinned to bottom | `use-stick-to-bottom` |
| Animated number | Kit `NumberFlow` |
| Class string switched on props | `cva` in `<component>.utils.ts`, `cn` at the call site |
