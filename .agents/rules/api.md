# RPC procedures

Placement, permissions: `architecture.md` → API modules, Permissions.

- Per rpc a contract `@tamery/api-contract/<module>/<rpc>.ts` via `makeRpc` (payload, `success` inline, `OutputValues` for drivers, `error` own failures) and a handler `handlers/<rpc>.ts`. Shared schemas: `<module>/schemas.ts`, generic: `@tamery/shared/schemas`, never an endpoint.
- Server types reach it as `ServerTypes` (`declare module` in `rpc/context.ts`).
- The last `.middleware()` wraps the others; `RequestLog` goes last on each group. HTTP status is always 200; alerts count the `rpc` log line's `status` (`httpApiStatus`).
- `create`/`remove` take one item (the outbox sends a row per call).
- An answer the client cannot decode asks for an update like a 426: new response fields are free, a new error tag, literal or type is not. A payload change old clients cannot send raises `RPC_MIN_VERSION`; a route in `orpc-deprecated/routers.ts` needs a legacy adapter.
- 0.x-only code (gone after 2027-01) has `deprecated` in its path or `WARN(deprecated)`, plus the `@orpc/*` deps.
- Read request info via `httpRequestHeaders`: envelope headers are client-set.
- Ids go as one `idIn` array, never `inArray` (Postgres caps params at 65535).
- **Work that outlives its response is `BackgroundWork.fork(effect)`**, drained within `DRAIN_LIMIT_MS` (Cloud Run kills at 10 s). Never await a sync publish (a Redis outage hangs it).
- **A Stripe call under a held lock is bounded** (`STRIPE_UNDER_LOCK`, `LOCK_TIMEOUT`) via `underLock(db, effect)`; callers retry `LockTimedOut`.
