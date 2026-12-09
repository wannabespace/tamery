import { expect, mock, test } from 'bun:test'

import { AiBudgetSpent } from '@tamery/shared/errors/billing'
import { ModelUnavailable } from '@tamery/shared/errors/chat'
import { InternalError } from '@tamery/shared/errors/http'
import { HttpClientError } from 'effect/http'
import { RpcClientError } from 'effect/rpc'

Object.assign(globalThis, { window: {} })
mock.module('sonner', () => ({ toast: { error: () => null } }))
mock.module('~/core/auth/auth', () => ({ fullSignOut: () => null }))
mock.module('~/core/auth/last-location', () => ({
  isAuthLocation: () => false,
}))

const { isServerError, isUnreachable } = await import('./error')

test('a declared error answered with 429 is not a server error', () => {
  expect(isServerError(new AiBudgetSpent())).toBe(false)
})

test('a declared error answered with 500 is not a server error', () => {
  expect(
    isServerError(
      new InternalError({ message: 'Fix with AI failed. Try again.' })
    )
  ).toBe(false)
})

test('an undeclared failure on the server is a server error', () => {
  expect(
    isServerError(
      new RpcClientError.RpcClientError({
        reason: new RpcClientError.RpcClientDefect({
          cause: new Error('boom'),
          message: 'ai.fixQuery failed unexpectedly',
        }),
      })
    )
  ).toBe(true)
})

test('a declared error streamed with no response is not a server error', () => {
  expect(
    isServerError(
      new ModelUnavailable({
        message: 'None of your providers runs this model.',
      })
    )
  ).toBe(false)
})

test('an error with no response is a server error', () => {
  expect(
    isServerError(
      new RpcClientError.RpcClientError({
        reason: new RpcClientError.RpcClientDefect({
          cause: null,
          message: 'No response',
        }),
      })
    )
  ).toBe(true)
})

test('a request that never reached the api is unreachable', () => {
  expect(
    isUnreachable(
      new RpcClientError.RpcClientError({
        reason: new HttpClientError.HttpClientErrorSchema({
          kind: 'TransportError',
        }),
      })
    )
  ).toBe(true)
})

test('an undeclared failure on the server is reachable', () => {
  expect(
    isUnreachable(
      new RpcClientError.RpcClientError({
        reason: new RpcClientError.RpcClientDefect({
          cause: null,
          message: 'No response',
        }),
      })
    )
  ).toBe(false)
})
