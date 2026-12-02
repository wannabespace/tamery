import {
  chatModels,
  chatModelVariations,
  getModelCapabilities,
  getModelListing,
  MAX_COMPACT_AT,
  servesModel,
} from '@tamery/ai/models'
import { MAX_AI_PROVIDERS } from '@tamery/shared/ai-provider'
import { Effect, Schema } from 'effect'

import { AiProviders } from '~/modules/billing'
import { aiPermissionsMiddleware, orpc } from '~/orpc'

export const models = orpc
  .use(aiPermissionsMiddleware)
  .input(
    Schema.optional(
      Schema.Struct({
        agentIds: Schema.Array(Schema.String.check(Schema.isUUID(7))).check(
          Schema.isMaxLength(MAX_AI_PROVIDERS)
        ),
      })
    )
  )
  .effect(function* modelsHandler({ context, input }) {
    const payable = yield* Effect.andThen(AiProviders, (aiProviders) =>
      aiProviders.payable(context)
    )
    // WARN(contract): An agent answers only on the computer it was added on, named in `agentIds`.
    const answering = payable.filter(
      ({ agentId, kind }) =>
        kind !== 'agent' || !!input?.agentIds.includes(agentId)
    )
    const [listing, capability] = yield* Effect.all(
      [getModelListing(), getModelCapabilities()],
      { concurrency: 'unbounded' }
    )
    return {
      maxCompactAt: MAX_COMPACT_AT,
      models: chatModels.map((model) => {
        const lead = answering.find((row) => servesModel(row, model))
        return {
          ...chatModelVariations(model.id),
          ...listing(model.id),
          available: !!lead,
          capability: capability(model.id),
          cheap: 'cheap' in model,
          id: model.id,
          name: model.name,
          provider: model.provider,
          series: model.series,
          tier: model.tier,
          via: lead?.id ?? null,
        }
      }),
    }
  })
