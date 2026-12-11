import {
  chatModels,
  chatModelVariations,
  getModelCapabilities,
  getModelListing,
  servesModel,
} from '@tamery/ai/models'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { AiAccess, CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { AiProviders } from '~/modules/billing'

import { AgentHosts } from '../agent-hosts'

export const listChatModelsHandler = ChatRpcs.toLayerHandler(
  'ListChatModels',
  Effect.gen(function* makeListChatModels() {
    const aiProviders = yield* AiProviders
    const hosts = yield* AgentHosts
    return ({ agentIds }) =>
      Effect.gen(function* listChatModels() {
        const { user } = yield* CurrentSession
        const access = yield* AiAccess
        const payable = yield* aiProviders.payable({ ...access, user })
        const online = yield* hosts.online(
          user.id,
          payable.flatMap(({ agentId }) => agentId ?? [])
        )
        const answering = payable.filter(
          ({ agentId, kind }) =>
            kind !== 'agent' ||
            agentIds.includes(agentId) ||
            online.includes(agentId)
        )
        const [listing, capability] = yield* Effect.all(
          [getModelListing(), getModelCapabilities()],
          { concurrency: 'unbounded' }
        )
        return {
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
  })
)
