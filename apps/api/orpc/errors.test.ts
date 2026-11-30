import '@orpc/effect/extensions/effect'
import { expect, test } from 'bun:test'

import { os } from '@orpc/server'
import { RPCHandler } from '@orpc/server/fetch'
import { aiBudgetErrors } from '@tamery/shared/credits'

import { AiBudgetSpent } from '~/modules/billing/errors'

import { ERROR_STATUS_MAP, mapTaggedErrors } from './errors'

const handler = new RPCHandler(
  {
    spent: os
      .$context<{ 'effect/wrap': typeof mapTaggedErrors }>()
      .errors(aiBudgetErrors)
      .effect(function* spent() {
        return yield* new AiBudgetSpent()
      }),
  },
  { errorStatusMap: ERROR_STATUS_MAP }
)

test('a spent AI budget answers 429 with its declared error', async () => {
  const { response } = await handler.handle(
    new Request('http://api.test/spent', { body: '{}', method: 'POST' }),
    { context: { 'effect/wrap': mapTaggedErrors } }
  )
  expect(response?.status).toBe(429)
  expect(await response?.json()).toMatchObject({
    json: { code: 'AI_BUDGET_SPENT', defined: true },
  })
})
