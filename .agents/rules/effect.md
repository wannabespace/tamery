# Effect

Native Effect only: an Effect primitive before hand-rolled machinery (`LayerMap`, `RcMap`, `FiberMap`, `Schedule`, `Match`, `Stream`, `Redacted`), never a side table or a per-method promise adapter. Check the installed d.ts, not memory of v3 (`Context.Service`, `Effect.catch`).

## Services

- A module service is a `Context.Service` built from `Effect.gen` that yields its dependencies once (reference: `apps/api/modules/billing`); its methods need only per-request services.
- A module's `index.ts` exports its services, layer and error table; other modules import only it. `runtime.ts` alone composes layers and wires live clients; `platform/*` files are tags.
- `orpc/errors.ts` imports a module's `errors.ts` leaf, never its index: that drags services and env into every handler test.
- A service never imports a router's `events.ts` (cycle via `~/orpc` → `runtime`); publishers live in the module.
- Functions are `Effect.fn(function* name(…))`. In a generator name a service, then call it: `const chatSession = yield* ChatSession`, `chatSession.ensureChat(…)`. Never `yield* (yield* X).method(…)` (`tamery/no-restricted-syntax`), and one yield per service per generator. Elsewhere `Effect.andThen(X, (x) => …)`. Never `X.use(…)` nor data-first `Effect.flatMap(x, f)`.

## Database

- Every query is `db.use((query) => …)`. Inside `db.transaction(effect)` it joins through `CurrentTransaction`: never pass a `tx`, never open a promise `query.transaction(…)` inside `db.use`.
- A transaction holding a lock across a Stripe call runs through `underLock` (`api.md`).

## Failures

- A failure a caller answers is a `Schema.TaggedError` in the module's `errors.ts`, the only place tagged errors live, with a row in its error table. `effect/wrap` maps it to the procedure's declared error of that code; a new table joins `ORPC_ERRORS`.
- A union of tagged errors is `XSchema` with `type X = typeof XSchema.Type`.
- Database, SDK and network failures are defects (`Effect.promise`); `Effect.tryPromise` only where the caller recovers.

## oRPC

- Handlers are `.effect(function* name(…))`; middleware that needs services is `middlewareGen`. Inputs are Effect Schema, except one built from a `@tamery/db` or shared schema (a copy drifts) or checking an email (`z.email()`, never a hand-written regex).
- Every package whose emitted `.types` carry a router depends on `@orpc/contract`, else clients see `any` outputs.
- A permission check that must precede `paidAiMiddleware` (else a refused call takes a paid slot) or guards a generator handler is `requirePermissionMiddleware`.
- An async-generator handler runs `runtime.runPromise(mapTaggedErrors(effect, { ...options, kind: 'handler' }))`: unwrapped, a tagged failure is a 500.

## Running

- `runPromise` only at a boundary that is not Effect: better-auth, generator handlers, Hono, a promise library's callback. Never nested inside an Effect.
- Tests build a service with `ManagedRuntime.make(X.layer.pipe(Layer.provide(fakes)))`; fakes are `Layer.succeed(Tag, …)`, never `mock.module` of a service file. A test whose imports reach `~/env` or `~/lib/resend` mocks them; a `@tamery/db` mock also exports `relations`.
