import { RpcGroup } from 'effect/rpc'

import { RequestLog } from '../middleware'
import { AbortChatStream } from './abort-chat-stream'
import { AnswerAgentAsk } from './answer-agent-ask'
import { AttachChatStream } from './attach-chat-stream'
import { CallMcpTool } from './call-mcp-tool'
import { ChatEvents } from './chat-events'
import { ChatMessageEvents } from './chat-message-events'
import { ChatMessagePartEvents } from './chat-message-part-events'
import { ClaimToolCall } from './claim-tool-call'
import { CompactChat } from './compact-chat'
import { GetChatAttachment } from './get-chat-attachment'
import { GetChatCost } from './get-chat-cost'
import { HostAgents } from './host-agents'
import { IsChatRunning } from './is-chat-running'
import { JudgeStatement } from './judge-statement'
import { ListChatModels } from './list-chat-models'
import { ListOnlineAgents } from './list-online-agents'
import { PushAgentTurn } from './push-agent-turn'
import { RateChatMessage } from './rate-chat-message'
import { RemoveChat } from './remove-chat'
import { SaveAgentTurn } from './save-agent-turn'
import { SearchWeb } from './search-web'
import { StreamChat } from './stream-chat'
import { SyncChatMessageParts } from './sync-chat-message-parts'
import { SyncChatMessages } from './sync-chat-messages'
import { SyncChats } from './sync-chats'
import { TranscribeDictation } from './transcribe-dictation'
import { UpdateChat } from './update-chat'

export const ChatRpcs = RpcGroup.make(
  ChatEvents,
  RemoveChat,
  SaveAgentTurn,
  SyncChats,
  UpdateChat,
  ChatMessageEvents,
  SyncChatMessages,
  RateChatMessage,
  ChatMessagePartEvents,
  SyncChatMessageParts,
  AbortChatStream,
  AttachChatStream,
  GetChatAttachment,
  CallMcpTool,
  GetChatCost,
  IsChatRunning,
  ClaimToolCall,
  CompactChat,
  JudgeStatement,
  ListChatModels,
  StreamChat,
  TranscribeDictation,
  SearchWeb,
  HostAgents,
  PushAgentTurn,
  AnswerAgentAsk,
  ListOnlineAgents
).middleware(RequestLog)
