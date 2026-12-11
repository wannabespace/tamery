import { isFileTool } from '@tamery/ai/file-tools'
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
import { refreshAi } from './queries'
import { getUnreachableReason } from './reachability'
import { approvalMode, modelPick } from './stores'

export const {
  autoApprovalsStore,
  decidedElsewhereStore,
  getChatInstance,
  useChatCore,
} = createChatClient<AppServices>({
  approvalMode: () => approvalMode.get(),
  beforeRun: () => Effect.void,
  cachedChats: 8,
  capture,
  checkWrite: phoneDatabase.checkWrite,
  files: null,
  instance: () => ({
    local: () => Promise.resolve({}),
    modelPick,
    onError: (error) => {
      if (isChatBlockError(error)) {
        void refreshAi()
      }
    },
    onFinish: () => {
      void refreshAi()
    },
    providerId: () => Effect.succeed(undefined),
  }),
  isOwnConnection: (connectionId, connectionResourceId) =>
    getCollections().connectionsResourcesCollection.get(connectionResourceId)
      ?.connectionId === connectionId,
  logged: (_tool, _input, run) => run,
  prepareRead: phoneDatabase.prepareRead,
  prepareWrite: phoneDatabase.prepareWrite,
  refused: () => Effect.void,
  resumed: constVoid,
  runtime,
  // WARN(contract): A tool left out here is answered with the typed UNSUPPORTED refusal, so the model tells the user it is a desktop feature.
  tools: {
    list_connections: () => Effect.sync(phoneDatabase.connections),
  },
  unreachableReason: ({ input, toolName }) =>
    isFileTool(toolName)
      ? Effect.succeed(FOLDER_ELSEWHERE)
      : getUnreachableReason(input),
})
