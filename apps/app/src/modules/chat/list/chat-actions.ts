import { Effect } from 'effect'

import { getCollections, mutateOffline } from '~/core/collections'
import { removeTabs } from '~/core/tabs/actions'
import { tabPath } from '~/core/tabs/ids'
import type { AiProvider } from '~/core/user/ai-providers'
import { history } from '~/lib/last-location'
import { orpc } from '~/lib/orpc'
import { posthog } from '~/lib/posthog'

import { getChatInstance } from '../session/chat-instance'
import {
  chatDraftWrites,
  chatFilesStore,
  chatProviderPinsValue,
  setChatDraft,
  unreadChatsValue,
} from '../stores'
import { chatTabId } from '../tab'
import { chatToolRuns } from '../tools/chat-tools'

export const chatActions = {
  remove: (resourceId: string, chatId: string) => {
    posthog.capture('ai_chat_deleted')
    const isShown =
      history.location.pathname === tabPath(resourceId, chatTabId(chatId))
    // WARN(race): Before navigating, or the resource index redirects back to the still-listed tab.
    removeTabs(resourceId, [chatTabId(chatId)])
    if (isShown) {
      history.push(`/connection/${resourceId}`)
    }
    // WARN(race): Cancel before clearing, or the composer unmounting with the tab writes the draft back.
    chatDraftWrites.cancel(chatId)
    setChatDraft(chatId, resourceId, '')
    chatFilesStore(chatId).set([])
    chatProviderPinsValue.set(({ [chatId]: _, ...pins }) => pins)
    unreadChatsValue.set((ids) => ids.filter((id) => id !== chatId))
    void window.electron?.acp.close(chatId)
    const { chatsCollection } = getCollections()
    if (chatsCollection.has(chatId)) {
      chatToolRuns.stop(chatId)
      void orpc.ai.abortStream.call({ chatId })
      void getChatInstance({ chatId, connectionResourceId: resourceId }).stop()
      mutateOffline(() => chatsCollection.delete(chatId))
    }
  },
  rename: (chatId: string, title: string) => {
    posthog.capture('ai_chat_renamed')
    mutateOffline(() =>
      getCollections().chatsCollection.update(chatId, (draft) => {
        draft.title = title
        draft.updatedAt = new Date()
      })
    )
  },
  setCompactAt: (chatId: string, compactAt: number | null) => {
    posthog.capture('ai_chat_compact_at_set', { custom: compactAt !== null })
    mutateOffline(() =>
      getCollections().chatsCollection.update(chatId, (draft) => {
        draft.compactAt = compactAt
        draft.updatedAt = new Date()
      })
    )
  },
  pinProvider: (chatId: string, provider: AiProvider | null) =>
    Effect.sync(() => {
      posthog.capture('ai_chat_provider_pinned', {
        kind: provider?.kind ?? null,
        pinned: !!provider,
      })
      chatProviderPinsValue.set(({ [chatId]: _, ...pins }) =>
        provider ? { ...pins, [chatId]: provider.id } : pins
      )
    }),
  togglePin: (chatId: string, pinned: boolean) => {
    posthog.capture('ai_chat_pinned', { pinned })
    mutateOffline(() =>
      getCollections().chatsCollection.update(chatId, (draft) => {
        draft.pinnedAt = pinned ? new Date() : null
        draft.updatedAt = new Date()
      })
    )
  },
}
