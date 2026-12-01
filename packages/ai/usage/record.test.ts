import { expect, test } from 'bun:test'

import { drainBackground } from '@tamery/shared/background'
import { Effect, Logger } from 'effect'

import { AiFeature } from './feature'
import { createAiUsage } from './record'

test('a failed usage record from the SDK callback logs through the runtime logger', async () => {
  const logged: unknown[] = []
  const usage = await Effect.runPromise(
    createAiUsage(() =>
      Effect.fail(new Error('Failed query: insert\nparams: SESSIONTOKEN'))
    ).pipe(
      Effect.provide(
        Logger.layer([Logger.make(({ message }) => logged.push(message))])
      )
    )
  )
  const { integrations } = usage.telemetry({
    feature: AiFeature.Chat,
    ownKey: false,
    userId: 'user',
  }) as { integrations: { onLanguageModelCallEnd: (event: never) => unknown } }

  integrations.onLanguageModelCallEnd({
    modelId: 'model',
    performance: { responseTimeMs: 0 },
    providerMetadata: { openrouter: { usage: { cost: 1 } } },
    usage: { inputTokenDetails: {}, inputTokens: 1, outputTokens: 1 },
  } as never)
  await drainBackground()

  expect(logged).toEqual([['ai usage record failed', expect.any(Error)]])
})
