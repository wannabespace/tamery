import { expect, test } from 'bun:test'

import {
  AiAccess,
  CurrentSession,
  Payer,
  RequestInfo,
} from '@tamery/api-contract/context'
import {
  AiPermissions,
  Auth,
  IpRateLimit,
  PaidAi,
  Permissions,
  RateLimit,
  RequestLog,
  UserRateLimit,
} from '@tamery/api-contract/middleware'
import { ApiRpcs } from '@tamery/api-contract/rpcs'
import { TooManyRequests } from '@tamery/shared/errors/http'
import type { Schema } from 'effect'
import { Context, Effect, Layer } from 'effect'
import { RateLimiter } from 'effect/persistence'
import type { RpcMiddleware } from 'effect/rpc'
import { Rpc, RpcGroup, RpcTest } from 'effect/rpc'

import { permissions } from '~/rpc/permissions'

import { ipRateLimitLayer, userRateLimitLayer } from './rate-limit'

const rpcs: readonly {
  readonly _tag: string
  readonly annotations: Context.Context<never>
  readonly middlewares: ReadonlySet<RpcMiddleware.AnyService>
}[] = [...ApiRpcs.requests.values()]

const scopeOf = (rpc: (typeof rpcs)[number]) => {
  if (rpc.middlewares.has(UserRateLimit)) {
    return 'user'
  }
  return rpc.middlewares.has(IpRateLimit) ? 'ip' : null
}

const errorsOf = (schema: Schema.Top): readonly Schema.Top[] =>
  'members' in schema && Array.isArray(schema.members)
    ? schema.members.flatMap(errorsOf)
    : [schema]

test('limits keep their scope, Redis key and values', () => {
  const limits = Object.fromEntries(
    rpcs.flatMap((rpc) => {
      const limit = Context.getOption(rpc.annotations, RateLimit)
      return limit._tag === 'Some' || scopeOf(rpc)
        ? [
            [
              rpc._tag,
              limit._tag === 'Some'
                ? [
                    scopeOf(rpc),
                    limit.value.key,
                    limit.value.limit,
                    limit.value.window,
                  ]
                : [scopeOf(rpc)],
            ],
          ]
        : []
    })
  )
  expect(limits).toEqual({
    AddMcpServer: ['user', 'mcp-servers-add', 30, '1 hour'],
    AttestMachine: ['user', 'machine-attest', 30, '1 minute'],
    CompleteQuery: ['user', 'ai-complete-query', 1200, '1 hour'],
    ConnectMcpServer: ['user', 'mcp-servers-connect', 60, '1 hour'],
    ContactSales: ['ip', 'contact-sales', 5, '1 hour'],
    ContactSupport: ['user', 'contact', 5, '1 hour'],
    DiagnoseConnection: ['user', 'ai-diagnose-connection', 30, '1 hour'],
    GenerateFilters: ['user', 'ai-filters', 100, '1 hour'],
    GetMachineLink: ['user', 'machine-link-key', 60, '1 minute'],
    GetOpenRouterLimit: ['user', 'ai-open-router-limit', 60, '1 hour'],
    GetTeammateAccess: ['user', 'machine-teammate-access', 600, '1 minute'],
    HasPasskey: ['ip', 'has-passkey', 20, '1 hour'],
    IdentifyMachineAttestation: ['user', 'machine-identify', 30, '1 minute'],
    JudgeStatement: ['user', 'ai-judge-statement', 120, '1 hour'],
    LinkMachine: ['user', 'machine-link', 30, '1 minute'],
    PushMachineRelay: ['user', 'machine-relay-push', 1200, '1 minute'],
    RelayMachine: ['user', 'machine-relay', 600, '1 minute'],
  })
})

test('only the limit middlewares fail with TooManyRequests', () => {
  const middlewares = new Set(rpcs.flatMap((rpc) => [...rpc.middlewares]))
  expect(
    [...middlewares]
      .filter((middleware) =>
        errorsOf(middleware.error).includes(TooManyRequests)
      )
      .map((middleware) => middleware.key)
      .toSorted()
  ).toEqual(['rpc/IpRateLimit', 'rpc/UserRateLimit'])
})

test.each(rpcs.filter((rpc) => rpc.middlewares.has(UserRateLimit)))(
  '$_tag counts its user limit after the session and before PaidAi',
  (rpc) => {
    const order = [...rpc.middlewares]
    const limit = order.indexOf(UserRateLimit)
    expect(order.indexOf(PaidAi)).toBeLessThan(limit)
    expect(limit).toBeLessThan(
      Math.max(
        order.indexOf(Auth),
        order.indexOf(Permissions),
        order.indexOf(AiPermissions)
      )
    )
  }
)

const failureTag = <E extends { readonly _tag: string }>(
  call: Effect.Effect<void, E>
) =>
  call.pipe(
    Effect.match({ onFailure: (error) => error._tag, onSuccess: () => null })
  )

const PaidCall = Rpc.make('PaidCall')
  .middleware(PaidAi)
  .middleware(UserRateLimit)
  .middleware(AiPermissions)
  .annotate(RateLimit, { key: 'test-paid', limit: 2, window: '1 minute' })

const PublicCall = Rpc.make('PublicCall')
  .middleware(IpRateLimit)
  .annotate(RateLimit, { key: 'test-public', limit: 1, window: '1 minute' })

const Group = RpcGroup.make(PaidCall, PublicCall).middleware(RequestLog)

test('a user limit counts each call once and a limited call takes no paid slot', async () => {
  let paidSlots = 0
  const layer = Group.toLayer({
    PaidCall: () => Effect.void,
    PublicCall: () => Effect.void,
  }).pipe(
    Layer.merge(
      Layer.mergeAll(ipRateLimitLayer, userRateLimitLayer).pipe(
        Layer.provide(RateLimiter.layer),
        Layer.provide(RateLimiter.layerStoreMemory)
      )
    ),
    Layer.merge(
      Layer.mergeAll(
        Layer.succeed(RequestLog, (effect) =>
          Effect.provideService(effect, RequestInfo, {
            clientIp: '203.0.113.1',
          } as RequestInfo['Service'])
        ),
        Layer.succeed(AiPermissions, (effect) =>
          effect.pipe(
            Effect.provideService(CurrentSession, {
              user: { id: 'user-1' },
            } as CurrentSession['Service']),
            Effect.provideService(AiAccess, {} as AiAccess['Service']),
            Effect.provideService(
              permissions.Tag,
              {} as typeof permissions.Tag.Service
            )
          )
        ),
        Layer.succeed(PaidAi, (effect) =>
          Effect.suspend(() => {
            paidSlots += 1
            return Effect.provideService(effect, Payer, {} as Payer['Service'])
          })
        )
      )
    )
  )
  const tags = await Effect.gen(function* callTwiceOverLimit() {
    const client = yield* RpcTest.makeClient(Group)
    return [
      yield* failureTag(client.PaidCall()),
      yield* failureTag(client.PaidCall()),
      yield* failureTag(client.PaidCall()),
      yield* failureTag(client.PublicCall()),
      yield* failureTag(client.PublicCall()),
    ]
  }).pipe(Effect.scoped, Effect.provide(layer), Effect.runPromise)
  expect(tags).toEqual([null, null, 'TooManyRequests', null, 'TooManyRequests'])
  expect(paidSlots).toBe(2)
})
