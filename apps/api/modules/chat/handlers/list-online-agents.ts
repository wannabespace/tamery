import { ChatRpcs } from '@tamery/api-contract/chat'
import { AiAccess, CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { AgentHosts } from '../agent-hosts'

export const listOnlineAgentsHandler = ChatRpcs.toLayerHandler(
  'ListOnlineAgents',
  Effect.gen(function* makeListOnlineAgents() {
    const hosts = yield* AgentHosts
    return () =>
      Effect.gen(function* listOnlineAgents() {
        const { user } = yield* CurrentSession
        const { aiProviders } = yield* AiAccess
        return yield* hosts.online(
          user.id,
          (aiProviders ?? []).flatMap(({ agentId }) => agentId ?? [])
        )
      })
  })
)
