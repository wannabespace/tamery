# RPC procedures

Effect RPC (`effect/rpc`). Placement, permissions: `architecture.md` → API modules, Permissions.

- Per rpc `rpcs/<rpc>.ts` (payload, `success` inline, `OutputValues` for drivers, `error` own failures) and `handlers/<rpc>.ts`. Shared schemas: `rpcs/schemas.ts`, generic: `rpc/schemas.ts`, never an endpoint. `index.ts` composes.
- Contracts are bundled by clients: runtime imports only `effect`, client-safe `@tamery/shared/*` and `rpc/` files by relative path; handlers `import type`, never `~/` or `@tamery/db`.
- After changing a contract, run `tsc` in `apps/api` before `check-types` elsewhere: clients check its emitted `.types`.
- The last `.middleware()` wraps the others; `RequestLog` goes last on each group. HTTP status is always 200; alerts count the `rpc` log line's `status` (`httpApiStatus`).
- `create`/`remove` take one item (the outbox sends a row per call).
- A wire change raises `RPC_MIN_VERSION` (older 1.x get 426); a route in `orpc-deprecated/routers.ts` needs a legacy adapter.
- 0.x-only code (gone after 2027-01) has `deprecated` in its path or `WARN(deprecated)`.
- Read request info via `httpRequestHeaders`: envelope headers are client-set.
- Ids go as one `idIn` array, never `inArray` (Postgres caps params at 65535).
- **Work that outlives its response is `BackgroundWork.fork(effect)`**, drained within `DRAIN_LIMIT_MS` (Cloud Run kills at 10 s). Never await a sync publish (a Redis outage hangs it).
- **A Stripe call under a held lock is bounded** (`STRIPE_UNDER_LOCK`, `LOCK_TIMEOUT`) via `underLock(db, effect)`; callers retry `LockTimedOut`.
