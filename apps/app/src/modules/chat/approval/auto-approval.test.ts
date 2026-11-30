import { expect, mock, test } from 'bun:test'

const claim = mock(() => Promise.resolve(false))
const judge = mock()

mock.module('~/core/agent/database', () => ({ agentDatabase: {} }))
mock.module('~/lib/orpc', () => ({
  apiClient: {},
  orpc: { ai: { judgeStatement: { call: judge } } },
  orpcProxy: {},
}))
mock.module('~/lib/posthog', () => ({ posthog: { capture: mock() } }))
mock.module('~/lib/query-client', () => ({ queryClient: {} }))
mock.module('../stores', () => ({ approvalModeValue: { get: () => 'auto' } }))
mock.module('../tools/chat-tools', () => ({ chatToolRuns: {} }))
mock.module('../tools/tool-call-claim', () => ({
  toolCallClaims: { claim, isDecided: () => false },
}))

const { autoApprove, autoApprovalsStore } = await import('./auto-approval')

const approve = (toolCallId: string, statement: string) =>
  autoApprove({
    chat: { id: 'chat' } as never,
    connectionResourceId: 'resource',
    input: { connectionId: 'connection', resource: null, statement },
    toolCallId,
    transcript: [],
  })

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
