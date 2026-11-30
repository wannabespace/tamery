# Effect

Native Effect only: an Effect primitive before hand-rolled machinery (`LayerMap`, `RcMap`, `FiberMap`, `Schedule`, `Match`, `Stream`, `Redacted`), no side table or per-method promise adapter. Read the installed d.ts, not v3 memory (`Context.Service`, `Effect.catch`).

## Services

- A module service is a `Context.Service` built from `Effect.gen` that yields its dependencies once (`apps/api/modules/billing`); its methods need only per-request services.
- A module's `index.ts` exports its services and layer; other modules import only it. `runtime.ts` alone composes layers and wires live clients; `platform/*` files are tags.
- A service never imports a router's `events.ts` (cycle via `~/orpc` → `runtime`); publishers live in the module.
- Functions are `Effect.fn(function* name(…))`. In a generator name a service, then call it: `const chatSession = yield* ChatSession`, `chatSession.ensureChat(…)`. Never `yield* (yield* X).method(…)` (`tamery/no-restricted-syntax`), and one yield per service per generator. Elsewhere `Effect.andThen(X, (x) => …)`. Never `X.use(…)` nor data-first `Effect.flatMap(x, f)`.

## Database

- `Db` is drizzle's Effect API (`yield* db.select()…`; promise `@tamery/db`: Better Auth, scripts). `db.transaction(() => effect)` joins each `db` query, no `tx`; nested is a savepoint.
- A transaction holding a lock across a Stripe call runs through `underLock` (`api.md`).

## Failures

- A failure a caller answers is an oRPC `error(code, { message })` class with `static status` in `@tamery/shared/errors/<module>.ts`, failed as is (`Effect.fail(new X())`), never mapped. A new file joins `declaredErrors` in `orpc-error.ts`: the API's `ERROR_STATUS` derives from it, else its code answers 400. The app reads a status from the response (`ResponseError` cause), never from a code map.
- A failure the module recovers itself is a `Schema.TaggedError` in its `errors.ts`.
- A union of tagged errors is `XSchema` with `type X = typeof XSchema.Type`.
- Database (`db-session.ts`), SDK, network failures are defects (`Effect.promise`); recover via `Effect.tryPromise` or `catchDefect`: a query dies as `EffectDrizzleQueryError`, its `SqlError` in `cause` (bare on BEGIN/COMMIT); match `reason._tag` (`underLock`).

## oRPC

- Handlers are `.effect(function* name(…))`; middleware that needs services is `middlewareGen`. Inputs are Effect Schema, except one built from a `@tamery/db` or shared schema (a copy drifts) or checking an email (`z.email()`, no regex).
- Every package whose emitted `.types` carry a router depends on `@orpc/contract`, else clients see `any` outputs.
- A permission check that must precede `paidAiMiddleware` (else a refused call takes a paid slot) or guards a generator handler is `requirePermissionMiddleware`.

## Running

- `runPromise` only at a non-Effect boundary: better-auth, generator handlers, Hono, promise library callbacks. Never inside an Effect.
- Tests build a service with `ManagedRuntime.make(X.layer.pipe(Layer.provide(fakes)))`; fakes are `Layer.succeed(Tag, …)`, never `mock.module` of a service file. A test whose imports reach `~/runtime` mocks it; a `@tamery/db` mock also exports `relations`.
