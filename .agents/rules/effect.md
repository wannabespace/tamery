# Effect (API)

`apps/api` code is Effect v4; `modules/billing` is the reference module and the rest moves module by module. v3 docs and memory mislead: check the installed `effect` d.ts (`Context.Service`, not `Context.Tag`/`Effect.Service`; `Schema.TaggedError`; `Effect.catch`, not `catchAll`).

## Services

- **A module service** is `const make = Effect.gen(…)` yielding its dependencies once, then `class X extends Context.Service<X, Effect.Success<typeof make>>()('<module>/X') { static readonly layer = Layer.effect(this, make) }`. Its methods need nothing but per-request services (permissions), so callers never provide platform services.
- A module's `index.ts` exports its services, its merged layer (`billingLayer`) and its error table; other modules import only that. `runtime.ts` composes every module layer over `platform/` and is the only place live clients are wired: `platform/redis.ts` and `platform/stripe.ts` are tags, so importing one in a test connects nothing.
- `orpc/errors.ts` takes a table from the module's `errors.ts` leaf, not its index: every handler test loads it, and an index drags in the module's services and their env.
- A service never imports a router's `events.ts`: through `orpc/lib/sync` → `~/orpc` → `lib/auth` → `runtime` that closes a cycle. Its publishers live in the module (`modules/chat/publishers.ts`) over `orpc/lib/sync-publisher.ts`, and it diffs through `orpc/lib/sync-diff.ts`.
- Functions are `Effect.fn(function* name(…))` (`func-names`).
- In a generator take a service with `yield* X`; elsewhere `Effect.andThen(X, (x) => …)`. Never `X.use(…)` (`react-hooks/rules-of-hooks` reads it as a hook) nor data-first `Effect.flatMap(x, f)` (`no-array-method-this-argument`).

## Database

- Every query goes through `db.use((query) => …)` (`platform/db.ts`). `db.transaction(effect)` runs `effect` on one connection, and every `db.use` inside it joins that transaction through `CurrentTransaction`, so a `tx` is never passed. A promise `query.transaction(…)` inside `db.use` escapes this: never write one.
- A transaction holding a lock across a Stripe call runs through `underLock` (`api.md`).

## Failures

- **A failure a caller answers** is a `Schema.TaggedError` in the module's `errors.ts` with a row in its error table (`billingErrors`). `effect/wrap` (`orpc/errors.ts`) turns it into the procedure's declared error of that code, else a bare `ORPCError`; a new table joins `ORPC_ERRORS` there. Procedure-specific answers stay `errors.CODE()` in the handler.
- A union of tagged errors is `XSchema` with `type X = typeof XSchema.Type`: one name for both fails `no-redeclare`. Packages follow the same pattern; their `errors.ts` joins the `max-classes-per-file` override in `oxlint.config.ts`.
- Database, SDK and network failures are defects: `Effect.promise`. `Effect.tryPromise` only where the caller recovers.
- `Effect.runPromise` rejects with the failure itself, so a test asserts on the tagged error or, through `mapTaggedErrors`, on the oRPC code.

## oRPC

- Handlers are `.effect(function* name(…))`; middleware that needs services is `middlewareGen`. Inputs are Effect Schema (`@orpc/effect/extensions/schema`, imported in `orpc/index.ts`; a test building its own `os` imports it too).
- `@orpc/contract` is a dependency of every package whose emitted `.types` carry a router (api, proxy): with the schema extension those types reference it, and without it every client sees `any` outputs.
- Permissions: `permissionsMiddleware` puts a per-request `permix/effect` instance in `effect/context`; check with `checkPermission`/`requirePermission` (`orpc/permissions.ts`), which fails `Forbidden`. A check that must precede `paidAiMiddleware` (else a refused call takes a paid slot and answers `AI_BUDGET_SPENT`) or guards a generator handler is `requirePermissionMiddleware`.
- An async-generator handler runs its effect as `runtime.runPromise(mapTaggedErrors(effect, { ...options, kind: 'handler' }))`: without the wrap a tagged failure reaches oRPC as a 500.

## Running

- `runtime.runPromise` only where the caller is not Effect yet: better-auth hooks, async-generator handlers, Hono routes, plain `.handler` procedures. A service handing a callback to a promise library (`createAiUsage`) runs its already-provided effects with `Effect.runPromise`.
- Tests build the service under test with `ManagedRuntime.make(X.layer.pipe(Layer.provide(fakes)))` and `runPromise(X)`; fakes are `Layer.succeed(Tag, …)`, never `mock.module` of a service file. A test whose import graph reaches `~/env` or `~/lib/resend` mocks them; a `@tamery/db` mock also exports `relations` once the graph reaches `platform/db`.
