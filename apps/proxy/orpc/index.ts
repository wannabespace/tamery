import '@orpc/effect/extensions/effect'
import '@orpc/effect/extensions/schema'
import type { EffectWrapOptions, InferEffectServices } from '@orpc/effect'
import { os } from '@orpc/server'
import { SESSION_NOT_FOUND_MESSAGE } from '@tamery/shared/constants'
import { isDevelopmentOrigin, ORIGINS } from '@tamery/shared/origins'
import { Effect } from 'effect'

import { ApiClient } from '~/api-client'
import { nodeEnv } from '~/env'

import type { Context } from './context'
import { mapTaggedErrors } from './errors'

export const orpc = os.$context<Context>()

export const isWebOrigin = (origin: string) =>
  origin === ORIGINS.web ||
  (nodeEnv === 'development' && isDevelopmentOrigin(origin))

export const runInContext = <A>(
  context: Context,
  effect: Effect.Effect<A, unknown, InferEffectServices<Context>>,
  errors: EffectWrapOptions['errors'] = {}
) =>
  Effect.runPromiseWith(context['effect/context'])(
    mapTaggedErrors(effect, { errors })
  )

export const authenticate = Effect.fn(function* authenticate({
  addLogData,
  headers,
}: Context) {
  const api = yield* ApiClient
  const userId = yield* api.getSessionUserId(headers)
  addLogData({ userId })
  return userId
})

export const resolveConnection = Effect.fn(function* resolveConnection(
  context: Context,
  input: { connectionId: string } | { resourceId: string }
) {
  const api = yield* ApiClient
  // WARN: No `authenticate`: the API refuses this call without a valid session and answers with the caller.
  const resolved = yield* api.resolveConnectionString(
    {
      authorization: context.headers.get('authorization'),
      cookie: context.headers.get('cookie'),
    },
    { ...input, withUserId: true }
  )
  if (typeof resolved === 'string') {
    return { connectionString: resolved, userId: yield* authenticate(context) }
  }
  context.addLogData({ userId: resolved.userId })
  return resolved
})

export const originMiddleware = orpc
  .errors({
    UNAUTHORIZED: { message: SESSION_NOT_FOUND_MESSAGE },
  })
  .middleware(({ context, errors, next }) => {
    // WARN: CORS only hides the answer: a form on any `*.tamery.app` page, the share site included, still posts with the cookie.
    const origin = context.headers.get('origin')
    if (origin && context.headers.has('cookie') && !isWebOrigin(origin)) {
      throw errors.UNAUTHORIZED()
    }

    return next()
  })
