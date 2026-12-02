import { expect, mock, test } from 'bun:test'

import { Effect, Layer, ManagedRuntime } from 'effect'

const claim = mock(() => Effect.succeed(false))
const judge = mock()

mock.module('~/core/agent/database', () => ({
  agentDatabase: {
    prepareWrite: () =>
      Effect.succeed({
        additive: true,
        connection: { type: 'postgres' },
        kind: 'additive',
      }),
  },
}))
mock.module('~/lib/api', () => ({
  api: { ai: { judgeStatement: () => Effect.sync(judge) } },
}))
mock.module('~/lib/posthog', () => ({ posthog: { capture: mock() } }))
mock.module('~/lib/query-client', () => ({ queryClient: {} }))
mock.module('~/lib/runtime', () => ({
  runtime: ManagedRuntime.make(Layer.empty),
}))
mock.module('../stores', () => ({ approvalModeValue: { get: () => 'auto' } }))
const skip = mock(() => Effect.void)
mock.module('../tools/chat-tools', () => ({
  chatToolRuns: { signal: () => new AbortController().signal, skip },
}))
mock.module('../tools/tool-call-claim', () => ({
  toolCallClaims: { claim, isDecided: () => false },
}))

const { runtime } = await import('~/lib/runtime')
const { autoApprove, autoApprovalsStore } = await import('./auto-approval')

const approve = (toolCallId: string, statement: string) =>
  runtime.runPromise(
    autoApprove({
      chat: { id: 'chat' } as never,
      connectionResourceId: 'resource',
      input: { connectionId: 'connection', resource: null, statement },
      toolCallId,
      transcript: [],
    })
  )

test('Auto never claims, judges or skips a statement using a safe storage entry', async () => {
  await approve('safe', 'INSERT INTO payments (card) VALUES ({{safe:Card}})')

  expect(claim).not.toHaveBeenCalled()
  expect(judge).not.toHaveBeenCalled()
  expect(autoApprovalsStore.get()).toEqual({})
})

test('Auto still claims a statement without one', async () => {
  await approve('plain', 'INSERT INTO payments (card) VALUES (1)')

  expect(claim).toHaveBeenCalledWith('chat', 'plain', 'execute')
})

test('a statement the judge declines to rate waits for Run and is never judged again', async () => {
  claim.mockImplementation(() => Effect.succeed(true))
  judge.mockImplementation(() => null)

  await approve('unrated', 'INSERT INTO payments (card) VALUES (2)')
  await approve('unrated', 'INSERT INTO payments (card) VALUES (2)')

  expect(judge).toHaveBeenCalledTimes(1)
  expect(skip).not.toHaveBeenCalled()
  expect(autoApprovalsStore.get()).toEqual({})
})
