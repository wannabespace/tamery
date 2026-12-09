import type { HostedTools } from '@tamery/chat/tool-runs'
import { createChatToolRuns } from '@tamery/chat/tool-runs'
import { Effect } from 'effect'

import { agentDatabase } from '~/core/agent/database'
import { posthog } from '~/core/analytics/posthog'
import { getCollections } from '~/core/collections'
import type { AppServices } from '~/core/runtime/runtime'
import {
  recordRefusal,
  withActivityLog,
} from '~/modules/agent-activity/with-activity-log'

import { resumeSubagent } from '../subagents/subagents-store'
import { toolCallClaims } from './tool-call-claim'

export { READ_ONLY, RELAYED_OWN_ONLY } from '@tamery/chat/tool-runs'

const loadAppActions = Effect.promise(() => import('./app-actions'))
const loadPastChats = Effect.promise(() => import('./past-chats'))

const tools: HostedTools<AppServices> = {
  column_values: (call) => agentDatabase.columnValues(call.input),
  combine: ({ input }, { chat }) =>
    Effect.andThen(
      Effect.promise(() => import('../results/combine')),
      ({ combineResults }) => combineResults(chat.messages, input)
    ),
  create_share: ({ input }) =>
    Effect.andThen(loadAppActions, ({ appActions }) =>
      appActions.createShare(input)
    ),
  describe_table: (call) => agentDatabase.describeTable(call.input),
  explain: (call) => agentDatabase.explain(call.input),
  export_result: ({ input }, { chat }) =>
    Effect.andThen(loadAppActions, ({ appActions }) =>
      Effect.sync(() => appActions.exportResult(chat.messages, input))
    ),
  list_connections: () =>
    Effect.sync(() => agentDatabase.connections('active-workspace')),
  list_tables: (call) =>
    Effect.map(agentDatabase.tables(call.input), ({ schemas }) => ({
      schemas,
    })),
  message_chat: ({ input }, { chat, signal }) =>
    Effect.andThen(
      Effect.promise(() => import('../chat-links/message-chat')),
      ({ messageChat }) => messageChat({ input, sender: chat, signal })
    ),
  open_query: ({ input }) =>
    Effect.andThen(loadAppActions, ({ appActions }) =>
      appActions.openQuery(input)
    ),
  open_table: ({ input }) =>
    Effect.andThen(loadAppActions, ({ appActions }) =>
      appActions.openTable(input)
    ),
  read_chat: ({ input }) =>
    Effect.andThen(loadPastChats, ({ pastChats }) =>
      pastChats.read(input.chatId)
    ),
  search_chats: ({ input }, { chat }) =>
    Effect.andThen(loadPastChats, ({ pastChats }) =>
      Effect.sync(() => pastChats.search(input, chat.id))
    ),
  search_saved_queries: (call) => agentDatabase.searchSavedQueries(call.input),
  search_schema: (call) => agentDatabase.searchSchema(call.input),
  spawn_agent: (call, { chat, connectionResourceId, signal }) =>
    Effect.andThen(
      Effect.promise(() => import('../subagents/subagents')),
      ({ spawnSubagent }) =>
        spawnSubagent({
          connectionResourceId,
          input: call.input,
          parent: chat,
          signal,
          toolCallId: call.toolCallId,
        })
    ),
  update_memory: ({ input }) =>
    Effect.andThen(
      Effect.promise(() => import('~/core/user/ai-memory')),
      ({ saveAiMemory }) =>
        Effect.as(saveAiMemory(input.memory), { saved: true })
    ),
}

export const chatToolRuns = createChatToolRuns({
  claims: toolCallClaims,
  host: {
    capture: (event, properties) => posthog.capture(event, properties),
    checkWrite: agentDatabase.checkWrite,
    isOwnConnection: (connectionId, connectionResourceId) =>
      getCollections().connectionsResourcesCollection.get(connectionResourceId)
        ?.connectionId === connectionId,
    logged: withActivityLog,
    prepareRead: agentDatabase.prepareRead,
    prepareWrite: agentDatabase.prepareWrite,
    refused: recordRefusal,
    resumed: resumeSubagent,
    tools,
  },
})
