import { expect, mock, test } from 'bun:test'

import { Effect, Layer, ManagedRuntime } from 'effect'

const prepareWrite = mock(() =>
  Effect.succeed({ kind: 'write', run: Effect.succeed([]) })
)
mock.module('~/core/agent/database', () => ({
  agentDatabase: { prepareWrite },
}))
mock.module('~/core/collections', () => ({
  getCollections: () => ({
    connectionsResourcesCollection: {
      get: () => ({ connectionId: 'connection', name: 'chat-db' }),
    },
  }),
}))
mock.module('~/core/runtime/runtime', () => ({
  runtime: ManagedRuntime.make(Layer.empty),
}))
mock.module('~/core/analytics/posthog', () => ({
  posthog: { capture: () => {} },
}))
mock.module('../approval/auto-approval', () => ({ getJudgedVerdict: () => {} }))

const { runtime } = await import('~/core/runtime/runtime')
const { runSql } = await import('./sql-run')

test('running a skipped change keeps the resource shown on the card', async () => {
  const target = { connectionId: 'connection', resource: 'proposal-db' }
  const statement = 'insert into fixtures (id) values (1)'
  const result = await runtime.runPromise(
    runSql({
      connectionResourceId: 'chat-resource',
      signal: new AbortController().signal,
      skipped: { target, toolCallId: 'proposal' },
      statement,
    })
  )

  expect(prepareWrite).toHaveBeenCalledWith({ ...target, statement })
  expect(result.data).toMatchObject({ ...target, error: null })
})
