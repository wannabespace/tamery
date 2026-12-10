import { expect, test } from 'bun:test'

import { RequestError } from '@agentclientprotocol/sdk'

import { getPlanLimit } from './acp-plan-limit'

test("Claude Code's refused turn says when its limit resets", () => {
  expect(
    getPlanLimit(
      RequestError.internalError({
        errorKind: 'rate_limit',
        rateLimit: { resetsAt: 1_765_400_000, status: 'rejected' },
      })
    )
  ).toEqual({ kind: 'limited', resetsAt: 1_765_400_000_000 })
})

test('a limit whose reset the agent does not tell is still a limit', () => {
  const limited = { kind: 'limited', resetsAt: null } as const

  expect(
    getPlanLimit(RequestError.internalError({ errorKind: 'rate_limit' }))
  ).toEqual(limited)
  expect(
    getPlanLimit(
      RequestError.internalError({ codexErrorInfo: 'usageLimitExceeded' })
    )
  ).toEqual(limited)
})

test('any other failure is no limit', () => {
  expect(
    getPlanLimit(RequestError.internalError({ errorKind: 'overloaded' }))
  ).toBeNull()
  expect(getPlanLimit(RequestError.authRequired())).toBeNull()
  expect(getPlanLimit(new Error('Usage limit reached'))).toBeNull()
})
