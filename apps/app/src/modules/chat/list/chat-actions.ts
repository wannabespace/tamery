import { Effect } from 'effect'

import { posthog } from '~/core/analytics/posthog'
import { rpc } from '~/core/api/rpc'
import { history } from '~/core/auth/last-location'
import { getCollections, mutateOffline } from '~/core/collections'
import { removeTabs } from '~/core/tabs/actions'
import { tabPath } from '~/core/tabs/ids'
import type { AiProvider } from '~/core/user/ai-providers'

import { forgetLimits } from '../limits/waits'
import { getChatInstance, toolRuns } from '../session/chat-client'
import {
  chatDraftWrites,
  chatFilesStore,
  chatProviderPinsValue,
  unreadChatsValue,
} from '../stores'
import { chatTabId } from '../tab'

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
    chatDraftWrites.clear(chatId, resourceId)
    chatFilesStore(chatId).set([])
    forgetLimits(chatId)
    chatProviderPinsValue.set(({ [chatId]: _, ...pins }) => pins)
    unreadChatsValue.set((ids) => ids.filter((id) => id !== chatId))
    void window.electron?.acp.close(chatId)
    const { chatsCollection } = getCollections()
    if (chatsCollection.has(chatId)) {
      toolRuns.stop(chatId)
      void rpc.AbortChatStream.call({ chatId })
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
  setCompactPercent: (chatId: string, compactPercent: number | null) => {
    posthog.capture('ai_chat_compact_at_set', {
      custom: compactPercent !== null,
    })
    mutateOffline(() =>
      getCollections().chatsCollection.update(chatId, (draft) => {
        draft.compactPercent = compactPercent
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
