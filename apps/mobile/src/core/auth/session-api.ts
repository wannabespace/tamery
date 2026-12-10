import { toError } from '@tamery/shared/utils'
import { Effect, Schema } from 'effect'

import { env } from '../env'
import { SessionUser } from '../storage/preferences'
import { SessionCheckFailed } from './errors'

const authorization = (token: string) => ({ authorization: `Bearer ${token}` })

const decodeSession = Schema.decodeUnknownEffect(
  Schema.NullOr(Schema.Struct({ user: SessionUser }))
)

const request = (path: string, token: string, init: RequestInit = {}) =>
  Effect.tryPromise({
    catch: (cause) =>
      new SessionCheckFailed({ message: toError(cause).message }),
    try: () =>
      // WARN(security): `omit` keeps a cookie jar entry from turning this bearer request into a cookie request, which the API refuses without an Origin.
      fetch(`${env.API_URL}/auth${path}`, {
        ...init,
        credentials: 'omit',
        headers: authorization(token),
      }),
  })

export const fetchSessionUser = Effect.fn(function* fetchSessionUser(
  token: string
) {
  const response = yield* request('/get-session', token)
  if (response.status === 401) {
    return null
  }
  if (!response.ok) {
    return yield* new SessionCheckFailed({
      message: `Tamery answered ${response.status}.`,
    })
  }
  const body = yield* Effect.tryPromise({
    catch: (cause) =>
      new SessionCheckFailed({ message: toError(cause).message }),
    try: () => response.json(),
  })
  const session = yield* decodeSession(body).pipe(
    Effect.mapError(
      (cause) => new SessionCheckFailed({ message: cause.message })
    )
  )
  return session?.user ?? null
})

export const requestSignOut = (token: string) =>
  request('/sign-out', token, { method: 'POST' }).pipe(
    Effect.timeout('5 seconds'),
    Effect.ignore
  )
