# Effect

Native Effect only: an Effect primitive before hand-rolled machinery (`LayerMap`, `RcMap`, `FiberMap`, `Schedule`), no side table or per-method promise adapter. Read the installed d.ts, not v3 memory (`Context.Service`, `Effect.catch`).

## Services

- A module service's `Effect.gen` yields its dependencies once; its methods need only per-request services.
- Other modules import a module only through its `index.ts`; only `runtime.ts` composes layers.
- A service never imports a router's `events.ts` (cycle via `~/orpc` → `runtime`); publishers live in the module.
- Functions are `Effect.fn(function* name(…))`, one yield per service per generator: `const chatSession = yield* ChatSession`, then `chatSession.ensureChat(…)`. Elsewhere `Effect.andThen(X, (x) => …)`; never `X.use(…)` nor data-first `Effect.flatMap(x, f)`.

## Database

- `db.transaction(() => effect)` joins each `db` query inside it, no `tx`; nested is a savepoint.

## Failures

- A failure a caller answers is an oRPC `error(code, { message })` class with `static status` in `@tamery/shared/errors/<module>.ts`, failed as is, never mapped. A new file joins `declaredErrors` (`orpc-error.ts`), else its code answers 400. The app reads a status from the response, never a code map.
- A failure the module recovers itself is a `Schema.TaggedError` in its `errors.ts`.
- Database, SDK, network failures are defects; recover via `Effect.tryPromise` or `catchDefect` (pg errors: `databaseError`).

## oRPC

- `patches/` types `.effect` failures until #1086 lands.
- Handlers are `.effect(function* name(…))`; middleware needing services is `middlewareGen`. Inputs are Effect Schema, except one built from a `@tamery/db` or shared schema (a copy drifts) or checking an email (`z.email()`).
- Every package whose emitted `.types` carry a router depends on `@orpc/contract`, else clients see `any` outputs.
- A permission check that must precede `paidAiMiddleware` (else a refused call takes a paid slot) or guards a generator handler is `requirePermissionMiddleware`.

## Running

- `runPromise` only at a non-Effect boundary (better-auth, generator handlers, Hono, promise callbacks).
- Tests provide fakes as `Layer.succeed(Tag, …)` to `X.layer` in a `ManagedRuntime`, never `mock.module` of a service file. A test whose imports reach `~/runtime` mocks it; a `@tamery/db` mock also exports `relations`.
