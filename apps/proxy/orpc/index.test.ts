import { expect, mock, spyOn, test } from 'bun:test'

import { call } from '@orpc/server'
import { queryLayer } from '@tamery/connection/queries/executors'
import { ORIGINS } from '@tamery/shared/origins'
import { Layer, ManagedRuntime } from 'effect'

mock.module('~/env', () => ({
  env: { API_URL: 'https://api.test' },
  nodeEnv: 'test',
}))
const { ApiClient } = await import('~/api-client')
const { ShareRows } = await import('~/share-rows')
const { mapTaggedErrors } = await import('./errors')
const { authenticate, orpc, originMiddleware } = await import('./index')
const services = await ManagedRuntime.make(
  Layer.mergeAll(ApiClient.layer, ShareRows.layer).pipe(
    Layer.provideMerge(queryLayer)
  )
).context()
const whoami = orpc.use(originMiddleware).effect(function* whoami({ context }) {
  return yield* authenticate(context)
})

const contextWith = (headers: HeadersInit = {}) => ({
  addLogData: mock(),
  'effect/context': services,
  'effect/wrap': mapTaggedErrors,
  headers: new Headers(headers),
  request: new Request('https://proxy.test/rpc'),
  setHeader: mock(),
  userAgent: null,
})

test('proxy auth reads the user ID from the nested Better Auth session', async () => {
  const fetchSession = spyOn(globalThis, 'fetch').mockResolvedValue(
    Response.json({
      session: { userId: 'owner' },
      user: { id: 'owner' },
    })
  )
  const context = contextWith()
  try {
    expect(await call(whoami, undefined, { context })).toBe('owner')
    fetchSession.mockResolvedValueOnce(Response.json(null))
    await expect(call(whoami, undefined, { context })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    })
  } finally {
    fetchSession.mockRestore()
  }
})

test('proxy auth refuses a session cookie sent from any origin but the web app', async () => {
  const fetchSession = spyOn(globalThis, 'fetch').mockResolvedValue(
    Response.json({ session: { userId: 'owner' } })
  )
  try {
    await Promise.all(
      [ORIGINS.share, 'https://docs.tamery.app'].map((origin) =>
        expect(
          call(whoami, undefined, {
            context: contextWith({ cookie: 'session=1', origin }),
          })
        ).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
      )
    )
    expect(
      await call(whoami, undefined, {
        context: contextWith({ cookie: 'session=1', origin: ORIGINS.web }),
      })
    ).toBe('owner')
  } finally {
    fetchSession.mockRestore()
  }
})
