# Effect RPC migration guide (temporary, deleted before the PR)

Branch `capy/effect-rpc` replaces oRPC with Effect RPC (`effect/rpc`, effect 4.1.7). The foundation is done; you convert one slice. Read this whole file, then `apps/api/modules/contact/` (the finished example), `apps/api/rpc/*`, `packages/shared/rpc.ts`, `packages/shared/rpc-client.ts`, `packages/shared/errors/*`. Old oRPC code for reference: `git show origin/main:<path>`. Also read `AGENTS.md`, `.agents/rules/effect.md`, `.agents/rules/code-style.md` (comments: only `WARN(kind):` warnings, keep existing ones).

## Wire facts (already proven)

- Server: `RpcServer.layerHttp` + ndjson at `POST /rpc` (`apps/api/rpc/server.ts`), mounted in Hono. HTTP status is always 200; failures are typed values in the body. Logging and alerts per procedure happen in the `RequestLog` middleware using each error class's `static status`.
- Client: `makeRpcClient(group, options)` (`packages/shared/rpc-client.ts`) returns a nested proxy: tag `'account.aiProviders.add'` is `api.account.aiProviders.add(payload)` → `Effect` (or `Stream` for stream rpcs). `runRpc(effect)` rejects with the failure itself (match by `_tag`).
- Output values cross the wire untyped-checked but typed: `Output<A>()` (`packages/shared/rpc.ts`) keeps `Date`s. Only `Date` is revived; if a procedure returns `bigint`, `Map`, `Set` or bytes, say so in your report.

## Contract file: `apps/api/modules/<module>/rpcs.ts`

Client-safe: the app bundles it. Allowed runtime imports: `effect`, `effect/rpc`, `zod` (only for `z.regexes`), client-safe `@tamery/shared/*` files, relative `../../rpc/middleware` and `../../rpc/schemas`. Everything else only as `import type`. Never the `~/` alias, never `@tamery/db` (its schema imports server env and `stripe`).

```ts
import type * as handlers from './routers/connections'   // type-only

export const ConnectionsUpdatePayload = Schema.Struct({ ... })   // separate export: handlers annotate their input with it

export const ConnectionsRpcs = RpcGroup.make(
  Rpc.make('connections.update', {
    error: Schema.Union([ConnectionNotFound, NotWorkspaceEditor]),   // every failure the handler can produce
    payload: ConnectionsUpdatePayload,
    success: Output<Handled<typeof handlers.update>>(),
  }).middleware(Auth),
  Rpc.make('connections.events', {
    stream: true,
    success: Output<Handled<typeof handlers.events>>(),
  }).middleware(Auth),
).middleware(RequestLog)
```

- **Tag = the old oRPC router path joined by `.`**, exactly as `apps/api/orpc/routers/index.ts` on origin/main nests it (`account.aiProviders.add`, `ai.stream`, `internal.shares.get`, `hasPasskey`). Clients keep `api.<path>(...)`.
- One group per module, `.middleware(RequestLog)` on the group, last.
- Middleware is applied **inner first**: the last `.middleware()` call wraps the others. Old → new:
  - `authMiddleware` → `.middleware(Auth)`; `optionalAuthMiddleware` → `.middleware(OptionalAuth)`
  - `permissionsMiddleware` → `.middleware(Permissions)`; `aiPermissionsMiddleware` → `.middleware(AiPermissions)`
  - `aiPermissionsMiddleware` + `paidAiMiddleware` → `.middleware(PaidAi).middleware(AiPermissions)` (PaidAi inside)
  - `requirePermissionMiddleware('x.y')` → `.annotate(RequiredPermission, 'x.y')` on an rpc that also has `Permissions` or `AiPermissions` (they check it before `PaidAi` runs). An in-handler `requirePermission(path)` (from `~/rpc/permissions`) stays as is.
  - `rateLimitMiddleware({ key, limit, prefix, window })` → first line of the handler (after reading the session): `yield* rateLimit({ key: prefix + key, limit, window })` from `~/rpc/rate-limit`; add `TooManyRequests` to the rpc's `error`.
- Payloads are Effect Schema only. A zod input or one built from `@tamery/db/schema` becomes an Effect `Schema.Struct` listing the same fields and checks. Email: `Schema.String.check(Schema.isPattern(z.regexes.email), Schema.isMaxLength(254))`. `Schema.Date` works (ISO on the wire). No payload → omit `payload`.
- No output schemas: always `success: Output<Handled<typeof handlers.x>>()` (drop `.output(...)`).

## Handlers: `apps/api/modules/<module>/routers/**`

```ts
export const update = Effect.fn(function* update(input: typeof ConnectionsUpdatePayload.Type) {
  const { user } = yield* CurrentSession
  ...
})
```

