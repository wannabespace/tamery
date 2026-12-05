import type { AiProviderStatus } from '@tamery/shared/ai/provider'
import { APICallError, RetryError } from 'ai'
import { Effect, Redacted, Schema } from 'effect'

import type { ProviderError } from './errors'
import { ProviderErrorSchema, ProviderFailure, ProviderRefused } from './errors'

const isProviderError = Schema.is(ProviderErrorSchema)

export const toProviderError = (error: unknown): ProviderError => {
  if (isProviderError(error)) {
    return error
  }
  const cause = RetryError.isInstance(error) ? error.lastError : error
  const type = cause instanceof Error ? cause.name : typeof cause
  return APICallError.isInstance(cause)
    ? new ProviderRefused({
        cause: Redacted.make(error),
        status: cause.statusCode ?? null,
        type,
      })
    : new ProviderFailure({ cause: Redacted.make(error), type })
}

export const providerCall = <A>(call: () => PromiseLike<A>) =>
  Effect.tryPromise({ catch: toProviderError, try: call })

/** WARN(security): Never log the error itself: a provider error's message, stack and fields can carry chat text and database content. */
export const logProviderError = (operation: string, error: unknown) => {
  const failure = toProviderError(error)
  return Effect.logError(`${operation} failed`, {
    status: failure._tag === 'ProviderRefused' ? failure.status : null,
    type: failure.type,
  })
}

const REQUEST_ERRORS = new Set([400, 413, 422])

/** WARN(contract): `null` when the request, not the provider, failed (a malformed or oversized request, a stop): the provider stays as it was. */
export const getProviderStatus = (error: unknown): AiProviderStatus | null => {
  if (error instanceof Error && error.name === 'AbortError') {
    return null
  }
  const status = APICallError.isInstance(error) ? error.statusCode : undefined
  if (status === 401 || status === 403) {
    return 'invalid'
  }
  if (status === 402 || status === 429) {
    return 'limited'
  }
  return status !== undefined && REQUEST_ERRORS.has(status)
    ? null
    : 'unavailable'
}
