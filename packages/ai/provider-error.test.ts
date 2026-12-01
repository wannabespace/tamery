import { expect, it } from 'bun:test'

import { APICallError, RetryError } from 'ai'
import { Effect, Logger } from 'effect'

import { logProviderError } from './provider-error'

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