- Keep file locations; rewrite each procedure as a plain `Effect.fn` (stream procedures: a function returning a `Stream`). Import payload schemas from `../rpcs` (type-only where only the type is used).
- Context → services (`~/rpc/context`): `context.user`/`context.session` → `CurrentSession` (provided by Auth, Permissions, AiPermissions); optional auth → `MaybeSession`; `context.subscription`/`context.aiProviders` → `AiAccess`; `context.payer` → `Payer`; `context.headers`/`isDesktop`/`isAppOutdated`/`userAgent`/`addLogData(x)` → `RequestInfo` (`info.log(x)`, `info.headers`, `info.clientIp`).
- Errors: `errors.X()` / `new ORPCError('X')` → a tagged error instance, failed with `yield* new X()` or `Effect.fail(new X())`. Generic ones live in `@tamery/shared/errors/http` (`BadRequest` 400, `Unauthorized` 401, `Forbidden` 403, `NotFound` 404, `Conflict` 409, `TooManyRequests` 429, `InternalError` 500; all take an optional `{ message }`). Do not edit `http.ts`. Any other code (`NEEDS_SECRETS`, `UNCONFIRMED`, `GATEWAY_TIMEOUT`, ...) becomes a module error in `packages/shared/errors/<your-module>.ts` (client-safe; the app imports it):
  ```ts
  export class NeedsSecrets extends Schema.TaggedError<NeedsSecrets>()('NeedsSecrets', withMessage('...')) { static readonly status = 400 }
  ```
  Keep the status the old code answered (see `COMMON_ERROR_STATUS_MAP` or the old `static status`). The message the user saw stays the same text. A failure the user never sees (a 500 that was `INTERNAL_SERVER_ERROR` without a message) may stay a defect (`Effect.die` / `Effect.orDie`).
- better-auth `auth.api.*` calls that may throw `APIError` → `authApi(() => auth.api.x(...))` from `~/rpc/auth-api` (maps to the common errors with the old workspace messages).
- Sync and events: `createSync`, `createUserScopedSync`, `createEvents` from `~/rpc/sync` (sync payload `SyncPayload` from `../../rpc/schemas` in the contract). `createEventsEndpoint(output, publisher)` → `createEvents(publisher)`. Events rpcs: `stream: true`, no payload.
- Long-lived streams wrap with `keepAlive` from `@tamery/shared/rpc` (`createEvents` already does).
- Abort: an rpc's fiber is interrupted when the client leaves. Keep `Effect.uninterruptible` where the old code had it.

## Layer and registration

- `apps/api/modules/<module>/handlers.ts`: `export const <module>Handlers = <Module>Rpcs.toLayer({ 'tag': handler, ... })`. `toLayer` type-checks every handler's input, output and errors against the contract: make it compile, never cast.
- Register: add the group to `apps/api/rpcs.ts` (`.merge(...)`) and the layer to `apps/api/rpc/handlers.ts` (`Layer.mergeAll(...)`). Other agents edit the same two lines lists: add only your own lines, keep alphabetical order.

## Tests

- Keep every test and assertion. Replace oRPC's `call(procedure, input, { context })` with running the handler: `handler(input).pipe(Effect.provideService(CurrentSession, session), Effect.provide(fakes))`. `rejects.toMatchObject({ code: 'X' })` → `{ _tag: 'X' }` (the error class's tag). Never weaken or delete a test.
- Tests that checked middleware behaviour test the handler plus the service, or `apps/api/rpc/middleware-live.ts` if it is middleware logic.

## Scope and verification

- Edit only your slice (files listed in your task), its tests, its `packages/shared/errors/<module>.ts`, and your lines in `apps/api/rpcs.ts` + `apps/api/rpc/handlers.ts`. Do not edit `apps/api/orpc/` (deleted at integration), `apps/api/rpc/*` foundation files, other modules, or clients (`apps/app`, `apps/main`, ...). If the foundation blocks you, say exactly what in your report instead of working around it.
- Typecheck: `cd apps/api && bunx tsc --noEmit -p . 2>&1 | grep -E '^modules/<module>/'` must print nothing (other modules still fail until everyone lands; ignore them). Also grep for `packages/shared/errors/<module>`.
- Tests: `docker compose -f docker-compose.dev.yml up -d` once, then `cd apps/api && bun test --isolate modules/<module>`.
- Lint/format: `pnpm exec ultracite fix <your files>` then `pnpm exec ultracite check <your files>`.
- No oRPC import may remain in your slice (`grep -rn "@orpc\|~/orpc" <your dirs>`).
- Commit with `git commit --no-verify` (the full-repo hook cannot pass mid-migration) on a new branch `capy/effect-rpc-<slice>` and push it. Do not open a PR.
- Final report: the tags you defined, each new error class (tag, status, message), any behaviour change, and anything you could not finish.
