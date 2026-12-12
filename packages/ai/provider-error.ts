import type { AiProviderStatus } from '@tamery/shared/ai/provider'
import { APICallError, RetryError, StreamProviderError } from 'ai'
import { Effect, Option, Redacted, Schema } from 'effect'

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
  return Effect.logWarning(`${operation} failed`, {
    status: failure._tag === 'ProviderRefused' ? failure.status : null,
    type: failure.type,
  })
}

const REQUEST_ERRORS = new Set([400, 413, 422])

// WARN(contract): Providers refuse an account out of money or past its cap with a plain 400 or 403, told apart only by words; a 400 about context says "limit" too.
const OUT_OF_MONEY =
  /credit|quota|usage limit|spend(?:ing)? limit|key limit|limit_source/iu
const BAD_KEY = /(?:incorrect|invalid) api key|api key not valid/iu

const decodeStreamError = Schema.decodeUnknownOption(
  Schema.Struct({ code: Schema.Number, message: Schema.String })
)

const readRefusal = (error: unknown) => {
  if (APICallError.isInstance(error)) {
    return {
      status: error.statusCode,
      text: `${error.message}\n${error.responseBody ?? ''}`,
    }
  }
  if (StreamProviderError.isInstance(error)) {
    return { status: error.statusCode, text: error.message }
  }
  return Option.match(decodeStreamError(error), {
    onNone: () => ({ status: undefined, text: '' }),
    onSome: ({ code, message }) => ({ status: code, text: message }),
  })
}

/** WARN(contract): `null` when the request, not the provider, failed (a malformed or oversized request, a stop): the provider stays as it was. */
export const getProviderStatus = (error: unknown): AiProviderStatus | null => {
  if (RetryError.isInstance(error)) {
    return error.errors.map(getProviderStatus).findLast(Boolean) ?? null
  }
  if (error instanceof Error && error.name === 'AbortError') {
    return null
  }
  const { status, text } = readRefusal(error)
  if (status === 402 || status === 429) {
    return 'limited'
  }
  if (status === 403) {
    return OUT_OF_MONEY.test(text) ? 'limited' : 'invalid'
  }
  if (status === 401 || (status === 400 && BAD_KEY.test(text))) {
    return 'invalid'
  }
  if (status === 400 && OUT_OF_MONEY.test(text)) {
    return 'limited'
  }
  return status !== undefined && REQUEST_ERRORS.has(status)
    ? null
    : 'unavailable'
}

const RESET_HEADERS = [
  'retry-after',
  'x-ratelimit-reset',
  'anthropic-ratelimit-requests-reset',
  'anthropic-ratelimit-tokens-reset',
]

const parseReset = (value: string, now: number) => {
  const number = Number(value)
  if (Number.isFinite(number)) {
    if (number > 1e12) {
      return number
    }
    return number > 1e9 ? number * 1000 : now + number * 1000
  }
  const date = Date.parse(value)
  return Number.isNaN(date) ? null : date
}

/** WARN(contract): Only the provider's own headers tell a reset (seconds, a date, an epoch in s or ms); a refusal without one, like an empty balance, has none. */
export const getResetsAt = (error: unknown, now: number) => {
  const cause = RetryError.isInstance(error) ? error.lastError : error
  if (!APICallError.isInstance(cause)) {
    return null
  }
  const resets = RESET_HEADERS.flatMap((name) => {
    const value = cause.responseHeaders?.[name]
    const reset = value === undefined ? null : parseReset(value, now)
    return reset === null ? [] : [reset]
  })
  return resets.length > 0 ? Math.max(...resets) : null
}
