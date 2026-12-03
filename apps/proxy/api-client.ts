import { ApiRpcs } from '@tamery/api/rpcs'
import { Unauthorized } from '@tamery/shared/errors/http'
import { RPC_PATH } from '@tamery/shared/ports'
import { CallHeaders, makeRpcClient } from '@tamery/shared/rpc-client'
import { Context, Effect, Layer, Schema } from 'effect'

import { env } from './env'

interface ApiCredentials {
  authorization?: string | null
  cookie?: string | null
}

const sessionResponse = Schema.Struct({
  session: Schema.Struct({ userId: Schema.String }),
})

const make = Effect.sync(() => {
  const api = makeRpcClient(ApiRpcs, {
    headers: () => ({ 'x-proxy-token': env.PROXY_SHARED_SECRET }),
    // WARN(security): A redirect would carry `x-proxy-token` to wherever it points.
    requestInit: { redirect: 'error' },
    url: `${env.API_URL}${RPC_PATH}`,
  })

  return {
    getSessionUserId: Effect.fn(function* getSessionUserId(headers: Headers) {
      const response = yield* Effect.promise(() =>
        fetch(`${env.API_URL}/auth/get-session`, {
          headers: {
            authorization: headers.get('authorization') ?? '',
            cookie: headers.get('cookie') ?? '',
            'x-proxy-token': env.PROXY_SHARED_SECRET,
          },
          redirect: 'error',
        })
      )
      const data: unknown = response.ok
        ? yield* Effect.promise(() => response.json())
        : null
      if (!data) {
        return yield* new Unauthorized()
      }
      const { session } = yield* Schema.decodeUnknownEffect(sessionResponse)(
        data
      ).pipe(Effect.orDie)
      return session.userId
    }),
    reportShare: (input: Parameters<typeof api.internal.shares.report>[0]) =>
      api.internal.shares.report(input),
    resolveConnectionString: (
      credentials: ApiCredentials,
      input: Parameters<typeof api.internal.proxy.resolveConnectionString>[0]
    ) =>
      api.internal.proxy.resolveConnectionString(input).pipe(
        Effect.catchTag('RpcClientError', Effect.die),
        Effect.provideService(CallHeaders, {
          ...(credentials.authorization
            ? { authorization: credentials.authorization }
            : {}),
          ...(credentials.cookie ? { cookie: credentials.cookie } : {}),
        })
      ),
    resolveShare: (input: Parameters<typeof api.internal.shares.resolve>[0]) =>
      api.internal.shares.resolve(input).pipe(
        Effect.catchTags({
          Forbidden: Effect.die,
          RpcClientError: Effect.die,
        })
      ),
  }
})

export class ApiClient extends Context.Service<
  ApiClient,
  Effect.Success<typeof make>
>()('proxy/ApiClient') {
  static readonly layer = Layer.effect(this, make)
}
