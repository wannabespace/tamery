import { ChatRpcs } from '@tamery/api-contract/chat'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { AgentHosts } from '../agent-hosts'

export const pushAgentTurnHandler = ChatRpcs.toLayerHandler(
  'PushAgentTurn',
  Effect.gen(function* makePushAgentTurn() {
    const hosts = yield* AgentHosts
    return ({ turnId, ...push }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        hosts.push(user.id, turnId, push)
      )
  })
)
