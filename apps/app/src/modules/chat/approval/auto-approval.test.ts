import { expect, mock, test } from 'bun:test'

import { Effect, Layer, ManagedRuntime } from 'effect'

const claim = mock(() => Effect.succeed(false))
const judge = mock()
const prepareWrite = mock(() =>
  Effect.succeed({
    additive: true,
    connection: { type: 'postgres' },
    kind: 'additive',
  })
)

mock.module('~/core/agent/database', () => ({
  agentDatabase: { prepareWrite },
}))
mock.module('~/core/analytics/posthog', () => ({
  posthog: { capture: mock() },
}))
mock.module('~/core/api/query-client', () => ({
  queryClient: { cancelQueries: () => Promise.resolve() },
}))
mock.module('~/core/auth/auth', () => ({ bearerToken: { get: () => null } }))
mock.module('~/utils/error', () => ({ handleUpdateRequired: () => {} }))
mock.module('~/core/api/urls', () => ({
  apiUrl: 'https://api.test',
  proxyUrl: 'https://proxy.test',
}))
const { ApiClient } = await import('~/core/api/api')
mock.module('~/core/runtime/runtime', () => ({
  runtime: ManagedRuntime.make(
    Layer.succeed(ApiClient, {
      JudgeStatement: () => Effect.sync(judge),
    } as never)
  ),
}))
mock.module('../stores', () => ({ approvalModeValue: { get: () => 'auto' } }))
const skip = mock(() => Effect.void)
const write = mock(() => Effect.void)
mock.module('../tools/chat-tools', () => ({
  chatToolRuns: {
    isStopped: () => false,
    signal: () => new AbortController().signal,
    skip,
    write,
  },
}))
mock.module('../tools/tool-call-claim', () => ({
  toolCallClaims: { claim, isDecided: () => false },
}))

const { runtime } = await import('~/core/runtime/runtime')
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

test('Auto runs a statement without one that the judge clears', async () => {
  judge.mockImplementation(() => ({ autoRun: true, judge: 'claude' }))

  await approve('plain', 'INSERT INTO payments (card) VALUES (1)')

  expect(judge).toHaveBeenCalledTimes(1)
  expect(write).toHaveBeenCalledTimes(1)
})

test('a statement the judge declines to rate waits for Run unclaimed and is never judged again', async () => {
  judge.mockClear()
  judge.mockImplementation(() => null)

  await approve('unrated', 'INSERT INTO payments (card) VALUES (2)')
  await approve('unrated', 'INSERT INTO payments (card) VALUES (2)')

  expect(judge).toHaveBeenCalledTimes(1)
  expect(claim).not.toHaveBeenCalled()
  expect(skip).not.toHaveBeenCalled()
  expect(autoApprovalsStore.get()).not.toHaveProperty('unrated')
})

test('a statement that cannot be prepared is neither judged nor run', async () => {
  judge.mockClear()
  write.mockClear()
  prepareWrite.mockImplementationOnce(
    () => Effect.fail(new Error('collections not loaded')) as never
  )

  await approve('unprepared', 'INSERT INTO payments (card) VALUES (3)')

  expect(judge).not.toHaveBeenCalled()
  expect(write).not.toHaveBeenCalled()
  expect(autoApprovalsStore.get()).not.toHaveProperty('unprepared')
})

test('Auto never runs a change it could not prepare, even when a later prepare succeeds', async () => {
  claim.mockClear()
  prepareWrite.mockImplementationOnce(
    () => Effect.fail(new Error('The keychain is locked.')) as never
  )

  await approve('locked', 'UPDATE payments SET paid = true WHERE id = 7')

  expect(claim).not.toHaveBeenCalled()
  expect(judge).not.toHaveBeenCalled()
  expect(write).not.toHaveBeenCalled()
  expect(autoApprovalsStore.get()).not.toHaveProperty('locked')
})
