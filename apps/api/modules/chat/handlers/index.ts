import { Layer } from 'effect'

import { abortChatStreamHandler } from './abort-chat-stream'
import { answerAgentAskHandler } from './answer-agent-ask'
import { attachChatStreamHandler } from './attach-chat-stream'
import { callMcpToolHandler } from './call-mcp-tool'
import { chatEventsHandler } from './chat-events'
import { chatMessageEventsHandler } from './chat-message-events'
import { chatMessagePartEventsHandler } from './chat-message-part-events'
import { claimToolCallHandler } from './claim-tool-call'
import { compactChatHandler } from './compact-chat'
import { getChatAttachmentHandler } from './get-chat-attachment'
import { getChatCostHandler } from './get-chat-cost'
import { hostAgentsHandler } from './host-agents'
import { isChatRunningHandler } from './is-chat-running'
import { judgeStatementHandler } from './judge-statement'
import { listChatModelsHandler } from './list-chat-models'
import { listOnlineAgentsHandler } from './list-online-agents'
import { pushAgentTurnHandler } from './push-agent-turn'
import { rateChatMessageHandler } from './rate-chat-message'
import { removeChatHandler } from './remove-chat'
import { saveAgentTurnHandler } from './save-agent-turn'
import { searchWebHandler } from './search-web'
import { streamChatHandler } from './stream-chat'
import { syncChatMessagePartsHandler } from './sync-chat-message-parts'
import { syncChatMessagesHandler } from './sync-chat-messages'
import { syncChatsHandler } from './sync-chats'
import { transcribeDictationHandler } from './transcribe-dictation'
import { updateChatHandler } from './update-chat'

export const chatHandlers = Layer.mergeAll(
  abortChatStreamHandler,
  answerAgentAskHandler,
  attachChatStreamHandler,
  callMcpToolHandler,
  chatEventsHandler,
  chatMessageEventsHandler,
  chatMessagePartEventsHandler,
  claimToolCallHandler,
  compactChatHandler,
  getChatAttachmentHandler,
  getChatCostHandler,
  hostAgentsHandler,
  isChatRunningHandler,
  judgeStatementHandler,
  listChatModelsHandler,
  listOnlineAgentsHandler,
  pushAgentTurnHandler,
  rateChatMessageHandler,
  removeChatHandler,
  saveAgentTurnHandler,
  searchWebHandler,
  streamChatHandler,
  syncChatMessagePartsHandler,
  syncChatMessagesHandler,
  syncChatsHandler,
  transcribeDictationHandler,
  updateChatHandler
)
