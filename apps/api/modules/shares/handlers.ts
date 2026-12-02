import { Forbidden } from '@tamery/shared/errors/http'
import { Effect, Layer, Redacted } from 'effect'

import { safeEqual } from '~/lib/safe-equal'
import { ApiConfig } from '~/platform/config'
import { RequestInfo } from '~/rpc/context'

import * as internal from './routers/internal'
import * as shares from './routers/shares'
import { ProxySecret, SharesRpcs } from './rpcs'

const proxySecret = Layer.effect(
  ProxySecret,
  Effect.gen(function* makeProxySecret() {
    const { PROXY_SHARED_SECRET } = yield* ApiConfig
    return (effect) =>
      Effect.gen(function* checkProxySecret() {
        const { headers } = yield* RequestInfo
        if (
          !safeEqual(
            headers.get('x-proxy-token') ?? '',
            Redacted.value(PROXY_SHARED_SECRET)
          )
        ) {
          return yield* new Forbidden({ message: 'Invalid proxy token' })
        }
        return yield* effect
      })
  })
)

export const sharesHandlers = Layer.mergeAll(
  SharesRpcs.toLayer({
    'internal.proxy.resolveConnectionString': internal.resolveConnectionString,
    'internal.shares.report': internal.report,
    'internal.shares.resolve': internal.resolve,
    'shares.list': shares.list,
    'shares.remove': shares.remove,
    'shares.save': shares.save,
  }),
  proxySecret
)
