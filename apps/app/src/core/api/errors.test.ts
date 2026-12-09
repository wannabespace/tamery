import { expect, test } from 'bun:test'

import { HttpClientError } from 'effect/http'
import { RpcClientError } from 'effect/rpc'

import { getRpcFailure } from './errors'

const failedWith = (
  reason: RpcClientError.RpcClientError['reason']
): RpcClientError.RpcClientError =>
  new RpcClientError.RpcClientError({ reason })

test('a request that never reached the server is unreached', () => {
  expect(
    getRpcFailure(
      failedWith(
        new HttpClientError.HttpClientErrorSchema({ kind: 'TransportError' })
      )
    )
  ).toBe('unreached')
})

test('a response cut off mid-stream is answered, not unreached', () => {
  expect(
    getRpcFailure(
      failedWith(
        new HttpClientError.HttpClientErrorSchema({ kind: 'DecodeError' })
      )
    )
  ).toBe('answered')
})

test('an undeclared failure on the server is a defect', () => {
  expect(
    getRpcFailure(
      failedWith(
        new RpcClientError.RpcClientDefect({ cause: null, message: 'boom' })
      )
    )
  ).toBe('defect')
})

test('an error the rpc client did not raise has no rpc failure', () => {
  expect(getRpcFailure(new TypeError('Failed to fetch'))).toBeNull()
})
