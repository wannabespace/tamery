import { runInBackground } from '@tamery/shared/background'
import type { LanguageModelUsage, ProviderMetadata, TelemetryOptions } from 'ai'
import { Cause, Effect, Option, Schema } from 'effect'

import { getModelCost } from '../models/price'
import type { AiFeature } from './feature'

export interface AiUsageScope {
  chatId?: string
  feature: AiFeature
  free?: boolean
  ownKey: boolean
  userId: string
}

export interface AiUsageRecord extends AiUsageScope {
  cacheReadTokens: number
  cacheWriteTokens: number
  cost: number | null
  inputTokens: number
  model: string
  outputTokens: number
}

export type OnUsage = (
  modelId: string,
  usage: LanguageModelUsage,
  providerCost?: number,
  at?: Date
) => Effect.Effect<void>

const decodeUsageCost = Schema.decodeUnknownOption(
  Schema.Struct({
    cost: Schema.Number,
    costDetails: Schema.optionalKey(
      Schema.Struct({
        upstreamInferenceCost: Schema.optionalKey(Schema.NullOr(Schema.Number)),
      })
    ),
  })
)

// WARN(engine): With the provider's own key OpenRouter reports only its fee as `cost`, often 0, so a total of 0 is a bill it left out, never a free call.
const openRouterCost = (metadata?: ProviderMetadata) => {
  const usage = Option.getOrNull(decodeUsageCost(metadata?.openrouter?.usage))
  const total = usage
    ? usage.cost + (usage.costDetails?.upstreamInferenceCost ?? 0)
    : 0
  return total > 0 ? total : undefined
}

export const usageTelemetry = (onUsage: OnUsage): TelemetryOptions => ({
  integrations: {
    onLanguageModelCallEnd: ({
      modelId,
      performance,
      providerMetadata,
      usage,
    }) =>
      runInBackground(
        Effect.runPromise(
          onUsage(
            modelId,
            usage,
            openRouterCost(providerMetadata),
            new Date(Date.now() - performance.responseTimeMs)
          )
        )
      ),
  },
})

export const createAiUsage = Effect.fn(function* createAiUsage(
  onRecord: (record: AiUsageRecord) => Effect.Effect<void, unknown>
) {
  const context = yield* Effect.context<never>()
  const persist = (build: Effect.Effect<AiUsageRecord>) =>
    build.pipe(
      Effect.flatMap(onRecord),
      Effect.catchCause((cause) =>
        Effect.logError('ai usage record failed', Cause.squash(cause))
      )
    )
  const record = (
    scope: AiUsageScope,
    modelId: string,
    usage: LanguageModelUsage,
    providerCost?: number,
    at?: Date
  ) =>
    persist(
      (providerCost === undefined
        ? getModelCost(modelId, usage, at)
        : Effect.succeed(providerCost)
      ).pipe(
        Effect.map((cost) => ({
          ...scope,
          cacheReadTokens: usage.inputTokenDetails.cacheReadTokens ?? 0,
          cacheWriteTokens: usage.inputTokenDetails.cacheWriteTokens ?? 0,
          cost,
          inputTokens: usage.inputTokens ?? 0,
          model: modelId,
          outputTokens: usage.outputTokens ?? 0,
        }))
      )
    )
  return {
    record,
    recordPriced: (
      scope: AiUsageScope,
      priced: Pick<
        AiUsageRecord,
        'cost' | 'inputTokens' | 'model' | 'outputTokens'
      >
    ) =>
      persist(
        Effect.succeed({
          ...scope,
          ...priced,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
        })
      ),
    // WARN(security): The SDK callback runs outside any runtime, so its logs need this context to be sanitized; `getPayer` is read per call so each fallback bills its own payer.
    telemetry: (
      scope: AiUsageScope,
      getPayer = (): Pick<AiUsageScope, 'free' | 'ownKey'> => scope
    ) =>
      usageTelemetry((modelId, usage, providerCost, at) =>
        record(
          { ...scope, ...getPayer() },
          modelId,
          usage,
          providerCost,
          at
        ).pipe(Effect.provideContext(context))
      ),
  }
})
