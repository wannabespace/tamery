import { afterEach, expect, spyOn, test } from 'bun:test'

import { Effect } from 'effect'

import { openRouterLimit } from './open-router-limit'

const fetchSpy = spyOn(globalThis, 'fetch')
afterEach(() => fetchSpy.mockReset())

const answers = (data: unknown) =>
  fetchSpy.mockResolvedValueOnce(Response.json({ data }))

test.each([
  ['a key with a limit', 10, 4, { remaining: 4, total: 10 }],
  ['a key that may spend nothing', 0, 0, { remaining: 0, total: 0 }],
  ['a key without a limit', null, null, null],
])('%s', async (_, limit, remaining, expected) => {
  answers({ limit, limit_remaining: remaining, usage_monthly: 3 })

  expect(await Effect.runPromise(openRouterLimit('key'))).toEqual({
    limit: expected,
    spentThisMonth: 3,
  })
})
