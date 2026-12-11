import { isFolderTool } from '@tamery/ai/folder-tools'
import { isChatBlockError } from '@tamery/chat/access'
import { FOLDER_ELSEWHERE } from '@tamery/chat/claims'
import { createChatClient } from '@tamery/chat/client'
import { Effect } from 'effect'
import { constVoid } from 'effect/Function'

import { getCollections } from '../collections'
import type { AppServices } from '../runtime'
import { runtime } from '../runtime'
import { capture } from './capture'
import { phoneDatabase } from './database'
import { getSkipped, stopWaiting, waitIfLimited } from './limit-waits'
import { refreshAi } from './queries'
import { getUnreachableReason } from './reachability'
import { approvalMode, modelPick } from './stores'

export const {
  autoApprovalsStore,
  decidedElsewhereStore,
  getChatInstance,
  toolRuns,
  useChatCore,
} = createChatClient<AppServices>({
  approvalMode: () => approvalMode.get(),
  beforeRun: () => Effect.void,
  cachedChats: 8,
  capture,
  checkWrite: phoneDatabase.checkWrite,
  files: null,
  instance: (data) => ({
    local: () => Promise.resolve({}),
    modelPick,
    onError: (error) => {
      if (isChatBlockError(error)) {
        void refreshAi()
      }
    },
    onFinish: (event) => {
      void refreshAi()
      if (!data.subagent) {
        waitIfLimited(
          {
            chatId: data.chatId,
            connectionResourceId: data.connectionResourceId,
            pick: modelPick(data.model),
          },
          event
        )
      }
    },
    providerId: () => Effect.succeed(undefined),
    send: ({ resumeOf, stream }) => {
      if (!resumeOf) {
        stopWaiting(data.chatId)
      }
      return stream(
        getSkipped(data.chatId).map((id) => ({ id, status: 'limited' }))
      )
    },
  }),
  isOwnConnection: (connectionId, connectionResourceId) =>
    getCollections().connectionsResourcesCollection.get(connectionResourceId)
      ?.connectionId === connectionId,
  logged: (_tool, _input, run) => run,
  prepareRead: phoneDatabase.prepareRead,
  prepareWrite: phoneDatabase.prepareWrite,
  providerId: () => Effect.succeed(undefined),
  refused: () => Effect.void,
  resumed: constVoid,
  runtime,
  // WARN(contract): A tool left out here is answered with the typed UNSUPPORTED refusal, so the model tells the user it is a desktop feature.
  tools: {
    list_connections: () => Effect.sync(phoneDatabase.connections),
  },
  unreachableReason: ({ input, toolName }) =>
    isFolderTool(toolName)
      ? Effect.succeed(FOLDER_ELSEWHERE)
      : getUnreachableReason(input),
})
