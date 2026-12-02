import { afterAll, expect, mock, test } from 'bun:test'

import { Effect, ManagedRuntime } from 'effect'

const sent: Headers[] = []
const api = Bun.serve({
  fetch: (request) => {
    sent.push(request.headers)
    return new Response(null, { status: 500 })
  },
  port: 0,
})
afterAll(() => api.stop())

mock.module('~/env', () => ({
  env: { API_URL: api.url.origin, PROXY_SHARED_SECRET: 'proxy-secret' },
  nodeEnv: 'test',
}))
const { ApiClient } = await import('~/api-client')
const client = await ManagedRuntime.make(ApiClient.layer).runPromise(ApiClient)

test('a call to the API carries the caller’s trace, credentials and the proxy token', async () => {
  const span = await Effect.runPromise(
    Effect.currentSpan.pipe(
      Effect.tap(() =>
        Effect.exit(
          client.resolveConnectionString(
            { authorization: 'Bearer user', cookie: 'session=1' },
            { connectionId: 'c', withUserId: true }
          )
        )
      ),
      Effect.withSpan('caller')
    )
  )

  const headers = sent.at(-1)
  expect(headers?.get('traceparent')).toContain(span.traceId)
  expect(headers?.get('authorization')).toBe('Bearer user')
  expect(headers?.get('cookie')).toBe('session=1')
  expect(headers?.get('x-proxy-token')).toBe('proxy-secret')
})
