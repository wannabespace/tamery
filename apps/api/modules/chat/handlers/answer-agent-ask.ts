import { ChatRpcs } from '@tamery/api-contract/chat'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { requirePermission } from '~/rpc/permissions'

import { AgentHosts } from '../agent-hosts'

export const answerAgentAskHandler = ChatRpcs.toLayerHandler(
  'AnswerAgentAsk',
  Effect.gen(function* makeAnswerAgentAsk() {
    const hosts = yield* AgentHosts
    return (answer) =>
      Effect.gen(function* answerAgentAsk() {
        const { user } = yield* CurrentSession
        yield* requirePermission('ai.chat.use')
        yield* hosts.answer(user.id, answer)
      })
  })
)
