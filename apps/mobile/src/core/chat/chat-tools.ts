import { createChatToolRuns } from '@tamery/chat/tool-runs'
import { Effect } from 'effect'
import { constVoid } from 'effect/Function'

import { getCollections } from '../collections'
import type { AppServices } from '../runtime'
import { capture } from './capture'
import { phoneDatabase } from './database'
import { toolCallClaims } from './tool-call-claim'

// WARN(contract): A tool left out here is answered with the typed UNSUPPORTED refusal, so the model tells the user it is a desktop feature.
export const chatToolRuns = createChatToolRuns<AppServices>({
  claims: toolCallClaims,
  host: {
    capture,
    checkWrite: phoneDatabase.checkWrite,
    isOwnConnection: (connectionId, connectionResourceId) =>
      getCollections().connectionsResourcesCollection.get(connectionResourceId)
        ?.connectionId === connectionId,
    logged: (_tool, _input, run) => run,
    prepareRead: phoneDatabase.prepareRead,
    prepareWrite: phoneDatabase.prepareWrite,
    refused: () => Effect.void,
    resumed: constVoid,
    tools: {
      list_connections: () => Effect.sync(phoneDatabase.connections),
    },
  },
})
