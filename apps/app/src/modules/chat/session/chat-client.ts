import { createChatClient } from '@tamery/chat/client'
import { Effect } from 'effect'

import { agentDatabase } from '~/core/agent/database'
import { posthog } from '~/core/analytics/posthog'
import { queryClient } from '~/core/api/query-client'
import { getCollections } from '~/core/collections'
import type { AppServices } from '~/core/runtime/runtime'
import { runtime } from '~/core/runtime/runtime'
import {
  recordRefusal,
  withActivityLog,
} from '~/modules/agent-activity/with-activity-log'

import { localChangesHost } from '../folder/folder'
import { playChatSound } from '../sounds/sounds'
import { approvalModeValue } from '../stores'
import { resumeSubagent } from '../subagents/subagents-store'
import { hostedTools } from '../tools/chat-tools'
import { getUnreachableReason } from '../tools/reachability'
import { chatInstanceHost } from './chat-instance'
import { pinnedProviderId } from './pinned-provider'

// WARN(race): Cancel the estimate before a run: the pool holds one connection.
export const estimateKey = (toolCallId: string) => [
  'agent-estimate',
  toolCallId,
]

export const {
  autoApprovalsStore,
  decidedElsewhereStore,
  localChanges,
  getChatInstance,
  getJudgedVerdict,
  heldToolCallsStore,
  onHeldCall,
  toolCallClaims,
  toolRuns,
  useChatCore,
} = createChatClient<AppServices>({
  approvalMode: () => approvalModeValue.get(),
  awaitsRun: () => Effect.runFork(playChatSound('warning')),
  beforeRun: (toolCallId) =>
    Effect.promise(() =>
      queryClient.cancelQueries({ queryKey: estimateKey(toolCallId) })
    ),
  capture: (event, properties) => posthog.capture(event, properties),
  checkWrite: agentDatabase.checkWrite,
  files: localChangesHost,
  instance: chatInstanceHost,
  isOwnConnection: (connectionId, connectionResourceId) =>
    getCollections().connectionsResourcesCollection.get(connectionResourceId)
      ?.connectionId === connectionId,
  logged: withActivityLog,
  prepareRead: agentDatabase.prepareRead,
  prepareWrite: agentDatabase.prepareWrite,
  providerId: (chatId) =>
    pinnedProviderId(
      getCollections().chatsCollection.get(chatId)?.parentChatId ?? chatId
    ),
  refused: recordRefusal,
  resumed: resumeSubagent,
  runtime,
  tools: hostedTools,
  unreachableReason: getUnreachableReason,
})
