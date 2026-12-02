import { expect, mock, spyOn, test } from 'bun:test'

import { runRpc } from '@tamery/shared/rpc-client'
import { Effect, Layer } from 'effect'

mock.module('~/env', () => ({
  env: { API_URL: 'https://api.test' },
  nodeEnv: 'test',
}))
const { ApiClient } = await import('~/api-client')
const { RequestInfo } = await import('~/rpc/context')
const { authenticate } = await import('./session')

const whoami = () =>
  runRpc(
    authenticate().pipe(
      Effect.provide(
        Layer.mergeAll(
          ApiClient.layer,
          Layer.succeed(RequestInfo, {
            clientIp: null,
            headers: new Headers(),
            log: mock(),
          })
        )
      )
    )
  )

test('proxy auth reads the user ID from the nested Better Auth session', async () => {
  const fetchSession = spyOn(globalThis, 'fetch').mockResolvedValue(
    Response.json({
      session: { userId: 'owner' },
      user: { id: 'owner' },
    })
  )
  try {
    expect(await whoami()).toBe('owner')
    fetchSession.mockResolvedValueOnce(Response.json(null))
    await expect(whoami()).rejects.toMatchObject({ _tag: 'Unauthorized' })
  } finally {
    fetchSession.mockRestore()
  }
})
