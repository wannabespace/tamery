import { expect, test } from 'bun:test'

import type { Context } from 'effect'
import { Effect, Layer } from 'effect'
import { RateLimiter } from 'effect/persistence'
import type { RpcMiddleware } from 'effect/rpc'
import { Rpc, RpcGroup, RpcTest } from 'effect/rpc'

import { ApiRpcs } from '~/rpcs'

import { AiAccess, CurrentSession, Payer, RequestInfo } from './context'
import {
  AiPermissions,
  Auth,
  IpRateLimit,
  PaidAi,
  Permissions,
  RateLimit,
  RequestLog,
  UserRateLimit,
} from './middleware'
import { permissions } from './permissions'
import { ipRateLimitLayer, userRateLimitLayer } from './rate-limit'

const rpcs: readonly {
  readonly _tag: string
  readonly annotations: Context.Context<never>
  readonly middlewares: ReadonlySet<RpcMiddleware.AnyService>
}[] = [...ApiRpcs.requests.values()]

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
