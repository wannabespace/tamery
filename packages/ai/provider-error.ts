import { APICallError, RetryError } from 'ai'
import { Effect, Schema } from 'effect'

import type { ProviderError } from './errors'
import { ProviderErrorSchema, ProviderFailure, ProviderRefused } from './errors'

const causes = new WeakMap<ProviderError, unknown>()

const isProviderError = Schema.is(ProviderErrorSchema)

export const toProviderError = (error: unknown): ProviderError => {
  if (isProviderError(error)) {
    return error
  }
  const cause = RetryError.isInstance(error) ? error.lastError : error
  const type = cause instanceof Error ? cause.name : typeof cause
  const failure = APICallError.isInstance(cause)
    ? new ProviderRefused({ status: cause.statusCode ?? null, type })
    : new ProviderFailure({ type })
  causes.set(failure, error)
  return failure
}

export const providerCall = <A>(call: () => PromiseLike<A>) =>
  Effect.tryPromise({ catch: toProviderError, try: call })

/** WARN: Promise callers reject with the provider's own error; never log it (`logProviderError`). */
export const providerCause = (failure: ProviderError) =>
  causes.get(failure) ?? failure

/** WARN: Never log the error itself: a provider error's message, stack and fields can carry chat text and database content. */
export const logProviderError = (operation: string, error: unknown) => {
  const failure = toProviderError(error)
  console.error(`${operation} failed`, {
    status: failure._tag === 'ProviderRefused' ? failure.status : null,
    type: failure.type,
  })
}
