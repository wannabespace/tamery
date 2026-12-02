import { createORPCClient, ORPCError } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import type { EffectClient } from '@orpc/effect'
import { createEffectClient } from '@orpc/effect'
import type { RouterClient } from '@orpc/server'
import type { router } from '@tamery/api/orpc/routers'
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

interface ApiCallContext extends ApiCredentials {
  trace: Headers.Headers
}

type ApiRouter = RouterClient<typeof router, ApiCallContext>

const api: EffectClient<ApiRouter> = createEffectClient(
  createORPCClient<ApiRouter>(
    new RPCLink<ApiCallContext>({
      headers: ({ context }) => ({
        ...context.trace,
        ...(context.authorization
          ? { authorization: context.authorization }
          : {}),
        ...(context.cookie ? { cookie: context.cookie } : {}),
        'x-proxy-token': env.PROXY_SHARED_SECRET,
      }),
      origin: env.API_URL,
      url: '/rpc',
    })
  )
)

const callOptions = (credentials: ApiCredentials = {}) =>
  traceHeaders.pipe(
    Effect.map((trace) => ({ context: { ...credentials, trace } }))
  )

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

const make = Effect.succeed({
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
  reportShare: (input: Parameters<typeof api.internal.shares.report>[0]) =>
    Effect.andThen(callOptions(), (options) =>
      api.internal.shares.report(input, options)
    ),
  resolveConnectionString: (
    credentials: ApiCredentials,
    input: Parameters<typeof api.internal.proxy.resolveConnectionString>[0]
  ) =>
    Effect.andThen(callOptions(credentials), (options) =>
      api.internal.proxy.resolveConnectionString(input, options)
    ).pipe(Effect.orDie),
  resolveShare: Effect.fn(function* resolveShare(
    input: Parameters<typeof api.internal.shares.resolve>[0]
  ) {
    const resolved = yield* Effect.result(
      api.internal.shares.resolve(input, yield* callOptions())
    )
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
})

export class ApiClient extends Context.Service<
  ApiClient,
  Effect.Success<typeof make>
>()('proxy/ApiClient') {
  static readonly layer = Layer.effect(this, make)
}
