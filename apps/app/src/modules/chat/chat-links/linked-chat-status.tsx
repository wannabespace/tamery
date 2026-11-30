import { STATUS } from '../subagents/subagent-status'
import type { Chat } from '../sync'
import { useLinkedChatStatus } from './use-linked-chat-status'

export const LinkedChatStatus = ({
  chat,
}: {
  chat: Pick<Chat, 'connectionResourceId' | 'id'>
}) => STATUS[useLinkedChatStatus(chat)]
