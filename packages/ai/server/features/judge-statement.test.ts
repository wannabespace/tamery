import { expect, mock, test } from 'bun:test'

import { APICallError } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'
import { Effect } from 'effect'

let calls = 0
mock.module('../models/own-key', () => ({
  modelsFor: () => ({
    fast: new MockLanguageModelV4({
      doGenerate: () => {
        calls += 1
        return Promise.reject(
          new APICallError({
            message: 'limit',
            requestBodyValues: {},
            statusCode: 429,
            url: 'https://provider.test',
          })
        )
      },
    }),
  }),
  ownApiKey: mock(),
  TAMERY_ACCOUNT: 'tamery',
}))
mock.module('../env', () => ({ env: {} }))
const { judgeStatement } = await import('./judge-statement')

test('a judge out of its limit fails at once, so the next provider judges', async () => {
  const failure = await Effect.runPromise(
    Effect.flip(
      judgeStatement({
        additive: true,
        dialect: 'postgres',
        key: { key: 'key', provider: 'claude' },
        onJevUsage: () => Effect.void,
        proposal: '',
        request: 'Add an index',
        statement: 'create index on users (email)',
        subject: 'statement',
        telemetry: {},
      })
    )
  )

  expect(failure).toMatchObject({ _tag: 'ProviderRefused', status: 429 })
  expect(calls).toBe(1)
})
