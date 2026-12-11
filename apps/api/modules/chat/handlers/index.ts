import { Layer } from 'effect'

import { abortChatStreamHandler } from './abort-chat-stream'
import { attachChatStreamHandler } from './attach-chat-stream'
import { callMcpToolHandler } from './call-mcp-tool'
import { chatEventsHandler } from './chat-events'
import { chatMessageEventsHandler } from './chat-message-events'
import { chatMessagePartEventsHandler } from './chat-message-part-events'
import { claimToolCallHandler } from './claim-tool-call'
import { compactChatHandler } from './compact-chat'
import { getChatAttachmentHandler } from './get-chat-attachment'
import { getChatCostHandler } from './get-chat-cost'
import { isChatRunningHandler } from './is-chat-running'
import { judgeStatementHandler } from './judge-statement'
import { listChatModelsHandler } from './list-chat-models'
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
  attachChatStreamHandler,
  callMcpToolHandler,
  chatEventsHandler,
  chatMessageEventsHandler,
  chatMessagePartEventsHandler,
  claimToolCallHandler,
  compactChatHandler,
  getChatAttachmentHandler,
  getChatCostHandler,
  isChatRunningHandler,
  judgeStatementHandler,
  listChatModelsHandler,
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
