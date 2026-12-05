import { ApiRpcs } from '@tamery/api-contract/rpcs'
import { Unauthorized } from '@tamery/shared/errors/http'
import { RPC_PATH } from '@tamery/shared/net/ports'
import { rpcProtocol } from '@tamery/shared/rpc/client'
import { Context, Effect, Layer, Schema } from 'effect'
import { HttpClient, HttpClientRequest } from 'effect/http'
import { RpcClient } from 'effect/rpc'

import { env } from './env'

interface ApiCredentials {
  authorization?: string | null
  cookie?: string | null
}

const sessionResponse = Schema.Struct({
  session: Schema.Struct({ userId: Schema.String }),
})

/** WARN(security): Sent as real HTTP headers, never in the RPC envelope (`RpcClient.withHeaders`): the api reads request info from the HTTP request alone. */
const CallHeaders = Context.Reference<Record<string, string>>(
  'proxy/CallHeaders',
  { defaultValue: () => ({}) }
)

const make = Effect.gen(function* makeApiClient() {
  const api = yield* RpcClient.make(ApiRpcs).pipe(
    Effect.provide(
      rpcProtocol({
        headers: Effect.succeed({ 'x-proxy-token': env.PROXY_SHARED_SECRET }),
        // WARN(security): A redirect would carry `x-proxy-token` to wherever it points.
        requestInit: { redirect: 'error' },
        transformClient: (client) =>
          HttpClient.mapRequestEffect(client, (request) =>
            Effect.map(Effect.service(CallHeaders), (headers) =>
              HttpClientRequest.setHeaders(request, headers)
            )
          ),
        url: `${env.API_URL}${RPC_PATH}`,
      })
    )
  )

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
    reportShare: (input: Parameters<typeof api.ReportShare>[0]) =>
      api.ReportShare(input),
    resolveConnectionString: (
      credentials: ApiCredentials,
      input: Parameters<typeof api.ResolveConnectionString>[0]
    ) =>
      api.ResolveConnectionString(input).pipe(
        Effect.catchTag('RpcClientError', Effect.die),
        Effect.provideService(CallHeaders, {
          ...(credentials.authorization
            ? { authorization: credentials.authorization }
            : {}),
          ...(credentials.cookie ? { cookie: credentials.cookie } : {}),
        })
      ),
    resolveShare: (input: Parameters<typeof api.ResolveShare>[0]) =>
      api.ResolveShare(input).pipe(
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
