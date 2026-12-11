import { ChatRpcs } from '@tamery/api-contract/chat'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect, Stream } from 'effect'

import { AgentHosts } from '../agent-hosts'

export const hostAgentsHandler = ChatRpcs.toLayerHandler(
  'HostAgents',
  Effect.gen(function* makeHostAgents() {
    const hosts = yield* AgentHosts
    return ({ agentIds }) =>
      Stream.unwrap(
        Effect.gen(function* hostAgents() {
          const { user } = yield* CurrentSession
          return hosts.host(user.id, agentIds)
        })
      )
  })
)
