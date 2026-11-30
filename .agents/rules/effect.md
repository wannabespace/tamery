# Effect

Native Effect only: an Effect primitive before hand-rolled machinery (`LayerMap`, `RcMap`, `FiberMap`, `Schedule`, `Match`, `Stream`, `Redacted`), never a side table or a per-method promise adapter. Check the installed d.ts, not memory of v3 (`Context.Service`, `Effect.catch`).

## Services

- A module service is a `Context.Service` built from `Effect.gen` that yields its dependencies once (reference: `apps/api/modules/billing`); its methods need only per-request services.
- A module's `index.ts` exports its services and layer; other modules import only it. `runtime.ts` alone composes layers and wires live clients; `platform/*` files are tags.
- A service never imports a router's `events.ts` (cycle via `~/orpc` → `runtime`); publishers live in the module.
- Functions are `Effect.fn(function* name(…))`. In a generator name a service, then call it: `const chatSession = yield* ChatSession`, `chatSession.ensureChat(…)`. Never `yield* (yield* X).method(…)` (`tamery/no-restricted-syntax`), and one yield per service per generator. Elsewhere `Effect.andThen(X, (x) => …)`. Never `X.use(…)` nor data-first `Effect.flatMap(x, f)`.

## Database

- `Db` is promise drizzle on `@tamery/db`'s pool, `db.use((query) => …)`; never `@effect/sql-pg` (rejects `sslmode=no-verify`). Inner `db.use`s and transactions join `db.transaction(effect)`; its body runs to the end on its own fiber.
- A transaction holding a lock across a Stripe call runs through `underLock` (`api.md`).

## Failures

- A failure a caller answers is an oRPC `error(code, { message })` class with `static status` in `@tamery/shared/errors/<module>.ts`, failed as is (`Effect.fail(new X())`), never mapped. A new file joins `declaredErrors` in `orpc-error.ts`: the API's `ERROR_STATUS` derives from it, else its code answers 400. The app reads a status from the response (`ResponseError` cause), never from a code map.
- A failure the module recovers itself is a `Schema.TaggedError` in its `errors.ts`.
- A union of tagged errors is `XSchema` with `type X = typeof XSchema.Type`.
- Database, SDK, network failures are defects (`Effect.promise`); recover via `Effect.tryPromise` or `catchDefect` on `DrizzleQueryError` (pg code in `cause`, `underLock`).

## oRPC

- Handlers are `.effect(function* name(…))`; middleware that needs services is `middlewareGen`. Inputs are Effect Schema, except one built from a `@tamery/db` or shared schema (a copy drifts) or checking an email (`z.email()`, no regex).
- Every package whose emitted `.types` carry a router depends on `@orpc/contract`, else clients see `any` outputs.
- A permission check that must precede `paidAiMiddleware` (else a refused call takes a paid slot) or guards a generator handler is `requirePermissionMiddleware`.

## Running

- `runPromise` only at a boundary that is not Effect: better-auth, generator handlers, Hono, a promise library's callback. Never nested inside an Effect.
- Tests build a service with `ManagedRuntime.make(X.layer.pipe(Layer.provide(fakes)))`; fakes are `Layer.succeed(Tag, …)`, never `mock.module` of a service file. A test whose imports reach `~/runtime` mocks it; a `@tamery/db` mock also exports `relations`.
