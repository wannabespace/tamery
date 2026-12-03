# Effect

Native Effect only: an Effect primitive before hand-rolled machinery, no side table or per-method promise adapter. Read the installed d.ts, not v3 memory (`Context.Service`, `Effect.catch`).

## Services

- A module service's `Effect.gen` yields its dependencies once; its methods need only per-request services.
- Other modules import a module only through its `index.ts`; only `runtime.ts` composes layers.
- Functions are `Effect.fn(function* name(…))`, one yield per service per generator. Elsewhere `Effect.andThen(X, (x) => …)`; never `X.use(…)` nor data-first `Effect.flatMap(x, f)`.

## Database

- `db.transaction(() => effect)` joins each `db` query inside it, no `tx`; nested is a savepoint.

## Failures

- A failure a caller answers is a `Schema.TaggedError` with `static status` in `@tamery/shared/errors/<module>.ts`, failed as is, never mapped. Clients match its `_tag`, never a message.
- A failure the module recovers itself is a `Schema.TaggedError` in its `errors.ts`.
- Database, SDK, network failures are defects; recover via `Effect.tryPromise` or `catchDefect` (pg errors: `databaseError`).

## RPC

- A handler is `XRpcs.toLayerHandler('X', Effect.gen(…))`, its services resolved once at build; per request it reads `CurrentSession`/`RequestInfo`; payloads are Effect Schema. An RPC payload is the decoded type: a client passes what the server decodes.
- A stream handler returns a `Stream`; a client leaving interrupts it, so setup that pays or writes is `Effect.uninterruptible`. A long-lived one wraps in `keepAlive` (Bun drops a connection idle 60 s).
- A limit is `.annotate(RateLimit, …)` plus `IpRateLimit`, or `UserRateLimit` added after `PaidAi` and before the session middleware; `/rpc` reads the same pair.
- Contract arrays are readonly: a consumer takes `readonly T[]`, never `Schema.mutable`.
- A permission check that must precede `PaidAi` (else a refused call takes a paid slot) is `.annotate(RequiredPermission, path)`.

## Running

- `runPromise` only at a non-Effect boundary (better-auth, Hono, promise callbacks).
- Tests provide fakes as `Layer.succeed(Tag, …)` to `X.layer` in a `ManagedRuntime`, never `mock.module` of a service file. A test whose imports reach `~/runtime` mocks it; a `@tamery/db` mock also exports `relations`.
