import type { AppMessagePart } from '@tamery/ai/message'
import { textFromMessage } from '@tamery/ai/message'
import { ToolCallRefused } from '@tamery/chat/errors'
import { MCP_RESULT_BYTES } from '@tamery/shared/ai/mcp'
import { matchesSearch } from '@tamery/shared/utils'
import { Effect } from 'effect'

import { getCollections } from '~/core/collections'

import { readChatStatus } from '../chat-links/read-chat-status'
import { getStoredMessages } from '../session/stored-messages'
import type { Chat } from '../sync'

const SEARCH_LIMIT = 10
const PASSAGES_PER_CHAT = 3
const PASSAGE_RADIUS = 150

const getConnection = (resourceId: string) => {
  const { connectionsCollection, connectionsResourcesCollection } =
    getCollections()
  const resource = connectionsResourcesCollection.get(resourceId)
  const connection = resource
    ? connectionsCollection.get(resource.connectionId)
    : undefined
  return resource && connection
    ? {
        connectionId: connection.id,
        name: connection.name,
        resource: resource.name,
      }
    : null
}

const getPassage = (text: string, terms: string[]) => {
  const lower = text.toLowerCase()
  const at = terms
    .map((term) => lower.indexOf(term))
    .find((index) => index !== -1)
  if (at === undefined) {
    return []
  }
  return [text.slice(Math.max(0, at - PASSAGE_RADIUS), at + PASSAGE_RADIUS)]
}

const getStatements = (part: AppMessagePart) =>
  (part.type === 'tool-query' || part.type === 'tool-execute') &&
  part.state === 'output-available'
    ? [part.input.statement]
    : []

const describe = (chat: Chat) => ({
  chatId: chat.id,
  connection: getConnection(chat.connectionResourceId),
  date: chat.updatedAt,
  title: chat.title,
})

export const pastChats = {
  read: Effect.fn(function* read(chatId: string) {
    const chat = getCollections().chatsCollection.get(chatId)
    if (!chat) {
      return yield* Effect.fail(
        new ToolCallRefused({ message: `No chat has the id "${chatId}".` })
      )
    }
    const stored = getStoredMessages(chatId)
    const messages = stored.flatMap((message) => {
      const text = textFromMessage(message)
      const statements = message.parts.flatMap(getStatements)
      return text || statements.length > 0
        ? [{ role: message.role, statements, text }]
        : []
    })
    let budget = MCP_RESULT_BYTES
    const kept = messages.findLastIndex((message) => {
      budget -= JSON.stringify(message).length
      return budget < 0
    })
    return {
      ...describe(chat),
      messages: messages.slice(kept + 1),
      status: yield* readChatStatus(chat, stored),
      truncated: kept !== -1,
    }
  }),
  search: ({ query }: { query: string }, currentChatId: string) => {
    const {
      chatsCollection,
      chatsMessagesCollection,
      chatsMessagesPartsCollection,
    } = getCollections()
    const terms = query.toLowerCase().split(/\s+/u).filter(Boolean)
    const texts = Map.groupBy(
      chatsMessagesPartsCollection.toArray.flatMap(({ messageId, part }) => {
        const chatId = chatsMessagesCollection.get(messageId)?.chatId
        return part.type === 'text' && chatId
          ? [{ chatId, text: part.text }]
          : []
      }),
      ({ chatId }) => chatId
    )
    const found = chatsCollection.toArray
      .filter((chat) => !chat.parentChatId && chat.id !== currentChatId)
      .flatMap((chat) => {
        const said = (texts.get(chat.id) ?? []).map(({ text }) => text)
        return terms.every((term) => matchesSearch(term, chat.title, ...said))
          ? [{ chat, said }]
          : []
      })
      .toSorted(
        (a, b) => b.chat.updatedAt.getTime() - a.chat.updatedAt.getTime()
      )
    return {
      chats: found.slice(0, SEARCH_LIMIT).map(({ chat, said }) => ({
        ...describe(chat),
        passages: said
          .flatMap((text) => getPassage(text, terms))
          .slice(0, PASSAGES_PER_CHAT),
      })),
      truncated: found.length > SEARCH_LIMIT,
    }
  },
}
