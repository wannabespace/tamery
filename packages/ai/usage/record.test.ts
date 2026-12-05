import { expect, test } from 'bun:test'

import { drainBackground } from '@tamery/shared/utils/background'
import { Effect, Logger } from 'effect'

import { AiFeature } from './feature'
import { createAiUsage, usageTelemetry } from './record'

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

const reportedCost = async (usage: object) => {
  const costs: (number | undefined)[] = []
  const { integrations } = usageTelemetry((_model, _usage, providerCost) =>
    Effect.sync(() => {
      costs.push(providerCost)
    })
  ) as { integrations: { onLanguageModelCallEnd: (event: never) => unknown } }
  integrations.onLanguageModelCallEnd({
    modelId: 'model',
    performance: { responseTimeMs: 0 },
    providerMetadata: { openrouter: { usage } },
    usage: { inputTokenDetails: {}, inputTokens: 1, outputTokens: 1 },
  } as never)
  await drainBackground()
  return costs[0]
}

test('a call OpenRouter bills itself costs what it reports, its upstream share counted once', async () => {
  expect(
    await reportedCost({
      cost: 0.00000758,
      costDetails: { upstreamInferenceCost: 0.00000758 },
    })
  ).toBe(0.00000758)
})

test('a call on the provider own key (BYOK) costs the provider bill plus the OpenRouter fee', async () => {
  expect(
    await reportedCost({
      cost: 0.0000004,
      costDetails: { upstreamInferenceCost: 0.000008 },
    })
  ).toBeCloseTo(0.0000084, 12)
})

test('a call with no upstream cost (null or missing) costs what OpenRouter reports', async () => {
  expect(await reportedCost({ cost: 0.0004 })).toBe(0.0004)
  expect(
    await reportedCost({
      cost: 0.0004,
      costDetails: { upstreamInferenceCost: null },
    })
  ).toBe(0.0004)
})
