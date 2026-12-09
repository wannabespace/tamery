import { valueToText } from '@tamery/shared/format/value-text'
import { SecureRandom } from 'effect/crypto'
import { useSubscription } from 'seitu/react'

import { posthog } from '~/core/analytics/posthog'
import { history } from '~/core/auth/last-location'
import { getCollections } from '~/core/collections'
import { openTab } from '~/core/tabs/actions'
import { tabPath } from '~/core/tabs/ids'

import { getChatInstance } from './session/chat-instance'
import { useStoredChat } from './session/use-stored-chat'
import {
  chatDraftsValue,
  composerFocusRequestStore,
  newChatIdsValue,
  setChatDraft,
  setNewChatId,
} from './stores'
import { openSubagentStore, PARENT_CHAT } from './subagents/subagents-store'
import { chatTabId, newChatTabId } from './tab'

const isUnsent = (resourceId: string, chatId: string) =>
  !getCollections().chatsCollection.has(chatId) &&
  getChatInstance({ chatId, connectionResourceId: resourceId }).messages
    .length === 0

// WARN(contract): The chat tab renames itself to its chat id once it has a message, so only an unsent chat opens as the new-chat tab.
export const openChat = (resourceId: string, chatId: string) => {
  const tabId = openTab(
    resourceId,
    chatId === newChatIdsValue.get()[resourceId] && isUnsent(resourceId, chatId)
      ? newChatTabId
      : chatTabId(chatId)
  )
  openSubagentStore(resourceId).set(PARENT_CHAT)
  history.push(tabPath(resourceId, tabId))
}

const isBlankChat = (resourceId: string, chatId: string) =>
  isUnsent(resourceId, chatId) && !chatDraftsValue.get()[chatId]

export const startNewChat = (resourceId: string) => {
  let chatId = newChatIdsValue.get()[resourceId]
  if (!chatId || !isBlankChat(resourceId, chatId)) {
    posthog.capture('ai_chat_created')
    chatId = SecureRandom.uuidV7Unsafe()
    setNewChatId(resourceId, chatId)
  }
  openChat(resourceId, chatId)
  composerFocusRequestStore.set((count) => count + 1)
}

export const useIsBlankChatOpen = (resourceId: string, tabId?: string) => {
  const chatId = useSubscription(newChatIdsValue, {
    selector: (ids) => ids[resourceId] ?? null,
  })
  const hasDraft = useSubscription(chatDraftsValue, {
    selector: (drafts) => chatId !== null && !!drafts[chatId],
  })
  const saved = useStoredChat(chatId)
  return tabId === newChatTabId && !hasDraft && !saved
}

const DRAFT_TEXT_LIMIT = 4000

const openDraftedChat = (
  resourceId: string,
  event:
    | 'ai_chat_error_asked'
    | 'ai_chat_read_only_opened'
    | 'ai_chat_row_asked',
  draft: string
) => {
  posthog.capture(event)
  const chatId = SecureRandom.uuidV7Unsafe()
  setNewChatId(resourceId, chatId)
  setChatDraft(chatId, resourceId, draft)
  openChat(resourceId, chatId)
}

export const askAboutRow = (data: {
  resourceId: string
  row: Record<string, unknown>
  schema: string
  table: string
}) =>
  openDraftedChat(
    data.resourceId,
    'ai_chat_row_asked',
    `About this row of ${data.schema}.${data.table}: ${valueToText(data.row).slice(0, DRAFT_TEXT_LIMIT)}\n`
  )

export const askAboutError = (data: {
  message: string
  resourceId: string
  schema: string
  table: string
}) =>
  openDraftedChat(
    data.resourceId,
    'ai_chat_error_asked',
    `Why does ${data.schema}.${data.table} fail to load? ${data.message.slice(0, DRAFT_TEXT_LIMIT)}\n`
  )

export const askToRun = (data: { resourceId: string; statement: string }) =>
  openDraftedChat(
    data.resourceId,
    'ai_chat_read_only_opened',
    `Run this statement:\n${data.statement.slice(0, DRAFT_TEXT_LIMIT)}\n`
  )
