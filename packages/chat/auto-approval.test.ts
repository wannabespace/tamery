import { expect, mock, test } from 'bun:test'

import { ApiClient } from '@tamery/api-contract/client'
import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { Effect, Layer, ManagedRuntime } from 'effect'

import { createAutoApproval } from './auto-approval'

const awaitsRun = mock()
const claim = mock(() => Effect.succeed(false))
const judge = mock()
const prepareWrite = mock(() =>
  Effect.succeed({
    additive: true,
    connection: { type: ConnectionType.Postgres },
    kind: 'write' as const,
  })
)
const skip = mock(() => Effect.void)
const write = mock(() => Effect.void)

const runtime = ManagedRuntime.make(
  Layer.succeed(ApiClient, {
    JudgeStatement: () => Effect.sync(judge),
  } as never)
)
const { autoApprovalsStore, autoApprove } = createAutoApproval({
  claims: { claim, isDecided: () => false } as never,
  host: {
    approvalMode: () => 'auto',
    awaitsRun,
    beforeRun: () => Effect.void,
    capture: () => {},
    prepareWrite,
    providerId: () => Effect.succeed(undefined),
  },
  toolRuns: {
    isStopped: () => false,
    signal: () => new AbortController().signal,
    skip,
    write,
  } as never,
})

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

test('Auto runs a statement without one that the judge clears, then forgets the run', async () => {
  judge.mockImplementation(() => ({ autoRun: true, judge: 'claude' }))

  await approve('plain', 'INSERT INTO payments (card) VALUES (1)')

  expect(judge).toHaveBeenCalledTimes(1)
  expect(write).toHaveBeenCalledTimes(1)
  expect(autoApprovalsStore.get()).not.toHaveProperty('plain')
})

test('a statement the judge declines to rate waits for Run unclaimed and is never judged again', async () => {
  judge.mockClear()
  judge.mockImplementation(() => null)

  await approve('unrated', 'INSERT INTO payments (card) VALUES (2)')
  await approve('unrated', 'INSERT INTO payments (card) VALUES (2)')

  expect(judge).toHaveBeenCalledTimes(1)
  expect(claim).not.toHaveBeenCalled()
  expect(skip).not.toHaveBeenCalled()
  expect(awaitsRun).toHaveBeenCalledTimes(1)
  expect(autoApprovalsStore.get()).not.toHaveProperty('unrated')
})

test('a statement the judge holds back is skipped, not run', async () => {
  judge.mockClear()
  write.mockClear()
  judge.mockImplementation(() => ({ autoRun: false, judge: 'claude' }))

  await approve('held', 'DELETE FROM payments')

  expect(write).not.toHaveBeenCalled()
  expect(skip).toHaveBeenCalledTimes(1)
  expect(autoApprovalsStore.get()).not.toHaveProperty('held')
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
