import * as ai from './routers/ai'
import * as chats from './routers/chats'
import * as chatsMessages from './routers/chats-messages'
import * as chatsMessagesParts from './routers/chats-messages-parts'
import { ChatRpcs } from './rpcs'

export const chatHandlers = ChatRpcs.toLayer({
  'ai.abortStream': ai.abortStream,
  'ai.attachStream': ai.attachStream,
  'ai.attachment': ai.attachment,
  'ai.callMcpTool': ai.callMcpTool,
  'ai.chatCost': ai.chatCost,
  'ai.chatRunning': ai.chatRunning,
  'ai.claimToolCall': ai.claimToolCall,
  'ai.compact': ai.compact,
  'ai.judgeStatement': ai.judgeStatement,
  'ai.models': ai.models,
  'ai.stream': ai.stream,
  'ai.transcribe': ai.transcribe,
  'ai.webSearch': ai.webSearch,
  'chats.events': chats.events,
  'chats.remove': chats.remove,
  'chats.saveAgentTurn': chats.saveAgentTurn,
  'chats.sync': chats.sync,
  'chats.update': chats.update,
  'chatsMessages.events': chatsMessages.events,
  'chatsMessages.sync': chatsMessages.sync,
  'chatsMessages.update': chatsMessages.update,
  'chatsMessagesParts.events': chatsMessagesParts.events,
  'chatsMessagesParts.sync': chatsMessagesParts.sync,
})
