# oRPC procedures

Placement: `architecture.md` → API modules (a namespace shared by modules keeps its `index.ts` in `orpc/routers/`). Permissions: `architecture.md` → Permissions.

- After changing a router, run `tsc` in `apps/api` before `check-types` elsewhere: clients check against its emitted `.types`.
- `create`/`remove` take exactly one item, never `type.or(schema, schema.array())`: the offline outbox sends one row per call.
- No `.output()` schemas unless one also types something else: the inferred return type is the contract.
- **Errors are declared** in `.errors({ CODE: { message } })` and thrown as `errors.CODE()`. Clients narrow on `safe()`'s `definedError`, never code strings. A proxied error keeps its type only if the proxy declares it too (spread `@tamery/shared/share`'s maps).
- API and proxy deploy in parallel: each tolerates the other's previous version.
- Ids go as one array through `idIn`, never `inArray` (Postgres refuses past 65535 parameters); `syncDiff` diffs in memory.
- **Work that outlives its response is `BackgroundWork.fork(effect)`**, drained within `DRAIN_LIMIT_MS` (under Cloud Run's 10 s SIGTERM kill); `runInBackground` only where a promise library calls back. Sync publishes fork via `workspaces.publishToUsers`: awaited, Redis outages hang writes; bare, rejections exit Bun.
- **A Stripe call under a held lock is bounded** (`STRIPE_UNDER_LOCK`, `LOCK_TIMEOUT`): its transaction runs through `underLock(db, effect)`, whose `LockTimedOut` the caller answers as retryable. Client defaults hold the lock for minutes.
