import { expect, it } from 'bun:test'

import { APICallError, RetryError, StreamProviderError } from 'ai'
import { Effect, Logger } from 'effect'

import { getProviderStatus, logProviderError } from './provider-error'

const logged = (operation: string, error: unknown) => {
  const messages: unknown[] = []
  Effect.runSync(
    logProviderError(operation, error).pipe(
      Effect.provide(
        Logger.layer([Logger.make(({ message }) => messages.push(message))])
      )
    )
  )
  return messages
}

const callError = new APICallError({
  message: 'hunter2 in the message',
  requestBodyValues: { prompt: 'hunter2 in the request' },
  responseBody: 'hunter2 in the response',
  statusCode: 429,
  url: 'https://provider.test/hunter2',
})

it.each([
  ['a call', callError],
  [
    'a retried call',
    new RetryError({
      errors: [callError],
      message: 'hunter2 in the retry',
      reason: 'maxRetriesExceeded',
    }),
  ],
])('logs the status of %s and none of its content', (_, error) => {
  expect(logged('chat stream', error)).toEqual([
    ['chat stream failed', { status: 429, type: 'AI_APICallError' }],
  ])
})

it("tells our own bug from a provider's refusal", () => {
  expect(logged('chat stream', new TypeError('hunter2'))).toEqual([
    ['chat stream failed', { status: null, type: 'TypeError' }],
  ])
})

const refusal = (statusCode: number, message: string) =>
  new APICallError({
    message,
    requestBodyValues: {},
    responseBody: JSON.stringify({ error: message }),
    statusCode,
    url: 'https://provider.test',
  })

it.each([
  ['OpenRouter key limit', 403, 'Key limit exceeded (monthly limit)'],
  ['OpenRouter limit source', 403, '{"limit_source":"workspace"}'],
  ['xAI without credits', 403, 'Your team doesn’t have any credits yet.'],
  ['Claude without credit', 400, 'Your credit balance is too low'],
  [
    'Claude spend limit',
    400,
    'You have reached your specified API usage limits',
  ],
])('reads %s as a limit', (_, status, message) => {
  expect(getProviderStatus(refusal(status, message))).toBe('limited')
})

it.each([
  ['Google', 'API key not valid. Please pass a valid API key.'],
  ['xAI', 'Incorrect API key provided'],
])('reads a key %s refuses with a 400 as invalid', (_, message) => {
  expect(getProviderStatus(refusal(400, message))).toBe('invalid')
})

it.each([402, 429])(
  'reads a %d inside an answered stream as a limit',
  (code) => {
    expect(getProviderStatus({ code, message: 'Provider error' })).toBe(
      'limited'
    )
  }
)

it('reads a chat too long for every provider as the request’s fault', () => {
  const tooLong = refusal(400, 'prompt is too long: exceeds the token limit')
  expect(getProviderStatus(tooLong)).toBeNull()
  expect(
    getProviderStatus(
      new RetryError({
        errors: [tooLong, tooLong],
        message: 'failed',
        reason: 'maxRetriesExceeded',
      })
    )
  ).toBeNull()
  expect(
    getProviderStatus(
      new RetryError({
        errors: [callError, tooLong],
        message: 'failed',
        reason: 'maxRetriesExceeded',
      })
    )
  ).toBe('limited')
})

it('reads a limit the SDK reports mid-stream under a worded code', () => {
  expect(
    getProviderStatus(
      new StreamProviderError({
        code: 'rate_limit_exceeded',
        message: 'Provider error',
        statusCode: 429,
      })
    )
  ).toBe('limited')
})

it('reads a refused permission as invalid', () => {
  expect(getProviderStatus(refusal(403, 'Forbidden'))).toBe('invalid')
})
