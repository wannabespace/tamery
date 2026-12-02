import { createORPCClient, ORPCError } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import type { EffectClient } from '@orpc/effect'
import { createEffectClient } from '@orpc/effect'
import type { ORPCRouter } from '@tamery/api/orpc/routers'
import { traceHeaders } from '@tamery/shared/tracing'
import { Context, Effect, Layer, Result, Schema } from 'effect'
import type { Headers } from 'effect/http'

import { env } from './env'
import {
  SessionNotFound,
  ShareLocked,
  ShareNotFound,
  TooManyPasswordAttempts,
  WrongSharePassword,
} from './errors'

interface ApiCredentials {
  authorization?: string | null
  cookie?: string | null
}

const createApiClient = (
  credentials: ApiCredentials,
  trace: Headers.Headers
): EffectClient<ORPCRouter> =>
  createEffectClient(
    createORPCClient<ORPCRouter>(
      new RPCLink({
        headers: () => ({
          ...trace,
          ...(credentials.authorization
            ? { authorization: credentials.authorization }
            : {}),
          ...(credentials.cookie ? { cookie: credentials.cookie } : {}),
          'x-proxy-token': env.PROXY_SHARED_SECRET,
        }),
        origin: env.API_URL,
        url: '/rpc',
      })
    )
  )

const apiClient = (credentials: ApiCredentials = {}) =>
  traceHeaders.pipe(Effect.map((trace) => createApiClient(credentials, trace)))

const sessionResponse = Schema.Struct({
  session: Schema.Struct({ userId: Schema.String }),
})

const SHARE_ERRORS: Partial<
  Record<
    string,
    | typeof ShareLocked
    | typeof ShareNotFound
    | typeof TooManyPasswordAttempts
    | typeof WrongSharePassword
  >
> = {
  LOCKED: ShareLocked,
  NOT_FOUND: ShareNotFound,
  TOO_MANY_ATTEMPTS: TooManyPasswordAttempts,
  WRONG_PASSWORD: WrongSharePassword,
}

const make = Effect.sync(() => ({
  getSessionUserId: Effect.fn(function* getSessionUserId(headers: Headers) {
    const response = yield* Effect.promise(() =>
      fetch(`${env.API_URL}/auth/get-session`, {
        headers: {
          authorization: headers.get('authorization') ?? '',
          cookie: headers.get('cookie') ?? '',
          'x-proxy-token': env.PROXY_SHARED_SECRET,
        },
      })
    )
    const data: unknown = response.ok
      ? yield* Effect.promise(() => response.json())
      : null
    if (!data) {
      return yield* new SessionNotFound()
    }
    const { session } = yield* Schema.decodeUnknownEffect(sessionResponse)(
      data
    ).pipe(Effect.orDie)
    return session.userId
  }),
  reportShare: (
    input: Parameters<
      EffectClient<ORPCRouter>['internal']['shares']['report']
    >[0]
  ) => Effect.andThen(apiClient(), (api) => api.internal.shares.report(input)),
  resolveConnectionString: (
    credentials: ApiCredentials,
    input: Parameters<
      EffectClient<ORPCRouter>['internal']['proxy']['resolveConnectionString']
    >[0]
  ) =>
    Effect.andThen(apiClient(credentials), (api) =>
      api.internal.proxy.resolveConnectionString(input)
    ).pipe(Effect.orDie),
  resolveShare: Effect.fn(function* resolveShare(
    input: Parameters<
      EffectClient<ORPCRouter>['internal']['shares']['resolve']
    >[0]
  ) {
    const api = yield* apiClient()
    const resolved = yield* Effect.result(api.internal.shares.resolve(input))
    if (Result.isSuccess(resolved)) {
      return resolved.success
    }
    const ShareError =
      resolved.failure instanceof ORPCError
        ? SHARE_ERRORS[resolved.failure.code]
        : undefined
    return yield* ShareError
      ? Effect.fail(new ShareError())
      : Effect.die(resolved.failure)
  }),
}))

export class ApiClient extends Context.Service<
  ApiClient,
  Effect.Success<typeof make>
>()('proxy/ApiClient') {
  static readonly layer = Layer.effect(this, make)
}
