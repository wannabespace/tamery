# oRPC procedures

Placement: `architecture.md` → API modules; a namespace shared by modules (`ai`, `account`, `webhooks`) keeps its `index.ts` in `apps/api/orpc/routers/`. Permissions: `architecture.md` → Permissions. Proxy, auth and secret invariants: `security.md`; AI procedures: `chat.md`.

- Copy a neighbouring procedure. Clients call through `ORPCRouter`, never a manual fetch.
- After changing a router, run `tsc` in `apps/api` before `check-types` elsewhere: clients check against its emitted `.types`.
- `create`/`remove` take exactly one item, never `type.or(schema, schema.array())`: the offline outbox sends one row per call.
- No `.output()` schemas; the inferred return type is the contract. Exception: a schema that also types something else (sync's Redis publisher, `banner`).
- **Errors are declared** in `.errors({ CODE: { message } })` and thrown as `errors.CODE()`; `new ORPCError` only where no `errors` map exists. Clients narrow on `safe()`'s `definedError`, never code strings. A proxied error keeps its type only if the proxy declares it too, so API and proxy spread the same maps (`@tamery/shared/share`).
- API and proxy deploy in parallel, so each side tolerates the other's previous version.
- `syncDiff` diffs in memory, never a query per client row. Ids go as one array through `idIn`, never `inArray` (one parameter per id; Postgres refuses past 65535).
- **Work that outlives its response is `BackgroundWork.fork(effect)`** (`platform/background.ts`), drained by `runtime.dispose` in `lib/shutdown.ts`; `runInBackground` stays where a promise library calls back (`packages/ai`). `DRAIN_LIMIT_MS` stays under Cloud Run's 10 s SIGTERM kill. Sync publishes fork via `workspaces.publishToUsers`: awaited, Redis outages hang writes; bare, rejections exit Bun.
- **A client disconnect interrupts the handler** (`@orpc/effect` runs it with the request signal). Follow-up work that must not be lost after a commit (share revocation after a membership change or a move) runs through `BackgroundWork.finish(effect)`, which outlives the disconnect and is drained on shutdown; lock waits before the commit stay interruptible.
- **A Stripe call under a held lock is bounded**: `STRIPE_UNDER_LOCK`, `LOCK_TIMEOUT` before the lock, and the transaction runs through `underLock(db, effect)` (`modules/billing/lock.ts`), which fails with `LockTimedOut` for the caller to answer retryable. Client defaults would hold the lock for minutes.
