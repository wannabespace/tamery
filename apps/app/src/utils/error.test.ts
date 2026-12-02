import { expect, mock, test } from 'bun:test'

import { createORPCErrorFromJson, ORPCError, ResponseError } from '@orpc/client'

Object.assign(globalThis, { window: {} })
mock.module('sonner', () => ({ toast: { error: () => null } }))
mock.module('~/lib/auth', () => ({ fullSignOut: () => null }))
mock.module('~/lib/last-location', () => ({ isAuthLocation: () => false }))

const { isServerError } = await import('./error')

const answered = (code: string, status: number) =>
  new ORPCError(code, {
    cause: new ResponseError({ response: { status } as never }),
  })

test('a declared error answered with 429 is not a server error', () => {
  expect(isServerError(answered('AI_BUDGET_SPENT', 429))).toBe(false)
})

test('an error answered with 500 is a server error', () => {
  expect(isServerError(answered('INTERNAL_SERVER_ERROR', 500))).toBe(true)
})

test('a declared error streamed with no response is not a server error', () => {
  const streamed = createORPCErrorFromJson({
    code: 'MODEL_UNAVAILABLE',
    data: undefined,
    defined: true,
    message: 'None of your providers runs this model.',
  })
  expect(isServerError(streamed)).toBe(false)
})

test('an error with no response is a server error', () => {
  expect(isServerError(new ORPCError('AI_BUDGET_SPENT'))).toBe(true)
})
