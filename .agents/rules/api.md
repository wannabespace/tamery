# RPC procedures

Effect RPC (`effect/rpc`). Placement: `architecture.md` → API modules. Permissions: `architecture.md` → Permissions.

- Per rpc a contract `@tamery/api-contract/<module>/<rpc>.ts` via `makeRpc` (payload, `success` inline, `OutputValues` for drivers, `error` own failures) and a handler `handlers/<rpc>.ts`. Shared schemas: `<module>/schemas.ts`, generic: `@tamery/shared/schemas`, never an endpoint.
- Clients import `@tamery/api-contract`, never `@tamery/api`; it never reaches the api or `@tamery/db` (`check-app-graph`). Server types reach it as `ServerTypes` (`declare module` in `rpc/context.ts`).
- The last `.middleware()` wraps the others; `RequestLog` goes last on each group. HTTP status is always 200, so alerts count the `rpc` log line's `status` (`httpApiStatus`).
- `create`/`remove` take one item: the offline outbox sends one row per call.
- A wire change raises `RPC_MIN_VERSION`; older 1.x clients get 426 "update required".
- Request info is read via `httpRequestHeaders`: RPC envelope headers are client-set.
- Ids go as one array through `idIn`, never `inArray` (Postgres refuses past 65535 parameters).
- **Work that outlives its response is `BackgroundWork.fork(effect)`**, drained within `DRAIN_LIMIT_MS` (Cloud Run kills at 10 s). Never await a sync publish (a Redis outage hangs the write).
- **A Stripe call under a held lock is bounded** (`STRIPE_UNDER_LOCK`, `LOCK_TIMEOUT`) through `underLock(db, effect)`; the caller answers `LockTimedOut` as retryable.
