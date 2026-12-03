# RPC procedures

Effect RPC (`effect/rpc`). Placement: `architecture.md` → API modules. Permissions: `architecture.md` → Permissions.

- `rpcs/<rpc>.ts` per rpc: `export const X = Rpc.make('X', …)`, payload and `success` inline (`OutputValues` for drivers), `error` lists every failure; a reused schema is exported from its owner. `index.ts` holds only the group.
- Contracts are bundled by clients: runtime imports only `effect`, client-safe `@tamery/shared/*` and `rpc/` files by relative path; handlers `import type`, never `~/` or `@tamery/db`.
- After changing a contract, run `tsc` in `apps/api` before `check-types` elsewhere: clients check against its emitted `.types`.
- The last `.middleware()` wraps the others; `RequestLog` goes last on each group. HTTP status is always 200, so alerts count the `rpc` log line's `status` (`httpApiStatus`).
- `create`/`remove` take one item: the offline outbox sends one row per call.
- No skew tolerance: a wire change bumps `RPC_PROTOCOL`, and servers answer any other version 426 "update required".
- Request info is read via `httpRequestHeaders`: RPC envelope headers are client-set.
- Ids go as one array through `idIn`, never `inArray` (Postgres refuses past 65535 parameters).
- **Work that outlives its response is `BackgroundWork.fork(effect)`**, drained within `DRAIN_LIMIT_MS` (Cloud Run kills at 10 s). Never await a sync publish (a Redis outage hangs the write).
- **A Stripe call under a held lock is bounded** (`STRIPE_UNDER_LOCK`, `LOCK_TIMEOUT`) through `underLock(db, effect)`; the caller answers `LockTimedOut` as retryable.
