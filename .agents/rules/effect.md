# Effect

Code moved to Effect v4 (reference: `apps/api/modules/billing`) is native Effect, from every agent: Effect's own primitive before machinery (`LayerMap` keyed lazy services, `RcMap` keyed resources, `Schedule`, `Match`, `Stream`, the cause as an error field (`Schema.Redacted`), never a side table), no per-method promise adapters, `runPromise` only at the boundary. v3 docs and memory mislead: check the installed d.ts (`Context.Service`, not `Context.Tag`; `Effect.catch`, not `catchAll`).

## Services

- **A module service** is `const make = Effect.gen(…)` yielding its dependencies once, then `class X extends Context.Service<X, Effect.Success<typeof make>>()('<module>/X') { static readonly layer = Layer.effect(this, make) }`. Its methods need only per-request services (permissions).
- A module's `index.ts` exports its services, merged layer (`billingLayer`) and error table; other modules import only that. `runtime.ts` composes every module layer over `platform/` and alone wires live clients: `platform/redis.ts` and `platform/stripe.ts` are tags, so a test importing one connects nothing.
- `orpc/errors.ts` takes a table from the module's `errors.ts` leaf, not its index: every handler test loads it, and an index drags in its services and env.
- A service never imports a router's `events.ts`: via `orpc/lib/sync` → `~/orpc` → `runtime` that closes a cycle. Its publishers live in the module (`modules/chat/publishers.ts`) over `orpc/lib/sync-publisher.ts`; it diffs via `orpc/lib/sync-diff.ts`.
- Functions are `Effect.fn(function* name(…))`.
- In a generator take a service with `yield* X`; elsewhere `Effect.andThen(X, (x) => …)`. Never `X.use(…)` (`react-hooks/rules-of-hooks` reads it as a hook) nor data-first `Effect.flatMap(x, f)` (`no-array-method-this-argument`).

## Database

- Every query goes through `db.use((query) => …)` (`platform/db.ts`). Every `db.use` inside `db.transaction(effect)` joins it through `CurrentTransaction`; a `tx` is never passed. A promise `query.transaction(…)` inside `db.use` escapes this: never write one.
- A transaction holding a lock across a Stripe call runs through `underLock` (`api.md`).

## Failures

- **A failure a caller answers** is a `Schema.TaggedError` in the module's `errors.ts` with a row in its error table (`billingErrors`). `effect/wrap` (`orpc/errors.ts`) turns it into the procedure's declared error of that code, else an `ORPCError`; a new table joins `ORPC_ERRORS` there. Procedure-specific answers stay `errors.CODE()`.
- A union of tagged errors is `XSchema` with `type X = typeof XSchema.Type`: one name for both fails `no-redeclare`. A package's or app's `errors.ts` joins the same `oxlint.config.ts` override.
- Database, SDK and network failures are defects: `Effect.promise`. `Effect.tryPromise` only where the caller recovers.
- `Effect.runPromise` rejects with the failure itself: a test asserts on it, or on the oRPC code via `mapTaggedErrors`.

## oRPC

- Handlers are `.effect(function* name(…))`; middleware that needs services is `middlewareGen`. Inputs are Effect Schema (`@orpc/effect/extensions/schema`, imported in `orpc/index.ts`; a test building its own `os` imports it too), except an input built from a `@tamery/db` table schema or an arktype type the apps share (`machineIdSchema`, `shareToken`): those stay arktype, since a copy in Schema drifts from the column or the client check.
- `@orpc/contract` is a dependency of every package whose emitted `.types` carry a router (api, proxy), else clients see `any` outputs.
- Permissions: `permissionsMiddleware` puts a per-request `permix/effect` instance in `effect/context`; check with `checkPermission`/`requirePermission` (`orpc/permissions.ts`; fails `Forbidden`). A check that must precede `paidAiMiddleware` (else a refused call takes a paid slot) or guards a generator handler is `requirePermissionMiddleware`.
- An async-generator handler runs its effect as `runtime.runPromise(mapTaggedErrors(effect, { ...options, kind: 'handler' }))`: without the wrap a tagged failure reaches oRPC as a 500.

## Running

- `runtime.runPromise` only where the caller is not Effect yet (better-auth hooks, async-generator handlers, Hono routes, plain `.handler`); a callback a promise library calls runs its provided effect with `Effect.runPromise`.
- `apps/proxy`, `apps/cli`: one runtime over `queryLayer`; `createQueryRouter` resolvers are Effects run with the query from `effect/context`.
- Tests build the tested service with `ManagedRuntime.make(X.layer.pipe(Layer.provide(fakes)))` and `runPromise(X)`; fakes are `Layer.succeed(Tag, …)`, never `mock.module` of a service file. A test whose imports reach `~/env` or `~/lib/resend` mocks them; a `@tamery/db` mock also exports `relations` once they reach `platform/db`.
